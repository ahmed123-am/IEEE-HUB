import { and, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { BranchProfileForm } from "@/components/branch-profile-form";
import { db } from "@/db";
import { branchMemberships, profileChangeRequests } from "@/db/schema";
import { getBranchViewerAccess, getBranchBySlug } from "@/lib/permissions";

export default async function BranchProfilePage({ params }: PageProps<"/b/[slug]/profile">) {
  const { slug } = await params;
  const branch = await getBranchBySlug(slug);
  if (!branch) notFound();
  const access = await getBranchViewerAccess(branch.id);
  if (!access.session?.user || !access.membership) notFound();
  const [membership] = await db.select().from(branchMemberships).where(and(eq(branchMemberships.branchId, branch.id), eq(branchMemberships.userId, access.session.user.id))).limit(1);
  if (!membership) notFound();
  const [pending] = await db.select({ id: profileChangeRequests.id }).from(profileChangeRequests)
    .where(and(eq(profileChangeRequests.membershipId, membership.id), eq(profileChangeRequests.status, "pending"))).limit(1);
  return <BranchProfileForm slug={slug} officialName={membership.officialName} studentNumber={membership.studentNumber ?? ""} universityEmail={membership.universityEmail ?? ""} loginEmail={access.session.user.email} pending={Boolean(pending)} editable={!access.platformView && membership.status === "active" && branch.status === "active" && !access.subscriptionExpired} />;
}
