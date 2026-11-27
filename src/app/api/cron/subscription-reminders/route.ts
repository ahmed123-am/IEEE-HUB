import { and, eq, gt, inArray, isNull, lte, ne, or } from "drizzle-orm";
import { db } from "@/db";
import { authUsers, branchMemberships, branchSubscriptions, branches, notifications, platformAdmins } from "@/db/schema";
import { normalizeBranchSettings } from "@/lib/branch-settings";
import { sendEmail } from "@/lib/email";

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) return Response.json({ error: "FORBIDDEN" }, { status: 403 });

  const now = new Date();
  const reminderWindowEnd = new Date(now.getTime() + 10 * 24 * 60 * 60 * 1000);
  const dueSubscriptions = await db.select({
    id: branchSubscriptions.id,
    branchId: branchSubscriptions.branchId,
    endsAt: branchSubscriptions.endsAt,
    branchName: branches.branchName,
    universityName: branches.universityName,
    slug: branches.slug,
    settings: branches.settings,
  }).from(branchSubscriptions).innerJoin(branches, eq(branches.id, branchSubscriptions.branchId))
    .where(and(inArray(branchSubscriptions.status, ["active", "suspended"]), gt(branchSubscriptions.endsAt, now), lte(branchSubscriptions.endsAt, reminderWindowEnd), or(isNull(branchSubscriptions.reminderForEndAt), ne(branchSubscriptions.reminderForEndAt, branchSubscriptions.endsAt))));

  let sent = 0;
  for (const subscription of dueSubscriptions) {
    const [claimed] = await db.update(branchSubscriptions).set({ reminderForEndAt: subscription.endsAt, updatedAt: now })
      .where(and(eq(branchSubscriptions.id, subscription.id), or(isNull(branchSubscriptions.reminderForEndAt), ne(branchSubscriptions.reminderForEndAt, subscription.endsAt))))
      .returning({ id: branchSubscriptions.id });
    if (!claimed) continue;

    const representatives = await db.select({ userId: branchMemberships.userId, email: authUsers.email })
      .from(branchMemberships).innerJoin(authUsers, eq(authUsers.id, branchMemberships.userId))
      .where(and(eq(branchMemberships.branchId, subscription.branchId), eq(branchMemberships.role, "branch_admin"), eq(branchMemberships.status, "active")));
    const owners = await db.select({ userId: platformAdmins.userId, email: authUsers.email }).from(platformAdmins).innerJoin(authUsers, eq(authUsers.id, platformAdmins.userId));
    const envOwnerEmails = (process.env.PLATFORM_ADMIN_EMAILS ?? "").split(",").map((email) => email.trim()).filter(Boolean);
    const configuredOwners = envOwnerEmails.length ? await db.select({ userId: authUsers.id, email: authUsers.email }).from(authUsers).where(inArray(authUsers.email, envOwnerEmails)) : [];
    const recipients = new Map([...representatives, ...owners, ...configuredOwners].map((recipient) => [recipient.userId, recipient]));
    const expiryDate = new Intl.DateTimeFormat("ar-EG", { dateStyle: "long" }).format(subscription.endsAt);
    const englishDate = new Intl.DateTimeFormat("en-US", { dateStyle: "long" }).format(subscription.endsAt);
    const titleAr = "اشتراك فرع IEEE قرب ينتهي";
    const titleEn = "IEEE branch subscription is nearing expiry";
    const bodyAr = `اشتراك ${subscription.universityName} ينتهي في ${expiryDate}. راجع حالة التجديد من لوحة مسؤول المنصة.`;
    const bodyEn = `${subscription.universityName} subscription ends on ${englishDate}. Review renewal in the platform dashboard.`;
    const notificationSettings = normalizeBranchSettings(subscription.settings).notifications;
    if (notificationSettings.inApp && recipients.size) await db.insert(notifications).values([...recipients.keys()].map((userId) => ({
      branchId: subscription.branchId, userId, channel: "in_app" as const, category: "subscription_due", titleAr, titleEn, bodyAr, bodyEn,
    })));

    const branchEmailEnabled = notificationSettings.email;
    const ownerEmails = owners.map((owner) => owner.email);
    const representativeEmails = branchEmailEnabled ? representatives.map((representative) => representative.email) : [];
    const emails = [...new Set([...ownerEmails, ...envOwnerEmails, ...representativeEmails])];
    const origin = process.env.NEXT_PUBLIC_APP_URL ?? process.env.BETTER_AUTH_URL ?? "http://localhost:3000";
    for (const email of emails) {
      try {
        await sendEmail({
          to: email,
          subject: `${titleEn}: ${subscription.universityName}`,
          text: `${bodyEn}\n${origin}/platform\n\n${bodyAr}`,
          html: `<div style="font-family:Arial,sans-serif;color:#143245"><h2>${titleEn}</h2><p>${bodyEn}</p><p><a href="${origin}/platform">Open platform dashboard</a></p><hr><p dir="rtl">${bodyAr}</p></div>`,
        });
      } catch (error) {
        console.error("Subscription reminder email failed", { branchId: subscription.branchId, email, error: error instanceof Error ? error.message : "unknown" });
      }
    }
    sent += 1;
  }

  return Response.json({ remindersSent: sent });
}
