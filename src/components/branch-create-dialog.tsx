"use client";

import { Plus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useLanguage } from "@/components/language-provider";

type MemberOption = { userId: string; name: string };
type CustomEventField = { fieldKey: string; labelAr: string; labelEn: string; fieldType: "text" | "textarea" | "number" | "email" | "url" | "select"; isRequired: boolean; optionsText: string };

export function BranchCreateDialog({
  slug,
  kind,
  seasonId,
  members,
  committeeHead = false,
}: {
  slug: string;
  kind: "event" | "task";
  seasonId?: string;
  members: MemberOption[];
  committeeHead?: boolean;
}) {
  const router = useRouter();
  const { locale } = useLanguage();
  const ar = locale === "ar";
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [assignToAll, setAssignToAll] = useState(true);
  const [selectedUsers, setSelectedUsers] = useState<string[]>([]);
  const [approverRoles, setApproverRoles] = useState<string[]>(["council", "supervisor"]);
  const [customEventFields, setCustomEventFields] = useState<CustomEventField[]>([]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!seasonId) {
      setError(ar ? "لازم يكون فيه موسم نشط من إعدادات الفرع." : "Create an active season in branch settings first.");
      return;
    }
    setLoading(true);
    const form = new FormData(event.currentTarget);
    const text = (name: string) => String(form.get(name) ?? "").trim();
    const number = (name: string) => Number(form.get(name));
    const date = (name: string) => text(name) ? new Date(text(name)).toISOString() : undefined;

    const body = kind === "event" ? {
      seasonId,
      titleAr: text("titleAr"),
      titleEn: text("titleEn") || undefined,
      descriptionAr: text("descriptionAr") || undefined,
      mode: text("mode"),
      location: text("location") || undefined,
      meetingUrl: text("meetingUrl") || undefined,
      startsAt: date("startsAt"),
      endsAt: date("endsAt"),
      registrationCloseMode: text("registrationCloseMode"),
      registrationClosesAt: date("registrationClosesAt"),
      allowGuests: form.get("allowGuests") === "on",
      formFields: customEventFields.map((field) => ({
        fieldKey: field.fieldKey, labelAr: field.labelAr, labelEn: field.labelEn || undefined, fieldType: field.fieldType,
        isRequired: field.isRequired, options: field.fieldType === "select" ? field.optionsText.split(",").map((option) => option.trim()).filter(Boolean) : [],
      })),
      approvalMode: text("approvalMode"),
      attendanceApproverRoles: approverRoles,
      hours: number("hours"),
      status: "awaiting_approval",
    } : {
      seasonId,
      titleAr: text("titleAr"),
      titleEn: text("titleEn") || undefined,
      descriptionAr: text("descriptionAr") || undefined,
      hours: number("hours"),
      dueAt: date("dueAt"),
      allowLateSubmission: form.get("allowLateSubmission") === "on",
      allowedSubmissionTypes: ["text", "link", "file"],
      assignToAll,
      userIds: assignToAll ? [] : selectedUsers,
      status: "published",
    };

    try {
      const response = await fetch(`/api/b/${slug}/${kind === "event" ? "events" : "tasks"}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) {
        setError(result.error ?? (ar ? "تعذر حفظ البيانات." : "Could not save this record."));
        return;
      }
      setOpen(false);
      router.refresh();
    } catch {
      setError(ar ? "تعذر الاتصال بالفرع." : "Could not connect to the branch.");
    } finally {
      setLoading(false);
    }
  }

  const label = kind === "event" ? (ar ? "إيفنت جديد" : "New event") : (ar ? "مهمة جديدة" : "New task");
  return <>
    <button type="button" className="button button-primary" onClick={() => setOpen(true)}><Plus size={16} />{label}</button>
    {open && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(false); }}>
      <section className="create-modal" role="dialog" aria-modal="true" aria-labelledby="create-heading" dir={locale === "ar" ? "rtl" : "ltr"}>
        <header className="create-modal-head"><div><span className="panel-kicker">{ar ? "مساحة الفرع" : "Branch workspace"}</span><h2 id="create-heading">{label}</h2></div><button className="icon-button" type="button" aria-label={ar ? "إغلاق" : "Close"} onClick={() => setOpen(false)}><X size={17} /></button></header>
        <form className="create-form" onSubmit={(event) => void submit(event)}>
          <label>{ar ? "العنوان بالعربي" : "Arabic title"}<input name="titleAr" required minLength={2} maxLength={200} /></label>
          <label>{ar ? "العنوان بالإنجليزي (اختياري)" : "English title (optional)"}<input name="titleEn" maxLength={200} /></label>
          <label>{ar ? "الوصف" : "Description"}<textarea name="descriptionAr" rows={3} maxLength={10000} /></label>
          <div className="create-form-row">
            <label>{ar ? "الساعات" : "Hours"}<input name="hours" type="number" min="0" max="1000" step="0.25" defaultValue="1" required /></label>
            {kind === "event" ? <label>{ar ? "طريقة الحضور" : "Format"}<select name="mode" defaultValue="onsite"><option value="onsite">{ar ? "حضوري" : "Onsite"}</option><option value="online">{ar ? "أونلاين" : "Online"}</option><option value="hybrid">{ar ? "هجين" : "Hybrid"}</option></select></label> : <label>{ar ? "موعد التسليم (اختياري)" : "Due date (optional)"}<input name="dueAt" type="datetime-local" /></label>}
          </div>

          {kind === "event" ? <>
            <div className="create-form-row"><label>{ar ? "بداية الإيفنت" : "Starts at"}<input name="startsAt" type="datetime-local" required /></label><label>{ar ? "نهاية الإيفنت" : "Ends at"}<input name="endsAt" type="datetime-local" required /></label></div>
            <label>{ar ? "المكان" : "Location"}<input name="location" maxLength={1000} /></label>
            <label>{ar ? "رابط الاجتماع" : "Meeting URL"}<input name="meetingUrl" type="url" /></label>
            <div className="create-form-row"><label>{ar ? "اعتماد الإيفنت" : "Approval route"}<select name="approvalMode" defaultValue="both"><option value="internal">{ar ? "داخلي" : "Internal"}</option><option value="external">{ar ? "اعتماد الكلية" : "College"}</option><option value="both">{ar ? "الاتنين" : "Both"}</option></select></label><label>{ar ? "قفل التسجيل" : "Registration closing"}<select name="registrationCloseMode" defaultValue="manual"><option value="manual">{ar ? "يدوي" : "Manual"}</option><option value="date">{ar ? "بتاريخ" : "By date"}</option></select></label></div>
            <label>{ar ? "موعد إغلاق التسجيل (لو اخترت بتاريخ)" : "Registration closes at (if date based)"}<input name="registrationClosesAt" type="datetime-local" /></label>
            <div className="approver-options"><span>{ar ? "مين يعتمد الحضور؟" : "Who can approve attendance?"}</span>{["council", "supervisor", "committee_head", "branch_admin"].map((role) => <label key={role}><input type="checkbox" checked={approverRoles.includes(role)} onChange={(event) => setApproverRoles((current) => event.target.checked ? [...current, role] : current.filter((item) => item !== role))} />{roleLabel(role, ar)}</label>)}</div>
            <label className="check-line"><input name="allowGuests" type="checkbox" />{ar ? "السماح بتسجيل الضيوف" : "Allow guest registration"}</label>
            <div className="event-fields-builder"><div className="event-fields-builder-heading"><div><strong>{ar ? "حقول نموذج التسجيل" : "Registration form fields"}</strong><small>{ar ? "أضف أسئلة خاصة بالإيفنت، وكل فرع يحدد بيانات التسجيل." : "Add event-specific questions to the registration form."}</small></div><button className="button button-secondary" type="button" onClick={() => setCustomEventFields((current) => [...current, { fieldKey: `field_${crypto.randomUUID().replaceAll("-", "")}`, labelAr: "", labelEn: "", fieldType: "text", isRequired: false, optionsText: "" }])}><Plus size={13} />{ar ? "إضافة سؤال" : "Add field"}</button></div>{customEventFields.map((field) => <div className="event-custom-field" key={field.fieldKey}><label>{ar ? "السؤال بالعربي" : "Arabic label"}<input value={field.labelAr} onChange={(event) => setCustomEventFields((current) => current.map((item) => item.fieldKey === field.fieldKey ? { ...item, labelAr: event.target.value } : item))} required maxLength={140} /></label><label>{ar ? "السؤال بالإنجليزي" : "English label"}<input value={field.labelEn} onChange={(event) => setCustomEventFields((current) => current.map((item) => item.fieldKey === field.fieldKey ? { ...item, labelEn: event.target.value } : item))} maxLength={140} /></label><label>{ar ? "النوع" : "Type"}<select value={field.fieldType} onChange={(event) => setCustomEventFields((current) => current.map((item) => item.fieldKey === field.fieldKey ? { ...item, fieldType: event.target.value as CustomEventField["fieldType"] } : item))}><option value="text">{ar ? "نص قصير" : "Short text"}</option><option value="textarea">{ar ? "نص طويل" : "Long text"}</option><option value="number">{ar ? "رقم" : "Number"}</option><option value="email">Email</option><option value="url">URL</option><option value="select">{ar ? "اختيار" : "Select"}</option></select></label>{field.fieldType === "select" && <label>{ar ? "الاختيارات مفصولة بفاصلة" : "Options separated by commas"}<input value={field.optionsText} onChange={(event) => setCustomEventFields((current) => current.map((item) => item.fieldKey === field.fieldKey ? { ...item, optionsText: event.target.value } : item))} required /></label>}<label className="check-line"><input type="checkbox" checked={field.isRequired} onChange={(event) => setCustomEventFields((current) => current.map((item) => item.fieldKey === field.fieldKey ? { ...item, isRequired: event.target.checked } : item))} />{ar ? "إجباري" : "Required"}</label><button className="icon-button" type="button" aria-label={ar ? "حذف السؤال" : "Remove field"} onClick={() => setCustomEventFields((current) => current.filter((item) => item.fieldKey !== field.fieldKey))}><X size={14} /></button></div>)}</div>
          </> : <>
            {!committeeHead && <div className="assignment-options"><label className="check-line"><input type="checkbox" checked={assignToAll} onChange={(event) => setAssignToAll(event.target.checked)} />{ar ? "تعيين المهمة لكل أعضاء الفرع" : "Assign to the whole branch"}</label>{!assignToAll && <select multiple value={selectedUsers} onChange={(event) => setSelectedUsers(Array.from(event.target.selectedOptions, (option) => option.value))} aria-label={ar ? "اختيار الأعضاء" : "Choose members"}>{members.map((member) => <option key={member.userId} value={member.userId}>{member.name}</option>)}</select>}</div>}
            {committeeHead && <div className="signed-in-note">{ar ? "هتتعيّن المهمة لأعضاء لجنتك فقط." : "This task will be assigned only within your committee."}</div>}
            <label className="check-line"><input name="allowLateSubmission" type="checkbox" />{ar ? "السماح بالتسليم بعد الموعد" : "Allow late submissions"}</label>
          </>}

          {error && <div className="form-error" role="alert">{error}</div>}
          <footer className="create-modal-actions"><button type="button" className="button button-secondary" onClick={() => setOpen(false)}>{ar ? "إلغاء" : "Cancel"}</button><button type="submit" className="button button-primary" disabled={loading}>{loading ? (ar ? "جارٍ الحفظ..." : "Saving...") : (ar ? "حفظ" : "Save")}</button></footer>
        </form>
      </section>
    </div>}
  </>;
}

function roleLabel(role: string, ar: boolean) {
  if (!ar) return role.replaceAll("_", " ");
  return ({ council: "المجلس", supervisor: "المشرف", committee_head: "رئيس اللجنة", branch_admin: "مسؤول الفرع" } as Record<string, string>)[role] ?? role;
}
