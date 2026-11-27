import { and, desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { activityLogs, fileAssets, taskSubmissionFiles, tasks, taskAssignments, taskSubmissions } from "@/db/schema";
import { apiError, getBranchBySlug, requireBranchAccess } from "@/lib/permissions";

const submissionSchema = z.object({
  textAnswer: z.string().trim().max(50000).optional(),
  links: z.array(z.string().url()).max(20).default([]),
  fileIds: z.array(z.string().uuid()).max(25).default([]),
}).refine((value) => Boolean(value.textAnswer) || value.links.length > 0 || value.fileIds.length > 0, "Add text, a link, or a file.");

export async function POST(request: Request, context: { params: Promise<{ slug: string; taskId: string }> }) {
  try {
    const { slug, taskId } = await context.params;
    const branch = await getBranchBySlug(slug);
    if (!branch) return Response.json({ error: "BRANCH_UNAVAILABLE" }, { status: 404 });
    const access = await requireBranchAccess(branch.id, true);
    const parsed = submissionSchema.safeParse(await request.json());
    if (!parsed.success) return Response.json({ error: "INVALID_INPUT", details: parsed.error.flatten() }, { status: 400 });
    const [task] = await db.select().from(tasks)
      .where(and(eq(tasks.id, taskId), eq(tasks.branchId, branch.id))).limit(1);
    if (!task || task.status !== "published") return Response.json({ error: "TASK_NOT_OPEN" }, { status: 409 });
    if ((parsed.data.textAnswer && !task.allowedSubmissionTypes.includes("text")) || (parsed.data.links.length && !task.allowedSubmissionTypes.includes("link")) || (parsed.data.fileIds.length && !task.allowedSubmissionTypes.includes("file"))) {
      return Response.json({ error: "SUBMISSION_TYPE_NOT_ALLOWED" }, { status: 400 });
    }
    if (task.dueAt && task.dueAt < new Date() && !task.allowLateSubmission) {
      return Response.json({ error: "TASK_DEADLINE_PASSED" }, { status: 409 });
    }
    const [assignment] = await db.select().from(taskAssignments)
      .where(and(eq(taskAssignments.taskId, task.id), eq(taskAssignments.branchId, branch.id), eq(taskAssignments.userId, access.session!.user.id))).limit(1);
    if (!assignment) return Response.json({ error: "TASK_NOT_ASSIGNED" }, { status: 403 });
    if (assignment.status === "accepted") return Response.json({ error: "TASK_ALREADY_ACCEPTED" }, { status: 409 });
    if (parsed.data.fileIds.length) {
      const files = await db.select({ id: fileAssets.id }).from(fileAssets)
        .where(and(eq(fileAssets.branchId, branch.id), eq(fileAssets.category, "submission"), eq(fileAssets.uploadedBy, access.session!.user.id), inArray(fileAssets.id, parsed.data.fileIds)));
      if (files.length !== new Set(parsed.data.fileIds).size) return Response.json({ error: "INVALID_SUBMISSION_FILES" }, { status: 400 });
    }

    const [latest] = await db.select({ versionNumber: taskSubmissions.versionNumber }).from(taskSubmissions)
      .where(eq(taskSubmissions.assignmentId, assignment.id)).orderBy(desc(taskSubmissions.versionNumber)).limit(1);
    const isLate = Boolean(task.dueAt && task.dueAt < new Date());
    const result = await db.transaction(async (tx) => {
      const [submission] = await tx.insert(taskSubmissions).values({
        assignmentId: assignment.id,
        versionNumber: (latest?.versionNumber ?? 0) + 1,
        textAnswer: parsed.data.textAnswer || null,
        links: parsed.data.links,
      }).returning();
      if (parsed.data.fileIds.length) {
        await tx.insert(taskSubmissionFiles).values(parsed.data.fileIds.map((fileId) => ({ submissionId: submission.id, fileId })));
      }
      await tx.update(taskAssignments).set({ status: isLate ? "late_submitted" : "submitted" }).where(eq(taskAssignments.id, assignment.id));
      await tx.insert(activityLogs).values({
        branchId: branch.id,
        actorUserId: access.session!.user.id,
        action: "task_submitted",
        entityType: "task_submission",
        entityId: submission.id,
        afterData: { taskId, versionNumber: submission.versionNumber, isLate },
      });
      return submission;
    });
    return Response.json({ submission: result }, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
