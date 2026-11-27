import { randomBytes } from "node:crypto";
import { and, desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { activityLogs, committeeMemberships, eventApprovals, eventFormFields, events, seasons } from "@/db/schema";
import { apiError, getBranchBySlug, requireBranchAccess } from "@/lib/permissions";
import { normalizeBranchSettings } from "@/lib/branch-settings";

const createEventSchema = z.object({
  seasonId: z.string().uuid(),
  committeeId: z.string().uuid().optional(),
  titleAr: z.string().trim().min(2).max(200),
  titleEn: z.string().trim().max(200).optional(),
  descriptionAr: z.string().trim().max(10000).optional(),
  descriptionEn: z.string().trim().max(10000).optional(),
  mode: z.enum(["onsite", "online", "hybrid"]),
  location: z.string().trim().max(1000).optional(),
  meetingUrl: z.string().url().optional().or(z.literal("")),
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime(),
  registrationOpensAt: z.string().datetime().optional(),
  registrationClosesAt: z.string().datetime().optional(),
  registrationCloseMode: z.enum(["manual", "date"]).default("manual"),
  allowGuests: z.boolean().default(false),
  formFields: z.array(z.object({
    fieldKey: z.string().regex(/^[a-z][a-zA-Z0-9_]{0,79}$/),
    labelAr: z.string().trim().min(1).max(140),
    labelEn: z.string().trim().max(140).optional(),
    fieldType: z.enum(["text", "textarea", "number", "email", "url", "select"]).default("text"),
    isRequired: z.boolean().default(false),
    options: z.array(z.string().trim().min(1).max(120)).max(20).default([]),
  }).refine((field) => field.fieldType !== "select" || field.options.length > 0, "Select fields require at least one option")).max(20).default([]),
  approvalMode: z.enum(["internal", "external", "both"]).default("both"),
  attendanceApproverRoles: z.array(z.enum(["branch_admin", "supervisor", "council", "committee_head"])).min(1),
  hours: z.number().min(0).max(1000),
  status: z.enum(["draft", "awaiting_approval"]).default("draft"),
});

export async function GET(_request: Request, context: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await context.params;
    const branch = await getBranchBySlug(slug);
    if (!branch) return Response.json({ error: "BRANCH_UNAVAILABLE" }, { status: 404 });
    const access = await requireBranchAccess(branch.id);
    let condition = eq(events.branchId, branch.id);
    if (!["branch_admin", "supervisor", "council"].includes(access.role)) {
      condition = and(eq(events.branchId, branch.id), eq(events.status, "published"))!;
      if (access.role === "committee_head") {
        const [season] = await db.select({ id: seasons.id }).from(seasons).where(and(eq(seasons.branchId, branch.id), eq(seasons.status, "active"))).limit(1);
        const committeeIds = season ? (await db.select({ id: committeeMemberships.committeeId }).from(committeeMemberships)
          .where(and(eq(committeeMemberships.branchId, branch.id), eq(committeeMemberships.seasonId, season.id), eq(committeeMemberships.userId, access.session!.user.id), eq(committeeMemberships.position, "head"), eq(committeeMemberships.status, "active")))).map((item) => item.id) : [];
        condition = and(eq(events.branchId, branch.id), eq(events.status, "published"), committeeIds.length ? inArray(events.committeeId, committeeIds) : eq(events.id, "00000000-0000-0000-0000-000000000000"))!;
      }
    }
    const rows = await db.select({ id: events.id, title: events.titleAr, titleEn: events.titleEn, seasonId: events.seasonId, status: events.status, startsAt: events.startsAt, mode: events.mode, allowGuests: events.allowGuests })
      .from(events).where(condition).orderBy(desc(events.startsAt)).limit(200);
    const fields = rows.length ? await db.select().from(eventFormFields).where(inArray(eventFormFields.eventId, rows.map((event) => event.id))) : [];
    return Response.json({ events: rows.map((event) => ({ ...event, formFields: fields.filter((field) => field.eventId === event.id) })) });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request, context: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await context.params;
    const branch = await getBranchBySlug(slug);
    if (!branch) return Response.json({ error: "BRANCH_UNAVAILABLE" }, { status: 404 });
    const access = await requireBranchAccess(branch.id, true);
    if (!["branch_admin", "supervisor", "council"].includes(access.role)) {
      return Response.json({ error: "FORBIDDEN" }, { status: 403 });
    }

    const parsed = createEventSchema.safeParse(await request.json());
    if (!parsed.success) return Response.json({ error: "INVALID_INPUT", details: parsed.error.flatten() }, { status: 400 });
    const input = parsed.data;
    const branchSettings = normalizeBranchSettings(branch.settings);
    if (input.allowGuests && !branchSettings.allowGuestRegistration) return Response.json({ error: "GUEST_REGISTRATION_DISABLED" }, { status: 409 });
    if (new Date(input.endsAt) <= new Date(input.startsAt)) {
      return Response.json({ error: "INVALID_EVENT_DATES" }, { status: 400 });
    }
    if (input.registrationCloseMode === "date" && input.registrationClosesAt && new Date(input.registrationClosesAt) > new Date(input.startsAt)) {
      return Response.json({ error: "INVALID_REGISTRATION_CLOSE_DATE" }, { status: 400 });
    }

    const [season] = await db.select().from(seasons).where(and(eq(seasons.id, input.seasonId), eq(seasons.branchId, branch.id))).limit(1);
    if (!season || season.status !== "active" || season.isLocked) {
      return Response.json({ error: "SEASON_NOT_EDITABLE" }, { status: 409 });
    }

    const event = await db.transaction(async (tx) => {
      const [created] = await tx.insert(events).values({
        branchId: branch.id,
        seasonId: season.id,
        committeeId: input.committeeId ?? null,
        titleAr: input.titleAr,
        titleEn: input.titleEn || null,
        descriptionAr: input.descriptionAr || null,
        descriptionEn: input.descriptionEn || null,
        mode: input.mode,
        location: input.location || null,
        meetingUrl: input.meetingUrl || null,
        startsAt: new Date(input.startsAt),
        endsAt: new Date(input.endsAt),
        registrationOpensAt: input.registrationOpensAt ? new Date(input.registrationOpensAt) : null,
        registrationClosesAt: input.registrationClosesAt ? new Date(input.registrationClosesAt) : null,
        registrationCloseMode: input.registrationCloseMode,
        allowGuests: input.allowGuests,
        approvalMode: input.approvalMode,
        attendanceApproverRoles: input.attendanceApproverRoles,
        attendanceToken: randomBytes(32).toString("hex"),
        hours: input.hours.toFixed(2),
        status: input.status,
        createdBy: access.session!.user.id,
      }).returning();

      if (created.status === "awaiting_approval") {
        const stages = input.approvalMode === "both" ? ["internal", "external"] : [input.approvalMode];
        await tx.insert(eventApprovals).values(stages.map((stage) => ({ branchId: branch.id, eventId: created.id, stage })));
      }
      if (input.formFields.length) await tx.insert(eventFormFields).values(input.formFields.map((field, sortOrder) => ({
        eventId: created.id, fieldKey: field.fieldKey, labelAr: field.labelAr, labelEn: field.labelEn || null,
        fieldType: field.fieldType, isRequired: field.isRequired, options: field.options, sortOrder,
      })));
      await tx.insert(activityLogs).values({
        branchId: branch.id,
        actorUserId: access.session!.user.id,
        action: "event_created",
        entityType: "event",
        entityId: created.id,
        afterData: { titleAr: created.titleAr, seasonId: season.id, status: created.status },
      });
      return created;
    });
    return Response.json({ event }, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
