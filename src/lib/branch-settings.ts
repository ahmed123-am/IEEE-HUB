export const branchRoleOptions = ["branch_admin", "supervisor", "council", "committee_head"] as const;
export type BranchRoleOption = (typeof branchRoleOptions)[number];

export type BranchSettings = {
  allowMultipleActiveSeasons: boolean;
  allowGuestRegistration: boolean;
  allowGuestAttendanceCertificates: boolean;
  eventApprovalMode: "internal" | "external" | "both";
  attendanceApproverRoles: BranchRoleOption[];
  registrationCloseMode: "manual" | "date";
  contentLanguage: "ar" | "en" | "both";
  profileEditApproverRoles: Array<"supervisor" | "council">;
  notifications: { inApp: boolean; email: boolean };
};

export const defaultBranchSettings: BranchSettings = {
  allowMultipleActiveSeasons: false,
  allowGuestRegistration: false,
  allowGuestAttendanceCertificates: false,
  eventApprovalMode: "both",
  attendanceApproverRoles: ["council", "supervisor"],
  registrationCloseMode: "manual",
  contentLanguage: "both",
  profileEditApproverRoles: ["council", "supervisor"],
  notifications: { inApp: true, email: true },
};

export function normalizeBranchSettings(value: unknown): BranchSettings {
  const stored = value && typeof value === "object" ? value as Partial<BranchSettings> : {};
  return {
    ...defaultBranchSettings,
    ...stored,
    attendanceApproverRoles: stored.attendanceApproverRoles?.length ? stored.attendanceApproverRoles : defaultBranchSettings.attendanceApproverRoles,
    profileEditApproverRoles: stored.profileEditApproverRoles?.length ? stored.profileEditApproverRoles : defaultBranchSettings.profileEditApproverRoles,
    notifications: { ...defaultBranchSettings.notifications, ...stored.notifications },
  };
}
