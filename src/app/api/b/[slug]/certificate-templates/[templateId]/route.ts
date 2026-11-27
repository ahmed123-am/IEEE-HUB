import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { activityLogs, certificateTemplates } from "@/db/schema";
import { apiError, getBranchBySlug, requireBranchAdministrator } from "@/lib/permissions";

const updateSchema = z.object({ isActive: z.boolean() });

export async function PATCH(request: Request, context: { params: Promise<{ slug: string; templateId: string }> }) {
  try {
    const { slug, templateId } = await context.params;
    const branch = await getBranchBySlug(slug);
    if (!branch) return Response.json({ error: "BRANCH_UNAVAILABLE" }, { status: 404 });
    const access = await requireBranchAdministrator(branch.id);
    const parsed = updateSchema.safeParse(await request.json());
    if (!parsed.success) return Response.json({ error: "INVALID_INPUT", details: parsed.error.flatten() }, { status: 400 });
    const [template] = await db.update(certificateTemplates).set({ isActive: parsed.data.isActive, updatedAt: new Date() })
      .where(and(eq(certificateTemplates.id, templateId), eq(certificateTemplates.branchId, branch.id))).returning();
    if (!template) return Response.json({ error: "TEMPLATE_NOT_FOUND" }, { status: 404 });
    await db.insert(activityLogs).values({ branchId: branch.id, actorUserId: access.session!.user.id, action: "certificate_template_updated", entityType: "certificate_template", entityId: template.id, afterData: { isActive: template.isActive } });
    return Response.json({ template });
  } catch (error) {
    return apiError(error);
  }
}
