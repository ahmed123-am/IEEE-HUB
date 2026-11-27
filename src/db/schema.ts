import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

const createdAt = () =>
  timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () =>
  timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();

export const branchStatusEnum = pgEnum("branch_status", [
  "pending",
  "active",
  "suspended",
]);
export const branchRoleEnum = pgEnum("branch_role", [
  "branch_admin",
  "supervisor",
  "council",
  "committee_head",
  "member",
]);
export const membershipStatusEnum = pgEnum("membership_status", [
  "pending",
  "active",
  "withdrawn",
  "suspended",
  "rejected",
]);
export const seasonStatusEnum = pgEnum("season_status", ["active", "closed"]);
export const committeePositionEnum = pgEnum("committee_position", [
  "head",
  "member",
]);
export const requestStatusEnum = pgEnum("request_status", [
  "pending",
  "approved",
  "rejected",
]);
export const eventModeEnum = pgEnum("event_mode", [
  "onsite",
  "online",
  "hybrid",
]);
export const approvalModeEnum = pgEnum("approval_mode", [
  "internal",
  "external",
  "both",
]);
export const eventStatusEnum = pgEnum("event_status", [
  "draft",
  "awaiting_approval",
  "approved",
  "published",
  "completed",
  "cancelled",
]);
export const attendanceStatusEnum = pgEnum("attendance_status", [
  "pending",
  "approved",
  "rejected",
]);
export const taskStatusEnum = pgEnum("task_status", [
  "draft",
  "published",
  "closed",
  "cancelled",
]);
export const assignmentStatusEnum = pgEnum("assignment_status", [
  "not_started",
  "submitted",
  "revision_requested",
  "accepted",
  "late_submitted",
]);
export const reviewDecisionEnum = pgEnum("review_decision", [
  "accepted",
  "revision_requested",
  "rejected",
]);
export const hourEntryKindEnum = pgEnum("hour_entry_kind", [
  "event_credit",
  "task_credit",
  "manual_adjustment",
  "reversal",
]);
export const certificateRecipientEnum = pgEnum("certificate_recipient", [
  "student",
  "committee_head",
  "council",
  "supervisor",
  "guest",
]);
export const certificateStatusEnum = pgEnum("certificate_status", [
  "pending_approval",
  "approved",
  "issued",
  "revoked",
]);
export const subscriptionStatusEnum = pgEnum("subscription_status", [
  "active",
  "suspended",
  "expired",
]);
export const notificationChannelEnum = pgEnum("notification_channel", [
  "in_app",
  "email",
]);

// Better Auth owns these identity/session tables. Branch-specific student and staff
// details are stored separately so one account can safely belong to multiple tenants.
export const authUsers = pgTable("auth_user", {
  id: text("id").primaryKey(),
  name: text("name").notNull().default(""),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const authSessions = pgTable(
  "auth_session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    token: text("token").notNull().unique(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
  },
  (table) => [index("auth_session_user_idx").on(table.userId)],
);

export const authAccounts = pgTable(
  "auth_account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", {
      withTimezone: true,
    }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", {
      withTimezone: true,
    }),
    scope: text("scope"),
    password: text("password"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index("auth_account_user_idx").on(table.userId)],
);

export const authVerifications = pgTable(
  "auth_verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index("auth_verification_identifier_idx").on(table.identifier)],
);

export const branches = pgTable(
  "branches",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    universityName: varchar("university_name", { length: 180 }).notNull(),
    branchName: varchar("branch_name", { length: 180 }).notNull(),
    slug: varchar("slug", { length: 80 }).notNull().unique(),
    status: branchStatusEnum("status").notNull().default("pending"),
    logoAssetId: uuid("logo_asset_id"),
    primaryColor: varchar("primary_color", { length: 7 }).notNull().default("#153A50"),
    accentColor: varchar("accent_color", { length: 7 }).notNull().default("#29B7A5"),
    defaultLanguage: varchar("default_language", { length: 2 }).notNull().default("ar"),
    settings: jsonb("settings").$type<Record<string, unknown>>().notNull().default({}),
    createdBy: text("created_by").references(() => authUsers.id, {
      onDelete: "set null",
    }),
    approvedBy: text("approved_by").references(() => authUsers.id, {
      onDelete: "set null",
    }),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index("branches_status_idx").on(table.status)],
);

