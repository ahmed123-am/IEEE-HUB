import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { activityLogs, seasons } from "@/db/schema";
import { normalizeBranchSettings } from "@/lib/branch-settings";
import { apiError, getBranchBySlug, requireBranchAccess } from "@/lib/permissions";

const updateSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  startsOn: z.string().datetime().optional(),
  endsOn: z.string().datetime().optional(),
  status: z.enum(["active", "closed"]).optional(),
  isLocked: z.boolean().optional(),
});

export async function PATCH(request: Request, context: { params: Promise<{ slug: string; seasonId: string }> }) {
  try {
    const { slug, seasonId } = await context.params;
    const branch = await getBranchBySlug(slug);
    if (!branch) return Response.json({ error: "BRANCH_UNAVAILABLE" }, { status: 404 });
    const access = await requireBranchAccess(branch.id, true);
    if (!["branch_admin", "supervisor", "council"].includes(access.role)) return Response.json({ error: "FORBIDDEN" }, { status: 403 });
    const parsed = updateSchema.safeParse(await request.json());
    if (!parsed.success) return Response.json({ error: "INVALID_INPUT", details: parsed.error.flatten() }, { status: 400 });
    const [current] = await db.select().from(seasons).where(and(eq(seasons.id, seasonId), eq(seasons.branchId, branch.id))).limit(1);
    if (!current) return Response.json({ error: "SEASON_NOT_FOUND" }, { status: 404 });
    const start = parsed.data.startsOn ? new Date(parsed.data.startsOn) : current.startsOn;
    const end = parsed.data.endsOn ? new Date(parsed.data.endsOn) : current.endsOn;
    if (end <= start) return Response.json({ error: "INVALID_SEASON_DATES" }, { status: 400 });
    if (parsed.data.status === "active" && current.status !== "active" && !normalizeBranchSettings(branch.settings).allowMultipleActiveSeasons) {
      const [otherActive] = await db.select({ id: seasons.id }).from(seasons)
        .where(and(eq(seasons.branchId, branch.id), eq(seasons.status, "active"))).limit(1);
      if (otherActive) return Response.json({ error: "ANOTHER_ACTIVE_SEASON" }, { status: 409 });
    }
    const [updated] = await db.update(seasons).set({
      ...parsed.data,
      startsOn: start,
      endsOn: end,
      updatedAt: new Date(),
    }).where(eq(seasons.id, seasonId)).returning();
    await db.insert(activityLogs).values({
      branchId: branch.id,
      actorUserId: access.session!.user.id,
      action: "season_updated",
      entityType: "season",
      entityId: seasonId,
      beforeData: { name: current.name, status: current.status, isLocked: current.isLocked },
      afterData: { name: updated.name, status: updated.status, isLocked: updated.isLocked },
    });
    return Response.json({ season: updated });
  } catch (error) {
    return apiError(error);
  }
}
