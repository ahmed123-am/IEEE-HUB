import "server-only";
import { and, count, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import {
  authUsers,
  branchMemberships,
  committeeJoinRequests,
  branches,
  certificates,
  committeeMemberships,
  events,
  hourLedger,
  profileChangeRequests,
  seasons,
  seasonCommittees,
  tasks,
  taskAssignments,
} from "@/db/schema";

export type BranchCollectionKey =
  | "members"
  | "committees"
  | "events"
  | "tasks"
  | "hours"
  | "certificates"
  | "reports"
  | "settings";

export type BranchCollectionRow = {
  id: string;
  title: string;
  subtitle: string;
  status: string;
  detail: string;
  attendanceToken?: string;
  qrCodeDataUrl?: string;
  committeeId?: string | null;
  approvals?: Array<{ id: string; stage: string }>;
  memberState?: "joined" | "pending" | "available" | "head";
  committeeMembers?: Array<{ userId: string; name: string; position: "head" | "member" }>;
  reversible?: boolean;
  canManageAttendance?: boolean;
};

const dateLabel = (date: Date | null | undefined) =>
  date ? new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(date) : "—";

export async function getBranchCollection(branchId: string, key: BranchCollectionKey, viewer: { userId: string; role: string }): Promise<BranchCollectionRow[]> {
  const [season] = await db
    .select({ id: seasons.id, name: seasons.name })
    .from(seasons)
    .where(and(eq(seasons.branchId, branchId), eq(seasons.status, "active")))
    .orderBy(desc(seasons.startsOn))
    .limit(1);

  if (key === "members") {
    let memberFilter = eq(branchMemberships.branchId, branchId);
    if (!["branch_admin", "supervisor", "council", "platform_viewer"].includes(viewer.role)) {
      const ownCommitteeRows = viewer.role === "committee_head" && season
        ? await db.select({ committeeId: committeeMemberships.committeeId }).from(committeeMemberships)
            .where(and(eq(committeeMemberships.branchId, branchId), eq(committeeMemberships.seasonId, season.id), eq(committeeMemberships.userId, viewer.userId), eq(committeeMemberships.position, "head"), eq(committeeMemberships.status, "active")))
        : [];
      const allowedUserIds = ownCommitteeRows.length
        ? (await db.select({ userId: committeeMemberships.userId }).from(committeeMemberships)
            .where(and(eq(committeeMemberships.branchId, branchId), eq(committeeMemberships.seasonId, season!.id), inArray(committeeMemberships.committeeId, ownCommitteeRows.map((row) => row.committeeId)), eq(committeeMemberships.status, "active")))).map((row) => row.userId)
        : [viewer.userId];
      memberFilter = and(eq(branchMemberships.branchId, branchId), inArray(branchMemberships.userId, allowedUserIds))!;
    }
    const rows = await db
      .select({
        id: branchMemberships.id,
        title: branchMemberships.officialName,
        studentNumber: branchMemberships.studentNumber,
        role: branchMemberships.role,
        status: branchMemberships.status,
        email: authUsers.email,
        joinedAt: branchMemberships.joinedAt,
      })
      .from(branchMemberships)
      .innerJoin(authUsers, eq(branchMemberships.userId, authUsers.id))
      .where(memberFilter)
      .orderBy(branchMemberships.officialName);
    return rows.map((row) => ({
      id: row.id,
      title: row.title,
      subtitle: row.email,
      status: row.status,
      detail: [row.studentNumber, row.role, row.joinedAt ? dateLabel(row.joinedAt) : ""].filter(Boolean).join(" · "),
    }));
  }

  if (key === "committees") {
    if (!season) return [];
    const rows = await db
      .select({ id: seasonCommittees.id, title: seasonCommittees.nameAr, nameEn: seasonCommittees.nameEn, description: seasonCommittees.descriptionAr, active: seasonCommittees.isActive })
      .from(seasonCommittees)
      .where(and(eq(seasonCommittees.branchId, branchId), eq(seasonCommittees.seasonId, season.id)))
      .orderBy(seasonCommittees.nameAr);
    const branchWide = ["branch_admin", "supervisor", "council", "platform_viewer"].includes(viewer.role);
    const headCommitteeIds = viewer.role === "committee_head"
      ? (await db.select({ committeeId: committeeMemberships.committeeId }).from(committeeMemberships)
          .where(and(eq(committeeMemberships.branchId, branchId), eq(committeeMemberships.seasonId, season.id), eq(committeeMemberships.userId, viewer.userId), eq(committeeMemberships.position, "head"), eq(committeeMemberships.status, "active")))).map((item) => item.committeeId)
      : [];
    const rosterCondition = [eq(committeeMemberships.branchId, branchId), eq(committeeMemberships.seasonId, season.id), eq(committeeMemberships.status, "active")];
    if (!branchWide) rosterCondition.push(headCommitteeIds.length ? inArray(committeeMemberships.committeeId, headCommitteeIds) : eq(committeeMemberships.userId, viewer.userId));
    const roster = branchWide || viewer.role === "committee_head"
      ? await db.select({ committeeId: committeeMemberships.committeeId, userId: committeeMemberships.userId, name: branchMemberships.officialName, position: committeeMemberships.position })
          .from(committeeMemberships)
          .innerJoin(branchMemberships, and(eq(branchMemberships.branchId, branchId), eq(branchMemberships.userId, committeeMemberships.userId)))
          .where(and(...rosterCondition))
      : [];
    const myMemberships = await db.select({ committeeId: committeeMemberships.committeeId, position: committeeMemberships.position }).from(committeeMemberships)
      .where(and(eq(committeeMemberships.branchId, branchId), eq(committeeMemberships.seasonId, season.id), eq(committeeMemberships.userId, viewer.userId), eq(committeeMemberships.status, "active")));
    const myRequests = await db.select({ committeeId: committeeJoinRequests.committeeId }).from(committeeJoinRequests)
      .where(and(eq(committeeJoinRequests.branchId, branchId), eq(committeeJoinRequests.seasonId, season.id), eq(committeeJoinRequests.userId, viewer.userId), eq(committeeJoinRequests.status, "pending")));
    return rows.map((row) => {
      const memberState: NonNullable<BranchCollectionRow["memberState"]> = myMemberships.some((item) => item.committeeId === row.id && item.position === "head") ? "head"
        : myMemberships.some((item) => item.committeeId === row.id) ? "joined"
          : myRequests.some((item) => item.committeeId === row.id) ? "pending" : "available";
      return {
        id: row.id,
        title: row.title,
        subtitle: row.nameEn ?? row.description ?? "",
        status: row.active ? "active" : "inactive",
        detail: season.name,
        committeeMembers: roster.filter((member) => member.committeeId === row.id).map(({ userId, name, position }) => ({ userId, name, position })),
        memberState,
      };
    });
  }

  if (key === "events") {
    const rows = await db
      .select({ id: events.id, title: events.titleAr, titleEn: events.titleEn, mode: events.mode, status: events.status, startsAt: events.startsAt, hours: events.hours, attendanceToken: events.attendanceToken, committeeId: events.committeeId })
      .from(events)
      .where(["branch_admin", "supervisor", "council", "platform_viewer"].includes(viewer.role)
        ? eq(events.branchId, branchId)
        : and(eq(events.branchId, branchId), eq(events.status, "published")))
      .orderBy(desc(events.startsAt))
      .limit(100);
    return rows.map((row) => ({ id: row.id, title: row.title, subtitle: row.titleEn ?? "", status: row.status, detail: `${row.mode} · ${dateLabel(row.startsAt)} · ${row.hours}h`, attendanceToken: row.attendanceToken, committeeId: row.committeeId }));
  }

  if (key === "tasks") {
    if (viewer.role === "member") {
      const rows = await db.select({ id: tasks.id, title: tasks.titleAr, titleEn: tasks.titleEn, status: tasks.status, dueAt: tasks.dueAt, hours: tasks.hours })
        .from(tasks)
        .innerJoin(taskAssignments, and(eq(taskAssignments.taskId, tasks.id), eq(taskAssignments.userId, viewer.userId)))
        .where(and(eq(tasks.branchId, branchId), eq(tasks.status, "published")))
        .orderBy(desc(tasks.createdAt)).limit(100);
      return rows.map((row) => ({ id: row.id, title: row.title, subtitle: row.titleEn ?? "", status: row.status, detail: `${row.hours}h · ${row.dueAt ? dateLabel(row.dueAt) : "بدون موعد نهائي"}` }));
    }
    const canSeeAllTasks = ["branch_admin", "supervisor", "council", "platform_viewer"].includes(viewer.role);
    let taskCondition = canSeeAllTasks ? eq(tasks.branchId, branchId) : and(eq(tasks.branchId, branchId), eq(tasks.status, "published"));
    if (viewer.role === "committee_head") {
      if (!season) return [];
      const committeeIds = (await db.select({ committeeId: committeeMemberships.committeeId }).from(committeeMemberships)
        .where(and(eq(committeeMemberships.branchId, branchId), eq(committeeMemberships.seasonId, season.id), eq(committeeMemberships.userId, viewer.userId), eq(committeeMemberships.position, "head"), eq(committeeMemberships.status, "active")))).map((row) => row.committeeId);
      if (!committeeIds.length) return [];
      taskCondition = and(eq(tasks.branchId, branchId), eq(tasks.status, "published"), inArray(tasks.committeeId, committeeIds));
    }
    const rows = await db
      .select({ id: tasks.id, title: tasks.titleAr, titleEn: tasks.titleEn, status: tasks.status, dueAt: tasks.dueAt, hours: tasks.hours })
      .from(tasks)
      .where(taskCondition)
      .orderBy(desc(tasks.createdAt))
      .limit(100);
    return rows.map((row) => ({ id: row.id, title: row.title, subtitle: row.titleEn ?? "", status: row.status, detail: `${row.hours}h · ${row.dueAt ? dateLabel(row.dueAt) : "بدون موعد نهائي"}` }));
  }

  if (key === "hours") {
    const conditions = [eq(hourLedger.branchId, branchId)];
    if (!["branch_admin", "supervisor", "council", "platform_viewer"].includes(viewer.role)) conditions.push(eq(hourLedger.userId, viewer.userId));
    const rows = await db
      .select({ id: hourLedger.id, userId: hourLedger.userId, delta: hourLedger.delta, kind: hourLedger.kind, createdAt: hourLedger.createdAt, reason: hourLedger.reason, officialName: branchMemberships.officialName })
      .from(hourLedger)
      .innerJoin(branchMemberships, and(eq(branchMemberships.branchId, hourLedger.branchId), eq(branchMemberships.userId, hourLedger.userId)))
      .where(and(...conditions))
      .orderBy(desc(hourLedger.createdAt))
      .limit(100);
    const reversalSources = ["branch_admin", "supervisor", "council", "platform_viewer"].includes(viewer.role)
      ? await db.select({ sourceId: hourLedger.sourceId }).from(hourLedger).where(and(eq(hourLedger.branchId, branchId), eq(hourLedger.kind, "reversal"), eq(hourLedger.sourceType, "hour_ledger_reversal")))
      : [];
    const reversedIds = new Set(reversalSources.map((item) => item.sourceId).filter((id): id is string => Boolean(id)));
    return rows.map((row) => ({ id: row.id, title: row.officialName, subtitle: row.reason ?? row.kind, status: row.kind, detail: `${row.delta}h · ${dateLabel(row.createdAt)}`, reversible: row.kind !== "reversal" && !reversedIds.has(row.id) }));
  }

  if (key === "certificates") {
    const conditions = [eq(certificates.branchId, branchId)];
    if (!["branch_admin", "supervisor", "council", "platform_viewer"].includes(viewer.role)) conditions.push(eq(certificates.userId, viewer.userId));
    const rows = await db
      .select({ id: certificates.id, title: certificates.recipientName, status: certificates.status, createdAt: certificates.createdAt })
      .from(certificates)
      .where(and(...conditions))
      .orderBy(desc(certificates.createdAt))
      .limit(100);
    return rows.map((row) => ({ id: row.id, title: row.title, subtitle: "", status: row.status, detail: dateLabel(row.createdAt) }));
  }

  if (key === "settings") {
    const [branch] = await db
      .select({ id: branches.id, universityName: branches.universityName, branchName: branches.branchName, slug: branches.slug, status: branches.status, primaryColor: branches.primaryColor, accentColor: branches.accentColor, defaultLanguage: branches.defaultLanguage })
      .from(branches)
      .where(eq(branches.id, branchId))
      .limit(1);
    if (!branch) return [];
    return [
      { id: "university", title: "اسم الجامعة", subtitle: branch.universityName, status: "setting", detail: "" },
      { id: "branch", title: "اسم الفرع", subtitle: branch.branchName, status: branch.status, detail: `/${branch.slug}` },
      { id: "language", title: "لغة الفرع", subtitle: branch.defaultLanguage.toUpperCase(), status: "setting", detail: "العربية والإنجليزية متاحتان" },
      { id: "colors", title: "ألوان الهوية", subtitle: branch.primaryColor, status: "setting", detail: branch.accentColor },
    ];
  }

  if (key === "reports") {
    const [members] = await db.select({ value: count() }).from(branchMemberships).where(and(eq(branchMemberships.branchId, branchId), eq(branchMemberships.status, "active")));
    const [eventCount] = await db.select({ value: count() }).from(events).where(eq(events.branchId, branchId));
    const [taskCount] = await db.select({ value: count() }).from(tasks).where(eq(tasks.branchId, branchId));
    const [hourCount] = await db.select({ value: count() }).from(hourLedger).where(eq(hourLedger.branchId, branchId));
    return [
      { id: "members", title: "الأعضاء النشطون", subtitle: "عدد الحسابات النشطة", status: "approved", detail: String(members.value) },
      { id: "events", title: "الإيفنتات", subtitle: "إجمالي فعاليات الفرع", status: "published", detail: String(eventCount.value) },
      { id: "tasks", title: "المهام", subtitle: "إجمالي المهام المنشأة", status: "draft", detail: String(taskCount.value) },
      { id: "hours", title: "سجلات الساعات", subtitle: "إضافات وتعديلات محفوظة", status: "active", detail: String(hourCount.value) },
    ];
  }

  return [];
}

export async function getPendingCommitteeRequests(branchId: string, seasonId: string) {
  return db.select({
    id: committeeJoinRequests.id,
    committeeId: committeeJoinRequests.committeeId,
    committeeName: seasonCommittees.nameAr,
    memberName: branchMemberships.officialName,
    studentNumber: branchMemberships.studentNumber,
  }).from(committeeJoinRequests)
    .innerJoin(seasonCommittees, eq(seasonCommittees.id, committeeJoinRequests.committeeId))
    .innerJoin(branchMemberships, and(eq(branchMemberships.branchId, branchId), eq(branchMemberships.userId, committeeJoinRequests.userId)))
    .where(and(eq(committeeJoinRequests.branchId, branchId), eq(committeeJoinRequests.seasonId, seasonId), eq(committeeJoinRequests.status, "pending")))
    .orderBy(desc(committeeJoinRequests.createdAt));
}

export async function getPendingProfileChanges(branchId: string) {
  return db.select({
    id: profileChangeRequests.id,
    membershipId: profileChangeRequests.membershipId,
    memberName: branchMemberships.officialName,
    email: authUsers.email,
    changes: profileChangeRequests.changes,
    createdAt: profileChangeRequests.createdAt,
  }).from(profileChangeRequests)
    .innerJoin(branchMemberships, eq(branchMemberships.id, profileChangeRequests.membershipId))
    .innerJoin(authUsers, eq(authUsers.id, branchMemberships.userId))
    .where(and(eq(profileChangeRequests.branchId, branchId), eq(profileChangeRequests.status, "pending")))
    .orderBy(desc(profileChangeRequests.createdAt));
}

