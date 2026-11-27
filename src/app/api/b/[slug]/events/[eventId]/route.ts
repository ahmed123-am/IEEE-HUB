import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { activityLogs, eventApprovals, events } from "@/db/schema";
import { apiError, getBranchBySlug, requireBranchAccess } from "@/lib/permissions";

const actionSchema = z.object({ action: z.enum(["submit_for_approval", "publish", "cancel"]) });

export async function PATCH(request: Request, context: { params: Promise<{ slug: string; eventId: string }> }) {
  try {
    const { slug, eventId } = await context.params;
    const branch = await getBranchBySlug(slug);
    if (!branch) return Response.json({ error: "BRANCH_UNAVAILABLE" }, { status: 404 });
    const access = await requireBranchAccess(branch.id, true);
    if (!["branch_admin", "supervisor", "council"].includes(access.role)) return Response.json({ error: "FORBIDDEN" }, { status: 403 });
    const parsed = actionSchema.safeParse(await request.json());
    if (!parsed.success) return Response.json({ error: "INVALID_INPUT", details: parsed.error.flatten() }, { status: 400 });
    const [event] = await db.select().from(events).where(and(eq(events.id, eventId), eq(events.branchId, branch.id))).limit(1);
    if (!event) return Response.json({ error: "EVENT_NOT_FOUND" }, { status: 404 });

    let nextStatus: typeof event.status;
    if (parsed.data.action === "submit_for_approval") {
      if (event.status !== "draft") return Response.json({ error: "EVENT_NOT_DRAFT" }, { status: 409 });
      const stages = event.approvalMode === "both" ? ["internal", "external"] : [event.approvalMode];
      await db.transaction(async (tx) => {
        await tx.delete(eventApprovals).where(eq(eventApprovals.eventId, event.id));
        await tx.insert(eventApprovals).values(stages.map((stage) => ({ branchId: branch.id, eventId: event.id, stage })));
        await tx.update(events).set({ status: "awaiting_approval", updatedAt: new Date() }).where(eq(events.id, event.id));
      });
      nextStatus = "awaiting_approval";
    } else if (parsed.data.action === "publish") {
      if (event.status !== "approved") return Response.json({ error: "EVENT_NOT_APPROVED" }, { status: 409 });
      await db.update(events).set({ status: "published", updatedAt: new Date() }).where(eq(events.id, event.id));
      nextStatus = "published";
    } else {
      if (event.status === "completed") return Response.json({ error: "EVENT_ALREADY_COMPLETED" }, { status: 409 });
      await db.update(events).set({ status: "cancelled", updatedAt: new Date() }).where(eq(events.id, event.id));
      nextStatus = "cancelled";
    }

    await db.insert(activityLogs).values({
      branchId: branch.id,
      actorUserId: access.session!.user.id,
      action: `event_${parsed.data.action}`,
      entityType: "event",
      entityId: event.id,
      beforeData: { status: event.status },
      afterData: { status: nextStatus },
    });
    return Response.json({ event: { id: event.id, status: nextStatus } });
  } catch (error) {
    return apiError(error);
  }
}
