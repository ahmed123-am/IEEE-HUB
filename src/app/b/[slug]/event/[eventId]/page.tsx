import { and, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { EventRegistrationPanel } from "@/components/event-registration-panel";
import { db } from "@/db";
import { eventFormFields, eventRegistrations, events } from "@/db/schema";
import { normalizeBranchSettings } from "@/lib/branch-settings";
import { getBranchViewerAccess, getBranchBySlug } from "@/lib/permissions";

export default async function EventRegistrationPage({ params }: PageProps<"/b/[slug]/event/[eventId]">) {
  const { slug, eventId } = await params;
  const branch = await getBranchBySlug(slug);
  if (!branch || branch.status !== "active") notFound();
  const [event] = await db.select().from(events).where(and(eq(events.id, eventId), eq(events.branchId, branch.id), eq(events.status, "published"))).limit(1);
  if (!event) notFound();
  const fields = await db.select({ fieldKey: eventFormFields.fieldKey, labelAr: eventFormFields.labelAr, labelEn: eventFormFields.labelEn, fieldType: eventFormFields.fieldType, isRequired: eventFormFields.isRequired, options: eventFormFields.options }).from(eventFormFields).where(eq(eventFormFields.eventId, event.id)).orderBy(eventFormFields.sortOrder);
  const access = await getBranchViewerAccess(branch.id);
  const memberAvailable = Boolean(access.session?.user && access.membership?.status === "active" && !access.subscriptionExpired && branch.status === "active");
  const [registration] = memberAvailable ? await db.select({ id: eventRegistrations.id }).from(eventRegistrations).where(and(eq(eventRegistrations.eventId, event.id), eq(eventRegistrations.userId, access.session!.user.id))).limit(1) : [];
  const settings = normalizeBranchSettings(branch.settings);
  return <EventRegistrationPanel slug={slug} branchName={branch.branchName} event={{ id: event.id, titleAr: event.titleAr, titleEn: event.titleEn, descriptionAr: event.descriptionAr, descriptionEn: event.descriptionEn, startsAt: event.startsAt.toISOString(), endsAt: event.endsAt.toISOString(), mode: event.mode, location: event.location, meetingUrl: event.meetingUrl, hours: event.hours, registrationOpensAt: event.registrationOpensAt?.toISOString() ?? null, registrationClosesAt: event.registrationClosesAt?.toISOString() ?? null, registrationCloseMode: event.registrationCloseMode }} fields={fields} memberAvailable={memberAvailable} memberName={access.membership?.officialName ?? null} memberRegistered={Boolean(registration)} guestAvailable={event.allowGuests && settings.allowGuestRegistration && branch.status === "active" && !access.subscriptionExpired} />;
}