export const platformAdmins = pgTable("platform_admins", {
  userId: text("user_id")
    .primaryKey()
    .references(() => authUsers.id, { onDelete: "cascade" }),
  createdAt: createdAt(),
});

export const branchApplications = pgTable(
  "branch_applications",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    universityName: varchar("university_name", { length: 180 }).notNull(),
    representativeName: varchar("representative_name", { length: 160 }).notNull(),
    representativeUserId: text("representative_user_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "restrict" }),
    status: requestStatusEnum("status").notNull().default("pending"),
    branchId: uuid("branch_id").references(() => branches.id, {
      onDelete: "set null",
    }),
    reviewedBy: text("reviewed_by").references(() => authUsers.id, {
      onDelete: "set null",
    }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    reviewNote: text("review_note"),
    createdAt: createdAt(),
  },
  (table) => [
    index("branch_applications_status_created_idx").on(table.status, table.createdAt),
    index("branch_applications_user_idx").on(table.representativeUserId),
  ],
);

export const branchMemberships = pgTable(
  "branch_memberships",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    branchId: uuid("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "restrict" }),
    userId: text("user_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "restrict" }),
    role: branchRoleEnum("role").notNull().default("member"),
    status: membershipStatusEnum("status").notNull().default("pending"),
    accessAfterExit: boolean("access_after_exit").notNull().default(true),
    studentNumber: varchar("student_number", { length: 80 }),
    officialName: varchar("official_name", { length: 180 }).notNull(),
    universityEmail: varchar("university_email", { length: 254 }),
    profileFields: jsonb("profile_fields")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    joinedAt: timestamp("joined_at", { withTimezone: true }),
    withdrawnAt: timestamp("withdrawn_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("branch_membership_user_unique").on(table.branchId, table.userId),
    uniqueIndex("branch_student_number_unique")
      .on(table.branchId, table.studentNumber)
      .where(sql`${table.studentNumber} is not null`),
    index("branch_membership_status_idx").on(table.branchId, table.status),
    index("branch_membership_role_idx").on(table.branchId, table.role),
  ],
);

export const profileChangeRequests = pgTable(
  "profile_change_requests",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    branchId: uuid("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "restrict" }),
    membershipId: uuid("membership_id")
      .notNull()
      .references(() => branchMemberships.id, { onDelete: "restrict" }),
    requestedBy: text("requested_by")
      .notNull()
      .references(() => authUsers.id, { onDelete: "restrict" }),
    changes: jsonb("changes")
      .$type<Record<string, { before: unknown; after: unknown }>>()
      .notNull(),
    status: requestStatusEnum("status").notNull().default("pending"),
    reviewedBy: text("reviewed_by").references(() => authUsers.id, {
      onDelete: "set null",
    }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    reviewNote: text("review_note"),
    createdAt: createdAt(),
  },
  (table) => [index("profile_change_branch_status_idx").on(table.branchId, table.status)],
);

export const seasons = pgTable(
  "seasons",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    branchId: uuid("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "restrict" }),
    name: varchar("name", { length: 120 }).notNull(),
    startsOn: timestamp("starts_on", { withTimezone: true }).notNull(),
    endsOn: timestamp("ends_on", { withTimezone: true }).notNull(),
    status: seasonStatusEnum("status").notNull().default("active"),
    isLocked: boolean("is_locked").notNull().default(false),
    allowMultipleActive: boolean("allow_multiple_active").notNull().default(false),
    createdBy: text("created_by").references(() => authUsers.id, {
      onDelete: "set null",
    }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("seasons_branch_status_idx").on(table.branchId, table.status),
    check("seasons_date_range_check", sql`${table.endsOn} > ${table.startsOn}`),
  ],
);

export const seasonCommittees = pgTable(
  "season_committees",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    branchId: uuid("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "restrict" }),
    seasonId: uuid("season_id")
      .notNull()
      .references(() => seasons.id, { onDelete: "restrict" }),
    nameAr: varchar("name_ar", { length: 140 }).notNull(),
    nameEn: varchar("name_en", { length: 140 }),
    descriptionAr: text("description_ar"),
    descriptionEn: text("description_en"),
    color: varchar("color", { length: 7 }).notNull().default("#29B7A5"),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("season_committee_name_unique").on(table.seasonId, table.nameAr),
    index("season_committee_branch_season_idx").on(table.branchId, table.seasonId),
  ],
);

export const committeeMemberships = pgTable(
  "committee_memberships",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    branchId: uuid("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "restrict" }),
    seasonId: uuid("season_id")
      .notNull()
      .references(() => seasons.id, { onDelete: "restrict" }),
    committeeId: uuid("committee_id")
      .notNull()
      .references(() => seasonCommittees.id, { onDelete: "restrict" }),
    userId: text("user_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "restrict" }),
    position: committeePositionEnum("position").notNull().default("member"),
    status: membershipStatusEnum("status").notNull().default("active"),
    joinedAt: timestamp("joined_at", { withTimezone: true }).notNull().defaultNow(),
    endedAt: timestamp("ended_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("committee_membership_unique").on(table.committeeId, table.userId),
    uniqueIndex("one_head_per_committee_idx")
      .on(table.committeeId)
      .where(sql`${table.position} = 'head' and ${table.status} = 'active'`),
    uniqueIndex("one_committee_head_per_season_idx")
      .on(table.seasonId, table.userId)
      .where(sql`${table.position} = 'head' and ${table.status} = 'active'`),
    index("committee_membership_user_idx").on(table.branchId, table.seasonId, table.userId),
  ],
);

export const committeeJoinRequests = pgTable(
  "committee_join_requests",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    branchId: uuid("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "restrict" }),
    seasonId: uuid("season_id")
      .notNull()
      .references(() => seasons.id, { onDelete: "restrict" }),
    committeeId: uuid("committee_id")
      .notNull()
      .references(() => seasonCommittees.id, { onDelete: "restrict" }),
    userId: text("user_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "restrict" }),
    status: requestStatusEnum("status").notNull().default("pending"),
    reviewedBy: text("reviewed_by").references(() => authUsers.id, {
      onDelete: "set null",
    }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("one_pending_committee_request_idx")
      .on(table.committeeId, table.userId)
      .where(sql`${table.status} = 'pending'`),
    index("committee_request_branch_status_idx").on(table.branchId, table.status),
  ],
);

export const eventTypes = pgTable(
  "event_types",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    branchId: uuid("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "restrict" }),
    nameAr: varchar("name_ar", { length: 100 }).notNull(),
    nameEn: varchar("name_en", { length: 100 }),
    color: varchar("color", { length: 7 }).notNull().default("#29B7A5"),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: createdAt(),
  },
  (table) => [uniqueIndex("event_type_branch_name_unique").on(table.branchId, table.nameAr)],
);

export const events = pgTable(
  "events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    branchId: uuid("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "restrict" }),
    seasonId: uuid("season_id")
      .notNull()
      .references(() => seasons.id, { onDelete: "restrict" }),
    committeeId: uuid("committee_id").references(() => seasonCommittees.id, {
      onDelete: "set null",
    }),
    eventTypeId: uuid("event_type_id").references(() => eventTypes.id, {
      onDelete: "set null",
    }),
    titleAr: varchar("title_ar", { length: 200 }).notNull(),
    titleEn: varchar("title_en", { length: 200 }),
    descriptionAr: text("description_ar"),
    descriptionEn: text("description_en"),
    mode: eventModeEnum("mode").notNull().default("onsite"),
    location: text("location"),
    meetingUrl: text("meeting_url"),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    registrationOpensAt: timestamp("registration_opens_at", { withTimezone: true }),
    registrationClosesAt: timestamp("registration_closes_at", { withTimezone: true }),
    registrationCloseMode: varchar("registration_close_mode", { length: 16 })
      .notNull()
      .default("manual"),
    attendanceToken: varchar("attendance_token", { length: 64 }).notNull().unique(),
    allowGuests: boolean("allow_guests").notNull().default(false),
    approvalMode: approvalModeEnum("approval_mode").notNull().default("both"),
    attendanceApproverRoles: jsonb("attendance_approver_roles")
      .$type<string[]>()
      .notNull()
      .default(["council", "supervisor"]),
    hours: numeric("hours", { precision: 8, scale: 2 }).notNull().default("0"),
    status: eventStatusEnum("status").notNull().default("draft"),
    createdBy: text("created_by").references(() => authUsers.id, {
      onDelete: "set null",
    }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("events_branch_season_start_idx").on(table.branchId, table.seasonId, table.startsAt),
    index("events_branch_status_idx").on(table.branchId, table.status),
    check("event_date_range_check", sql`${table.endsAt} > ${table.startsAt}`),
    check("event_hours_nonnegative", sql`${table.hours} >= 0`),
  ],
);

export const eventFormFields = pgTable(
  "event_form_fields",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    fieldKey: varchar("field_key", { length: 80 }).notNull(),
    labelAr: varchar("label_ar", { length: 140 }).notNull(),
    labelEn: varchar("label_en", { length: 140 }),
    fieldType: varchar("field_type", { length: 24 }).notNull().default("text"),
    isRequired: boolean("is_required").notNull().default(false),
    options: jsonb("options").$type<string[]>().notNull().default([]),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: createdAt(),
  },
  (table) => [uniqueIndex("event_form_field_key_unique").on(table.eventId, table.fieldKey)],
);

export const eventApprovals = pgTable(
  "event_approvals",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    branchId: uuid("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "restrict" }),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    stage: varchar("stage", { length: 16 }).notNull(),
    status: requestStatusEnum("status").notNull().default("pending"),
    requestedAt: timestamp("requested_at", { withTimezone: true }).notNull().defaultNow(),
    reviewedBy: text("reviewed_by").references(() => authUsers.id, {
      onDelete: "set null",
    }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    evidenceAssetId: uuid("evidence_asset_id"),
    note: text("note"),
  },
  (table) => [index("event_approval_event_stage_idx").on(table.eventId, table.stage)],
);

export const eventRegistrations = pgTable(
  "event_registrations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    branchId: uuid("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "restrict" }),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    userId: text("user_id").references(() => authUsers.id, {
      onDelete: "set null",
    }),
    guestName: varchar("guest_name", { length: 180 }),
    guestEmail: varchar("guest_email", { length: 254 }),
    guestPhone: varchar("guest_phone", { length: 40 }),
    formAnswers: jsonb("form_answers")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    status: varchar("status", { length: 16 }).notNull().default("registered"),
    registeredAt: timestamp("registered_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("event_registration_member_unique")
      .on(table.eventId, table.userId)
      .where(sql`${table.userId} is not null`),
    index("event_registrations_branch_event_idx").on(table.branchId, table.eventId),
    check(
      "event_registration_person_check",
      sql`(${table.userId} is not null and ${table.guestName} is null) or (${table.userId} is null and ${table.guestName} is not null)`,
    ),
  ],
);

export const eventAttendances = pgTable(
  "event_attendances",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    branchId: uuid("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "restrict" }),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    registrationId: uuid("registration_id")
      .notNull()
      .references(() => eventRegistrations.id, { onDelete: "restrict" }),
    captureMethod: varchar("capture_method", { length: 12 }).notNull(),
    status: attendanceStatusEnum("status").notNull().default("pending"),
    recordedBy: text("recorded_by").references(() => authUsers.id, {
      onDelete: "set null",
    }),
    approvedBy: text("approved_by").references(() => authUsers.id, {
      onDelete: "set null",
    }),
    checkedInAt: timestamp("checked_in_at", { withTimezone: true }).notNull().defaultNow(),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    note: text("note"),
  },
  (table) => [
    uniqueIndex("event_attendance_registration_unique").on(table.registrationId),
    index("event_attendance_branch_event_status_idx").on(table.branchId, table.eventId, table.status),
  ],
);

export const tasks = pgTable(
  "tasks",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    branchId: uuid("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "restrict" }),
    seasonId: uuid("season_id")
      .notNull()
      .references(() => seasons.id, { onDelete: "restrict" }),
    committeeId: uuid("committee_id").references(() => seasonCommittees.id, {
      onDelete: "set null",
    }),
    titleAr: varchar("title_ar", { length: 200 }).notNull(),
    titleEn: varchar("title_en", { length: 200 }),
    descriptionAr: text("description_ar"),
    descriptionEn: text("description_en"),
    hours: numeric("hours", { precision: 8, scale: 2 }).notNull().default("0"),
    dueAt: timestamp("due_at", { withTimezone: true }),
    allowLateSubmission: boolean("allow_late_submission").notNull().default(false),
    allowedSubmissionTypes: jsonb("allowed_submission_types")
      .$type<Array<"text" | "link" | "file">>()
      .notNull()
      .default(["text", "link", "file"]),
    status: taskStatusEnum("status").notNull().default("draft"),
    createdBy: text("created_by").references(() => authUsers.id, {
      onDelete: "set null",
    }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("tasks_branch_season_status_idx").on(table.branchId, table.seasonId, table.status),
    index("tasks_committee_idx").on(table.committeeId),
    check("task_hours_nonnegative", sql`${table.hours} >= 0`),
  ],
);

export const taskAssignments = pgTable(
  "task_assignments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    branchId: uuid("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "restrict" }),
    taskId: uuid("task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "restrict" }),
    status: assignmentStatusEnum("status").notNull().default("not_started"),
    assignedBy: text("assigned_by").references(() => authUsers.id, {
      onDelete: "set null",
    }),
    assignedAt: timestamp("assigned_at", { withTimezone: true }).notNull().defaultNow(),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("task_assignment_user_unique").on(table.taskId, table.userId),
    index("task_assignment_branch_user_status_idx").on(table.branchId, table.userId, table.status),
  ],
);

export const taskSubmissions = pgTable(
  "task_submissions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    assignmentId: uuid("assignment_id")
      .notNull()
      .references(() => taskAssignments.id, { onDelete: "cascade" }),
    versionNumber: integer("version_number").notNull(),
    textAnswer: text("text_answer"),
    links: jsonb("links").$type<string[]>().notNull().default([]),
    submittedAt: timestamp("submitted_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("task_submission_version_unique").on(table.assignmentId, table.versionNumber),
    index("task_submission_assignment_submitted_idx").on(table.assignmentId, table.submittedAt),
  ],
);

export const fileAssets = pgTable(
  "file_assets",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    branchId: uuid("branch_id").references(() => branches.id, { onDelete: "restrict" }),
    uploadedBy: text("uploaded_by").references(() => authUsers.id, {
      onDelete: "set null",
    }),
    storageKey: text("storage_key").notNull().unique(),
    originalName: varchar("original_name", { length: 255 }).notNull(),
    contentType: varchar("content_type", { length: 160 }).notNull(),
    sizeBytes: numeric("size_bytes", { precision: 20, scale: 0 }).notNull(),
    checksum: varchar("checksum", { length: 128 }),
    category: varchar("category", { length: 32 }).notNull().default("submission"),
    createdAt: createdAt(),
  },
  (table) => [index("file_assets_branch_category_idx").on(table.branchId, table.category)],
);

export const taskSubmissionFiles = pgTable(
  "task_submission_files",
  {
    submissionId: uuid("submission_id")
      .notNull()
      .references(() => taskSubmissions.id, { onDelete: "cascade" }),
    fileId: uuid("file_id")
      .notNull()
      .references(() => fileAssets.id, { onDelete: "restrict" }),
    createdAt: createdAt(),
  },
  (table) => [uniqueIndex("task_submission_file_unique").on(table.submissionId, table.fileId)],
);

export const taskReviews = pgTable(
  "task_reviews",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    branchId: uuid("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "restrict" }),
    submissionId: uuid("submission_id")
      .notNull()
      .references(() => taskSubmissions.id, { onDelete: "cascade" }),
    reviewerId: text("reviewer_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "restrict" }),
    decision: reviewDecisionEnum("decision").notNull(),
    comment: text("comment"),
    createdAt: createdAt(),
  },
  (table) => [
    index("task_reviews_submission_idx").on(table.submissionId, table.createdAt),
    check(
      "revision_requires_comment",
      sql`${table.decision} != 'revision_requested' or length(trim(coalesce(${table.comment}, ''))) > 0`,
    ),
  ],
);

export const hourLedger = pgTable(
  "hour_ledger",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    branchId: uuid("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "restrict" }),
    seasonId: uuid("season_id")
      .notNull()
      .references(() => seasons.id, { onDelete: "restrict" }),
    userId: text("user_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "restrict" }),
    kind: hourEntryKindEnum("kind").notNull(),
    delta: numeric("delta", { precision: 8, scale: 2 }).notNull(),
    sourceType: varchar("source_type", { length: 24 }),
    sourceId: uuid("source_id"),
    reason: text("reason"),
    createdBy: text("created_by").references(() => authUsers.id, {
      onDelete: "set null",
    }),
    approvedBy: text("approved_by").references(() => authUsers.id, {
      onDelete: "set null",
    }),
    createdAt: createdAt(),
  },
  (table) => [
    index("hour_ledger_member_season_idx").on(table.branchId, table.seasonId, table.userId),
    index("hour_ledger_source_idx").on(table.sourceType, table.sourceId),
    uniqueIndex("hour_ledger_reversal_source_unique")
      .on(table.branchId, table.sourceId)
      .where(sql`${table.kind} = 'reversal' and ${table.sourceType} = 'hour_ledger_reversal'`),
    check("hour_delta_nonzero", sql`${table.delta} <> 0`),
    check(
      "manual_hour_change_needs_reason",
      sql`${table.kind} != 'manual_adjustment' or length(trim(coalesce(${table.reason}, ''))) > 0`,
    ),
  ],
);

export const certificateTemplates = pgTable(
  "certificate_templates",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    branchId: uuid("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "restrict" }),
    seasonId: uuid("season_id").references(() => seasons.id, { onDelete: "set null" }),
    nameAr: varchar("name_ar", { length: 160 }).notNull(),
    nameEn: varchar("name_en", { length: 160 }),
    recipientType: certificateRecipientEnum("recipient_type").notNull(),
    backgroundAssetId: uuid("background_asset_id").references(() => fileAssets.id, {
      onDelete: "set null",
    }),
    selectedFields: jsonb("selected_fields").$type<string[]>().notNull().default([]),
    fieldLayout: jsonb("field_layout").$type<Record<string, unknown>>().notNull().default({}),
    minHours: numeric("min_hours", { precision: 8, scale: 2 }),
    isActive: boolean("is_active").notNull().default(true),
    createdBy: text("created_by").references(() => authUsers.id, {
      onDelete: "set null",
    }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index("certificate_templates_branch_recipient_idx").on(table.branchId, table.recipientType)],
);

export const certificates = pgTable(
  "certificates",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    branchId: uuid("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "restrict" }),
    seasonId: uuid("season_id")
      .notNull()
      .references(() => seasons.id, { onDelete: "restrict" }),
    templateId: uuid("template_id")
      .notNull()
      .references(() => certificateTemplates.id, { onDelete: "restrict" }),
    userId: text("user_id").references(() => authUsers.id, { onDelete: "restrict" }),
    guestRegistrationId: uuid("guest_registration_id").references(() => eventRegistrations.id, {
      onDelete: "restrict",
    }),
    recipientName: varchar("recipient_name", { length: 180 }).notNull(),
    status: certificateStatusEnum("status").notNull().default("pending_approval"),
    approvedBy: text("approved_by").references(() => authUsers.id, {
      onDelete: "set null",
    }),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    generatedAssetId: uuid("generated_asset_id").references(() => fileAssets.id, {
      onDelete: "set null",
    }),
    dataSnapshot: jsonb("data_snapshot").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: createdAt(),
    issuedAt: timestamp("issued_at", { withTimezone: true }),
  },
  (table) => [
    index("certificates_branch_season_status_idx").on(table.branchId, table.seasonId, table.status),
    uniqueIndex("certificate_template_season_member_unique")
      .on(table.templateId, table.seasonId, table.userId)
      .where(sql`${table.userId} is not null`),
    uniqueIndex("certificate_template_guest_unique")
      .on(table.templateId, table.guestRegistrationId)
      .where(sql`${table.guestRegistrationId} is not null`),
    check(
      "certificate_recipient_check",
      sql`(${table.userId} is not null and ${table.guestRegistrationId} is null) or (${table.userId} is null and ${table.guestRegistrationId} is not null)`,
    ),
  ],
);

export const branchSubscriptions = pgTable(
  "branch_subscriptions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    branchId: uuid("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "restrict" }),
    durationMonths: integer("duration_months").notNull(),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    status: subscriptionStatusEnum("status").notNull().default("active"),
    suspendedAt: timestamp("suspended_at", { withTimezone: true }),
    suspendedBy: text("suspended_by").references(() => authUsers.id, {
      onDelete: "set null",
    }),
    reminderForEndAt: timestamp("reminder_for_end_at", { withTimezone: true }),
    createdBy: text("created_by").references(() => authUsers.id, {
      onDelete: "set null",
    }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("one_subscription_per_branch_idx").on(table.branchId),
    index("subscription_end_status_idx").on(table.status, table.endsAt),
    check("subscription_months_positive", sql`${table.durationMonths} > 0`),
    check("subscription_date_range_check", sql`${table.endsAt} > ${table.startsAt}`),
  ],
);

export const subscriptionRenewals = pgTable(
  "subscription_renewals",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    branchId: uuid("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "restrict" }),
    subscriptionId: uuid("subscription_id")
      .notNull()
      .references(() => branchSubscriptions.id, { onDelete: "restrict" }),
    durationMonths: integer("duration_months").notNull(),
    previousEndAt: timestamp("previous_end_at", { withTimezone: true }).notNull(),
    newEndAt: timestamp("new_end_at", { withTimezone: true }).notNull(),
    recordedBy: text("recorded_by")
      .notNull()
      .references(() => authUsers.id, { onDelete: "restrict" }),
    paymentReference: text("payment_reference"),
    note: text("note"),
    createdAt: createdAt(),
  },
  (table) => [index("subscription_renewals_branch_created_idx").on(table.branchId, table.createdAt)],
);

export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    branchId: uuid("branch_id").references(() => branches.id, { onDelete: "restrict" }),
    userId: text("user_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    channel: notificationChannelEnum("channel").notNull(),
    category: varchar("category", { length: 40 }).notNull(),
    titleAr: varchar("title_ar", { length: 180 }).notNull(),
    titleEn: varchar("title_en", { length: 180 }),
    bodyAr: text("body_ar").notNull(),
    bodyEn: text("body_en"),
    readAt: timestamp("read_at", { withTimezone: true }),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    deliveryError: text("delivery_error"),
    createdAt: createdAt(),
  },
  (table) => [
    index("notifications_user_unread_idx").on(table.userId, table.readAt, table.createdAt),
    index("notifications_branch_created_idx").on(table.branchId, table.createdAt),
  ],
);

export const activityLogs = pgTable(
  "activity_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    branchId: uuid("branch_id").references(() => branches.id, { onDelete: "restrict" }),
    actorUserId: text("actor_user_id").references(() => authUsers.id, {
      onDelete: "set null",
    }),
    action: varchar("action", { length: 80 }).notNull(),
    entityType: varchar("entity_type", { length: 80 }).notNull(),
    entityId: text("entity_id"),
    beforeData: jsonb("before_data").$type<Record<string, unknown>>(),
    afterData: jsonb("after_data").$type<Record<string, unknown>>(),
    ipAddress: varchar("ip_address", { length: 64 }),
    createdAt: createdAt(),
  },
  (table) => [
    index("activity_logs_branch_created_idx").on(table.branchId, table.createdAt),
    index("activity_logs_actor_created_idx").on(table.actorUserId, table.createdAt),
  ],
);

export const authSchema = {
  user: authUsers,
  session: authSessions,
  account: authAccounts,
  verification: authVerifications,
};

