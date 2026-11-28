import { DashboardOverview } from "@/components/dashboard-overview";
import { getBranchViewerAccess, getBranchBySlug } from "@/lib/permissions";
import { getBranchDashboardData } from "@/lib/dashboard-data";
import { notFound } from "next/navigation";

export default async function BranchDashboardPage({ params }: PageProps<"/b/[slug]/dashboard">) {
  const { slug } = await params;
  const branch = await getBranchBySlug(slug);
  if (!branch) notFound();
  const access = await getBranchViewerAccess(branch.id);
  if (!access.session?.user || (!access.membership && !access.platformView)) notFound();
  const canViewHistory = access.membership?.status === "withdrawn" && Boolean(access.membership.accessAfterExit);
  const role = canViewHistory ? "member" : access.role ?? "member";
  const data = await getBranchDashboardData(branch.id, access.session.user.id, role);
  return <DashboardOverview basePath={`/b/${slug}`} data={data} role={role} />;
}
