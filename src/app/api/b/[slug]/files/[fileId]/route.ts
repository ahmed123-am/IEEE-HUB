import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { certificates, committeeMemberships, fileAssets, taskAssignments, taskSubmissionFiles, taskSubmissions, tasks } from "@/db/schema";
import { canViewMembershipRecords, getBranchBySlug, getBranchViewerAccess } from "@/lib/permissions";
import { storedFileResponse } from "@/lib/storage";

const branchRoles = ["branch_admin", "supervisor", "council"];

export async function GET(_request: Request, context: { params: Promise<{ slug: string; fileId: string }> }) {
  const { slug, fileId } = await context.params;
  const branch = await getBranchBySlug(slug);
  if (!branch) return Response.json({ error: "BRANCH_UNAVAILABLE" }, { status: 404 });
  const access = await getBranchViewerAccess(branch.id);
  if (!access.session?.user || (!access.platformView && !canViewMembershipRecords(access.membership))) {
    return Response.json({ error: "FORBIDDEN" }, { status: 403 });
  }
  const [asset] = await db.select().from(fileAssets).where(and(eq(fileAssets.id, fileId), eq(fileAssets.branchId, branch.id))).limit(1);
  if (!asset) return Response.json({ error: "FILE_NOT_FOUND" }, { status: 404 });
  const historyViewer = access.membership?.status === "withdrawn" && Boolean(access.membership.accessAfterExit);
  const role = historyViewer ? "member" : access.role ?? "member";
  const userId = access.session.user.id;
  let allowed = access.platformView || asset.category === "branch_logo";

  if (["certificate_template", "approval_evidence"].includes(asset.category)) allowed = access.platformView || branchRoles.includes(role);
  if (asset.category === "submission") {
    const [submission] = await db.select({ userId: taskAssignments.userId, committeeId: tasks.committeeId, seasonId: tasks.seasonId })
      .from(taskSubmissionFiles)
      .innerJoin(taskSubmissions, eq(taskSubmissions.id, taskSubmissionFiles.submissionId))
      .innerJoin(taskAssignments, eq(taskAssignments.id, taskSubmissions.assignmentId))
      .innerJoin(tasks, eq(tasks.id, taskAssignments.taskId))
      .where(eq(taskSubmissionFiles.fileId, asset.id)).limit(1);
    allowed = Boolean(access.platformView || (submission && (submission.userId === userId || branchRoles.includes(role))));
    if (submission && role === "committee_head" && submission.committeeId) {
      const [headship] = await db.select({ id: committeeMemberships.id }).from(committeeMemberships)
        .where(and(eq(committeeMemberships.branchId, branch.id), eq(committeeMemberships.seasonId, submission.seasonId), eq(committeeMemberships.committeeId, submission.committeeId), eq(committeeMemberships.userId, userId), eq(committeeMemberships.position, "head"), eq(committeeMemberships.status, "active"))).limit(1);
      allowed ||= Boolean(headship);
    }
  }
  if (asset.category === "certificate") {
    const [certificate] = await db.select({ userId: certificates.userId }).from(certificates).where(and(eq(certificates.branchId, branch.id), eq(certificates.generatedAssetId, asset.id))).limit(1);
    allowed = Boolean(access.platformView || (certificate && (certificate.userId === userId || branchRoles.includes(role))));
  }
  if (!allowed) return Response.json({ error: "FORBIDDEN" }, { status: 403 });

  try {
    return await storedFileResponse(asset.storageKey, asset.originalName, asset.contentType);
  } catch {
    return Response.json({ error: "FILE_UNAVAILABLE" }, { status: 404 });
  }
}
