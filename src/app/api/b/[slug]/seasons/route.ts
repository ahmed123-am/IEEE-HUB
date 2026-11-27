import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { activityLogs, seasons } from "@/db/schema";
import { normalizeBranchSettings } from "@/lib/branch-settings";
import { apiError, getBranchBySlug, getBranchViewerAccess, requireBranchAccess } from "@/lib/permissions";

const seasonSchema = z.object({
  name: z.string().trim().min(2).max(120),
  startsOn: z.string().datetime(),
  endsOn: z.string().datetime(),
  status: z.enum(["active", "closed"]).default("active"),
  isLocked: z.boolean().default(false),
});

export async function GET(_request: Request, context: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await context.params;
    const branch = await getBranchBySlug(slug);
    if (!branch) return Response.json({ error: "BRANCH_UNAVAILABLE" }, { status: 404 });
    const access = await getBranchViewerAccess(branch.id);
    if (!access.session?.user || (!access.membership && !access.platformView)) return Response.json({ error: "FORBIDDEN" }, { status: 403 });
    if (!["branch_admin", "supervisor", "council", "platform_viewer"].includes(access.role ?? "")) return Response.json({ error: "FORBIDDEN" }, { status: 403 });
    const rows = await db.select().from(seasons).where(eq(seasons.branchId, branch.id)).orderBy(desc(seasons.startsOn));
    return Response.json({ seasons: rows, settings: normalizeBranchSettings(branch.settings) });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request, context: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await context.params;
    const branch = await getBranchBySlug(slug);
    if (!branch) return Response.json({ error: "BRANCH_UNAVAILABLE" }, { status: 404 });
    const access = await requireBranchAccess(branch.id, true);
    if (!["branch_admin", "supervisor", "council"].includes(access.role)) return Response.json({ error: "FORBIDDEN" }, { status: 403 });
    const parsed = seasonSchema.safeParse(await request.json());
    if (!parsed.success) return Response.json({ error: "INVALID_INPUT", details: parsed.error.flatten() }, { status: 400 });
    const input = parsed.data;
    if (new Date(input.endsOn) <= new Date(input.startsOn)) return Response.json({ error: "INVALID_SEASON_DATES" }, { status: 400 });
    const [active] = await db.select({ id: seasons.id }).from(seasons).where(and(eq(seasons.branchId, branch.id), eq(seasons.status, "active"))).limit(1);
    if (input.status === "active" && active && !normalizeBranchSettings(branch.settings).allowMultipleActiveSeasons) {
      return Response.json({ error: "ANOTHER_ACTIVE_SEASON" }, { status: 409 });
    }
    const [season] = await db.insert(seasons).values({
      branchId: branch.id,
      name: input.name,
      startsOn: new Date(input.startsOn),
      endsOn: new Date(input.endsOn),
      status: input.status,
      isLocked: input.isLocked,
      allowMultipleActive: normalizeBranchSettings(branch.settings).allowMultipleActiveSeasons,
      createdBy: access.session!.user.id,
    }).returning();
    await db.insert(activityLogs).values({ branchId: branch.id, actorUserId: access.session!.user.id, action: "season_created", entityType: "season", entityId: season.id, afterData: { name: season.name, status: season.status } });
    return Response.json({ season }, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
