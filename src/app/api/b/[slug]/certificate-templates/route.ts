import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { activityLogs, certificateTemplates, fileAssets } from "@/db/schema";
import { apiError, canViewMembershipRecords, getBranchBySlug, getBranchViewerAccess, requireBranchAdministrator } from "@/lib/permissions";

const certificateFields = ["recipientName", "studentNumber", "recipientRole", "branchName", "universityName", "seasonName", "hours", "issueDate"] as const;
const templateSchema = z.object({
  nameAr: z.string().trim().min(2).max(160),
  nameEn: z.string().trim().max(160).optional(),
  recipientType: z.enum(["student", "committee_head", "council", "supervisor", "guest"]),
  seasonId: z.string().uuid().optional(),
  backgroundAssetId: z.string().uuid().optional(),
  selectedFields: z.array(z.enum(certificateFields)).min(1),
  minHours: z.number().min(0).max(999999).nullable().optional(),
});

export async function GET(_request: Request, context: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await context.params;
    const branch = await getBranchBySlug(slug);
    if (!branch) return Response.json({ error: "BRANCH_UNAVAILABLE" }, { status: 404 });
    const access = await getBranchViewerAccess(branch.id);
    if (!access.session?.user || (!canViewMembershipRecords(access.membership) && !access.platformView)) return Response.json({ error: "FORBIDDEN" }, { status: 403 });
    const rows = await db.select().from(certificateTemplates).where(eq(certificateTemplates.branchId, branch.id)).orderBy(desc(certificateTemplates.createdAt));
    return Response.json({ templates: rows });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request, context: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await context.params;
    const branch = await getBranchBySlug(slug);
    if (!branch) return Response.json({ error: "BRANCH_UNAVAILABLE" }, { status: 404 });
    const access = await requireBranchAdministrator(branch.id);
    const parsed = templateSchema.safeParse(await request.json());
    if (!parsed.success) return Response.json({ error: "INVALID_INPUT", details: parsed.error.flatten() }, { status: 400 });
    if (parsed.data.backgroundAssetId) {
      const [asset] = await db.select({ id: fileAssets.id, contentType: fileAssets.contentType, category: fileAssets.category }).from(fileAssets)
        .where(and(eq(fileAssets.id, parsed.data.backgroundAssetId), eq(fileAssets.branchId, branch.id))).limit(1);
      if (!asset || asset.category !== "certificate_template" || !["image/png", "image/jpeg", "image/webp", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"].includes(asset.contentType)) {
        return Response.json({ error: "INVALID_CERTIFICATE_TEMPLATE_FILE" }, { status: 400 });
      }
    }
    const [template] = await db.insert(certificateTemplates).values({
      branchId: branch.id,
      seasonId: parsed.data.seasonId ?? null,
      nameAr: parsed.data.nameAr,
      nameEn: parsed.data.nameEn || null,
      recipientType: parsed.data.recipientType,
      backgroundAssetId: parsed.data.backgroundAssetId ?? null,
      selectedFields: parsed.data.selectedFields,
      minHours: parsed.data.minHours == null ? null : String(parsed.data.minHours),
      createdBy: access.session!.user.id,
    }).returning();
    await db.insert(activityLogs).values({ branchId: branch.id, actorUserId: access.session!.user.id, action: "certificate_template_created", entityType: "certificate_template", entityId: template.id, afterData: { nameAr: template.nameAr, recipientType: template.recipientType } });
    return Response.json({ template }, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
