import "server-only";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { branches, branchMemberships, branchSubscriptions, platformAdmins } from "@/db/schema";
import { getSession, isPlatformAdminEmail } from "@/lib/session";

export type BranchRole =
  | "branch_admin"
  | "supervisor"
  | "council"
  | "committee_head"
  | "member";
export type BranchViewerRole = BranchRole | "platform_viewer";

type BranchAccessResult = {
  session: Awaited<ReturnType<typeof getSession>> | null;
  membership: typeof branchMemberships.$inferSelect | null;
  branch: typeof branches.$inferSelect | null;
};

const branchWideRoles: BranchRole[] = ["branch_admin", "supervisor", "council"];

export function canManageWholeBranch(role: BranchRole) {
  return branchWideRoles.includes(role);
}

export function canViewMembershipRecords(membership: { status: string; accessAfterExit: boolean } | null | undefined) {
  return membership?.status === "active" || (membership?.status === "withdrawn" && membership.accessAfterExit);
}

export async function isPlatformAdmin(userId: string, email: string) {
  if (isPlatformAdminEmail(email)) return true;
  const [admin] = await db
    .select({ userId: platformAdmins.userId })
    .from(platformAdmins)
    .where(eq(platformAdmins.userId, userId))
    .limit(1);
  return Boolean(admin);
}

export async function getBranchBySlug(slug: string) {
  const [branch] = await db
    .select()
    .from(branches)
    .where(eq(branches.slug, slug))
    .limit(1);
  return branch ?? null;
}

export async function getBranchAccess(branchId: string): Promise<BranchAccessResult> {
  const session = await getSession();
  if (!session?.user) return { session: null, membership: null, branch: null };

  const [[branch], [membership]] = await Promise.all([
    db.select().from(branches).where(eq(branches.id, branchId)).limit(1),
    db
      .select()
      .from(branchMemberships)
      .where(
        and(
          eq(branchMemberships.branchId, branchId),
          eq(branchMemberships.userId, session.user.id),
        ),
      )
      .limit(1),
  ]);

  return { session, membership: membership ?? null, branch: branch ?? null };
}

export async function getBranchViewerAccess(branchId: string) {
  const access = await getBranchAccess(branchId);
  if (!access.session?.user) return { ...access, role: null as BranchViewerRole | null, platformView: false, subscriptionExpired: false };
  const [subscription] = await db.select({ status: branchSubscriptions.status, endsAt: branchSubscriptions.endsAt }).from(branchSubscriptions).where(eq(branchSubscriptions.branchId, branchId)).limit(1);
  const subscriptionExpired = Boolean(subscription && (subscription.status === "expired" || subscription.endsAt <= new Date()));
  const platformView = await isPlatformAdmin(access.session.user.id, access.session.user.email);
  if (platformView) return { ...access, role: "platform_viewer" as const, platformView: true, subscriptionExpired };
  if (!access.membership) {
    return {
      session: access.session,
      membership: access.membership,
      branch: access.branch,
      role: null as BranchViewerRole | null,
      platformView: false,
      subscriptionExpired,
    };
  }
  const role: BranchViewerRole = access.membership.status === "active" ? access.membership.role as BranchRole : "member";
  return { ...access, role, platformView: false, subscriptionExpired };
}

export async function requireBranchAccess(branchId: string, write = false) {
  const access = await getBranchAccess(branchId);
  if (!access.session?.user) throw new Error("UNAUTHENTICATED");
  if (write && await isPlatformAdmin(access.session.user.id, access.session.user.email)) throw new Error("PLATFORM_VIEW_ONLY");
  if (!access.branch || !access.membership) throw new Error("FORBIDDEN");
  const viewOnlyMember = access.membership.status === "withdrawn" && access.membership.accessAfterExit;
  if (access.membership.status !== "active" && !viewOnlyMember) throw new Error("FORBIDDEN");
  if (write && viewOnlyMember) throw new Error("MEMBERSHIP_READ_ONLY");
  if (write && access.branch.status === "suspended") throw new Error("BRANCH_READ_ONLY");
  if (write) {
    const [subscription] = await db.select({ status: branchSubscriptions.status, endsAt: branchSubscriptions.endsAt }).from(branchSubscriptions).where(eq(branchSubscriptions.branchId, branchId)).limit(1);
    if (subscription && (subscription.status !== "active" || subscription.endsAt <= new Date())) throw new Error("BRANCH_READ_ONLY");
  }
  if (access.branch.status !== "active" && access.branch.status !== "suspended") {
    throw new Error("BRANCH_UNAVAILABLE");
  }
  return { ...access, role: access.membership.role as BranchRole };
}

export async function requireBranchAdministrator(branchId: string, roles?: BranchRole[]) {
  const access = await requireBranchAccess(branchId, true);
  const allowed = roles ?? branchWideRoles;
  if (!allowed.includes(access.role)) throw new Error("FORBIDDEN");
  return access;
}

export function apiError(error: unknown) {
  const code = error instanceof Error ? error.message : "INTERNAL_ERROR";
  const status =
    code === "UNAUTHENTICATED"
      ? 401
      : code === "FORBIDDEN"
        ? 403
        : code === "BRANCH_READ_ONLY"
          ? 423
          : code === "MEMBERSHIP_READ_ONLY"
            ? 423
          : code === "PLATFORM_VIEW_ONLY"
            ? 403
          : code === "BRANCH_UNAVAILABLE"
            ? 404
            : code === "MEMBERSHIP_CONFLICT"
              ? 409
            : 500;
  const message = status === 500 ? "Something went wrong." : code;
  return Response.json({ error: message }, { status });
}


