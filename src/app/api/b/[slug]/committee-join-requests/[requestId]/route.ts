import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { activityLogs, branchMemberships, committeeJoinRequests, committeeMemberships } from "@/db/schema";
import { apiError, getBranchBySlug, requireBranchAccess } from "@/lib/permissions";

const decisionSchema = z.object({ decision: z.enum(["approve", "reject"]) });

export async function PATCH(request: Request, context: { params: Promise<{ slug: string; requestId: string }> }) {
  try {
    const { slug, requestId } = await context.params;
    const branch = await getBranchBySlug(slug);
    if (!branch) return Response.json({ error: "BRANCH_UNAVAILABLE" }, { status: 404 });
    const access = await requireBranchAccess(branch.id, true);
    if (!["branch_admin", "supervisor", "council"].includes(access.role)) return Response.json({ error: "FORBIDDEN" }, { status: 403 });
    const parsed = decisionSchema.safeParse(await request.json());
    if (!parsed.success) return Response.json({ error: "INVALID_INPUT", details: parsed.error.flatten() }, { status: 400 });
    const [requestRow] = await db.select().from(committeeJoinRequests)
      .where(and(eq(committeeJoinRequests.id, requestId), eq(committeeJoinRequests.branchId, branch.id), eq(committeeJoinRequests.status, "pending"))).limit(1);
    if (!requestRow) return Response.json({ error: "REQUEST_NOT_FOUND" }, { status: 404 });

    const result = await db.transaction(async (tx) => {
      const [updated] = await tx.update(committeeJoinRequests).set({ status: parsed.data.decision === "approve" ? "approved" : "rejected", reviewedBy: access.session!.user.id, reviewedAt: new Date() })
        .where(and(eq(committeeJoinRequests.id, requestId), eq(committeeJoinRequests.status, "pending"))).returning();
      if (!updated) return null;
      if (parsed.data.decision === "approve") {
        const [branchMember] = await tx.select({ id: branchMemberships.id }).from(branchMemberships)
          .where(and(eq(branchMemberships.branchId, branch.id), eq(branchMemberships.userId, requestRow.userId), eq(branchMemberships.status, "active"))).limit(1);
        if (!branchMember) throw new Error("MEMBERSHIP_CONFLICT");
        const [isHead] = await tx.select({ id: committeeMemberships.id }).from(committeeMemberships)
          .where(and(eq(committeeMemberships.branchId, branch.id), eq(committeeMemberships.seasonId, requestRow.seasonId), eq(committeeMemberships.userId, requestRow.userId), eq(committeeMemberships.position, "head"), eq(committeeMemberships.status, "active"))).limit(1);
        if (isHead) throw new Error("MEMBERSHIP_CONFLICT");
        const [existing] = await tx.select().from(committeeMemberships).where(and(eq(committeeMemberships.committeeId, requestRow.committeeId), eq(committeeMemberships.userId, requestRow.userId))).limit(1);
        if (existing) await tx.update(committeeMemberships).set({ position: "member", status: "active", joinedAt: new Date(), endedAt: null }).where(eq(committeeMemberships.id, existing.id));
        else await tx.insert(committeeMemberships).values({ branchId: branch.id, seasonId: requestRow.seasonId, committeeId: requestRow.committeeId, userId: requestRow.userId, position: "member", status: "active" });
      }
      await tx.insert(activityLogs).values({ branchId: branch.id, actorUserId: access.session!.user.id, action: `committee_join_request_${parsed.data.decision}d`, entityType: "committee_join_request", entityId: requestId, afterData: { status: updated.status } });
      return updated;
    });
    if (!result) return Response.json({ error: "REQUEST_NOT_FOUND" }, { status: 404 });
    return Response.json({ request: result });
  } catch (error) {
    return apiError(error);
  }
}
