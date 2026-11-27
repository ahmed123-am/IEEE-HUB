import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { branchMemberships, committeeMemberships, eventAttendances, eventFormFields, eventRegistrations, events } from "@/db/schema";
import { apiError, getBranchBySlug, requireBranchAccess } from "@/lib/permissions";
import { validateEventFormAnswers } from "@/lib/event-forms";
import { z } from "zod";

const registrationSchema = z.object({ formAnswers: z.record(z.string(), z.string().max(5000)).default({}) });

export async function GET(_request: Request, context: { params: Promise<{ slug: string; eventId: string }> }) {
  try {
    const { slug, eventId } = await context.params;
    const branch = await getBranchBySlug(slug);
    if (!branch) return Response.json({ error: "BRANCH_UNAVAILABLE" }, { status: 404 });
    const access = await requireBranchAccess(branch.id);
    const [event] = await db.select().from(events).where(and(eq(events.id, eventId), eq(events.branchId, branch.id))).limit(1);
    if (!event) return Response.json({ error: "EVENT_NOT_FOUND" }, { status: 404 });
    let canManage = ["branch_admin", "supervisor", "council"].includes(access.role);
    if (access.role === "committee_head" && event.committeeId) {
      const [headship] = await db.select({ id: committeeMemberships.id }).from(committeeMemberships)
        .where(and(eq(committeeMemberships.branchId, branch.id), eq(committeeMemberships.seasonId, event.seasonId), eq(committeeMemberships.committeeId, event.committeeId), eq(committeeMemberships.userId, access.session!.user.id), eq(committeeMemberships.position, "head"), eq(committeeMemberships.status, "active"))).limit(1);
      canManage = Boolean(headship);
    }
    if (!canManage) return Response.json({ error: "FORBIDDEN" }, { status: 403 });
    const rows = await db.select({
      id: eventRegistrations.id,
      userId: eventRegistrations.userId,
      guestName: eventRegistrations.guestName,
      guestEmail: eventRegistrations.guestEmail,
      formAnswers: eventRegistrations.formAnswers,
      officialName: branchMemberships.officialName,
      studentNumber: branchMemberships.studentNumber,
      attendanceId: eventAttendances.id,
      attendanceStatus: eventAttendances.status,
      captureMethod: eventAttendances.captureMethod,
      checkedInAt: eventAttendances.checkedInAt,
    }).from(eventRegistrations)
      .leftJoin(branchMemberships, and(eq(branchMemberships.branchId, branch.id), eq(branchMemberships.userId, eventRegistrations.userId)))
      .leftJoin(eventAttendances, eq(eventAttendances.registrationId, eventRegistrations.id))
      .where(and(eq(eventRegistrations.branchId, branch.id), eq(eventRegistrations.eventId, event.id)))
      .orderBy(asc(branchMemberships.officialName), asc(eventRegistrations.guestName));
    const fields = await db.select({ fieldKey: eventFormFields.fieldKey, labelAr: eventFormFields.labelAr, labelEn: eventFormFields.labelEn }).from(eventFormFields).where(eq(eventFormFields.eventId, event.id));
    const fieldByKey = new Map(fields.map((field) => [field.fieldKey, field]));
    return Response.json({ registrations: rows.map((row) => ({
      ...row,
      answers: Object.entries(row.formAnswers ?? {}).map(([key, value]) => ({
        labelAr: fieldByKey.get(key)?.labelAr ?? key,
        labelEn: fieldByKey.get(key)?.labelEn ?? fieldByKey.get(key)?.labelAr ?? key,
        value: String(value),
      })),
    })), canApprove: event.attendanceApproverRoles.includes(access.role) });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request, context: { params: Promise<{ slug: string; eventId: string }> }) {
  try {
    const { slug, eventId } = await context.params;
    const branch = await getBranchBySlug(slug);
    if (!branch) return Response.json({ error: "BRANCH_UNAVAILABLE" }, { status: 404 });
    const access = await requireBranchAccess(branch.id, true);
    const parsed = registrationSchema.safeParse(await request.json().catch(() => ({})));
    if (!parsed.success) return Response.json({ error: "INVALID_FORM_ANSWERS" }, { status: 400 });
    const [event] = await db.select().from(events).where(and(eq(events.id, eventId), eq(events.branchId, branch.id))).limit(1);
    if (!event || event.status !== "published") return Response.json({ error: "EVENT_NOT_OPEN" }, { status: 409 });
    const fields = await db.select({ fieldKey: eventFormFields.fieldKey, fieldType: eventFormFields.fieldType, isRequired: eventFormFields.isRequired, options: eventFormFields.options }).from(eventFormFields).where(eq(eventFormFields.eventId, event.id));
    const answerCheck = validateEventFormAnswers(fields, parsed.data.formAnswers);
    if (!answerCheck.valid) return Response.json({ error: "INVALID_FORM_ANSWERS", fieldKey: answerCheck.fieldKey }, { status: 400 });
    const now = new Date();
    if (event.registrationOpensAt && event.registrationOpensAt > now) return Response.json({ error: "REGISTRATION_NOT_OPEN" }, { status: 409 });
    if (event.registrationCloseMode === "date" && (!event.registrationClosesAt || event.registrationClosesAt <= now)) return Response.json({ error: "REGISTRATION_CLOSED" }, { status: 409 });

    const [existing] = await db.select().from(eventRegistrations)
      .where(and(eq(eventRegistrations.eventId, event.id), eq(eventRegistrations.userId, access.session!.user.id))).limit(1);
    if (existing) return Response.json({ registration: existing }, { status: 200 });
    const [registration] = await db.insert(eventRegistrations).values({
      branchId: branch.id,
      eventId: event.id,
      userId: access.session!.user.id,
      formAnswers: parsed.data.formAnswers,
    }).returning();
    return Response.json({ registration }, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
