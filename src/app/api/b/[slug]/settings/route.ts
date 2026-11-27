import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { activityLogs, branches, seasons } from "@/db/schema";
import { normalizeBranchSettings } from "@/lib/branch-settings";
import { apiError, getBranchBySlug, getBranchViewerAccess, requireBranchAccess } from "@/lib/permissions";

const settingsSchema = z.object({
  branchName: z.string().trim().min(2).max(180).optional(),
  primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  defaultLanguage: z.enum(["ar", "en"]).optional(),
  settings: z.object({
    allowMultipleActiveSeasons: z.boolean().optional(),
    allowGuestRegistration: z.boolean().optional(),
    allowGuestAttendanceCertificates: z.boolean().optional(),
    eventApprovalMode: z.enum(["internal", "external", "both"]).optional(),
    attendanceApproverRoles: z.array(z.enum(["branch_admin", "supervisor", "council", "committee_head"])).min(1).optional(),
    registrationCloseMode: z.enum(["manual", "date"]).optional(),
    contentLanguage: z.enum(["ar", "en", "both"]).optional(),
    profileEditApproverRoles: z.array(z.enum(["supervisor", "council"])).min(1).optional(),
    notifications: z.object({ inApp: z.boolean(), email: z.boolean() }).optional(),
  }).optional(),
});

export async function GET(_request: Request, context: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await context.params;
    const branch = await getBranchBySlug(slug);
    if (!branch) return Response.json({ error: "BRANCH_UNAVAILABLE" }, { status: 404 });
    const access = await getBranchViewerAccess(branch.id);
    if (!access.session?.user || (!access.membership && !access.platformView)) return Response.json({ error: "FORBIDDEN" }, { status: 403 });
    if (!["branch_admin", "supervisor", "council", "platform_viewer"].includes(access.role ?? "")) return Response.json({ error: "FORBIDDEN" }, { status: 403 });
    return Response.json({
      branch: { id: branch.id, branchName: branch.branchName, universityName: branch.universityName, slug: branch.slug, primaryColor: branch.primaryColor, accentColor: branch.accentColor, defaultLanguage: branch.defaultLanguage },
      settings: normalizeBranchSettings(branch.settings),
    });
  } catch (error) {
    return apiError(error);
  }
}

export async function PATCH(request: Request, context: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await context.params;
    const branch = await getBranchBySlug(slug);
    if (!branch) return Response.json({ error: "BRANCH_UNAVAILABLE" }, { status: 404 });
    const access = await requireBranchAccess(branch.id, true);
    if (!["branch_admin", "supervisor", "council"].includes(access.role)) return Response.json({ error: "FORBIDDEN" }, { status: 403 });
    const parsed = settingsSchema.safeParse(await request.json());
    if (!parsed.success) return Response.json({ error: "INVALID_INPUT", details: parsed.error.flatten() }, { status: 400 });
    const beforeSettings = normalizeBranchSettings(branch.settings);
    const nextSettings = { ...beforeSettings, ...parsed.data.settings };
    if (parsed.data.settings?.notifications) nextSettings.notifications = { ...beforeSettings.notifications, ...parsed.data.settings.notifications };
    if (parsed.data.settings?.allowMultipleActiveSeasons === false && beforeSettings.allowMultipleActiveSeasons) {
      const activeSeasons = await db.select({ id: seasons.id }).from(seasons)
        .where(and(eq(seasons.branchId, branch.id), eq(seasons.status, "active")));
      if (activeSeasons.length > 1) return Response.json({ error: "CLOSE_EXTRA_SEASONS_FIRST" }, { status: 409 });
    }
    const updates = {
      branchName: parsed.data.branchName ?? branch.branchName,
      primaryColor: parsed.data.primaryColor ?? branch.primaryColor,
      accentColor: parsed.data.accentColor ?? branch.accentColor,
      defaultLanguage: parsed.data.defaultLanguage ?? branch.defaultLanguage,
      settings: nextSettings,
      updatedAt: new Date(),
    };
    const [updated] = await db.update(branches).set(updates).where(eq(branches.id, branch.id)).returning();
    await db.insert(activityLogs).values({
      branchId: branch.id,
      actorUserId: access.session!.user.id,
      action: "branch_settings_updated",
      entityType: "branch",
      entityId: branch.id,
      beforeData: { branchName: branch.branchName, primaryColor: branch.primaryColor, accentColor: branch.accentColor, settings: beforeSettings as unknown as Record<string, unknown> },
      afterData: { branchName: updated.branchName, primaryColor: updated.primaryColor, accentColor: updated.accentColor, settings: nextSettings as unknown as Record<string, unknown> },
    });
    return Response.json({ branch: updated, settings: nextSettings });
  } catch (error) {
    return apiError(error);
  }
}
