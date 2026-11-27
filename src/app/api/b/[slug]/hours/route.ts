import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { activityLogs, branchMemberships, hourLedger, seasons } from "@/db/schema";
import { apiError, getBranchBySlug, requireBranchAccess } from "@/lib/permissions";

const adjustmentSchema = z.object({
  userId: z.string().min(1),
  seasonId: z.string().uuid(),
  delta: z.number().finite().min(-1000).max(1000).refine((value) => value !== 0),
  reason: z.string().trim().min(3).max(2000),
});

export async function POST(request: Request, context: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await context.params;
    const branch = await getBranchBySlug(slug);
    if (!branch) return Response.json({ error: "BRANCH_UNAVAILABLE" }, { status: 404 });
    const access = await requireBranchAccess(branch.id, true);
    if (!["branch_admin", "supervisor", "council"].includes(access.role)) return Response.json({ error: "FORBIDDEN" }, { status: 403 });
    const parsed = adjustmentSchema.safeParse(await request.json());
    if (!parsed.success) return Response.json({ error: "INVALID_INPUT", details: parsed.error.flatten() }, { status: 400 });
    const input = parsed.data;
    const [[member], [season]] = await Promise.all([
      db.select({ id: branchMemberships.id }).from(branchMemberships).where(and(eq(branchMemberships.branchId, branch.id), eq(branchMemberships.userId, input.userId))).limit(1),
      db.select().from(seasons).where(and(eq(seasons.id, input.seasonId), eq(seasons.branchId, branch.id))).limit(1),
    ]);
    if (!member) return Response.json({ error: "MEMBER_NOT_FOUND" }, { status: 404 });
    if (!season || season.status !== "active" || season.isLocked) return Response.json({ error: "SEASON_NOT_EDITABLE" }, { status: 409 });

    const [entry] = await db.insert(hourLedger).values({
      branchId: branch.id,
      seasonId: season.id,
      userId: input.userId,
      kind: "manual_adjustment",
      delta: input.delta.toFixed(2),
      reason: input.reason,
      createdBy: access.session!.user.id,
      approvedBy: access.session!.user.id,
    }).returning();
    await db.insert(activityLogs).values({
      branchId: branch.id,
      actorUserId: access.session!.user.id,
      action: "hours_manually_adjusted",
      entityType: "hour_ledger",
      entityId: entry.id,
      afterData: { userId: input.userId, delta: entry.delta, reason: input.reason, seasonId: season.id },
    });
    return Response.json({ entry }, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
