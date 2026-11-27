import { notFound, redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { db } from "@/db";
import { and, desc, eq } from "drizzle-orm";
import { seasons } from "@/db/schema";
import { getBranchBySlug, getBranchViewerAccess } from "@/lib/permissions";

export default async function BranchWorkspaceLayout({ children, params }: LayoutProps<"/b/[slug]">) {
  const { slug } = await params;
  const branch = await getBranchBySlug(slug);
  if (!branch || branch.status === "pending") notFound();

  const access = await getBranchViewerAccess(branch.id);
  if (!access.session?.user) redirect(`/b/${slug}`);
  const [activeSeason] = await db.select({ name: seasons.name }).from(seasons)
    .where(and(eq(seasons.branchId, branch.id), eq(seasons.status, "active"))).orderBy(desc(seasons.startsOn)).limit(1);
  const canViewHistory = access.membership?.status === "withdrawn" && access.membership.accessAfterExit;
  if (access.platformView) {
    return <AppShell basePath={`/b/${slug}`} branchName={branch.branchName} memberName={access.session.user.name} memberRole={access.role ?? undefined} activeSeasonName={activeSeason?.name} readOnly readOnlyReason="platform">{children}</AppShell>;
  }
  if (!access.membership || (access.membership.status !== "active" && !canViewHistory)) redirect(`/b/${slug}/join`);

  return (
    <AppShell basePath={`/b/${slug}`} branchName={branch.branchName} memberName={access.membership.officialName} memberRole={canViewHistory ? "member" : access.membership.role} activeSeasonName={activeSeason?.name} readOnly={branch.status === "suspended" || access.subscriptionExpired || canViewHistory} readOnlyReason={canViewHistory ? "history" : access.subscriptionExpired ? "subscription" : "suspended"}>
      {children}
    </AppShell>
  );
}
