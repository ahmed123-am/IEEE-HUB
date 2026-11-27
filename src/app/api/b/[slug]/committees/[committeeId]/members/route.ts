import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { activityLogs, branchMemberships, committeeMemberships, seasonCommittees } from "@/db/schema";
import { apiError, getBranchBySlug, requireBranchAccess } from "@/lib/permissions";

const membershipSchema = z.object({ userId: z.string().min(1), position: z.enum(["head", "member"]).default("member") });

export async function POST(request: Request, context: { params: Promise<{ slug: string; committeeId: string }> }) {
  try {
    const { slug, committeeId } = await context.params;
    const branch = await getBranchBySlug(slug);
    if (!branch) return Response.json({ error: "BRANCH_UNAVAILABLE" }, { status: 404 });
    const access = await requireBranchAccess(branch.id, true);
    if (!["branch_admin", "supervisor", "council"].includes(access.role)) return Response.json({ error: "FORBIDDEN" }, { status: 403 });
    const parsed = membershipSchema.safeParse(await request.json());
    if (!parsed.success) return Response.json({ error: "INVALID_INPUT", details: parsed.error.flatten() }, { status: 400 });
    const input = parsed.data;
    const [committee] = await db.select().from(seasonCommittees).where(and(eq(seasonCommittees.id, committeeId), eq(seasonCommittees.branchId, branch.id))).limit(1);
    if (!committee) return Response.json({ error: "COMMITTEE_NOT_FOUND" }, { status: 404 });
    const [branchMember] = await db.select({ id: branchMemberships.id }).from(branchMemberships)
      .where(and(eq(branchMemberships.branchId, branch.id), eq(branchMemberships.userId, input.userId), eq(branchMemberships.status, "active"))).limit(1);
    if (!branchMember) return Response.json({ error: "ACTIVE_BRANCH_MEMBER_REQUIRED" }, { status: 409 });

    if (input.position === "head") {
      const [otherHead] = await db.select({ id: committeeMemberships.id }).from(committeeMemberships)
        .where(and(eq(committeeMemberships.branchId, branch.id), eq(committeeMemberships.seasonId, committee.seasonId), eq(committeeMemberships.userId, input.userId), eq(committeeMemberships.position, "head"), eq(committeeMemberships.status, "active"))).limit(1);
      if (otherHead) return Response.json({ error: "MEMBER_ALREADY_HEAD" }, { status: 409 });
      const [memberElsewhere] = await db.select({ id: committeeMemberships.id }).from(committeeMemberships)
        .where(and(eq(committeeMemberships.branchId, branch.id), eq(committeeMemberships.seasonId, committee.seasonId), eq(committeeMemberships.userId, input.userId), eq(committeeMemberships.position, "member"), eq(committeeMemberships.status, "active"))).limit(1);
      if (memberElsewhere) return Response.json({ error: "REMOVE_OTHER_COMMITTEE_MEMBERSHIPS_FIRST" }, { status: 409 });
    } else {
      const [isHead] = await db.select({ id: committeeMemberships.id }).from(committeeMemberships)
        .where(and(eq(committeeMemberships.branchId, branch.id), eq(committeeMemberships.seasonId, committee.seasonId), eq(committeeMemberships.userId, input.userId), eq(committeeMemberships.position, "head"), eq(committeeMemberships.status, "active"))).limit(1);
      if (isHead) return Response.json({ error: "COMMITTEE_HEAD_CANNOT_JOIN_ANOTHER_COMMITTEE" }, { status: 409 });
    }

    const [existing] = await db.select().from(committeeMemberships)
      .where(and(eq(committeeMemberships.committeeId, committee.id), eq(committeeMemberships.userId, input.userId))).limit(1);
    const membership = existing
      ? (await db.update(committeeMemberships).set({ position: input.position, status: "active", joinedAt: new Date(), endedAt: null }).where(eq(committeeMemberships.id, existing.id)).returning())[0]
      : (await db.insert(committeeMemberships).values({
          branchId: branch.id,
          seasonId: committee.seasonId,
          committeeId: committee.id,
          userId: input.userId,
          position: input.position,
          status: "active",
        }).returning())[0];
    await db.insert(activityLogs).values({ branchId: branch.id, actorUserId: access.session!.user.id, action: `committee_${input.position}_assigned`, entityType: "committee_membership", entityId: membership.id, afterData: { committeeId, userId: input.userId, position: input.position } });
    return Response.json({ membership }, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
