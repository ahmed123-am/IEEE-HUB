import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { activityLogs, committeeJoinRequests, committeeMemberships, seasonCommittees } from "@/db/schema";
import { apiError, getBranchBySlug, requireBranchAccess } from "@/lib/permissions";

export async function POST(_request: Request, context: { params: Promise<{ slug: string; committeeId: string }> }) {
  try {
    const { slug, committeeId } = await context.params;
    const branch = await getBranchBySlug(slug);
    if (!branch) return Response.json({ error: "BRANCH_UNAVAILABLE" }, { status: 404 });
    const access = await requireBranchAccess(branch.id, true);
    if (access.role !== "member") return Response.json({ error: "MEMBER_ACCOUNT_REQUIRED" }, { status: 403 });
    const [committee] = await db.select().from(seasonCommittees).where(and(eq(seasonCommittees.id, committeeId), eq(seasonCommittees.branchId, branch.id), eq(seasonCommittees.isActive, true))).limit(1);
    if (!committee) return Response.json({ error: "COMMITTEE_NOT_FOUND" }, { status: 404 });
    const [existingMembership] = await db.select({ id: committeeMemberships.id }).from(committeeMemberships)
      .where(and(eq(committeeMemberships.committeeId, committee.id), eq(committeeMemberships.userId, access.session!.user.id), eq(committeeMemberships.status, "active"))).limit(1);
    if (existingMembership) return Response.json({ error: "ALREADY_IN_COMMITTEE" }, { status: 409 });
    const [requestRow] = await db.insert(committeeJoinRequests).values({ branchId: branch.id, seasonId: committee.seasonId, committeeId: committee.id, userId: access.session!.user.id }).returning();
    await db.insert(activityLogs).values({ branchId: branch.id, actorUserId: access.session!.user.id, action: "committee_join_requested", entityType: "committee_join_request", entityId: requestRow.id, afterData: { committeeId } });
    return Response.json({ request: requestRow }, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
