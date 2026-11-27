import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { branchSubscriptions, eventFormFields, eventRegistrations, events } from "@/db/schema";
import { getBranchBySlug } from "@/lib/permissions";
import { normalizeBranchSettings } from "@/lib/branch-settings";
import { validateEventFormAnswers } from "@/lib/event-forms";

const guestSchema = z.object({
  guestName: z.string().trim().min(2).max(180),
  guestEmail: z.string().trim().email().max(254).optional(),
  guestPhone: z.string().trim().max(40).optional(),
  formAnswers: z.record(z.string(), z.string().max(5000)).default({}),
});

export async function POST(request: Request, context: { params: Promise<{ slug: string; eventId: string }> }) {
  const { slug, eventId } = await context.params;
  const branch = await getBranchBySlug(slug);
  if (!branch || branch.status !== "active") return Response.json({ error: "BRANCH_UNAVAILABLE" }, { status: 404 });
  const [subscription] = await db.select({ status: branchSubscriptions.status, endsAt: branchSubscriptions.endsAt }).from(branchSubscriptions).where(eq(branchSubscriptions.branchId, branch.id)).limit(1);
  if (subscription && (subscription.status !== "active" || subscription.endsAt <= new Date())) return Response.json({ error: "BRANCH_READ_ONLY" }, { status: 423 });
  const parsed = guestSchema.safeParse(await request.json());
  if (!parsed.success) return Response.json({ error: "INVALID_INPUT", details: parsed.error.flatten() }, { status: 400 });
  const [event] = await db.select().from(events).where(and(eq(events.id, eventId), eq(events.branchId, branch.id))).limit(1);
  if (!event || event.status !== "published" || !event.allowGuests || !normalizeBranchSettings(branch.settings).allowGuestRegistration) return Response.json({ error: "GUEST_REGISTRATION_CLOSED" }, { status: 409 });
  const fields = await db.select({ fieldKey: eventFormFields.fieldKey, fieldType: eventFormFields.fieldType, isRequired: eventFormFields.isRequired, options: eventFormFields.options }).from(eventFormFields).where(eq(eventFormFields.eventId, event.id));
  const answerCheck = validateEventFormAnswers(fields, parsed.data.formAnswers);
  if (!answerCheck.valid) return Response.json({ error: "INVALID_FORM_ANSWERS", fieldKey: answerCheck.fieldKey }, { status: 400 });
  const now = new Date();
  if ((event.registrationOpensAt && event.registrationOpensAt > now) || (event.registrationCloseMode === "date" && (!event.registrationClosesAt || event.registrationClosesAt <= now))) {
    return Response.json({ error: "REGISTRATION_CLOSED" }, { status: 409 });
  }
  const input = parsed.data;
  const [registration] = await db.insert(eventRegistrations).values({
    branchId: branch.id,
    eventId: event.id,
    guestName: input.guestName,
    guestEmail: input.guestEmail ?? null,
    guestPhone: input.guestPhone ?? null,
    formAnswers: input.formAnswers,
  }).returning({ id: eventRegistrations.id, eventId: eventRegistrations.eventId, registeredAt: eventRegistrations.registeredAt });
  return Response.json({ registration }, { status: 201 });
}
