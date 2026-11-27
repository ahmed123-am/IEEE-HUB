import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { notifications } from "@/db/schema";
import { getSession } from "@/lib/session";

export async function PATCH(_request: Request, context: { params: Promise<{ notificationId: string }> }) {
  const session = await getSession();
  if (!session?.user) return Response.json({ error: "UNAUTHENTICATED" }, { status: 401 });
  const { notificationId } = await context.params;
  const [updated] = await db.update(notifications).set({ readAt: new Date() })
    .where(and(eq(notifications.id, notificationId), eq(notifications.userId, session.user.id), isNull(notifications.readAt))).returning({ id: notifications.id });
  return Response.json({ updated: Boolean(updated) });
}
