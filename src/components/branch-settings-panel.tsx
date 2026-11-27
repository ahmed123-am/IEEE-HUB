"use client";

import { Check, Lock, Plus, RotateCcw, Save, Unlock } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { useLanguage } from "@/components/language-provider";
import type { BranchSettings } from "@/lib/branch-settings";

type BranchProfile = { branchName: string; primaryColor: string; accentColor: string; defaultLanguage: "ar" | "en" };
type SeasonRecord = { id: string; name: string; startsOn: string; endsOn: string; status: "active" | "closed"; isLocked: boolean };
const blankSettings: BranchSettings = {
  allowMultipleActiveSeasons: false,
  allowGuestRegistration: false,
  allowGuestAttendanceCertificates: false,
  eventApprovalMode: "both",
  attendanceApproverRoles: ["council", "supervisor"],
  registrationCloseMode: "manual",
  contentLanguage: "both",
  profileEditApproverRoles: ["council", "supervisor"],
  notifications: { inApp: true, email: true },
};

export function BranchSettingsPanel({ slug, readOnly = false }: { slug: string; readOnly?: boolean }) {
  const { locale, direction } = useLanguage();
  const ar = locale === "ar";
  const [branch, setBranch] = useState<BranchProfile>({ branchName: "", primaryColor: "#153A50", accentColor: "#29B7A5", defaultLanguage: "ar" });
  const [settings, setSettings] = useState<BranchSettings>(blankSettings);
  const [seasons, setSeasons] = useState<SeasonRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [seasonFormOpen, setSeasonFormOpen] = useState(false);
  const [notice, setNotice] = useState("");

  async function load() {
    setLoading(true);
    try {
      const [settingsResponse, seasonsResponse] = await Promise.all([
        fetch(`/api/b/${slug}/settings`, { cache: "no-store" }),
        fetch(`/api/b/${slug}/seasons`, { cache: "no-store" }),
      ]);
      const settingsResult = await settingsResponse.json() as { branch?: BranchProfile; settings?: BranchSettings; error?: string };
      const seasonsResult = await seasonsResponse.json() as { seasons?: SeasonRecord[] };
      if (settingsResponse.ok && settingsResult.branch && settingsResult.settings) {
        setBranch(settingsResult.branch);
        setSettings(settingsResult.settings);
      } else setNotice(settingsResult.error ?? (ar ? "تعذر تحميل الإعدادات." : "Could not load settings."));
      if (seasonsResponse.ok) setSeasons(seasonsResult.seasons ?? []);
    } catch {
      setNotice(ar ? "تعذر الاتصال بالفرع." : "Could not connect to the branch.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, [slug]);

  function updateSetting<Key extends keyof BranchSettings>(key: Key, value: BranchSettings[Key]) {
    setSettings((current) => ({ ...current, [key]: value }));
  }

  async function saveSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setNotice("");
    try {
      const response = await fetch(`/api/b/${slug}/settings`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...branch, settings }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) {
        setNotice(result.error === "CLOSE_EXTRA_SEASONS_FIRST" ? (ar ? "اقفل المواسم الزائدة قبل إيقاف اختيار تعدد المواسم." : "Close extra seasons before disabling multiple active seasons.") : result.error ?? (ar ? "تعذر حفظ الإعدادات." : "Could not save settings."));
        return;
      }
      setNotice(ar ? "اتحفظت إعدادات الفرع." : "Branch settings saved.");
    } catch {
      setNotice(ar ? "تعذر الاتصال بالفرع." : "Could not connect to the branch.");
    } finally {
      setSaving(false);
    }
  }

  async function createSeason(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const name = String(form.get("name") ?? "").trim();
    const startsOn = String(form.get("startsOn") ?? "");
    const endsOn = String(form.get("endsOn") ?? "");
    const response = await fetch(`/api/b/${slug}/seasons`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, startsOn: new Date(`${startsOn}T00:00:00.000Z`).toISOString(), endsOn: new Date(`${endsOn}T23:59:59.000Z`).toISOString(), status: "active" }),
    });
    const result = await response.json() as { error?: string };
    if (!response.ok) {
      setNotice(result.error === "ANOTHER_ACTIVE_SEASON" ? (ar ? "في موسم نشط بالفعل. اقفله أو فعّل تعدد المواسم." : "There is already an active season. Close it or enable multiple seasons.") : result.error ?? (ar ? "تعذر إنشاء الموسم." : "Could not create the season."));
      return;
    }
    setSeasonFormOpen(false);
    setNotice(ar ? "اتضاف الموسم." : "Season added.");
    await load();
  }

  async function updateSeason(season: SeasonRecord, change: Partial<Pick<SeasonRecord, "status" | "isLocked">>) {
    const response = await fetch(`/api/b/${slug}/seasons/${season.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(change),
    });
    const result = await response.json() as { error?: string };
    if (!response.ok) {
      setNotice(result.error === "ANOTHER_ACTIVE_SEASON" ? (ar ? "في موسم نشط بالفعل." : "Another season is already active.") : result.error ?? (ar ? "تعذر تحديث الموسم." : "Could not update season."));
      return;
    }
    setNotice(ar ? "اتحدّث الموسم." : "Season updated.");
    await load();
  }

  const roleOptions = ["branch_admin", "supervisor", "council", "committee_head"] as const;
  return (
    <section className="settings-page" dir={direction}>
      <div className="collection-heading"><div><span className="welcome-kicker">{ar ? readOnly ? "عرض مسؤول المنصة" : "إدارة الفرع" : readOnly ? "Platform view" : "Branch administration"}</span><h1>{ar ? "إعدادات الفرع" : "Branch settings"}</h1><p>{ar ? "كل كلية تقدر تضبط قواعدها وطريقة إدارة موسمها." : "Each college can choose its own rules and season workflow."}</p></div><button className="button button-secondary" onClick={() => void load()}><RotateCcw size={15} />{ar ? "تحديث" : "Refresh"}</button></div>
      {notice && <div className={notice.includes("saved") || notice.includes("اتحفظ") || notice.includes("اتضاف") || notice.includes("اتحدّث") ? "settings-success" : "form-error"} role="status">{notice}</div>}
      {loading ? <div className="surface-card settings-loading">{ar ? "جارٍ تحميل الإعدادات..." : "Loading settings..."}</div> : <>
        <form className="settings-form" onSubmit={(event) => void saveSettings(event)}>
          <fieldset disabled={readOnly} className="settings-read-only-fields">
          <article className="surface-card settings-card">
            <div className="settings-card-heading"><h2>{ar ? "هوية الفرع" : "Branch identity"}</h2><p>{ar ? "الاسم اللي يظهر للأعضاء ورابط الدخول." : "The name shown to members and the branch login link."}</p></div>
            <div className="settings-fields">
              <label>{ar ? "اسم الفرع" : "Branch name"}<input value={branch.branchName} onChange={(event) => setBranch((current) => ({ ...current, branchName: event.target.value }))} required maxLength={180} /></label>
              <label>{ar ? "لغة الواجهة الافتراضية" : "Default interface language"}<select value={branch.defaultLanguage} onChange={(event) => setBranch((current) => ({ ...current, defaultLanguage: event.target.value as "ar" | "en" }))}><option value="ar">العربية</option><option value="en">English</option></select></label>
              <label>{ar ? "اللون الأساسي" : "Primary color"}<span className="color-input"><input type="color" value={branch.primaryColor} onChange={(event) => setBranch((current) => ({ ...current, primaryColor: event.target.value }))} /><code>{branch.primaryColor}</code></span></label>
              <label>{ar ? "اللون المميز" : "Accent color"}<span className="color-input"><input type="color" value={branch.accentColor} onChange={(event) => setBranch((current) => ({ ...current, accentColor: event.target.value }))} /><code>{branch.accentColor}</code></span></label>
              <label>{ar ? "لغة محتوى الفرع" : "Branch content language"}<select value={settings.contentLanguage} onChange={(event) => updateSetting("contentLanguage", event.target.value as BranchSettings["contentLanguage"])}><option value="ar">{ar ? "العربية" : "Arabic"}</option><option value="en">{ar ? "الإنجليزية" : "English"}</option><option value="both">{ar ? "الاتنين" : "Both"}</option></select></label>
            </div>
          </article>

          <article className="surface-card settings-card">
            <div className="settings-card-heading"><h2>{ar ? "قواعد الموسم والفعاليات" : "Season and event rules"}</h2><p>{ar ? "اختيارات مرنة للفرع، وتقدر تغيرها بعدين." : "Flexible branch choices that can be changed later."}</p></div>
            <label className="setting-toggle"><span><strong>{ar ? "السماح بأكتر من موسم نشط" : "Allow multiple active seasons"}</strong><small>{ar ? "لو مقفول، موسم واحد بس يفضل نشط." : "When off, only one season can be active."}</small></span><input type="checkbox" checked={settings.allowMultipleActiveSeasons} onChange={(event) => updateSetting("allowMultipleActiveSeasons", event.target.checked)} /></label>
            <label className="setting-toggle"><span><strong>{ar ? "تسجيل الضيوف في الإيفنتات" : "Allow event guest registration"}</strong><small>{ar ? "الضيف يُسجل حضوره فقط، من غير ساعات مهام." : "Guests get attendance records only, not task hours."}</small></span><input type="checkbox" checked={settings.allowGuestRegistration} onChange={(event) => updateSetting("allowGuestRegistration", event.target.checked)} /></label>
            <label className="setting-toggle"><span><strong>{ar ? "شهادة حضور للضيف" : "Guest attendance certificates"}</strong><small>{ar ? "إصدار شهادة حضور منفصلة للضيف." : "Allow a separate certificate for guests."}</small></span><input type="checkbox" checked={settings.allowGuestAttendanceCertificates} onChange={(event) => updateSetting("allowGuestAttendanceCertificates", event.target.checked)} /></label>
            <div className="settings-fields settings-fields-bottom">
              <label>{ar ? "اعتماد الإيفنت" : "Event approval flow"}<select value={settings.eventApprovalMode} onChange={(event) => updateSetting("eventApprovalMode", event.target.value as BranchSettings["eventApprovalMode"])}><option value="internal">{ar ? "داخلي" : "Internal"}</option><option value="external">{ar ? "إدارة الكلية" : "College administration"}</option><option value="both">{ar ? "الاتنين" : "Both"}</option></select></label>
              <label>{ar ? "إغلاق التسجيل" : "Registration closing"}<select value={settings.registrationCloseMode} onChange={(event) => updateSetting("registrationCloseMode", event.target.value as BranchSettings["registrationCloseMode"])}><option value="manual">{ar ? "يدوي" : "Manual"}</option><option value="date">{ar ? "بموعد محدد" : "At a set date"}</option></select></label>
            </div>
            <div className="settings-choice-group"><strong>{ar ? "الأدوار اللي تعتمد الحضور" : "Roles that approve attendance"}</strong><div className="settings-role-options">{roleOptions.map((role) => <label key={role}><input type="checkbox" checked={settings.attendanceApproverRoles.includes(role)} onChange={(event) => updateSetting("attendanceApproverRoles", event.target.checked ? [...settings.attendanceApproverRoles, role] : settings.attendanceApproverRoles.filter((item) => item !== role))} />{roleName(role, ar)}</label>)}</div></div>
            <div className="settings-choice-group"><strong>{ar ? "الأدوار اللي تعتمد تعديل بيانات العضو" : "Roles that approve profile changes"}</strong><div className="settings-role-options">{(["council", "supervisor"] as const).map((role) => <label key={role}><input type="checkbox" checked={settings.profileEditApproverRoles.includes(role)} onChange={(event) => updateSetting("profileEditApproverRoles", event.target.checked ? [...settings.profileEditApproverRoles, role] : settings.profileEditApproverRoles.filter((item) => item !== role))} />{roleName(role, ar)}</label>)}</div></div>
            <div className="settings-fields settings-fields-bottom"><label className="check-line"><input type="checkbox" checked={settings.notifications.inApp} onChange={(event) => updateSetting("notifications", { ...settings.notifications, inApp: event.target.checked })} />{ar ? "إشعارات داخل المنصة" : "In-app notifications"}</label><label className="check-line"><input type="checkbox" checked={settings.notifications.email} onChange={(event) => updateSetting("notifications", { ...settings.notifications, email: event.target.checked })} />{ar ? "إشعارات بالإيميل" : "Email notifications"}</label></div>
          </article>

          </fieldset>
          {!readOnly && <div className="settings-save-row"><button className="button button-primary" type="submit" disabled={saving}><Save size={16} />{saving ? (ar ? "جارٍ الحفظ..." : "Saving...") : (ar ? "حفظ الإعدادات" : "Save settings")}</button></div>}
        </form>

        <article className="surface-card settings-card seasons-card">
          <div className="settings-card-heading seasons-heading"><div><h2>{ar ? "المواسم" : "Seasons"}</h2><p>{ar ? "قوائم اللجان والأعضاء والساعات محفوظة لكل موسم." : "Committee, member, and hour history stays attached to each season."}</p></div>{!readOnly && <button className="button button-primary" onClick={() => setSeasonFormOpen((open) => !open)}><Plus size={15} />{ar ? "موسم جديد" : "New season"}</button>}</div>
          {!readOnly && seasonFormOpen && <form className="season-create-form" onSubmit={(event) => void createSeason(event)}><label>{ar ? "اسم الموسم" : "Season name"}<input name="name" placeholder={ar ? "مثال: 2026 / 2027" : "e.g. 2026 / 2027"} required minLength={2} /></label><label>{ar ? "يبدأ" : "Starts"}<input name="startsOn" type="date" required /></label><label>{ar ? "ينتهي" : "Ends"}<input name="endsOn" type="date" required /></label><button className="button button-primary" type="submit">{ar ? "إنشاء الموسم" : "Create season"}</button></form>}
          <div className="season-list">{seasons.map((season) => <div className="season-row" key={season.id}><div><strong>{season.name}</strong><span>{new Date(season.startsOn).toLocaleDateString(ar ? "ar-EG" : "en-US")} — {new Date(season.endsOn).toLocaleDateString(ar ? "ar-EG" : "en-US")}</span></div><div className="season-row-actions"><span className={`collection-status ${season.status === "active" ? "state-active" : ""}`}>{season.status === "active" ? (ar ? "نشط" : "Active") : (ar ? "مغلق" : "Closed")}</span>{!readOnly && <><button className="icon-button" title={season.isLocked ? (ar ? "فتح الموسم" : "Unlock season") : (ar ? "قفل الموسم" : "Lock season")} onClick={() => void updateSeason(season, { isLocked: !season.isLocked })}>{season.isLocked ? <Lock size={15} /> : <Unlock size={15} />}</button>{season.status === "active" ? <button className="button button-secondary" onClick={() => void updateSeason(season, { status: "closed" })}>{ar ? "إغلاق" : "Close"}</button> : <button className="button button-secondary" onClick={() => void updateSeason(season, { status: "active" })}>{ar ? "إعادة فتح" : "Reopen"}</button>}</>}</div></div>)}</div>
        </article>
      </>}
    </section>
  );
}

function roleName(role: string, ar: boolean) {
  if (!ar) return role.replaceAll("_", " ");
  return ({ branch_admin: "مسؤول الفرع", supervisor: "المشرف", council: "المجلس", committee_head: "رئيس اللجنة" } as Record<string, string>)[role] ?? role;
}
