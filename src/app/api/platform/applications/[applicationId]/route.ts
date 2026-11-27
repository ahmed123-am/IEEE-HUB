import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  activityLogs,
  branchApplications,
  branchMemberships,
  branches,
  branchSubscriptions,
  seasons,
} from "@/db/schema";
import { isPlatformAdmin } from "@/lib/permissions";
import { getSession } from "@/lib/session";

const decisionSchema = z.object({
  decision: z.enum(["approve", "reject"]),
  note: z.string().trim().max(1000).optional(),
  durationMonths: z.number().int().positive().max(60).optional(),
});

function slugify(value: string) {
  const latin = value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return latin || `ieee-branch-${crypto.randomUUID().slice(0, 8)}`;
}

function addMonths(from: Date, months: number) {
  const result = new Date(from);
  const day = result.getDate();
  result.setDate(1);
  result.setMonth(result.getMonth() + months);
  const lastDay = new Date(result.getFullYear(), result.getMonth() + 1, 0).getDate();
  result.setDate(Math.min(day, lastDay));
  return result;
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ applicationId: string }> },
) {
  const session = await getSession();
  if (!session?.user) return Response.json({ error: "UNAUTHENTICATED" }, { status: 401 });
  if (!(await isPlatformAdmin(session.user.id, session.user.email))) {
    return Response.json({ error: "FORBIDDEN" }, { status: 403 });
  }

  const { applicationId } = await context.params;
  const body = decisionSchema.safeParse(await request.json());
  if (!body.success) {
    return Response.json({ error: "INVALID_INPUT", details: body.error.flatten() }, { status: 400 });
  }

  const result = await db.transaction(async (tx) => {
    const [application] = await tx
      .select()
      .from(branchApplications)
      .where(and(eq(branchApplications.id, applicationId), eq(branchApplications.status, "pending")))
      .limit(1);

    if (!application) return null;

    if (body.data.decision === "reject") {
      const [rejected] = await tx
        .update(branchApplications)
        .set({
          status: "rejected",
          reviewedBy: session.user.id,
          reviewedAt: new Date(),
          reviewNote: body.data.note ?? null,
        })
        .where(eq(branchApplications.id, application.id))
        .returning();

      await tx.insert(activityLogs).values({
        actorUserId: session.user.id,
        action: "branch_application_rejected",
        entityType: "branch_application",
        entityId: application.id,
        beforeData: { status: "pending" },
        afterData: { status: "rejected", note: body.data.note ?? null },
      });

      return { application: rejected, branch: null };
    }

    const now = new Date();
    const durationMonths = body.data.durationMonths ?? 12;
    const baseSlug = slugify(application.universityName);
    const slug = `${baseSlug}-${crypto.randomUUID().slice(0, 5)}`;
    const branchName = `${application.universityName} IEEE Student Branch`;

    const [branch] = await tx
      .insert(branches)
      .values({
        universityName: application.universityName,
        branchName,
        slug,
        status: "active",
        createdBy: application.representativeUserId,
        approvedBy: session.user.id,
        approvedAt: now,
      })
      .returning();

    await tx.insert(branchMemberships).values({
      branchId: branch.id,
      userId: application.representativeUserId,
      role: "branch_admin",
      status: "active",
      officialName: application.representativeName,
      joinedAt: now,
    });

    await tx.insert(branchSubscriptions).values({
      branchId: branch.id,
      durationMonths,
      startsAt: now,
      endsAt: addMonths(now, durationMonths),
      status: "active",
      createdBy: session.user.id,
    });

    await tx.insert(seasons).values({
      branchId: branch.id,
      name: `${now.getFullYear()} / ${now.getFullYear() + 1}`,
      startsOn: now,
      endsOn: addMonths(now, 12),
      status: "active",
      createdBy: application.representativeUserId,
    });

    const [approved] = await tx
      .update(branchApplications)
      .set({
        status: "approved",
        branchId: branch.id,
        reviewedBy: session.user.id,
        reviewedAt: now,
        reviewNote: body.data.note ?? null,
      })
      .where(eq(branchApplications.id, application.id))
      .returning();

    await tx.insert(activityLogs).values({
      actorUserId: session.user.id,
      branchId: branch.id,
      action: "branch_application_approved",
      entityType: "branch",
      entityId: branch.id,
      afterData: { universityName: branch.universityName, slug, durationMonths },
    });

    return { application: approved, branch };
  });

  if (!result) return Response.json({ error: "APPLICATION_NOT_FOUND" }, { status: 404 });

  return Response.json(result);
}
