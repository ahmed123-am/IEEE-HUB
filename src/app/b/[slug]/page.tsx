import { notFound, redirect } from "next/navigation";
import { AuthCard } from "@/components/auth-card";
import { getBranchBySlug, getBranchViewerAccess } from "@/lib/permissions";

export default async function BranchEntryPage({ params }: PageProps<"/b/[slug]">) {
  const { slug } = await params;
  const branch = await getBranchBySlug(slug);
  if (!branch) notFound();

  const access = await getBranchViewerAccess(branch.id);
  if (access.session?.user && (access.platformView || access.membership?.status === "active")) {
    redirect(`/b/${slug}/dashboard`);
  }

  return <AuthCard destination={`/b/${slug}/join`} allowBranchRequest={false} />;
}
