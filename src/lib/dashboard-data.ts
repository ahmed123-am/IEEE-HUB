import "server-only";
import { and, count, desc, eq, gt, inArray, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { branchMemberships, certificates, committeeMemberships, events, hourLedger, seasons, taskAssignments, taskSubmissions, tasks } from "@/db/schema";

export type DashboardData = {
  seasonName: string;
  totalMembers: number;
  eventCount: number;
  publishedEventCount: number;
  earnedHours: number;
  openTasks: number;
  needsReview: number;
  pendingCertificates: number;
  chart: Array<{ month: string; total: number }>;
  upcoming: Array<{ id: string; title: string; titleEn: string | null; startsAt: string; mode: string; location: string | null }>;
  reviews: Array<{ taskId: string; assignmentId: string; submissionId: string; memberName: string; taskTitle: string; taskTitleEn: string | null; submittedAt: string }>;
};

export async function getBranchDashboardData(branchId: string, userId: string, role: string): Promise<DashboardData> {
  const [season] = await db.select().from(seasons).where(and(eq(seasons.branchId, branchId), eq(seasons.status, "active"))).orderBy(desc(seasons.startsOn)).limit(1);
  const seasonId = season?.id;
  const branchWide = ["branch_admin", "supervisor", "council", "platform_viewer"].includes(role);
  const isReviewer = branchWide || role === "committee_head";
  const committeeIds = role === "committee_head" && seasonId
    ? (await db.select({ id: committeeMemberships.committeeId }).from(committeeMemberships)
      .where(and(eq(committeeMemberships.branchId, branchId), eq(committeeMemberships.seasonId, seasonId), eq(committeeMemberships.userId, userId), eq(committeeMemberships.position, "head"), eq(committeeMemberships.status, "active")))).map((item) => item.id)
    : [];

  const [memberCount] = await db.select({ total: count() }).from(branchMemberships).where(and(eq(branchMemberships.branchId, branchId), eq(branchMemberships.status, "active")));
  const [eventCount] = seasonId ? await db.select({ total: count() }).from(events).where(and(eq(events.branchId, branchId), eq(events.seasonId, seasonId))) : [{ total: 0 }];
  const [publishedEventCount] = seasonId ? await db.select({ total: count() }).from(events).where(and(eq(events.branchId, branchId), eq(events.seasonId, seasonId), eq(events.status, "published"))) : [{ total: 0 }];
  const hoursCondition = [eq(hourLedger.branchId, branchId)];
  if (seasonId) hoursCondition.push(eq(hourLedger.seasonId, seasonId));
  if (!branchWide) hoursCondition.push(eq(hourLedger.userId, userId));
  const [hours] = await db.select({ total: sql<string>`coalesce(sum(${hourLedger.delta}::numeric), 0)` }).from(hourLedger).where(and(...hoursCondition));

  let taskCondition: SQL | undefined;
  if (role === "member") {
    taskCondition = and(eq(taskAssignments.branchId, branchId), eq(taskAssignments.userId, userId), sql`${taskAssignments.status} != 'accepted'`, eq(tasks.status, "published"));
  } else {
    const conditions = [eq(tasks.branchId, branchId), eq(tasks.status, "published")];
    if (seasonId) conditions.push(eq(tasks.seasonId, seasonId));
    if (role === "committee_head") conditions.push(committeeIds.length ? inArray(tasks.committeeId, committeeIds) : eq(tasks.id, "00000000-0000-0000-0000-000000000000"));
    taskCondition = and(...conditions);
  }
  const openQuery = role === "committee_head" && !committeeIds.length
    ? null
    : role === "member"
    ? db.select({ total: count() }).from(taskAssignments).innerJoin(tasks, eq(tasks.id, taskAssignments.taskId)).where(taskCondition!)
    : db.select({ total: count() }).from(tasks).where(taskCondition!);
  const [openTaskCount] = openQuery ? await openQuery : [{ total: 0 }];

  let reviewRows: DashboardData["reviews"] = [];
  let needsReviewCount = 0;
  if (isReviewer && seasonId && (role !== "committee_head" || committeeIds.length > 0)) {
    const conditions = [eq(taskAssignments.branchId, branchId), inArray(taskAssignments.status, ["submitted", "late_submitted"]), eq(tasks.seasonId, seasonId)];
    if (role === "committee_head") conditions.push(inArray(tasks.committeeId, committeeIds));
    const [pendingCount] = await db.select({ total: count() }).from(taskAssignments).innerJoin(tasks, eq(tasks.id, taskAssignments.taskId)).where(and(...conditions));
    needsReviewCount = pendingCount.total;
    const candidates = await db.select({
      assignmentId: taskAssignments.id,
      submissionId: taskSubmissions.id,
      taskId: tasks.id,
      memberName: branchMemberships.officialName,
      taskTitle: tasks.titleAr,
      taskTitleEn: tasks.titleEn,
      submittedAt: taskSubmissions.submittedAt,
    }).from(taskAssignments)
      .innerJoin(tasks, eq(tasks.id, taskAssignments.taskId))
      .innerJoin(branchMemberships, and(eq(branchMemberships.branchId, branchId), eq(branchMemberships.userId, taskAssignments.userId)))
      .innerJoin(taskSubmissions, eq(taskSubmissions.assignmentId, taskAssignments.id))
      .where(and(...conditions))
      .orderBy(desc(taskSubmissions.submittedAt)).limit(30);
    const seen = new Set<string>();
    reviewRows = candidates.filter((item) => {
      if (seen.has(item.assignmentId)) return false;
      seen.add(item.assignmentId);
      return true;
    }).slice(0, 3).map((item) => ({ ...item, submittedAt: item.submittedAt.toISOString() }));
  }

  let upcoming: DashboardData["upcoming"] = [];
  if (seasonId) {
    upcoming = (await db.select({ id: events.id, title: events.titleAr, titleEn: events.titleEn, startsAt: events.startsAt, mode: events.mode, location: events.location })
      .from(events)
      .where(and(eq(events.branchId, branchId), eq(events.seasonId, seasonId), eq(events.status, "published"), gt(events.startsAt, new Date())))
      .orderBy(events.startsAt).limit(3))
      .map((item) => ({ id: item.id, title: item.title, titleEn: item.titleEn, startsAt: item.startsAt.toISOString(), mode: item.mode, location: item.location }));
  }

  const now = new Date();
  const firstMonth = new Date(now.getFullYear(), now.getMonth() - 5, 1);
  const chartConditions = [eq(hourLedger.branchId, branchId), gt(hourLedger.createdAt, firstMonth)];
  if (seasonId) chartConditions.push(eq(hourLedger.seasonId, seasonId));
  if (!branchWide) chartConditions.push(eq(hourLedger.userId, userId));
  const monthlyHours = await db.select({
    key: sql<string>`to_char(date_trunc('month', ${hourLedger.createdAt}), 'YYYY-MM')`,
    total: sql<string>`coalesce(sum(${hourLedger.delta}::numeric), 0)`,
  }).from(hourLedger).where(and(...chartConditions)).groupBy(sql`date_trunc('month', ${hourLedger.createdAt})`).orderBy(sql`date_trunc('month', ${hourLedger.createdAt})`);
  const monthMap = new Map(monthlyHours.map((item) => [item.key, Number(item.total)]));
  const chart = Array.from({ length: 6 }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth() - 5 + index, 1);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    return { month: key, total: monthMap.get(key) ?? 0 };
  });

  const certificateConditions = [eq(certificates.branchId, branchId), eq(certificates.status, "pending_approval")];
  if (seasonId) certificateConditions.push(eq(certificates.seasonId, seasonId));
  if (!branchWide) certificateConditions.push(eq(certificates.userId, userId));
  const [pendingCertificates] = await db.select({ total: count() }).from(certificates).where(and(...certificateConditions));

  return {
    seasonName: season?.name ?? "—",
    totalMembers: memberCount.total,
    eventCount: eventCount.total,
    publishedEventCount: publishedEventCount.total,
    earnedHours: Number(hours.total),
    openTasks: openTaskCount.total,
    needsReview: needsReviewCount,
    pendingCertificates: pendingCertificates.total,
    chart,
    upcoming,
    reviews: reviewRows,
  };
}
