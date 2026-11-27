import { desc, eq, isNull, and } from "drizzle-orm";
import { db } from "@/db";
import { branches, notifications } from "@/db/schema";
import { getSession } from "@/lib/session";

export async function GET() {
  const session = await getSession();
  if (!session?.user) return Response.json({ error: "UNAUTHENTICATED" }, { status: 401 });
  const rows = await db.select({
    id: notifications.id,
    branchId: notifications.branchId,
    branchName: branches.branchName,
    category: notifications.category,
    titleAr: notifications.titleAr,
    titleEn: notifications.titleEn,
    bodyAr: notifications.bodyAr,
    bodyEn: notifications.bodyEn,
    createdAt: notifications.createdAt,
    readAt: notifications.readAt,
  }).from(notifications)
    .leftJoin(branches, eq(branches.id, notifications.branchId))
    .where(and(eq(notifications.userId, session.user.id), eq(notifications.channel, "in_app")))
    .orderBy(desc(notifications.createdAt)).limit(30);
  return Response.json({ notifications: rows, unreadCount: rows.filter((item) => item.readAt === null).length });
}
