import { and, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { CertificatePrintView, type CertificateField } from "@/components/certificate-print-view";
import { db } from "@/db";
import { certificateTemplates, certificates, fileAssets } from "@/db/schema";
import { getStoredFileBytes } from "@/lib/storage";

export const instant = false;

export default async function GuestCertificatePage({ params }: PageProps<"/certificate/[certificateId]">) {
  const { certificateId } = await params;
  const [record] = await db.select({
    id: certificates.id, branchId: certificates.branchId, guestRegistrationId: certificates.guestRegistrationId,
    status: certificates.status, dataSnapshot: certificates.dataSnapshot, generatedAssetId: certificates.generatedAssetId,
    selectedFields: certificateTemplates.selectedFields, backgroundAssetId: certificateTemplates.backgroundAssetId,
  }).from(certificates).innerJoin(certificateTemplates, eq(certificateTemplates.id, certificates.templateId))
    .where(eq(certificates.id, certificateId)).limit(1);
  if (!record || !record.guestRegistrationId || record.status !== "issued") notFound();
  let backgroundDataUrl: string | undefined;
  if (record.backgroundAssetId) {
    const [asset] = await db.select({ storageKey: fileAssets.storageKey, contentType: fileAssets.contentType }).from(fileAssets)
      .where(and(eq(fileAssets.id, record.backgroundAssetId), eq(fileAssets.branchId, record.branchId))).limit(1);
    if (asset && ["image/png", "image/jpeg", "image/webp"].includes(asset.contentType)) {
      const bytes = await getStoredFileBytes(asset.storageKey);
      backgroundDataUrl = `data:${asset.contentType};base64,${Buffer.from(bytes).toString("base64")}`;
    }
  }
  return <CertificatePrintView fields={record.selectedFields as CertificateField[]} snapshot={record.dataSnapshot} backgroundDataUrl={backgroundDataUrl} wordDownloadUrl={record.generatedAssetId ? `/api/certificate/${certificateId}/download` : undefined} />;
}
