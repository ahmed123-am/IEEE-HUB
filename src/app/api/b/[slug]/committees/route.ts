import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { activityLogs, seasonCommittees, seasons } from "@/db/schema";
import { apiError, getBranchBySlug, requireBranchAccess } from "@/lib/permissions";

const committeeSchema = z.object({
  seasonId: z.string().uuid(),
  nameAr: z.string().trim().min(2).max(140),
  nameEn: z.string().trim().max(140).optional(),
  descriptionAr: z.string().trim().max(3000).optional(),
  descriptionEn: z.string().trim().max(3000).optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#29B7A5"),
});

export async function POST(request: Request, context: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await context.params;
    const branch = await getBranchBySlug(slug);
    if (!branch) return Response.json({ error: "BRANCH_UNAVAILABLE" }, { status: 404 });
    const access = await requireBranchAccess(branch.id, true);
    if (!["branch_admin", "supervisor", "council"].includes(access.role)) return Response.json({ error: "FORBIDDEN" }, { status: 403 });
    const parsed = committeeSchema.safeParse(await request.json());
    if (!parsed.success) return Response.json({ error: "INVALID_INPUT", details: parsed.error.flatten() }, { status: 400 });
    const input = parsed.data;
    const [season] = await db.select().from(seasons).where(and(eq(seasons.id, input.seasonId), eq(seasons.branchId, branch.id))).limit(1);
    if (!season || season.status !== "active" || season.isLocked) return Response.json({ error: "SEASON_NOT_EDITABLE" }, { status: 409 });
    const [committee] = await db.insert(seasonCommittees).values({
      branchId: branch.id,
      seasonId: season.id,
      nameAr: input.nameAr,
      nameEn: input.nameEn || null,
      descriptionAr: input.descriptionAr || null,
      descriptionEn: input.descriptionEn || null,
      color: input.color,
    }).returning();
    await db.insert(activityLogs).values({ branchId: branch.id, actorUserId: access.session!.user.id, action: "committee_created", entityType: "committee", entityId: committee.id, afterData: { nameAr: committee.nameAr, seasonId: season.id } });
    return Response.json({ committee }, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
