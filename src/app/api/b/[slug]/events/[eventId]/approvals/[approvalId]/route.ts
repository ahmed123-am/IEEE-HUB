import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { activityLogs, eventApprovals, events } from "@/db/schema";
import { apiError, getBranchBySlug, requireBranchAccess } from "@/lib/permissions";

const reviewSchema = z.object({ decision: z.enum(["approve", "reject"]), note: z.string().trim().max(2000).optional() });

export async function PATCH(request: Request, context: { params: Promise<{ slug: string; eventId: string; approvalId: string }> }) {
  try {
    const { slug, eventId, approvalId } = await context.params;
    const branch = await getBranchBySlug(slug);
    if (!branch) return Response.json({ error: "BRANCH_UNAVAILABLE" }, { status: 404 });
    const access = await requireBranchAccess(branch.id, true);
    const parsed = reviewSchema.safeParse(await request.json());
    if (!parsed.success) return Response.json({ error: "INVALID_INPUT", details: parsed.error.flatten() }, { status: 400 });
    const [approval] = await db.select().from(eventApprovals)
      .where(and(eq(eventApprovals.id, approvalId), eq(eventApprovals.eventId, eventId), eq(eventApprovals.branchId, branch.id))).limit(1);
    if (!approval || approval.status !== "pending") return Response.json({ error: "APPROVAL_NOT_PENDING" }, { status: 409 });
    if (!["branch_admin", "supervisor", "council"].includes(access.role)) return Response.json({ error: "FORBIDDEN" }, { status: 403 });
    if (approval.stage === "external" && !parsed.data.note) return Response.json({ error: "COLLEGE_APPROVAL_EVIDENCE_REQUIRED" }, { status: 400 });

    const result = await db.transaction(async (tx) => {
      const [updatedApproval] = await tx.update(eventApprovals).set({
        status: parsed.data.decision === "approve" ? "approved" : "rejected",
        reviewedBy: access.session!.user.id,
        reviewedAt: new Date(),
        note: parsed.data.note ?? null,
      }).where(and(eq(eventApprovals.id, approval.id), eq(eventApprovals.status, "pending"))).returning();
      if (!updatedApproval) return null;
      const approvals = await tx.select({ status: eventApprovals.status }).from(eventApprovals).where(eq(eventApprovals.eventId, eventId));
      const nextStatus = parsed.data.decision === "reject" ? "draft" : approvals.length > 0 && approvals.every((row) => row.status === "approved") ? "approved" : "awaiting_approval";
      await tx.update(events).set({ status: nextStatus, updatedAt: new Date() }).where(eq(events.id, eventId));
      await tx.insert(activityLogs).values({
        branchId: branch.id,
        actorUserId: access.session!.user.id,
        action: `event_${approval.stage}_approval_${parsed.data.decision}d`,
        entityType: "event",
        entityId: eventId,
        beforeData: { stage: approval.stage, status: approval.status },
        afterData: { stage: approval.stage, status: updatedApproval.status, eventStatus: nextStatus, note: parsed.data.note ?? null },
      });
      return { approval: updatedApproval, eventStatus: nextStatus };
    });
    if (!result) return Response.json({ error: "APPROVAL_NOT_PENDING" }, { status: 409 });
    return Response.json(result);
  } catch (error) {
    return apiError(error);
  }
}
