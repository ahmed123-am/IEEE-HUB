import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { activityLogs, branchMemberships, branches, certificateTemplates, certificates, eventAttendances, eventRegistrations, events, hourLedger, seasons } from "@/db/schema";
import { normalizeBranchSettings } from "@/lib/branch-settings";
import { apiError, getBranchBySlug, requireBranchAdministrator } from "@/lib/permissions";

const generateSchema = z.object({ templateId: z.string().uuid(), seasonId: z.string().uuid(), eventId: z.string().uuid().optional() });
const roleForRecipient = { student: "member", committee_head: "committee_head", council: "council", supervisor: "supervisor" } as const;

export async function POST(request: Request, context: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await context.params;
    const branch = await getBranchBySlug(slug);
    if (!branch) return Response.json({ error: "BRANCH_UNAVAILABLE" }, { status: 404 });
    const access = await requireBranchAdministrator(branch.id);
    const parsed = generateSchema.safeParse(await request.json());
    if (!parsed.success) return Response.json({ error: "INVALID_INPUT", details: parsed.error.flatten() }, { status: 400 });
    const input = parsed.data;
    const [template] = await db.select().from(certificateTemplates).where(and(eq(certificateTemplates.id, input.templateId), eq(certificateTemplates.branchId, branch.id), eq(certificateTemplates.isActive, true))).limit(1);
    const [season] = await db.select().from(seasons).where(and(eq(seasons.id, input.seasonId), eq(seasons.branchId, branch.id))).limit(1);
    if (!template) return Response.json({ error: "TEMPLATE_NOT_FOUND" }, { status: 404 });
    if (!season) return Response.json({ error: "SEASON_NOT_FOUND" }, { status: 404 });
    if (template.seasonId && template.seasonId !== season.id) return Response.json({ error: "TEMPLATE_SEASON_MISMATCH" }, { status: 409 });

    let created = 0;
    if (template.recipientType === "guest") {
      if (!normalizeBranchSettings(branch.settings).allowGuestAttendanceCertificates) return Response.json({ error: "GUEST_CERTIFICATES_DISABLED" }, { status: 409 });
      if (!input.eventId) return Response.json({ error: "EVENT_REQUIRED_FOR_GUEST_CERTIFICATES" }, { status: 400 });
      const [event] = await db.select({ id: events.id, seasonId: events.seasonId }).from(events).where(and(eq(events.id, input.eventId), eq(events.branchId, branch.id))).limit(1);
      if (!event || event.seasonId !== season.id) return Response.json({ error: "EVENT_NOT_FOUND" }, { status: 404 });
      const guests = await db.select({ registrationId: eventRegistrations.id, name: eventRegistrations.guestName, email: eventRegistrations.guestEmail })
        .from(eventRegistrations).innerJoin(eventAttendances, eq(eventAttendances.registrationId, eventRegistrations.id))
        .where(and(eq(eventRegistrations.branchId, branch.id), eq(eventRegistrations.eventId, event.id), isNull(eventRegistrations.userId), eq(eventAttendances.status, "approved")));
      const existing = guests.length ? await db.select({ guestRegistrationId: certificates.guestRegistrationId }).from(certificates)
        .where(and(eq(certificates.branchId, branch.id), eq(certificates.templateId, template.id), inArray(certificates.guestRegistrationId, guests.map((guest) => guest.registrationId)))) : [];
      const issuedGuestIds = new Set(existing.map((item) => item.guestRegistrationId));
      const eligibleGuests = guests.filter((guest) => !issuedGuestIds.has(guest.registrationId));
      if (eligibleGuests.length) {
        await db.insert(certificates).values(eligibleGuests.map((guest) => ({
          branchId: branch.id, seasonId: season.id, templateId: template.id, guestRegistrationId: guest.registrationId,
          recipientName: guest.name ?? "Guest", status: "pending_approval" as const,
          dataSnapshot: { recipientName: guest.name ?? "Guest", guestEmail: guest.email ?? "", recipientRole: "guest", branchName: branch.branchName, universityName: branch.universityName, seasonName: season.name, hours: "0", issueDate: new Date().toISOString().slice(0, 10) },
        }))).onConflictDoNothing();
        created = eligibleGuests.length;
      }
    } else {
      const expectedRole = roleForRecipient[template.recipientType as keyof typeof roleForRecipient];
      const members = await db.select({ userId: branchMemberships.userId, officialName: branchMemberships.officialName, studentNumber: branchMemberships.studentNumber })
        .from(branchMemberships).where(and(eq(branchMemberships.branchId, branch.id), eq(branchMemberships.status, "active"), eq(branchMemberships.role, expectedRole)));
      const memberIds = members.map((member) => member.userId);
      if (memberIds.length) {
        const existing = await db.select({ userId: certificates.userId }).from(certificates)
          .where(and(eq(certificates.branchId, branch.id), eq(certificates.seasonId, season.id), eq(certificates.templateId, template.id), inArray(certificates.userId, memberIds)));
        const existingIds = new Set(existing.map((item) => item.userId));
        const eligible = [] as Array<{ userId: string; officialName: string; studentNumber: string | null; hours: string }>;
        const totals = await db.select({ userId: hourLedger.userId, total: sql<string>`coalesce(sum(${hourLedger.delta}::numeric), 0)` }).from(hourLedger)
          .where(and(eq(hourLedger.branchId, branch.id), eq(hourLedger.seasonId, season.id), inArray(hourLedger.userId, memberIds))).groupBy(hourLedger.userId);
        const hoursByUser = new Map(totals.map((item) => [item.userId, Number(item.total)]));
        for (const member of members) {
          if (existingIds.has(member.userId)) continue;
          const hours = hoursByUser.get(member.userId) ?? 0;
          if (template.minHours !== null && hours < Number(template.minHours)) continue;
          eligible.push({ userId: member.userId, officialName: member.officialName, studentNumber: member.studentNumber, hours: String(hours) });
        }
        if (eligible.length) {
          await db.insert(certificates).values(eligible.map((member) => ({
            branchId: branch.id, seasonId: season.id, templateId: template.id, userId: member.userId,
            recipientName: member.officialName, status: "pending_approval" as const,
            dataSnapshot: { recipientName: member.officialName, studentNumber: member.studentNumber ?? "", recipientRole: template.recipientType, branchName: branch.branchName, universityName: branch.universityName, seasonName: season.name, hours: member.hours, issueDate: new Date().toISOString().slice(0, 10) },
          }))).onConflictDoNothing();
          created = eligible.length;
        }
      }
    }
    await db.insert(activityLogs).values({ branchId: branch.id, actorUserId: access.session!.user.id, action: "certificates_generated", entityType: "certificate_template", entityId: template.id, afterData: { seasonId: season.id, recipientType: template.recipientType, created } });
    return Response.json({ created, message: created ? "CERTIFICATES_CREATED" : "NO_ELIGIBLE_RECIPIENTS" }, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
