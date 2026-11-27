import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { activityLogs, branchMemberships, committeeMemberships, seasonCommittees, seasons, taskAssignments, tasks } from "@/db/schema";
import { writeAuditLog } from "@/lib/audit";
import { apiError, getBranchBySlug, requireBranchAccess } from "@/lib/permissions";

const createTaskSchema = z.object({
  seasonId: z.string().uuid(),
  committeeId: z.string().uuid().optional(),
  titleAr: z.string().trim().min(2).max(200),
  titleEn: z.string().trim().max(200).optional(),
  descriptionAr: z.string().trim().max(10000).optional(),
  descriptionEn: z.string().trim().max(10000).optional(),
  hours: z.number().min(0).max(1000),
  dueAt: z.string().datetime().optional(),
  allowLateSubmission: z.boolean().default(false),
  allowedSubmissionTypes: z.array(z.enum(["text", "link", "file"])).min(1),
  assignToAll: z.boolean().default(false),
  userIds: z.array(z.string().min(1)).default([]),
  status: z.enum(["draft", "published"]).default("draft"),
});

export async function POST(request: Request, context: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await context.params;
    const branch = await getBranchBySlug(slug);
    if (!branch) return Response.json({ error: "BRANCH_UNAVAILABLE" }, { status: 404 });
    const access = await requireBranchAccess(branch.id, true);
    const actorId = access.session!.user.id;
    const parsed = createTaskSchema.safeParse(await request.json());
    if (!parsed.success) return Response.json({ error: "INVALID_INPUT", details: parsed.error.flatten() }, { status: 400 });
    const input = parsed.data;

    let committeeId = input.committeeId ?? null;
    if (access.role === "committee_head") {
      const [leadership] = await db.select({ committeeId: committeeMemberships.committeeId })
        .from(committeeMemberships)
        .where(and(
          eq(committeeMemberships.branchId, branch.id),
          eq(committeeMemberships.seasonId, input.seasonId),
          eq(committeeMemberships.userId, actorId),
          eq(committeeMemberships.position, "head"),
          eq(committeeMemberships.status, "active"),
        )).limit(1);
      if (!leadership || (committeeId && committeeId !== leadership.committeeId)) {
        return Response.json({ error: "FORBIDDEN_COMMITTEE" }, { status: 403 });
      }
      committeeId = leadership.committeeId;
    } else if (!["branch_admin", "supervisor", "council"].includes(access.role)) {
      return Response.json({ error: "FORBIDDEN" }, { status: 403 });
    }

    const [season] = await db.select().from(seasons)
      .where(and(eq(seasons.id, input.seasonId), eq(seasons.branchId, branch.id))).limit(1);
    if (!season || season.status !== "active" || season.isLocked) {
      return Response.json({ error: "SEASON_NOT_EDITABLE" }, { status: 409 });
    }

    if (committeeId) {
      const [committee] = await db.select({ id: seasonCommittees.id }).from(seasonCommittees)
        .where(and(eq(seasonCommittees.id, committeeId), eq(seasonCommittees.branchId, branch.id), eq(seasonCommittees.seasonId, season.id))).limit(1);
      if (!committee) return Response.json({ error: "INVALID_COMMITTEE" }, { status: 400 });
    }

    let selectedIds = input.assignToAll
      ? (await db.select({ userId: branchMemberships.userId }).from(branchMemberships)
          .where(and(eq(branchMemberships.branchId, branch.id), eq(branchMemberships.status, "active")))).map((row) => row.userId)
      : [...new Set(input.userIds)];
    if (access.role === "committee_head") {
      const committeeUsers = await db.select({ userId: committeeMemberships.userId }).from(committeeMemberships)
        .where(and(eq(committeeMemberships.branchId, branch.id), eq(committeeMemberships.seasonId, season.id), eq(committeeMemberships.committeeId, committeeId!), eq(committeeMemberships.status, "active")));
      const allowedIds = committeeUsers.map((row) => row.userId).filter((id) => id !== actorId);
      if (input.assignToAll) selectedIds = allowedIds;
      else if (selectedIds.some((id) => !allowedIds.includes(id))) return Response.json({ error: "INVALID_ASSIGNEES" }, { status: 400 });
      else if (!selectedIds.length) selectedIds = allowedIds;
    }
    if (selectedIds.length) {
      const allowed = await db.select({ userId: branchMemberships.userId }).from(branchMemberships)
        .where(and(eq(branchMemberships.branchId, branch.id), eq(branchMemberships.status, "active"), inArray(branchMemberships.userId, selectedIds)));
      if (allowed.length !== selectedIds.length) return Response.json({ error: "INVALID_ASSIGNEES" }, { status: 400 });
    }

    const result = await db.transaction(async (tx) => {
      const [task] = await tx.insert(tasks).values({
        branchId: branch.id,
        seasonId: season.id,
        committeeId,
        titleAr: input.titleAr,
        titleEn: input.titleEn || null,
        descriptionAr: input.descriptionAr || null,
        descriptionEn: input.descriptionEn || null,
        hours: input.hours.toFixed(2),
        dueAt: input.dueAt ? new Date(input.dueAt) : null,
        allowLateSubmission: input.allowLateSubmission,
        allowedSubmissionTypes: input.allowedSubmissionTypes,
        status: input.status,
        createdBy: actorId,
      }).returning();

      if (selectedIds.length) {
        await tx.insert(taskAssignments).values(selectedIds.map((userId) => ({ branchId: branch.id, taskId: task.id, userId, assignedBy: actorId })));
      }
      await tx.insert(activityLogs).values({
        branchId: branch.id,
        actorUserId: actorId,
        action: "task_created",
        entityType: "task",
        entityId: task.id,
        afterData: { titleAr: task.titleAr, hours: task.hours, assignmentCount: selectedIds.length },
      });
      return task;
    });

    return Response.json({ task: result, assignedCount: selectedIds.length }, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
