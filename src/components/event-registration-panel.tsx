"use client";

import { CalendarDays, Check, Clock3, ExternalLink, MapPin, Video } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useLanguage } from "@/components/language-provider";
import { ThemeToggle } from "@/components/theme-toggle";

type FormField = { fieldKey: string; labelAr: string; labelEn: string | null; fieldType: string; isRequired: boolean; options: string[] };

export function EventRegistrationPanel({
  slug,
  branchName,
  event,
  fields,
  memberAvailable,
  memberName,
  memberRegistered,
  guestAvailable,
}: {
  slug: string;
  branchName: string;
  event: { id: string; titleAr: string; titleEn: string | null; descriptionAr: string | null; descriptionEn: string | null; startsAt: string; endsAt: string; mode: string; location: string | null; meetingUrl: string | null; hours: string; registrationOpensAt: string | null; registrationClosesAt: string | null; registrationCloseMode: string };
  fields: FormField[];
  memberAvailable: boolean;
  memberName: string | null;
  memberRegistered: boolean;
  guestAvailable: boolean;
}) {
  const router = useRouter();
  const { locale, direction } = useLanguage();
  const ar = locale === "ar";
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [memberDone, setMemberDone] = useState(memberRegistered);
  const [guestDone, setGuestDone] = useState(false);

  function formAnswers(form: HTMLFormElement) {
    const data = new FormData(form);
    return Object.fromEntries(fields.map((field) => [field.fieldKey, String(data.get(field.fieldKey) ?? "").trim()]));
  }

  async function registerMember(eventForm: FormEvent<HTMLFormElement>) {
    eventForm.preventDefault(); setBusy(true); setNotice("");
    try {
      const response = await fetch(`/api/b/${slug}/events/${event.id}/registrations`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ formAnswers: formAnswers(eventForm.currentTarget) }) });
      const result = await response.json() as { error?: string };
      if (!response.ok) { setNotice(registrationError(result.error, ar)); return; }
      setMemberDone(true); setNotice(ar ? "اتسجلت في الإيفنت. امسح QR يوم الفعالية عشان تثبت حضورك." : "Registration complete. Scan the event QR on the day to check in.");
      router.refresh();
    } catch { setNotice(ar ? "تعذر الاتصال بالفرع." : "Could not connect to the branch."); }
    finally { setBusy(false); }
  }

  async function registerGuest(eventForm: FormEvent<HTMLFormElement>) {
    eventForm.preventDefault(); setBusy(true); setNotice("");
    try {
      const form = eventForm.currentTarget;
      const data = new FormData(form);
      const guestEmail = String(data.get("guestEmail") ?? "").trim();
      const guestPhone = String(data.get("guestPhone") ?? "").trim();
      const response = await fetch(`/api/public/b/${slug}/events/${event.id}/registrations`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ guestName: String(data.get("guestName") ?? "").trim(), ...(guestEmail ? { guestEmail } : {}), ...(guestPhone ? { guestPhone } : {}), formAnswers: formAnswers(form) }) });
      const result = await response.json() as { error?: string };
      if (!response.ok) { setNotice(registrationError(result.error, ar)); return; }
      setGuestDone(true); setNotice(ar ? "اتسجلت بيانات الضيف. هتتأكد المشاركة من الفرع يوم الإيفنت." : "Guest registration saved. The branch will confirm attendance during the event.");
      form.reset();
    } catch { setNotice(ar ? "تعذر الاتصال بالفرع." : "Could not connect to the branch."); }
    finally { setBusy(false); }
  }

  function customFields() {
    return fields.map((field) => <label className="event-registration-field" key={field.fieldKey}>{ar ? field.labelAr : field.labelEn || field.labelAr}{field.isRequired && <span> *</span>}{field.fieldType === "textarea" ? <textarea name={field.fieldKey} required={field.isRequired} rows={3} /> : field.fieldType === "select" ? <select name={field.fieldKey} required={field.isRequired}><option value="">{ar ? "اختر" : "Choose"}</option>{field.options.map((option) => <option key={option} value={option}>{option}</option>)}</select> : <input name={field.fieldKey} type={field.fieldType === "number" ? "number" : field.fieldType === "email" ? "email" : field.fieldType === "url" ? "url" : "text"} required={field.isRequired} />}</label>);
  }

  const title = ar ? event.titleAr : event.titleEn || event.titleAr;
  const description = ar ? event.descriptionAr : event.descriptionEn || event.descriptionAr;
  const startsAt = new Date(event.startsAt).toLocaleString(ar ? "ar-EG" : "en-US", { dateStyle: "long", timeStyle: "short" });
  const endsAt = new Date(event.endsAt).toLocaleString(ar ? "ar-EG" : "en-US", { dateStyle: "long", timeStyle: "short" });
  return <main className="event-registration-page" dir={direction}>
    <header className="event-registration-top"><Link href={`/b/${slug}`} className="event-back-link">{ar ? "دخول الفرع" : "Branch login"}</Link><span className="brand-mark"><span>IEEE</span><i /></span><strong>{branchName}</strong><ThemeToggle /></header>
    <section className="event-registration-hero surface-card"><span className="welcome-kicker"><CalendarDays size={14} />{ar ? "إيفنت الفرع" : "Branch event"}</span><h1>{title}</h1>{description && <p>{description}</p>}<div className="event-registration-meta"><span><Clock3 size={14} />{startsAt} — {endsAt}</span><span>{event.mode}</span><span>{event.hours} {ar ? "ساعة" : "hours"}</span>{event.location && <span><MapPin size={14} />{event.location}</span>}{event.meetingUrl && <a href={event.meetingUrl} target="_blank" rel="noreferrer"><Video size={14} />{ar ? "رابط الاجتماع" : "Meeting link"}<ExternalLink size={12} /></a>}</div></section>
    {notice && <div className="settings-success" role="status">{notice}</div>}
    <div className="event-registration-panels">
      {memberAvailable && <article className="surface-card event-registration-card"><span className="welcome-kicker">{ar ? "تسجيل عضو الفرع" : "Branch member registration"}</span><h2>{memberName ? (ar ? `أهلًا ${memberName}` : `Welcome, ${memberName}`) : (ar ? "التسجيل بالفرع" : "Register with the branch")}</h2>{memberDone ? <div className="event-registration-done"><Check size={18} /><span>{ar ? "أنت مسجل في الإيفنت." : "You are registered for this event."}</span><small>{ar ? "يوم الفعالية امسح QR المعروض من منظمي الإيفنت لتسجيل حضورك." : "Scan the QR displayed by the event organizers to check in."}</small></div> : <form className="event-registration-form" onSubmit={(form) => void registerMember(form)}>{customFields()}<button className="button button-primary" type="submit" disabled={busy}>{busy ? (ar ? "جارٍ التسجيل..." : "Registering...") : (ar ? "تأكيد التسجيل" : "Confirm registration")}</button></form>}</article>}
      {guestAvailable && <article className="surface-card event-registration-card"><span className="welcome-kicker">{ar ? "تسجيل ضيف" : "Guest registration"}</span><h2>{ar ? "التسجيل كضيف" : "Register as a guest"}</h2>{guestDone ? <div className="event-registration-done"><Check size={18} /><span>{ar ? "تم استلام تسجيلك." : "Your registration was received."}</span><small>{ar ? "سيتم تسجيل الحضور يدويًا بواسطة الفرع." : "The branch will record your attendance manually."}</small></div> : <form className="event-registration-form" onSubmit={(form) => void registerGuest(form)}><label className="event-registration-field">{ar ? "الاسم" : "Name"}<input name="guestName" required minLength={2} maxLength={180} /></label><label className="event-registration-field">{ar ? "الإيميل (اختياري)" : "Email (optional)"}<input name="guestEmail" type="email" maxLength={254} /></label><label className="event-registration-field">{ar ? "رقم الهاتف (اختياري)" : "Phone (optional)"}<input name="guestPhone" maxLength={40} /></label>{customFields()}<button className="button button-primary" type="submit" disabled={busy}>{busy ? (ar ? "جارٍ التسجيل..." : "Registering...") : (ar ? "تسجيل كضيف" : "Register as guest")}</button></form>}</article>}
      {!memberAvailable && !guestAvailable && <div className="surface-card collection-empty"><strong>{ar ? "التسجيل غير متاح حاليًا" : "Registration is not available"}</strong><p>{ar ? "التسجيل مقفول أو الإيفنت غير منشور." : "Registration is closed or this event is not published."}</p></div>}
    </div>
  </main>;
}

function registrationError(error: string | undefined, ar: boolean) {
  if (error === "REGISTRATION_NOT_OPEN" || error === "REGISTRATION_CLOSED" || error === "GUEST_REGISTRATION_CLOSED") return ar ? "فترة التسجيل مش مفتوحة حاليًا." : "Registration is not open right now.";
  if (error === "INVALID_FORM_ANSWERS") return ar ? "راجع الحقول المطلوبة أو صيغة الإجابات." : "Check the required fields and answer formats.";
  if (error === "GUEST_REGISTRATION_DISABLED") return ar ? "تسجيل الضيوف غير مفعّل لهذا الفرع." : "Guest registration is disabled for this branch.";
  return error ?? (ar ? "تعذر إكمال التسجيل." : "Could not complete registration.");
}
