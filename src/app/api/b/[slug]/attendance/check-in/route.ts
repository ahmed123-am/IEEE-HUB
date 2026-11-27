import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { eventAttendances, eventRegistrations, events } from "@/db/schema";
import { apiError, getBranchBySlug, requireBranchAccess } from "@/lib/permissions";

const checkInSchema = z.object({ token: z.string().length(64) });

export async function POST(request: Request, context: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await context.params;
    const branch = await getBranchBySlug(slug);
    if (!branch) return Response.json({ error: "BRANCH_UNAVAILABLE" }, { status: 404 });
    const access = await requireBranchAccess(branch.id, true);
    const parsed = checkInSchema.safeParse(await request.json());
    if (!parsed.success) return Response.json({ error: "INVALID_QR" }, { status: 400 });
    const [event] = await db.select().from(events).where(and(eq(events.branchId, branch.id), eq(events.attendanceToken, parsed.data.token))).limit(1);
    if (!event || event.status !== "published") return Response.json({ error: "EVENT_NOT_OPEN" }, { status: 409 });
    const [registration] = await db.select().from(eventRegistrations)
      .where(and(eq(eventRegistrations.eventId, event.id), eq(eventRegistrations.userId, access.session!.user.id))).limit(1);
    if (!registration) return Response.json({ error: "REGISTRATION_REQUIRED" }, { status: 403 });
    const [existing] = await db.select({ id: eventAttendances.id }).from(eventAttendances)
      .where(eq(eventAttendances.registrationId, registration.id)).limit(1);
    if (existing) return Response.json({ error: "ATTENDANCE_ALREADY_RECORDED" }, { status: 409 });
    const [attendance] = await db.insert(eventAttendances).values({
      branchId: branch.id,
      eventId: event.id,
      registrationId: registration.id,
      captureMethod: "qr",
      recordedBy: access.session!.user.id,
    }).returning();
    return Response.json({ attendance }, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
