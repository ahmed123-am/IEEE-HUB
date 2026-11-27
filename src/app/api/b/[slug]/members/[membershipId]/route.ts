import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { activityLogs, branchMemberships } from "@/db/schema";
import { apiError, getBranchBySlug, requireBranchAccess } from "@/lib/permissions";

const decisionSchema = z.object({ decision: z.enum(["approve", "reject", "withdraw", "keep_view_only", "close_account"]), note: z.string().trim().max(1000).optional() });

export async function PATCH(request: Request, context: { params: Promise<{ slug: string; membershipId: string }> }) {
  try {
    const { slug, membershipId } = await context.params;
    const branch = await getBranchBySlug(slug);
    if (!branch) return Response.json({ error: "BRANCH_UNAVAILABLE" }, { status: 404 });
    const access = await requireBranchAccess(branch.id, true);
    const allowedRoles = ["branch_admin", "supervisor", "council"];
    if (!allowedRoles.includes(access.role)) return Response.json({ error: "FORBIDDEN" }, { status: 403 });
    const parsed = decisionSchema.safeParse(await request.json());
    if (!parsed.success) return Response.json({ error: "INVALID_INPUT", details: parsed.error.flatten() }, { status: 400 });
    const { decision, note } = parsed.data;
    const [current] = await db.select().from(branchMemberships)
      .where(and(eq(branchMemberships.id, membershipId), eq(branchMemberships.branchId, branch.id))).limit(1);
    if (!current) return Response.json({ error: "MEMBERSHIP_NOT_FOUND" }, { status: 404 });

    const changes = decision === "approve"
      ? { status: "active" as const, joinedAt: new Date(), withdrawnAt: null }
      : decision === "reject" || decision === "withdraw"
        ? { status: decision === "reject" ? "rejected" as const : "withdrawn" as const, withdrawnAt: new Date() }
        : decision === "keep_view_only"
          ? { status: "withdrawn" as const, accessAfterExit: true, withdrawnAt: new Date() }
          : { status: "withdrawn" as const, accessAfterExit: false, withdrawnAt: new Date() };

    const [membership] = await db.update(branchMemberships).set({ ...changes, updatedAt: new Date() })
      .where(eq(branchMemberships.id, current.id)).returning();
    await db.insert(activityLogs).values({
      branchId: branch.id,
      actorUserId: access.session!.user.id,
      action: `membership_${decision}`,
      entityType: "branch_membership",
      entityId: current.id,
      beforeData: { status: current.status, accessAfterExit: current.accessAfterExit },
      afterData: { status: membership.status, accessAfterExit: membership.accessAfterExit, note: note ?? null },
    });
    return Response.json({ membership });
  } catch (error) {
    return apiError(error);
  }
}
