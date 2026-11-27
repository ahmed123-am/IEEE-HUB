import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { activityLogs, authUsers, branchMemberships, branchSubscriptions } from "@/db/schema";
import { getBranchBySlug } from "@/lib/permissions";
import { getSession } from "@/lib/session";

const requestSchema = z.object({
  officialName: z.string().trim().min(2).max(180),
  studentNumber: z.string().trim().min(1).max(80),
  universityEmail: z.string().trim().email().max(254).optional(),
});

export async function POST(request: Request, context: { params: Promise<{ slug: string }> }) {
  const session = await getSession();
  if (!session?.user) return Response.json({ error: "UNAUTHENTICATED" }, { status: 401 });
  const { slug } = await context.params;
  const branch = await getBranchBySlug(slug);
  if (!branch || branch.status !== "active") return Response.json({ error: "BRANCH_UNAVAILABLE" }, { status: 404 });
  const [subscription] = await db.select({ status: branchSubscriptions.status, endsAt: branchSubscriptions.endsAt })
    .from(branchSubscriptions).where(eq(branchSubscriptions.branchId, branch.id)).limit(1);
  if (subscription && (subscription.status !== "active" || subscription.endsAt <= new Date())) {
    return Response.json({ error: "BRANCH_READ_ONLY" }, { status: 423 });
  }
  const parsed = requestSchema.safeParse(await request.json());
  if (!parsed.success) return Response.json({ error: "INVALID_INPUT", details: parsed.error.flatten() }, { status: 400 });
  const input = parsed.data;
  const [existing] = await db.select().from(branchMemberships)
    .where(and(eq(branchMemberships.branchId, branch.id), eq(branchMemberships.userId, session.user.id))).limit(1);
  if (existing?.status === "active" || existing?.status === "pending") {
    return Response.json({ error: "MEMBERSHIP_ALREADY_EXISTS" }, { status: 409 });
  }

  const membership = existing
    ? (await db.update(branchMemberships).set({
        officialName: input.officialName,
        studentNumber: input.studentNumber,
        universityEmail: input.universityEmail ?? null,
        role: "member",
        status: "pending",
        withdrawnAt: null,
        updatedAt: new Date(),
      }).where(eq(branchMemberships.id, existing.id)).returning())[0]
    : (await db.insert(branchMemberships).values({
        branchId: branch.id,
        userId: session.user.id,
        officialName: input.officialName,
        studentNumber: input.studentNumber,
        universityEmail: input.universityEmail ?? null,
        role: "member",
        status: "pending",
      }).returning())[0];

  await db.update(authUsers).set({ name: input.officialName, updatedAt: new Date() }).where(eq(authUsers.id, session.user.id));
  await db.insert(activityLogs).values({
    branchId: branch.id,
    actorUserId: session.user.id,
    action: "membership_requested",
    entityType: "branch_membership",
    entityId: membership.id,
    afterData: { officialName: input.officialName, studentNumber: input.studentNumber },
  });
  return Response.json({ membership }, { status: 201 });
}
