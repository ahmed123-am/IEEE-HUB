import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { activityLogs, authUsers, branchMemberships, profileChangeRequests } from "@/db/schema";
import { normalizeBranchSettings } from "@/lib/branch-settings";
import { apiError, getBranchBySlug, requireBranchAccess } from "@/lib/permissions";

const reviewSchema = z.object({ decision: z.enum(["approve", "reject"]), note: z.string().trim().max(1000).optional() });

export async function PATCH(request: Request, context: { params: Promise<{ slug: string; requestId: string }> }) {
  try {
    const { slug, requestId } = await context.params;
    const branch = await getBranchBySlug(slug);
    if (!branch) return Response.json({ error: "BRANCH_UNAVAILABLE" }, { status: 404 });
    const access = await requireBranchAccess(branch.id, true);
    const allowedRoles = normalizeBranchSettings(branch.settings).profileEditApproverRoles;
    if (access.role !== "branch_admin" && !allowedRoles.includes(access.role as "supervisor" | "council")) return Response.json({ error: "FORBIDDEN" }, { status: 403 });
    const parsed = reviewSchema.safeParse(await request.json());
    if (!parsed.success) return Response.json({ error: "INVALID_INPUT", details: parsed.error.flatten() }, { status: 400 });
    const [changeRequest] = await db.select().from(profileChangeRequests)
      .where(and(eq(profileChangeRequests.id, requestId), eq(profileChangeRequests.branchId, branch.id), eq(profileChangeRequests.status, "pending"))).limit(1);
    if (!changeRequest) return Response.json({ error: "REQUEST_NOT_PENDING" }, { status: 404 });

    const result = await db.transaction(async (tx) => {
      const [updated] = await tx.update(profileChangeRequests).set({ status: parsed.data.decision === "approve" ? "approved" : "rejected", reviewedBy: access.session!.user.id, reviewedAt: new Date(), reviewNote: parsed.data.note ?? null })
        .where(and(eq(profileChangeRequests.id, requestId), eq(profileChangeRequests.status, "pending"))).returning();
      if (!updated) return null;
      if (parsed.data.decision === "approve") {
        const changes = changeRequest.changes;
        await tx.update(branchMemberships).set({
          officialName: typeof changes.officialName?.after === "string" ? changes.officialName.after : undefined,
          studentNumber: typeof changes.studentNumber?.after === "string" ? changes.studentNumber.after : undefined,
          universityEmail: typeof changes.universityEmail?.after === "string" ? changes.universityEmail.after : changes.universityEmail ? null : undefined,
          updatedAt: new Date(),
        }).where(eq(branchMemberships.id, changeRequest.membershipId));
        if (typeof changes.officialName?.after === "string") {
          const [membership] = await tx.select({ userId: branchMemberships.userId }).from(branchMemberships).where(eq(branchMemberships.id, changeRequest.membershipId)).limit(1);
          if (membership) await tx.update(authUsers).set({ name: changes.officialName.after, updatedAt: new Date() }).where(eq(authUsers.id, membership.userId));
        }
      }
      await tx.insert(activityLogs).values({ branchId: branch.id, actorUserId: access.session!.user.id, action: `profile_change_${parsed.data.decision}d`, entityType: "profile_change_request", entityId: requestId, beforeData: changeRequest.changes, afterData: { status: updated.status, note: parsed.data.note ?? null } });
      return updated;
    });
    if (!result) return Response.json({ error: "REQUEST_NOT_PENDING" }, { status: 409 });
    return Response.json({ request: result });
  } catch (error) {
    return apiError(error);
  }
}
