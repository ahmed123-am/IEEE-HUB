import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { activityLogs, committeeMemberships, eventAttendances, eventRegistrations, events } from "@/db/schema";
import { apiError, getBranchBySlug, requireBranchAccess } from "@/lib/permissions";

const manualAttendanceSchema = z.object({ registrationId: z.string().uuid(), note: z.string().trim().max(1000).optional() });

export async function POST(request: Request, context: { params: Promise<{ slug: string; eventId: string }> }) {
  try {
    const { slug, eventId } = await context.params;
    const branch = await getBranchBySlug(slug);
    if (!branch) return Response.json({ error: "BRANCH_UNAVAILABLE" }, { status: 404 });
    const access = await requireBranchAccess(branch.id, true);
    const parsed = manualAttendanceSchema.safeParse(await request.json());
    if (!parsed.success) return Response.json({ error: "INVALID_INPUT", details: parsed.error.flatten() }, { status: 400 });
    const [event] = await db.select().from(events).where(and(eq(events.id, eventId), eq(events.branchId, branch.id))).limit(1);
    if (!event) return Response.json({ error: "EVENT_NOT_FOUND" }, { status: 404 });
    let canManage = ["branch_admin", "supervisor", "council"].includes(access.role);
    if (access.role === "committee_head" && event.committeeId) {
      const [headship] = await db.select({ id: committeeMemberships.id }).from(committeeMemberships)
        .where(and(eq(committeeMemberships.branchId, branch.id), eq(committeeMemberships.seasonId, event.seasonId), eq(committeeMemberships.committeeId, event.committeeId), eq(committeeMemberships.userId, access.session!.user.id), eq(committeeMemberships.position, "head"), eq(committeeMemberships.status, "active"))).limit(1);
      canManage = Boolean(headship);
    }
    if (!canManage) return Response.json({ error: "FORBIDDEN" }, { status: 403 });
    const [registration] = await db.select({ id: eventRegistrations.id }).from(eventRegistrations)
      .where(and(eq(eventRegistrations.id, parsed.data.registrationId), eq(eventRegistrations.eventId, event.id), eq(eventRegistrations.branchId, branch.id))).limit(1);
    if (!registration) return Response.json({ error: "REGISTRATION_NOT_FOUND" }, { status: 404 });

    const result = await db.transaction(async (tx) => {
      const [existing] = await tx.select().from(eventAttendances).where(eq(eventAttendances.registrationId, registration.id)).limit(1);
      if (existing && existing.status !== "rejected") return { attendance: existing, alreadyRecorded: true };
      if (existing) {
        const [updated] = await tx.update(eventAttendances).set({
          status: "pending", captureMethod: "manual", recordedBy: access.session!.user.id,
          checkedInAt: new Date(), approvedBy: null, approvedAt: null, note: parsed.data.note ?? null,
        }).where(eq(eventAttendances.id, existing.id)).returning();
        await tx.insert(activityLogs).values({ branchId: branch.id, actorUserId: access.session!.user.id, action: "attendance_manual_recorded", entityType: "event_attendance", entityId: updated.id, afterData: { eventId: event.id, registrationId: registration.id, note: parsed.data.note ?? null } });
        return { attendance: updated, alreadyRecorded: false };
      }
      const [attendance] = await tx.insert(eventAttendances).values({
        branchId: branch.id, eventId: event.id, registrationId: registration.id,
        captureMethod: "manual", status: "pending", recordedBy: access.session!.user.id,
        note: parsed.data.note ?? null,
      }).returning();
      await tx.insert(activityLogs).values({ branchId: branch.id, actorUserId: access.session!.user.id, action: "attendance_manual_recorded", entityType: "event_attendance", entityId: attendance.id, afterData: { eventId: event.id, registrationId: registration.id, note: parsed.data.note ?? null } });
      return { attendance, alreadyRecorded: false };
    });
    return Response.json(result, { status: result.alreadyRecorded ? 200 : 201 });
  } catch (error) {
    return apiError(error);
  }
}
