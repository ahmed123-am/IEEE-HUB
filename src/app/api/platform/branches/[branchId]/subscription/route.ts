import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { activityLogs, branchSubscriptions, branches, subscriptionRenewals } from "@/db/schema";
import { isPlatformAdmin } from "@/lib/permissions";
import { getSession } from "@/lib/session";

const actionSchema = z.object({
  action: z.enum(["suspend", "resume", "renew"]),
  durationMonths: z.number().int().positive().max(60).optional(),
  paymentReference: z.string().trim().max(240).optional(),
  note: z.string().trim().max(1000).optional(),
});

function addMonths(from: Date, months: number) {
  const result = new Date(from);
  const day = result.getDate();
  result.setDate(1);
  result.setMonth(result.getMonth() + months);
  result.setDate(Math.min(day, new Date(result.getFullYear(), result.getMonth() + 1, 0).getDate()));
  return result;
}

export async function PATCH(request: Request, context: { params: Promise<{ branchId: string }> }) {
  const session = await getSession();
  if (!session?.user) return Response.json({ error: "UNAUTHENTICATED" }, { status: 401 });
  if (!(await isPlatformAdmin(session.user.id, session.user.email))) return Response.json({ error: "FORBIDDEN" }, { status: 403 });
  const { branchId } = await context.params;
  const parsed = actionSchema.safeParse(await request.json());
  if (!parsed.success) return Response.json({ error: "INVALID_INPUT", details: parsed.error.flatten() }, { status: 400 });
  const input = parsed.data;

  const result = await db.transaction(async (tx) => {
    const [branch] = await tx.select().from(branches).where(eq(branches.id, branchId)).limit(1);
    const [subscription] = await tx.select().from(branchSubscriptions).where(eq(branchSubscriptions.branchId, branchId)).limit(1);
    if (!branch || !subscription) return null;
    const now = new Date();

    if (input.action === "suspend") {
      await tx.update(branches).set({ status: "suspended", updatedAt: now }).where(eq(branches.id, branchId));
      await tx.update(branchSubscriptions).set({ status: "suspended", suspendedAt: now, suspendedBy: session.user.id, updatedAt: now }).where(eq(branchSubscriptions.id, subscription.id));
    } else if (input.action === "resume") {
      if (subscription.endsAt <= now) return { error: "SUBSCRIPTION_EXPIRED" as const };
      await tx.update(branches).set({ status: "active", updatedAt: now }).where(eq(branches.id, branchId));
      await tx.update(branchSubscriptions).set({ status: "active", suspendedAt: null, suspendedBy: null, updatedAt: now }).where(eq(branchSubscriptions.id, subscription.id));
    } else {
      if (!input.durationMonths) return { error: "DURATION_REQUIRED" as const };
      const base = subscription.endsAt > now ? subscription.endsAt : now;
      const newEndAt = addMonths(base, input.durationMonths);
      await tx.update(branchSubscriptions).set({
        durationMonths: subscription.durationMonths + input.durationMonths,
        endsAt: newEndAt,
        status: "active",
        suspendedAt: null,
        suspendedBy: null,
        reminderForEndAt: null,
        updatedAt: now,
      }).where(eq(branchSubscriptions.id, subscription.id));
      await tx.update(branches).set({ status: "active", updatedAt: now }).where(eq(branches.id, branchId));
      await tx.insert(subscriptionRenewals).values({
        branchId,
        subscriptionId: subscription.id,
        durationMonths: input.durationMonths,
        previousEndAt: subscription.endsAt,
        newEndAt,
        recordedBy: session.user.id,
        paymentReference: input.paymentReference ?? null,
        note: input.note ?? null,
      });
    }

    await tx.insert(activityLogs).values({
      branchId,
      actorUserId: session.user.id,
      action: `subscription_${input.action}`,
      entityType: "branch_subscription",
      entityId: subscription.id,
      beforeData: { branchStatus: branch.status, subscriptionStatus: subscription.status, endsAt: subscription.endsAt.toISOString() },
      afterData: { action: input.action, durationMonths: input.durationMonths ?? null, note: input.note ?? null },
    });
    return { branchId, action: input.action };
  });

  if (!result) return Response.json({ error: "BRANCH_NOT_FOUND" }, { status: 404 });
  if ("error" in result) return Response.json({ error: result.error }, { status: 409 });
  return Response.json(result);
}
