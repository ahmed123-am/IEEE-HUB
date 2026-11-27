import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { branchApplications } from "@/db/schema";
import { writeAuditLog } from "@/lib/audit";
import { getSession } from "@/lib/session";

const applicationSchema = z.object({
  universityName: z.string().trim().min(2).max(180),
  representativeName: z.string().trim().min(2).max(160),
});

export async function POST(request: Request) {
  const session = await getSession();
  if (!session?.user) return Response.json({ error: "UNAUTHENTICATED" }, { status: 401 });

  const body = applicationSchema.safeParse(await request.json());
  if (!body.success) {
    return Response.json({ error: "INVALID_INPUT", details: body.error.flatten() }, { status: 400 });
  }

  const [existing] = await db
    .select({ id: branchApplications.id })
    .from(branchApplications)
    .where(
      and(
        eq(branchApplications.representativeUserId, session.user.id),
        eq(branchApplications.status, "pending"),
      ),
    )
    .limit(1);

  if (existing) {
    return Response.json({ error: "APPLICATION_ALREADY_PENDING" }, { status: 409 });
  }

  const [application] = await db
    .insert(branchApplications)
    .values({
      universityName: body.data.universityName,
      representativeName: body.data.representativeName,
      representativeUserId: session.user.id,
    })
    .returning();

  await writeAuditLog({
    actorUserId: session.user.id,
    action: "branch_application_submitted",
    entityType: "branch_application",
    entityId: application.id,
    afterData: { universityName: application.universityName, status: application.status },
  });

  return Response.json({ application }, { status: 201 });
}
