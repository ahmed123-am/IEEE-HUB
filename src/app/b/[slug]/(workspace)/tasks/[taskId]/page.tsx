import { and, desc, eq, inArray } from "drizzle-orm";
import { notFound } from "next/navigation";
import { TaskDetail } from "@/components/task-detail";
import { db } from "@/db";
import { branchMemberships, committeeMemberships, fileAssets, taskAssignments, taskReviews, taskSubmissionFiles, taskSubmissions, tasks } from "@/db/schema";
import { getBranchViewerAccess, getBranchBySlug } from "@/lib/permissions";

export default async function TaskDetailPage({ params }: PageProps<"/b/[slug]/tasks/[taskId]">) {
  const { slug, taskId } = await params;
  const branch = await getBranchBySlug(slug);
  if (!branch) notFound();
  const access = await getBranchViewerAccess(branch.id);
  const canViewHistory = access.membership?.status === "withdrawn" && access.membership.accessAfterExit;
  if (!access.session?.user || (!access.platformView && (!access.membership || (access.membership.status !== "active" && !canViewHistory)))) notFound();
  const role = canViewHistory ? "member" : access.role ?? "member";
  const userId = access.session.user.id;
  const [task] = await db.select().from(tasks).where(and(eq(tasks.id, taskId), eq(tasks.branchId, branch.id))).limit(1);
  if (!task) notFound();

  let canReview = access.platformView || ["branch_admin", "supervisor", "council"].includes(role);
  if (role === "committee_head") {
    const [leadership] = await db.select({ committeeId: committeeMemberships.committeeId }).from(committeeMemberships)
      .where(and(eq(committeeMemberships.branchId, branch.id), eq(committeeMemberships.seasonId, task.seasonId), eq(committeeMemberships.userId, userId), eq(committeeMemberships.position, "head"), eq(committeeMemberships.status, "active"))).limit(1);
    if (!leadership || task.committeeId !== leadership.committeeId) notFound();
    canReview = true;
  }

  const assignmentConditions = [eq(taskAssignments.taskId, task.id), eq(taskAssignments.branchId, branch.id)];
  if (!access.platformView && (role === "member" || canViewHistory)) assignmentConditions.push(eq(taskAssignments.userId, userId));
  const assignments = await db.select({ id: taskAssignments.id, userId: taskAssignments.userId, status: taskAssignments.status, memberName: branchMemberships.officialName })
    .from(taskAssignments)
    .innerJoin(branchMemberships, and(eq(branchMemberships.userId, taskAssignments.userId), eq(branchMemberships.branchId, branch.id)))
    .where(and(...assignmentConditions));
  if (!access.platformView && role === "member" && !assignments.length) notFound();
  const assignmentIds = assignments.map((assignment) => assignment.id);
  const submissions = assignmentIds.length ? await db.select().from(taskSubmissions).where(inArray(taskSubmissions.assignmentId, assignmentIds)).orderBy(desc(taskSubmissions.versionNumber)) : [];
  const submissionIds = submissions.map((submission) => submission.id);
  const reviews = submissionIds.length ? await db.select().from(taskReviews).where(inArray(taskReviews.submissionId, submissionIds)).orderBy(desc(taskReviews.createdAt)) : [];
  const files = submissionIds.length ? await db.select({ submissionId: taskSubmissionFiles.submissionId, id: fileAssets.id, originalName: fileAssets.originalName }).from(taskSubmissionFiles)
    .innerJoin(fileAssets, eq(fileAssets.id, taskSubmissionFiles.fileId)).where(inArray(taskSubmissionFiles.submissionId, submissionIds)) : [];
  const records = assignments.map((assignment) => ({
    ...assignment,
    submissions: submissions.filter((submission) => submission.assignmentId === assignment.id).map((submission) => ({
      id: submission.id,
      versionNumber: submission.versionNumber,
      textAnswer: submission.textAnswer,
      links: submission.links,
      files: files.filter((file) => file.submissionId === submission.id).map((file) => ({ id: file.id, name: file.originalName, url: `/api/b/${slug}/files/${file.id}` })),
      submittedAt: submission.submittedAt.toISOString(),
      reviews: reviews.filter((review) => review.submissionId === submission.id).map((review) => ({ decision: review.decision, comment: review.comment, createdAt: review.createdAt.toISOString() })),
    })),
  }));

  return <TaskDetail slug={slug} task={{ id: task.id, title: task.titleAr, titleEn: task.titleEn, description: task.descriptionAr, hours: task.hours, dueAt: task.dueAt?.toISOString() ?? null, status: task.status, allowLateSubmission: task.allowLateSubmission }} assignments={records} currentUserId={userId} canReview={canReview} readOnly={access.platformView || branch.status === "suspended" || access.subscriptionExpired || canViewHistory} />;
}
