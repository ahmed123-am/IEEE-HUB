import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { authUsers, branchMemberships, branchSubscriptions, branches } from "@/db/schema";
import { isPlatformAdmin } from "@/lib/permissions";
import { getSession } from "@/lib/session";

export async function GET() {
  const session = await getSession();
  if (!session?.user) return Response.json({ error: "UNAUTHENTICATED" }, { status: 401 });
  if (!(await isPlatformAdmin(session.user.id, session.user.email))) return Response.json({ error: "FORBIDDEN" }, { status: 403 });

  const rows = await db.select({
    id: branches.id,
    branchName: branches.branchName,
    universityName: branches.universityName,
    slug: branches.slug,
    status: branches.status,
    createdAt: branches.createdAt,
    subscriptionStatus: branchSubscriptions.status,
    subscriptionEndsAt: branchSubscriptions.endsAt,
    durationMonths: branchSubscriptions.durationMonths,
    representativeName: branchMemberships.officialName,
    representativeEmail: authUsers.email,
  })
    .from(branches)
    .leftJoin(branchSubscriptions, eq(branchSubscriptions.branchId, branches.id))
    .leftJoin(branchMemberships, eq(branchMemberships.branchId, branches.id))
    .leftJoin(authUsers, eq(authUsers.id, branchMemberships.userId))
    .where(eq(branchMemberships.role, "branch_admin"))
    .orderBy(asc(branches.universityName));

  const now = new Date();
  const branchesWithExpiry = rows.map((row) => {
    const expired = Boolean(row.subscriptionEndsAt && row.subscriptionEndsAt <= now);
    return { ...row, status: row.status === "suspended" || expired ? "suspended" as const : row.status, subscriptionStatus: expired ? "expired" as const : row.subscriptionStatus };
  });
  return Response.json({ branches: branchesWithExpiry });
}
