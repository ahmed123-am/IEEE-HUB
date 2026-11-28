import { notFound, redirect } from "next/navigation";
import { BranchCollection } from "@/components/branch-collection";
import { BranchCertificatesPanel } from "@/components/branch-certificates-panel";
import { BranchSettingsPanel } from "@/components/branch-settings-panel";
import { db } from "@/db";
import QRCode from "qrcode";
import { and, desc, eq, inArray } from "drizzle-orm";
import { branchMemberships, committeeMemberships, eventApprovals, seasons } from "@/db/schema";
import { getBranchViewerAccess, getBranchBySlug } from "@/lib/permissions";
import { getBranchCollection, getPendingCommitteeRequests, getPendingProfileChanges, type BranchCollectionKey } from "@/lib/branch-data";
import { getAppUrl } from "@/lib/app-url";

const validSections = new Set<BranchCollectionKey>([
  "members", "committees", "events", "tasks", "hours", "certificates", "reports", "settings",
]);

export default async function BranchSectionPage({ params }: PageProps<"/b/[slug]/[...section]">) {
  const { slug, section } = await params;
  const branch = await getBranchBySlug(slug);
  if (!branch) notFound();
  if (section.length !== 1 || !validSections.has(section[0] as BranchCollectionKey)) redirect(`/b/${slug}/dashboard`);

  const access = await getBranchViewerAccess(branch.id);
  if (!access.session?.user || (!access.membership && !access.platformView)) notFound();
  const canViewHistory = access.membership?.status === "withdrawn" && Boolean(access.membership.accessAfterExit);
  const role = canViewHistory ? "member" : access.role ?? "member";
  const readOnly = access.platformView || branch.status === "suspended" || access.subscriptionExpired || canViewHistory;
  if (["settings", "reports"].includes(section[0]) && !["branch_admin", "supervisor", "council", "platform_viewer"].includes(role)) redirect(`/b/${slug}/dashboard`);
  if (section[0] === "settings") return <BranchSettingsPanel slug={slug} readOnly={readOnly} />;
  const key = section[0] as BranchCollectionKey;
  const [season] = await db.select({ id: seasons.id }).from(seasons)
    .where(and(eq(seasons.branchId, branch.id), eq(seasons.status, "active"))).orderBy(desc(seasons.startsOn)).limit(1);
  if (key === "certificates") return <BranchCertificatesPanel slug={slug} role={role} readOnly={readOnly} activeSeasonId={season?.id} />;
  let rows = await getBranchCollection(branch.id, key, { userId: access.session.user.id, role });
  if (key === "events" && rows.length) {
    const canDisplayAttendanceQr = !readOnly && ["branch_admin", "supervisor", "council"].includes(role);
    const approvals = await db.select({ id: eventApprovals.id, eventId: eventApprovals.eventId, stage: eventApprovals.stage })
      .from(eventApprovals)
      .where(and(eq(eventApprovals.branchId, branch.id), eq(eventApprovals.status, "pending"), inArray(eventApprovals.eventId, rows.map((row) => row.id))));
    rows = await Promise.all(rows.map(async (row) => {
      const checkInUrl = canDisplayAttendanceQr && row.attendanceToken
        ? `${getAppUrl()}/b/${slug}/check-in?token=${row.attendanceToken}`
        : null;
      return {
        ...row,
        attendanceToken: canDisplayAttendanceQr ? row.attendanceToken : undefined,
        approvals: approvals.filter((approval) => approval.eventId === row.id).map(({ id, stage }) => ({ id, stage })),
        qrCodeDataUrl: row.status === "published" && checkInUrl ? await QRCode.toDataURL(checkInUrl, { width: 220, margin: 1 }) : undefined,
      };
    }));
    const branchManager = !readOnly && ["branch_admin", "supervisor", "council"].includes(role);
    const ledCommittees = role === "committee_head" && season
      ? (await db.select({ committeeId: committeeMemberships.committeeId }).from(committeeMemberships)
          .where(and(eq(committeeMemberships.branchId, branch.id), eq(committeeMemberships.seasonId, season.id), eq(committeeMemberships.userId, access.session!.user.id), eq(committeeMemberships.position, "head"), eq(committeeMemberships.status, "active")))).map((item) => item.committeeId)
      : [];
    rows = rows.map((row) => ({ ...row, canManageAttendance: branchManager || (!readOnly && role === "committee_head" && Boolean(row.committeeId && ledCommittees.includes(row.committeeId))) }));
  }
  const members = ["branch_admin", "supervisor", "council", "platform_viewer"].includes(role)
    ? await db.select({ userId: branchMemberships.userId, name: branchMemberships.officialName }).from(branchMemberships)
        .where(and(eq(branchMemberships.branchId, branch.id), eq(branchMemberships.status, "active")))
    : [];
  const committeeRequests = key === "committees" && season && ["branch_admin", "supervisor", "council"].includes(role)
    ? await getPendingCommitteeRequests(branch.id, season.id)
    : [];
  const profileChanges = key === "members" && ["branch_admin", "supervisor", "council"].includes(role)
    ? await getPendingProfileChanges(branch.id)
    : [];
  return <BranchCollection section={key} rows={rows} slug={slug} role={role} activeSeasonId={season?.id} members={members} committeeRequests={committeeRequests} profileChanges={profileChanges} platformView={access.platformView} readOnly={readOnly} />;
}

