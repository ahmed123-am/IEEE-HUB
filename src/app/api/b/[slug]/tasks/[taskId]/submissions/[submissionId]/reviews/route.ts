import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { activityLogs, committeeMemberships, hourLedger, taskAssignments, taskReviews, taskSubmissions, tasks } from "@/db/schema";
import { apiError, getBranchBySlug, requireBranchAccess } from "@/lib/permissions";

const reviewSchema = z.object({
  decision: z.enum(["accepted", "revision_requested", "rejected"]),
  comment: z.string().trim().max(5000).optional(),
}).superRefine((value, context) => {
  if (value.decision === "revision_requested" && !value.comment) {
    context.addIssue({ code: "custom", path: ["comment"], message: "A comment is required when requesting changes." });
  }
  if (value.decision === "rejected" && !value.comment) {
    context.addIssue({ code: "custom", path: ["comment"], message: "A comment is required when rejecting a submission." });
  }
});

export async function POST(request: Request, context: { params: Promise<{ slug: string; taskId: string; submissionId: string }> }) {
  try {
    const { slug, taskId, submissionId } = await context.params;
    const branch = await getBranchBySlug(slug);
    if (!branch) return Response.json({ error: "BRANCH_UNAVAILABLE" }, { status: 404 });
    const access = await requireBranchAccess(branch.id, true);
    const parsed = reviewSchema.safeParse(await request.json());
    if (!parsed.success) return Response.json({ error: "INVALID_INPUT", details: parsed.error.flatten() }, { status: 400 });
    const actorId = access.session!.user.id;

    const [row] = await db.select({
      submissionId: taskSubmissions.id,
      assignmentId: taskAssignments.id,
      userId: taskAssignments.userId,
      assignmentStatus: taskAssignments.status,
      committeeId: tasks.committeeId,
      taskId: tasks.id,
      hours: tasks.hours,
    }).from(taskSubmissions)
      .innerJoin(taskAssignments, eq(taskAssignments.id, taskSubmissions.assignmentId))
      .innerJoin(tasks, eq(tasks.id, taskAssignments.taskId))
      .where(and(eq(taskSubmissions.id, submissionId), eq(tasks.id, taskId), eq(tasks.branchId, branch.id))).limit(1);
    if (!row) return Response.json({ error: "SUBMISSION_NOT_FOUND" }, { status: 404 });
    if (row.userId === actorId) return Response.json({ error: "CANNOT_REVIEW_OWN_SUBMISSION" }, { status: 403 });

    if (access.role === "committee_head") {
      if (!row.committeeId) return Response.json({ error: "FORBIDDEN" }, { status: 403 });
      const [leadership] = await db.select({ id: committeeMemberships.id }).from(committeeMemberships)
        .where(and(eq(committeeMemberships.branchId, branch.id), eq(committeeMemberships.committeeId, row.committeeId), eq(committeeMemberships.userId, actorId), eq(committeeMemberships.position, "head"), eq(committeeMemberships.status, "active"))).limit(1);
      if (!leadership) return Response.json({ error: "FORBIDDEN" }, { status: 403 });
    } else if (!["branch_admin", "supervisor", "council"].includes(access.role)) {
      return Response.json({ error: "FORBIDDEN" }, { status: 403 });
    }

    const result = await db.transaction(async (tx) => {
      const [current] = await tx.select().from(taskAssignments).where(eq(taskAssignments.id, row.assignmentId)).for("update").limit(1);
      if (!current || current.status === "accepted") return null;
      const [review] = await tx.insert(taskReviews).values({
        branchId: branch.id,
        submissionId,
        reviewerId: actorId,
        decision: parsed.data.decision,
        comment: parsed.data.comment ?? null,
      }).returning();

      if (parsed.data.decision === "accepted") {
        await tx.update(taskAssignments).set({ status: "accepted", acceptedAt: new Date() }).where(eq(taskAssignments.id, current.id));
        if (Number(row.hours) > 0) {
          const [task] = await tx.select({ seasonId: tasks.seasonId }).from(tasks).where(eq(tasks.id, taskId)).limit(1);
          await tx.insert(hourLedger).values({
            branchId: branch.id,
            seasonId: task.seasonId,
            userId: row.userId,
            kind: "task_credit",
            delta: row.hours,
            sourceType: "task_assignment",
            sourceId: row.assignmentId,
            createdBy: actorId,
            approvedBy: actorId,
          });
        }
      } else {
        await tx.update(taskAssignments).set({ status: "revision_requested" }).where(eq(taskAssignments.id, current.id));
      }

      await tx.insert(activityLogs).values({
        branchId: branch.id,
        actorUserId: actorId,
        action: `task_submission_${parsed.data.decision}`,
        entityType: "task_submission",
        entityId: submissionId,
        afterData: { assignmentId: row.assignmentId, comment: parsed.data.comment ?? null },
      });
      return review;
    });

    if (!result) return Response.json({ error: "TASK_ALREADY_ACCEPTED" }, { status: 409 });
    return Response.json({ review: result });
  } catch (error) {
    return apiError(error);
  }
}
