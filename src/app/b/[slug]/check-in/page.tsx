import { redirect } from "next/navigation";
import { AuthCard } from "@/components/auth-card";
import { BranchCheckIn } from "@/components/branch-check-in";
import { getBranchBySlug, getBranchAccess } from "@/lib/permissions";
import { getSession } from "@/lib/session";

export default async function BranchCheckInPage({ params, searchParams }: PageProps<"/b/[slug]/check-in">) {
  const { slug } = await params;
  const query = await searchParams;
  const token = typeof query.token === "string" ? query.token : "";
  if (!/^[a-f0-9]{64}$/i.test(token)) redirect(`/b/${slug}`);
  const branch = await getBranchBySlug(slug);
  if (!branch) redirect("/");
  const session = await getSession();
  if (!session?.user) return <AuthCard destination={`/b/${slug}/check-in?token=${token}`} allowBranchRequest={false} />;
  const access = await getBranchAccess(branch.id);
  if (!access.membership || access.membership.status !== "active") redirect(`/b/${slug}/join`);
  return <BranchCheckIn slug={slug} token={token} />;
}
