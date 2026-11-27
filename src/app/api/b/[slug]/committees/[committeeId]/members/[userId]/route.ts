import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { activityLogs, committeeMemberships } from "@/db/schema";
import { apiError, getBranchBySlug, requireBranchAccess } from "@/lib/permissions";

export async function DELETE(_request: Request, context: { params: Promise<{ slug: string; committeeId: string; userId: string }> }) {
  try {
    const { slug, committeeId, userId } = await context.params;
    const branch = await getBranchBySlug(slug);
    if (!branch) return Response.json({ error: "BRANCH_UNAVAILABLE" }, { status: 404 });
    const access = await requireBranchAccess(branch.id, true);
    if (!["branch_admin", "supervisor", "council"].includes(access.role)) return Response.json({ error: "FORBIDDEN" }, { status: 403 });
    const [membership] = await db.select().from(committeeMemberships).where(and(
      eq(committeeMemberships.branchId, branch.id),
      eq(committeeMemberships.committeeId, committeeId),
      eq(committeeMemberships.userId, userId),
      eq(committeeMemberships.status, "active"),
    )).limit(1);
    if (!membership) return Response.json({ error: "COMMITTEE_MEMBER_NOT_FOUND" }, { status: 404 });
    const [updated] = await db.update(committeeMemberships).set({ status: "withdrawn", endedAt: new Date() }).where(eq(committeeMemberships.id, membership.id)).returning();
    await db.insert(activityLogs).values({
      branchId: branch.id,
      actorUserId: access.session!.user.id,
      action: "committee_membership_ended",
      entityType: "committee_membership",
      entityId: membership.id,
      beforeData: { committeeId, userId, position: membership.position },
      afterData: { status: updated.status, endedAt: updated.endedAt?.toISOString() },
    });
    return Response.json({ membership: updated });
  } catch (error) {
    return apiError(error);
  }
}
