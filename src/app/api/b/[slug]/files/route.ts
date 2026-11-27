import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { activityLogs, branches, fileAssets } from "@/db/schema";
import { apiError, getBranchBySlug, requireBranchAccess } from "@/lib/permissions";
import { createStorageKey, removeStoredFile, storeFile } from "@/lib/storage";

const categories = ["submission", "certificate_template", "branch_logo", "approval_evidence"] as const;
const categorySchema = z.enum(categories);

function isAllowedType(category: (typeof categories)[number], type: string) {
  const normalized = type.toLowerCase();
  if (category === "branch_logo") return ["image/png", "image/jpeg", "image/webp"].includes(normalized);
  if (category === "certificate_template") return ["application/pdf", "image/png", "image/jpeg", "image/webp", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"].includes(normalized);
  if (category === "approval_evidence") return ["application/pdf", "image/png", "image/jpeg", "image/webp"].includes(normalized);
  return [
    "application/pdf", "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "text/plain", "image/png", "image/jpeg", "image/webp",
  ].includes(normalized);
}

export async function POST(request: Request, context: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await context.params;
    const branch = await getBranchBySlug(slug);
    if (!branch) return Response.json({ error: "BRANCH_UNAVAILABLE" }, { status: 404 });
    const access = await requireBranchAccess(branch.id, true);
    const form = await request.formData();
    const file = form.get("file");
    const category = categorySchema.safeParse(form.get("category"));
    if (!(file instanceof File) || !category.success) return Response.json({ error: "INVALID_UPLOAD" }, { status: 400 });
    if (file.size <= 0) return Response.json({ error: "EMPTY_FILE" }, { status: 400 });
    const maxBytes = Number(process.env.MAX_UPLOAD_BYTES ?? 0);
    if (maxBytes > 0 && file.size > maxBytes) return Response.json({ error: "FILE_TOO_LARGE" }, { status: 413 });
    if (!isAllowedType(category.data, file.type)) return Response.json({ error: "FILE_TYPE_NOT_ALLOWED" }, { status: 415 });
    if (["certificate_template", "branch_logo", "approval_evidence"].includes(category.data) && !["branch_admin", "supervisor", "council"].includes(access.role)) {
      return Response.json({ error: "FORBIDDEN" }, { status: 403 });
    }

    const originalName = file.name.replace(/[\\/\r\n\0]/g, "_").slice(0, 255) || "upload";
    const contentType = file.type || "application/octet-stream";
    const key = createStorageKey(branch.id, category.data, originalName);
    await storeFile(key, new Uint8Array(await file.arrayBuffer()), contentType);
    try {
      const [asset] = await db.insert(fileAssets).values({
        branchId: branch.id,
        uploadedBy: access.session!.user.id,
        storageKey: key,
        originalName,
        contentType,
        sizeBytes: String(file.size),
        category: category.data,
      }).returning();
      if (category.data === "branch_logo") await db.update(branches).set({ logoAssetId: asset.id, updatedAt: new Date() }).where(eq(branches.id, branch.id));
      await db.insert(activityLogs).values({
        branchId: branch.id,
        actorUserId: access.session!.user.id,
        action: "file_uploaded",
        entityType: "file_asset",
        entityId: asset.id,
        afterData: { originalName, category: category.data, sizeBytes: file.size },
      });
      return Response.json({ file: { id: asset.id, originalName: asset.originalName, contentType: asset.contentType, sizeBytes: asset.sizeBytes, category: asset.category } }, { status: 201 });
    } catch (error) {
      await removeStoredFile(key);
      throw error;
    }
  } catch (error) {
    return apiError(error);
  }
}
