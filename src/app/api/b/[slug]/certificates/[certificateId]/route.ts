import Docxtemplater from "docxtemplater";
import PizZip from "pizzip";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { activityLogs, certificateTemplates, certificates, fileAssets } from "@/db/schema";
import { apiError, getBranchBySlug, requireBranchAdministrator } from "@/lib/permissions";
import { createStorageKey, getStoredFileBytes, removeStoredFile, storeFile } from "@/lib/storage";

const decisionSchema = z.object({ decision: z.enum(["approve", "revoke"]) });
const docxMime = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

export async function PATCH(request: Request, context: { params: Promise<{ slug: string; certificateId: string }> }) {
  let pendingStorageKey: string | null = null;
  try {
    const { slug, certificateId } = await context.params;
    const branch = await getBranchBySlug(slug);
    if (!branch) return Response.json({ error: "BRANCH_UNAVAILABLE" }, { status: 404 });
    const access = await requireBranchAdministrator(branch.id);
    const parsed = decisionSchema.safeParse(await request.json());
    if (!parsed.success) return Response.json({ error: "INVALID_INPUT", details: parsed.error.flatten() }, { status: 400 });
    const [certificate] = await db.select().from(certificates).where(and(eq(certificates.id, certificateId), eq(certificates.branchId, branch.id))).limit(1);
    if (!certificate) return Response.json({ error: "CERTIFICATE_NOT_FOUND" }, { status: 404 });
    if (certificate.status !== "pending_approval") return Response.json({ error: "CERTIFICATE_ALREADY_REVIEWED" }, { status: 409 });

    let generatedFile: { name: string; bytes: Uint8Array; storageKey: string } | null = null;
    if (parsed.data.decision === "approve") {
      const [template] = await db.select().from(certificateTemplates).where(and(eq(certificateTemplates.id, certificate.templateId), eq(certificateTemplates.branchId, branch.id))).limit(1);
      if (template?.backgroundAssetId) {
        const [background] = await db.select().from(fileAssets).where(and(eq(fileAssets.id, template.backgroundAssetId), eq(fileAssets.branchId, branch.id))).limit(1);
        if (background?.contentType === docxMime) {
          const zip = new PizZip(await getStoredFileBytes(background.storageKey));
          const document = new Docxtemplater(zip, { paragraphLoop: true, linebreaks: true });
          document.render(certificate.dataSnapshot as Record<string, string>);
          const bytes = document.getZip().generate({ type: "nodebuffer", compression: "DEFLATE" });
          const name = `certificate-${certificate.id}.docx`;
          pendingStorageKey = createStorageKey(branch.id, "certificate", name);
          await storeFile(pendingStorageKey, bytes, docxMime);
          generatedFile = { name, bytes, storageKey: pendingStorageKey };
        }
      }
    }

    const updated = await db.transaction(async (tx) => {
      let generatedAssetId: string | null = null;
      if (generatedFile) {
        const [asset] = await tx.insert(fileAssets).values({
          branchId: branch.id, uploadedBy: access.session!.user.id, storageKey: generatedFile.storageKey, originalName: generatedFile.name,
          contentType: docxMime, sizeBytes: String(generatedFile.bytes.byteLength), category: "certificate",
        }).returning({ id: fileAssets.id });
        generatedAssetId = asset.id;
      }
      const [reviewed] = await tx.update(certificates).set({
        status: parsed.data.decision === "approve" ? "issued" : "revoked",
        approvedBy: access.session!.user.id,
        approvedAt: new Date(),
        issuedAt: parsed.data.decision === "approve" ? new Date() : null,
        generatedAssetId,
      }).where(and(eq(certificates.id, certificate.id), eq(certificates.status, "pending_approval"))).returning();
      if (!reviewed) throw new Error("CERTIFICATE_ALREADY_REVIEWED");
      await tx.insert(activityLogs).values({ branchId: branch.id, actorUserId: access.session!.user.id, action: parsed.data.decision === "approve" ? "certificate_issued" : "certificate_revoked", entityType: "certificate", entityId: certificate.id, afterData: { recipientName: certificate.recipientName, generatedAssetId } });
      return reviewed;
    });
    return Response.json({ certificate: updated });
  } catch (error) {
    if (pendingStorageKey) await removeStoredFile(pendingStorageKey);
    if (error instanceof Error && error.message === "CERTIFICATE_ALREADY_REVIEWED") return Response.json({ error: "CERTIFICATE_ALREADY_REVIEWED" }, { status: 409 });
    return apiError(error);
  }
}
