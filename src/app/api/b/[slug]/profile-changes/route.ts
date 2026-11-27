import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { activityLogs, branchMemberships, profileChangeRequests } from "@/db/schema";
import { apiError, getBranchBySlug, requireBranchAccess } from "@/lib/permissions";

const changeSchema = z.object({
  officialName: z.string().trim().min(2).max(180).optional(),
  studentNumber: z.string().trim().min(1).max(80).optional(),
  universityEmail: z.union([z.string().trim().email().max(254), z.literal("")]).optional(),
}).refine((value) => Object.values(value).some((item) => item !== undefined), "Provide at least one field to change.");

export async function POST(request: Request, context: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await context.params;
    const branch = await getBranchBySlug(slug);
    if (!branch) return Response.json({ error: "BRANCH_UNAVAILABLE" }, { status: 404 });
    const access = await requireBranchAccess(branch.id, true);
    const parsed = changeSchema.safeParse(await request.json());
    if (!parsed.success) return Response.json({ error: "INVALID_INPUT", details: parsed.error.flatten() }, { status: 400 });
    const [membership] = await db.select().from(branchMemberships).where(and(eq(branchMemberships.branchId, branch.id), eq(branchMemberships.userId, access.session!.user.id))).limit(1);
    if (!membership) return Response.json({ error: "MEMBERSHIP_NOT_FOUND" }, { status: 404 });
    const [pending] = await db.select({ id: profileChangeRequests.id }).from(profileChangeRequests)
      .where(and(eq(profileChangeRequests.branchId, branch.id), eq(profileChangeRequests.membershipId, membership.id), eq(profileChangeRequests.status, "pending"))).limit(1);
    if (pending) return Response.json({ error: "PROFILE_CHANGE_ALREADY_PENDING" }, { status: 409 });

    const changes: Record<string, { before: unknown; after: unknown }> = {};
    if (parsed.data.officialName !== undefined && parsed.data.officialName !== membership.officialName) changes.officialName = { before: membership.officialName, after: parsed.data.officialName };
    if (parsed.data.studentNumber !== undefined && parsed.data.studentNumber !== membership.studentNumber) changes.studentNumber = { before: membership.studentNumber, after: parsed.data.studentNumber };
    if (parsed.data.universityEmail !== undefined && (parsed.data.universityEmail || null) !== membership.universityEmail) changes.universityEmail = { before: membership.universityEmail, after: parsed.data.universityEmail || null };
    if (!Object.keys(changes).length) return Response.json({ error: "NO_CHANGES" }, { status: 400 });

    const [changeRequest] = await db.insert(profileChangeRequests).values({ branchId: branch.id, membershipId: membership.id, requestedBy: access.session!.user.id, changes }).returning();
    await db.insert(activityLogs).values({ branchId: branch.id, actorUserId: access.session!.user.id, action: "profile_change_requested", entityType: "profile_change_request", entityId: changeRequest.id, afterData: { fields: Object.keys(changes) } });
    return Response.json({ request: changeRequest }, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
