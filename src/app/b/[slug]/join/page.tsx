import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { BranchJoinForm, BranchJoinUnavailable } from "@/components/branch-join-form";
import { db } from "@/db";
import { authUsers, branchMemberships, branchSubscriptions } from "@/db/schema";
import { getBranchBySlug, getBranchAccess } from "@/lib/permissions";

export default async function BranchJoinPage({ params, searchParams }: PageProps<"/b/[slug]/join">) {
  const { slug } = await params;
  const query = await searchParams;
  const branch = await getBranchBySlug(slug);
  if (!branch) redirect("/");

  const access = await getBranchAccess(branch.id);
  if (!access.session?.user) redirect(`/b/${slug}`);
  if (access.membership?.status === "active") redirect(`/b/${slug}/dashboard`);

  const [subscription] = await db.select({ status: branchSubscriptions.status, endsAt: branchSubscriptions.endsAt })
    .from(branchSubscriptions).where(eq(branchSubscriptions.branchId, branch.id)).limit(1);
  const branchReadOnly = branch.status !== "active" || Boolean(subscription && (subscription.status !== "active" || subscription.endsAt <= new Date()));
  if (branchReadOnly) return <BranchJoinUnavailable branchName={branch.branchName} />;

  if (query.requested === "1" && access.membership?.status === "pending") {
    return <main className="auth-page"><div className="join-panel-wrap"><section className="auth-panel request-success"><div className="success-icon">✓</div><span className="panel-kicker">{branch.branchName}</span><h2>طلبك وصل للمجلس</h2><p>هتظهرلك مساحة الفرع بعد اعتماد طلب الانضمام.</p></section></div></main>;
  }

  const [user] = await db.select({ name: authUsers.name, email: authUsers.email }).from(authUsers).where(eq(authUsers.id, access.session.user.id)).limit(1);
  return <BranchJoinForm slug={slug} email={user?.email ?? access.session.user.email} defaultName={user?.name ?? ""} />;
}
