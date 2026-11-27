import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { authUsers, branchApplications } from "@/db/schema";
import { isPlatformAdmin } from "@/lib/permissions";
import { getSession } from "@/lib/session";

export async function GET() {
  const session = await getSession();
  if (!session?.user) return Response.json({ error: "UNAUTHENTICATED" }, { status: 401 });
  if (!(await isPlatformAdmin(session.user.id, session.user.email))) {
    return Response.json({ error: "FORBIDDEN" }, { status: 403 });
  }

  const applications = await db
    .select({
      id: branchApplications.id,
      universityName: branchApplications.universityName,
      representativeName: branchApplications.representativeName,
      representativeEmail: authUsers.email,
      status: branchApplications.status,
      createdAt: branchApplications.createdAt,
      reviewNote: branchApplications.reviewNote,
    })
    .from(branchApplications)
    .innerJoin(authUsers, eq(branchApplications.representativeUserId, authUsers.id))
    .where(eq(branchApplications.status, "pending"))
    .orderBy(asc(branchApplications.createdAt));

  return Response.json({ applications });
}
