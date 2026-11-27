import { and, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { CertificatePrintView, type CertificateField } from "@/components/certificate-print-view";
import { db } from "@/db";
import { certificateTemplates, certificates, fileAssets } from "@/db/schema";
import { canViewMembershipRecords, getBranchBySlug, getBranchViewerAccess } from "@/lib/permissions";
import { getStoredFileBytes } from "@/lib/storage";

export default async function BranchCertificatePrintPage({ params }: PageProps<"/b/[slug]/certificates/[certificateId]/print">) {
  const { slug, certificateId } = await params;
  const branch = await getBranchBySlug(slug);
  if (!branch) notFound();
  const access = await getBranchViewerAccess(branch.id);
  if (!access.session?.user || (!access.platformView && !canViewMembershipRecords(access.membership))) notFound();
  const [record] = await db.select({
    id: certificates.id, userId: certificates.userId, guestRegistrationId: certificates.guestRegistrationId,
    status: certificates.status, dataSnapshot: certificates.dataSnapshot, generatedAssetId: certificates.generatedAssetId,
    selectedFields: certificateTemplates.selectedFields, backgroundAssetId: certificateTemplates.backgroundAssetId,
  }).from(certificates).innerJoin(certificateTemplates, eq(certificateTemplates.id, certificates.templateId))
    .where(and(eq(certificates.id, certificateId), eq(certificates.branchId, branch.id))).limit(1);
  if (!record || record.status !== "issued") notFound();
  const historyViewer = access.membership?.status === "withdrawn" && Boolean(access.membership.accessAfterExit);
  const branchWide = access.platformView || (!historyViewer && ["branch_admin", "supervisor", "council"].includes(access.role ?? ""));
  if (!branchWide && record.userId !== access.session.user.id) notFound();
  let backgroundDataUrl: string | undefined;
  if (record.backgroundAssetId) {
    const [asset] = await db.select({ storageKey: fileAssets.storageKey, contentType: fileAssets.contentType }).from(fileAssets)
      .where(and(eq(fileAssets.id, record.backgroundAssetId), eq(fileAssets.branchId, branch.id))).limit(1);
    if (asset && ["image/png", "image/jpeg", "image/webp"].includes(asset.contentType)) {
      const bytes = await getStoredFileBytes(asset.storageKey);
      backgroundDataUrl = `data:${asset.contentType};base64,${Buffer.from(bytes).toString("base64")}`;
    }
  }
  return <CertificatePrintView fields={record.selectedFields as CertificateField[]} snapshot={record.dataSnapshot} backgroundDataUrl={backgroundDataUrl} wordDownloadUrl={record.generatedAssetId ? `/api/b/${slug}/files/${record.generatedAssetId}` : undefined} />;
}
