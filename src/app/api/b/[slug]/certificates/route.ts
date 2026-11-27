import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { certificateTemplates, certificates } from "@/db/schema";
import { apiError, canViewMembershipRecords, getBranchBySlug, getBranchViewerAccess } from "@/lib/permissions";

export async function GET(_request: Request, context: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await context.params;
    const branch = await getBranchBySlug(slug);
    if (!branch) return Response.json({ error: "BRANCH_UNAVAILABLE" }, { status: 404 });
    const access = await getBranchViewerAccess(branch.id);
    if (!access.session?.user || (!canViewMembershipRecords(access.membership) && !access.platformView)) return Response.json({ error: "FORBIDDEN" }, { status: 403 });
    const conditions = [eq(certificates.branchId, branch.id)];
    const historyViewer = access.membership?.status === "withdrawn" && Boolean(access.membership.accessAfterExit);
    if (!access.platformView && (historyViewer || !["branch_admin", "supervisor", "council"].includes(access.role ?? ""))) conditions.push(eq(certificates.userId, access.session.user.id));
    const rows = await db.select({
      id: certificates.id,
      seasonId: certificates.seasonId,
      templateId: certificates.templateId,
      userId: certificates.userId,
      guestRegistrationId: certificates.guestRegistrationId,
      recipientName: certificates.recipientName,
      status: certificates.status,
      approvedBy: certificates.approvedBy,
      approvedAt: certificates.approvedAt,
      generatedAssetId: certificates.generatedAssetId,
      dataSnapshot: certificates.dataSnapshot,
      createdAt: certificates.createdAt,
      issuedAt: certificates.issuedAt,
      templateName: certificateTemplates.nameAr,
      recipientType: certificateTemplates.recipientType,
    }).from(certificates)
      .innerJoin(certificateTemplates, eq(certificateTemplates.id, certificates.templateId))
      .where(and(...conditions)).orderBy(desc(certificates.createdAt)).limit(300);
    return Response.json({ certificates: rows });
  } catch (error) {
    return apiError(error);
  }
}
