import { desc, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { DashboardEntry } from "@/components/dashboard-entry";
import { db } from "@/db";
import { branchApplications, branchMemberships, branches } from "@/db/schema";
import { isPlatformAdmin } from "@/lib/permissions";
import { getSession } from "@/lib/session";

export default async function DashboardPage() {
  if (!process.env.DATABASE_URL) return <DashboardEntry branches={[]} pendingMemberships={[]} application={null} databaseUnavailable />;

  const session = await getSession();
  if (!session?.user) redirect("/");
  if (await isPlatformAdmin(session.user.id, session.user.email)) redirect("/platform");

  const memberships = await db.select({
    slug: branches.slug,
    branchName: branches.branchName,
    branchStatus: branches.status,
    role: branchMemberships.role,
    status: branchMemberships.status,
    accessAfterExit: branchMemberships.accessAfterExit,
    joinedAt: branchMemberships.joinedAt,
  }).from(branchMemberships)
    .innerJoin(branches, eq(branches.id, branchMemberships.branchId))
    .where(eq(branchMemberships.userId, session.user.id))
    .orderBy(desc(branchMemberships.joinedAt));

  const accessibleBranches = memberships.filter((membership) =>
    (membership.status === "active" || (membership.status === "withdrawn" && membership.accessAfterExit)) &&
    (membership.branchStatus === "active" || membership.branchStatus === "suspended"),
  );
  if (accessibleBranches.length === 1) redirect(`/b/${accessibleBranches[0].slug}/dashboard`);

  const applications = await db.select({
    universityName: branchApplications.universityName,
    status: branchApplications.status,
    createdAt: branchApplications.createdAt,
  }).from(branchApplications)
    .where(eq(branchApplications.representativeUserId, session.user.id))
    .orderBy(desc(branchApplications.createdAt)).limit(1);

  return <DashboardEntry
    branches={accessibleBranches.map(({ slug, branchName, role }) => ({ slug, branchName, role }))}
    pendingMemberships={memberships.filter((membership) => membership.status === "pending").map(({ slug, branchName, branchStatus }) => ({ slug, branchName, branchStatus }))}
    application={applications[0] ? { universityName: applications[0].universityName, status: applications[0].status } : null}
  />;
}
