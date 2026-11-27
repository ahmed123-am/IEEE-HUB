import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { activityLogs, committeeMemberships, eventAttendances, events, eventRegistrations, hourLedger } from "@/db/schema";
import { apiError, getBranchBySlug, requireBranchAccess } from "@/lib/permissions";

const decisionSchema = z.object({ decision: z.enum(["approve", "reject"]), note: z.string().trim().max(1000).optional() });

export async function PATCH(request: Request, context: { params: Promise<{ slug: string; attendanceId: string }> }) {
  try {
    const { slug, attendanceId } = await context.params;
    const branch = await getBranchBySlug(slug);
    if (!branch) return Response.json({ error: "BRANCH_UNAVAILABLE" }, { status: 404 });
    const access = await requireBranchAccess(branch.id, true);
    const parsed = decisionSchema.safeParse(await request.json());
    if (!parsed.success) return Response.json({ error: "INVALID_INPUT", details: parsed.error.flatten() }, { status: 400 });
    const [row] = await db.select({ attendanceId: eventAttendances.id, status: eventAttendances.status, eventId: events.id, seasonId: events.seasonId, committeeId: events.committeeId, hours: events.hours, approverRoles: events.attendanceApproverRoles, userId: eventRegistrations.userId })
      .from(eventAttendances)
      .innerJoin(events, eq(events.id, eventAttendances.eventId))
      .innerJoin(eventRegistrations, eq(eventRegistrations.id, eventAttendances.registrationId))
      .where(and(eq(eventAttendances.id, attendanceId), eq(eventAttendances.branchId, branch.id))).limit(1);
    if (!row) return Response.json({ error: "ATTENDANCE_NOT_FOUND" }, { status: 404 });
    let canApprove = row.approverRoles.includes(access.role);
    if (access.role === "committee_head" && row.committeeId) {
      const [headship] = await db.select({ id: committeeMemberships.id }).from(committeeMemberships)
        .where(and(eq(committeeMemberships.branchId, branch.id), eq(committeeMemberships.seasonId, row.seasonId), eq(committeeMemberships.committeeId, row.committeeId), eq(committeeMemberships.userId, access.session!.user.id), eq(committeeMemberships.position, "head"), eq(committeeMemberships.status, "active"))).limit(1);
      canApprove &&= Boolean(headship);
    } else if (access.role === "committee_head") canApprove = false;
    if (!canApprove) return Response.json({ error: "FORBIDDEN" }, { status: 403 });
    if (row.status !== "pending") return Response.json({ error: "ATTENDANCE_ALREADY_REVIEWED" }, { status: 409 });

    const result = await db.transaction(async (tx) => {
      const [attendance] = await tx.update(eventAttendances).set({
        status: parsed.data.decision === "approve" ? "approved" : "rejected",
        approvedBy: access.session!.user.id,
        approvedAt: new Date(),
        note: parsed.data.note ?? null,
      }).where(and(eq(eventAttendances.id, attendanceId), eq(eventAttendances.status, "pending"))).returning();
      if (!attendance) return null;

      if (parsed.data.decision === "approve" && row.userId && Number(row.hours) > 0) {
        await tx.insert(hourLedger).values({
          branchId: branch.id,
          seasonId: (await tx.select({ seasonId: events.seasonId }).from(events).where(eq(events.id, row.eventId)).limit(1))[0].seasonId,
          userId: row.userId,
          kind: "event_credit",
          delta: row.hours,
          sourceType: "event_attendance",
          sourceId: attendance.id,
          createdBy: access.session!.user.id,
          approvedBy: access.session!.user.id,
        });
      }
      await tx.insert(activityLogs).values({
        branchId: branch.id,
        actorUserId: access.session!.user.id,
        action: `attendance_${parsed.data.decision}d`,
        entityType: "event_attendance",
        entityId: attendance.id,
        afterData: { note: parsed.data.note ?? null, hoursCredited: parsed.data.decision === "approve" && Boolean(row.userId) ? row.hours : "0" },
      });
      return attendance;
    });
    if (!result) return Response.json({ error: "ATTENDANCE_ALREADY_REVIEWED" }, { status: 409 });
    return Response.json({ attendance: result });
  } catch (error) {
    return apiError(error);
  }
}
