import { redirect } from "next/navigation";
import { eq, asc } from "drizzle-orm";
import { db } from "@/db";
import { authUsers, branchApplications } from "@/db/schema";
import { PlatformDashboard, type PlatformApplication } from "@/components/platform-dashboard";
import { isPlatformAdmin } from "@/lib/permissions";
import { getSession } from "@/lib/session";

export const instant = false;

export default async function PlatformPage() {
  const session = await getSession();
  if (!session?.user) redirect("/");
  if (!(await isPlatformAdmin(session.user.id, session.user.email))) redirect("/dashboard");

  const applications = await db.select({
    id: branchApplications.id,
    universityName: branchApplications.universityName,
    representativeName: branchApplications.representativeName,
    representativeEmail: authUsers.email,
    createdAt: branchApplications.createdAt,
  })
    .from(branchApplications)
    .innerJoin(authUsers, eq(branchApplications.representativeUserId, authUsers.id))
    .where(eq(branchApplications.status, "pending"))
    .orderBy(asc(branchApplications.createdAt));

  return <PlatformDashboard initialApplications={applications as PlatformApplication[]} />;
}
