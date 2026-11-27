"use client";

import { Award, Check, Download, FilePlus2, Printer, RotateCcw, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { useLanguage } from "@/components/language-provider";

type CertificateField = "recipientName" | "studentNumber" | "recipientRole" | "branchName" | "universityName" | "seasonName" | "hours" | "issueDate";
type CertificateTemplate = { id: string; nameAr: string; nameEn: string | null; recipientType: string; seasonId: string | null; backgroundAssetId: string | null; selectedFields: CertificateField[]; minHours: string | null; isActive: boolean };
type CertificateRecord = { id: string; seasonId: string; templateId: string; userId: string | null; guestRegistrationId: string | null; recipientName: string; status: string; generatedAssetId: string | null; dataSnapshot: Record<string, unknown>; createdAt: string; issuedAt: string | null; templateName: string; recipientType: string };
type SeasonRecord = { id: string; name: string; status: string; startsOn: string };
type EventRecord = { id: string; title: string; titleEn: string | null; seasonId: string; status: string; startsAt: string };

const fieldOptions: Array<{ key: CertificateField; ar: string; en: string }> = [
  { key: "recipientName", ar: "اسم المستلم", en: "Recipient name" }, { key: "studentNumber", ar: "الرقم الجامعي", en: "Student number" },
  { key: "recipientRole", ar: "الصفة", en: "Role" }, { key: "branchName", ar: "اسم الفرع", en: "Branch name" },
  { key: "universityName", ar: "اسم الجامعة", en: "University name" }, { key: "seasonName", ar: "الموسم", en: "Season" },
  { key: "hours", ar: "الساعات", en: "Hours" }, { key: "issueDate", ar: "تاريخ الإصدار", en: "Issue date" },
];
const recipientOptions = ["student", "committee_head", "council", "supervisor", "guest"] as const;

export function BranchCertificatesPanel({ slug, role, readOnly = false, activeSeasonId }: { slug: string; role: string; readOnly?: boolean; activeSeasonId?: string }) {
  const router = useRouter();
  const { locale, direction } = useLanguage();
  const ar = locale === "ar";
  const canManage = !readOnly && ["branch_admin", "supervisor", "council"].includes(role);
  const [templates, setTemplates] = useState<CertificateTemplate[]>([]);
  const [certificates, setCertificates] = useState<CertificateRecord[]>([]);
  const [seasons, setSeasons] = useState<SeasonRecord[]>([]);
  const [events, setEvents] = useState<EventRecord[]>([]);
  const [seasonId, setSeasonId] = useState(activeSeasonId ?? "");
  const [templateId, setTemplateId] = useState("");
  const [eventId, setEventId] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [showTemplateForm, setShowTemplateForm] = useState(false);
  const [selectedFields, setSelectedFields] = useState<CertificateField[]>(["recipientName", "branchName", "universityName", "seasonName", "issueDate"]);
  const [recipientType, setRecipientType] = useState<(typeof recipientOptions)[number]>("student");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const requests = [fetch(`/api/b/${slug}/certificate-templates`, { cache: "no-store" }), fetch(`/api/b/${slug}/certificates`, { cache: "no-store" })];
      if (canManage) requests.push(fetch(`/api/b/${slug}/seasons`, { cache: "no-store" }), fetch(`/api/b/${slug}/events`, { cache: "no-store" }));
      const responses = await Promise.all(requests);
      const templateResult = await responses[0].json() as { templates?: CertificateTemplate[]; error?: string };
      const certificateResult = await responses[1].json() as { certificates?: CertificateRecord[]; error?: string };
      if (!responses[0].ok || !responses[1].ok) setNotice(templateResult.error ?? certificateResult.error ?? (ar ? "تعذر تحميل الشهادات." : "Could not load certificates."));
      setTemplates(templateResult.templates ?? []);
      setCertificates(certificateResult.certificates ?? []);
      if (canManage && responses.length > 3) {
        const seasonResult = await responses[2].json() as { seasons?: SeasonRecord[] };
        const eventResult = await responses[3].json() as { events?: EventRecord[] };
        const nextSeasons = seasonResult.seasons ?? [];
        setSeasons(nextSeasons);
        setEvents(eventResult.events ?? []);
        setSeasonId((current) => current || nextSeasons.find((season) => season.status === "active")?.id || nextSeasons[0]?.id || "");
      }
      if (templateResult.templates?.length) setTemplateId((current) => current || templateResult.templates!.find((item) => item.isActive)?.id || "");
    } catch {
      setNotice(ar ? "تعذر الاتصال بالفرع." : "Could not connect to the branch.");
    } finally {
      setLoading(false);
    }
  }, [ar, canManage, slug]);

  useEffect(() => { void load(); }, [load]);

  const selectedTemplate = useMemo(() => templates.find((item) => item.id === templateId), [templateId, templates]);
  const eligibleEvents = events.filter((event) => event.seasonId === seasonId && event.status === "published");

  function changeSeason(nextSeasonId: string) {
    setSeasonId(nextSeasonId);
    setEventId("");
  }

  async function createTemplate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy("template"); setNotice("");
    try {
      let backgroundAssetId: string | undefined;
      const file = form.get("background");
      if (file instanceof File && file.size > 0) {
        const upload = new FormData(); upload.set("category", "certificate_template"); upload.set("file", file);
        const uploadResponse = await fetch(`/api/b/${slug}/files`, { method: "POST", body: upload });
        const uploaded = await uploadResponse.json() as { file?: { id: string }; error?: string };
        if (!uploadResponse.ok || !uploaded.file) { setNotice(uploaded.error ?? (ar ? "تعذر رفع القالب." : "Could not upload the template.")); return; }
        backgroundAssetId = uploaded.file.id;
      }
      const minHoursRaw = String(form.get("minHours") ?? "").trim();
      const response = await fetch(`/api/b/${slug}/certificate-templates`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nameAr: form.get("nameAr"), nameEn: form.get("nameEn") || undefined, recipientType, seasonId: seasonId || undefined, backgroundAssetId, selectedFields, minHours: minHoursRaw ? Number(minHoursRaw) : null }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) { setNotice(result.error ?? (ar ? "تعذر حفظ القالب." : "Could not save the template.")); return; }
      setNotice(ar ? "اتحفظ قالب الشهادة." : "Certificate template saved.");
      setShowTemplateForm(false);
      await load();
      router.refresh();
    } catch {
      setNotice(ar ? "تعذر الاتصال بالفرع." : "Could not connect to the branch.");
    } finally { setBusy(null); }
  }

  async function generate() {
    if (!selectedTemplate || !seasonId) return;
    if (selectedTemplate.recipientType === "guest" && !eligibleEvents.some((event) => event.id === eventId)) return;
    setBusy("generate"); setNotice("");
    try {
      const response = await fetch(`/api/b/${slug}/certificates/generate`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ templateId: selectedTemplate.id, seasonId, eventId: selectedTemplate.recipientType === "guest" ? eventId : undefined }),
      });
      const result = await response.json() as { created?: number; error?: string };
      if (!response.ok) { setNotice(result.error ?? (ar ? "تعذر إنشاء الشهادات." : "Could not generate certificates.")); return; }
      setNotice(result.created ? (ar ? `اتجهزت ${result.created} شهادة للمراجعة.` : `${result.created} certificates are ready for review.`) : (ar ? "مفيش مستلمين مستوفين للاختيار ده." : "No recipients match this template."));
      await load();
      router.refresh();
    } catch { setNotice(ar ? "تعذر الاتصال بالفرع." : "Could not connect to the branch."); }
    finally { setBusy(null); }
  }

  async function review(certificate: CertificateRecord, decision: "approve" | "revoke") {
    setBusy(certificate.id); setNotice("");
    try {
      const response = await fetch(`/api/b/${slug}/certificates/${certificate.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ decision }) });
      const result = await response.json() as { error?: string };
      if (!response.ok) { setNotice(result.error ?? (ar ? "تعذر تحديث الشهادة." : "Could not update the certificate.")); return; }
      setNotice(decision === "approve" ? (ar ? "اتعتمدت الشهادة وبقت جاهزة للطباعة." : "Certificate approved and ready to print.") : (ar ? "اترفض إصدار الشهادة." : "Certificate issuance was rejected."));
      await load(); router.refresh();
    } catch { setNotice(ar ? "تعذر الاتصال بالفرع." : "Could not connect to the branch."); }
    finally { setBusy(null); }
  }

  async function toggleTemplate(template: CertificateTemplate) {
    setBusy(template.id);
    setNotice("");
    try {
      const response = await fetch(`/api/b/${slug}/certificate-templates/${template.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ isActive: !template.isActive }) });
      const result = await response.json() as { error?: string };
      if (!response.ok) { setNotice(result.error ?? (ar ? "تعذر تحديث القالب." : "Could not update template.")); return; }
      await load();
      router.refresh();
    } catch {
      setNotice(ar ? "تعذر الاتصال بالفرع." : "Could not connect to the branch.");
    } finally { setBusy(null); }
  }

  function recipientLabel(type: string) {
    const labels: Record<string, [string, string]> = { student: ["طالب", "Student"], committee_head: ["رئيس لجنة", "Committee head"], council: ["مجلس", "Council"], supervisor: ["مشرف", "Supervisor"], guest: ["ضيف", "Guest"] };
    return labels[type]?.[ar ? 0 : 1] ?? type;
  }
  function statusLabel(status: string) {
    const labels: Record<string, [string, string]> = { pending_approval: ["بانتظار الاعتماد", "Pending approval"], issued: ["صادرة", "Issued"], revoked: ["مرفوضة / ملغاة", "Revoked"] };
    return labels[status]?.[ar ? 0 : 1] ?? status;
  }

  return <section className="certificates-page" dir={direction}>
    <div className="collection-heading"><div><span className="welcome-kicker">{ar ? "إنشاء واعتماد" : "Create and approve"}</span><h1>{ar ? "الشهادات" : "Certificates"}</h1><p>{ar ? "قوالب مختلفة لكل فئة، مع اعتماد منفصل لكل مستلم وإمكانية الطباعة." : "Separate templates by recipient type, individual approval, and print-ready certificates."}</p></div><button className="button button-secondary" onClick={() => void load()}><RotateCcw size={15} />{ar ? "تحديث" : "Refresh"}</button></div>
    {readOnly && <div className="settings-success">{ar ? "عرض فقط" : "View only"}</div>}
    {notice && <div className="settings-success" role="status">{notice}</div>}
    {canManage && <>
      <div className="certificate-admin-grid">
        <article className="surface-card certificate-admin-card"><span className="welcome-kicker">{ar ? "الخطوة الأولى" : "First step"}</span><h2>{ar ? "قوالب الشهادات" : "Certificate templates"}</h2><p>{ar ? "ارفع صورة للشهادة أو ملف Word فيه الحقول بالشكل {{recipientName}} و{{hours}}. ملف Word ينتج نسخة منفصلة لكل مستلم." : "Upload a certificate image or a Word template using fields like {{recipientName}} and {{hours}}. Word templates produce a personalized file for each recipient."}</p><button className="button button-primary" onClick={() => setShowTemplateForm((open) => !open)}><FilePlus2 size={15} />{ar ? "قالب جديد" : "New template"}</button>
          {showTemplateForm && <form className="certificate-template-form" onSubmit={(event) => void createTemplate(event)}><label>{ar ? "اسم القالب" : "Template name"}<input name="nameAr" required minLength={2} maxLength={160} placeholder={ar ? "شهادة إتمام الموسم" : "Season completion certificate"} /></label><label>{ar ? "الاسم بالإنجليزية (اختياري)" : "English name (optional)"}<input name="nameEn" maxLength={160} /></label><label>{ar ? "نوع المستلم" : "Recipient type"}<select value={recipientType} onChange={(event) => setRecipientType(event.target.value as typeof recipientType)}>{recipientOptions.map((type) => <option key={type} value={type}>{recipientLabel(type)}</option>)}</select></label><label>{ar ? "الموسم" : "Season"}<select value={seasonId} onChange={(event) => changeSeason(event.target.value)}><option value="">{ar ? "أي موسم" : "Any season"}</option>{seasons.map((season) => <option key={season.id} value={season.id}>{season.name}</option>)}</select></label><label>{ar ? "حد أدنى للساعات (اختياري)" : "Minimum hours (optional)"}<input name="minHours" type="number" min="0" step="0.25" placeholder={ar ? "اتركه فارغًا بدون حد" : "Leave blank for no minimum"} /></label><label>{ar ? "ملف التصميم (اختياري)" : "Design file (optional)"}<input name="background" type="file" accept=".png,.jpg,.jpeg,.webp,.docx" /></label><div className="certificate-field-picker"><strong>{ar ? "البيانات اللي تظهر" : "Fields to include"}</strong>{fieldOptions.map((field) => <label key={field.key}><input type="checkbox" checked={selectedFields.includes(field.key)} onChange={(event) => setSelectedFields((current) => event.target.checked ? [...current, field.key] : current.filter((item) => item !== field.key))} />{ar ? field.ar : field.en}</label>)}</div><div className="certificate-form-actions"><button className="button button-primary" type="submit" disabled={busy === "template" || selectedFields.length === 0}>{busy === "template" ? (ar ? "جارٍ الحفظ..." : "Saving...") : (ar ? "حفظ القالب" : "Save template")}</button><button className="button button-secondary" type="button" onClick={() => setShowTemplateForm(false)}>{ar ? "إلغاء" : "Cancel"}</button></div></form>}
          <div className="certificate-template-list">{templates.map((template) => <div className="certificate-template-row" key={template.id}><span className="collection-avatar"><Award size={16} /></span><div><strong>{ar ? template.nameAr : template.nameEn || template.nameAr}</strong><small>{recipientLabel(template.recipientType)}{template.minHours ? ` · ${template.minHours}h minimum` : ` · ${ar ? "بدون حد ساعات" : "No hour minimum"}`}</small></div><span className={`collection-status ${template.isActive ? "state-active" : "state-inactive"}`}>{template.isActive ? (ar ? "نشط" : "Active") : (ar ? "متوقف" : "Inactive")}</span><button className="button button-secondary" disabled={busy === template.id} onClick={() => void toggleTemplate(template)}>{template.isActive ? (ar ? "إيقاف" : "Deactivate") : (ar ? "تفعيل" : "Activate")}</button></div>)}</div>
        </article>
        <article className="surface-card certificate-admin-card"><span className="welcome-kicker">{ar ? "الخطوة الثانية" : "Second step"}</span><h2>{ar ? "إنشاء شهادات الموسم" : "Generate season certificates"}</h2><p>{ar ? "المنصة تختار المستلمين حسب الدور وحد الساعات، ثم تعرض كل شهادة للمجلس لاعتمادها منفردة." : "Recipients are selected by role and optional hour threshold, then each certificate goes to the council for individual approval."}</p><label>{ar ? "الموسم" : "Season"}<select value={seasonId} onChange={(event) => changeSeason(event.target.value)}><option value="">{ar ? "اختر موسمًا" : "Choose a season"}</option>{seasons.map((season) => <option key={season.id} value={season.id}>{season.name}</option>)}</select></label><label>{ar ? "القالب" : "Template"}<select value={templateId} onChange={(event) => setTemplateId(event.target.value)}><option value="">{ar ? "اختر قالبًا" : "Choose a template"}</option>{templates.filter((template) => template.isActive).map((template) => <option key={template.id} value={template.id}>{ar ? template.nameAr : template.nameEn || template.nameAr} · {recipientLabel(template.recipientType)}</option>)}</select></label>{selectedTemplate?.recipientType === "guest" && <label>{ar ? "الإيفنت" : "Event"}<select value={eventId} onChange={(event) => setEventId(event.target.value)}><option value="">{ar ? "اختر إيفنتًا" : "Choose an event"}</option>{eligibleEvents.map((item) => <option key={item.id} value={item.id}>{ar ? item.title : item.titleEn || item.title}</option>)}</select></label>}<button className="button button-primary" disabled={!seasonId || !selectedTemplate || (selectedTemplate?.recipientType === "guest" && !eligibleEvents.some((item) => item.id === eventId)) || busy === "generate"} onClick={() => void generate()}><Award size={15} />{busy === "generate" ? (ar ? "جارٍ التجهيز..." : "Generating...") : (ar ? "تجهيز الشهادات للمراجعة" : "Prepare certificates for review")}</button></article>
      </div>
    </>}
    <div className="section-title-row certificate-list-heading"><h2>{ar ? "سجل الشهادات" : "Certificate records"}<span className="platform-count">{certificates.length}</span></h2></div>
    {loading ? <div className="surface-card settings-loading">{ar ? "جارٍ تحميل الشهادات..." : "Loading certificates..."}</div> : certificates.length === 0 ? <div className="surface-card collection-empty"><Award size={21} /><strong>{ar ? "لسه مفيش شهادات" : "No certificates yet"}</strong><p>{ar ? "القوالب المعتمدة هتظهر هنا بعد تجهيزها." : "Certificates will appear here after templates are set up."}</p></div> : <div className="surface-card certificate-record-list">{certificates.map((certificate) => <article className="certificate-record" key={certificate.id}><div className="collection-avatar"><Award size={16} /></div><div className="certificate-record-main"><strong>{certificate.recipientName}</strong><small>{certificate.templateName} · {recipientLabel(certificate.recipientType)}</small><small>{String(certificate.dataSnapshot.hours ?? 0)} {ar ? "ساعة" : "hours"}</small></div><span className={`collection-status state-${certificate.status}`}>{statusLabel(certificate.status)}</span><div className="certificate-record-actions">{canManage && certificate.status === "pending_approval" && <><button className="button button-primary" disabled={busy === certificate.id} onClick={() => void review(certificate, "approve")}><Check size={14} />{ar ? "اعتماد" : "Approve"}</button><button className="button button-secondary" disabled={busy === certificate.id} onClick={() => void review(certificate, "revoke")}><X size={14} />{ar ? "رفض" : "Reject"}</button></>}{certificate.status === "issued" && <><Link className="button button-secondary" href={certificate.guestRegistrationId ? `/certificate/${certificate.id}` : `/b/${slug}/certificates/${certificate.id}/print`}><Printer size={14} />{certificate.guestRegistrationId ? (ar ? "رابط الضيف" : "Guest link") : (ar ? "طباعة / PDF" : "Print / PDF")}</Link>{certificate.generatedAssetId && <a className="button button-secondary" href={certificate.guestRegistrationId ? `/api/certificate/${certificate.id}/download` : `/api/b/${slug}/files/${certificate.generatedAssetId}`}><Download size={14} />{ar ? "Word" : "Word"}</a>}</>}</div></article>)}</div>}
  </section>;
}
