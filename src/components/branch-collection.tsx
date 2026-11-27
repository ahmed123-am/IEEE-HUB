"use client";

import { Check, ClipboardCheck, Download, QrCode, RotateCcw, Search, UsersRound, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { useLanguage } from "@/components/language-provider";
import { BranchCreateDialog } from "@/components/branch-create-dialog";
import { BranchCommitteeDialog } from "@/components/branch-committee-dialog";
import { BranchCommitteeRoster } from "@/components/branch-committee-roster";
import { HoursAdjustmentDialog } from "@/components/hours-adjustment-dialog";
import { BranchEventAttendanceDialog } from "@/components/branch-event-attendance-dialog";
import type { BranchCollectionKey, BranchCollectionRow } from "@/lib/branch-data";

const copy = {
  members: { ar: ["الأعضاء", "سجل أعضاء الفرع وبياناتهم المعتمدة."], en: ["Members", "Branch roster and approved member details."] },
  committees: { ar: ["اللجان", "لجان الموسم الحالي وتشكيلها."], en: ["Committees", "Committees and structure for this season."] },
  events: { ar: ["الإيفنتات", "كل الفعاليات وساعاتها وحالة اعتمادها."], en: ["Events", "Branch events, assigned hours, and approval status."] },
  tasks: { ar: ["المهام", "المهام المنشورة وحالة التسليم والمراجعة."], en: ["Tasks", "Published work and its submission or review status."] },
  hours: { ar: ["سجل الساعات", "كل ساعة معتمدة أو تعديل مسجل مع صاحبه وسببه."], en: ["Hour ledger", "Approved hours and adjustments with their owner and reason."] },
  certificates: { ar: ["الشهادات", "طلبات الشهادات وحالة اعتمادها وإصدارها."], en: ["Certificates", "Certificate requests and their approval or issue status."] },
  reports: { ar: ["التقارير", "ملخصات النشاط محفوظة حسب الموسم."], en: ["Reports", "Season activity summaries."] },
  settings: { ar: ["إعدادات الفرع", "بيانات الفرع الأساسية وإعداداته."], en: ["Branch settings", "Branch identity and core settings."] },
} satisfies Record<BranchCollectionKey, { ar: [string, string]; en: [string, string] }>;

const statusLabel: Record<string, { ar: string; en: string }> = {
  active: { ar: "نشط", en: "Active" },
  inactive: { ar: "غير نشط", en: "Inactive" },
  pending: { ar: "معلّق", en: "Pending" },
  approved: { ar: "معتمد", en: "Approved" },
  issued: { ar: "تم الإصدار", en: "Issued" },
  revoked: { ar: "ملغي", en: "Revoked" },
  rejected: { ar: "مرفوض", en: "Rejected" },
  withdrawn: { ar: "غادر الفرع", en: "Former member" },
  suspended: { ar: "موقوف", en: "Suspended" },
  published: { ar: "منشور", en: "Published" },
  draft: { ar: "مسودة", en: "Draft" },
  completed: { ar: "مكتمل", en: "Completed" },
  cancelled: { ar: "ملغي", en: "Cancelled" },
  setting: { ar: "إعداد", en: "Setting" },
  event_credit: { ar: "حضور إيفنت", en: "Event attendance" },
  task_credit: { ar: "مهمة", en: "Task" },
  manual_adjustment: { ar: "تعديل يدوي", en: "Manual adjustment" },
  reversal: { ar: "عكس ساعات", en: "Reversal" },
};

export function BranchCollection({
  section,
  rows,
  slug,
  role,
  activeSeasonId,
  members,
  committeeRequests = [],
  profileChanges = [],
  platformView = false,
  readOnly = false,
}: {
  section: BranchCollectionKey;
  rows: BranchCollectionRow[];
  slug: string;
  role: string;
  activeSeasonId?: string;
  members: Array<{ userId: string; name: string }>;
  committeeRequests?: Array<{ id: string; committeeId: string; committeeName: string; memberName: string; studentNumber: string | null }>;
  profileChanges?: Array<{ id: string; memberName: string; email: string; changes: Record<string, { before: unknown; after: unknown }> }>;
  platformView?: boolean;
  readOnly?: boolean;
}) {
  const router = useRouter();
  const { locale, direction } = useLanguage();
  const [search, setSearch] = useState("");
  const [updating, setUpdating] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [qrRow, setQrRow] = useState<BranchCollectionRow | null>(null);
  const [attendanceEvent, setAttendanceEvent] = useState<BranchCollectionRow | null>(null);
  const [title, description] = copy[section][locale];
  const branchManager = !readOnly && ["branch_admin", "supervisor", "council"].includes(role);
  const filteredRows = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    if (!query) return rows;
    return rows.filter((row) => `${row.title} ${row.subtitle} ${row.status} ${row.detail}`.toLocaleLowerCase().includes(query));
  }, [rows, search]);

  async function membershipDecision(membershipId: string, decision: "approve" | "reject") {
    setUpdating(membershipId);
    setError("");
    try {
      const response = await fetch(`/api/b/${slug}/members/${membershipId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision }),
      });
      if (!response.ok) {
        const result = await response.json() as { error?: string };
        setError(result.error ?? (locale === "ar" ? "تعذر تحديث الطلب." : "Could not update this request."));
        return;
      }
      router.refresh();
    } catch {
      setError(locale === "ar" ? "تعذر الاتصال بالفرع." : "Could not connect to the branch.");
    } finally {
      setUpdating(null);
    }
  }

  async function eventAction(eventId: string, action: "submit_for_approval" | "publish", approvalId?: string, decision?: "approve" | "reject", stage?: string) {
    let note: string | undefined;
    if (stage === "external") {
      note = window.prompt(locale === "ar" ? "اكتب مرجع أو ملاحظة اعتماد الكلية" : "Enter the college approval reference or note")?.trim();
      if (!note) return;
    }
    const key = approvalId ?? eventId;
    setUpdating(key);
    setError("");
    try {
      const response = approvalId
        ? await fetch(`/api/b/${slug}/events/${eventId}/approvals/${approvalId}`, {
            method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ decision, note }),
          })
        : await fetch(`/api/b/${slug}/events/${eventId}`, {
            method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action }),
          });
      if (!response.ok) {
        const result = await response.json() as { error?: string };
        setError(result.error ?? (locale === "ar" ? "تعذر تحديث الإيفنت." : "Could not update the event."));
        return;
      }
      router.refresh();
    } catch {
      setError(locale === "ar" ? "تعذر الاتصال بالفرع." : "Could not connect to the branch.");
    } finally {
      setUpdating(null);
    }
  }

  async function committeeAction(requestId: string, decision: "approve" | "reject") {
    setUpdating(requestId);
    setError("");
    try {
      const response = await fetch(`/api/b/${slug}/committee-join-requests/${requestId}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ decision }),
      });
      if (!response.ok) {
        const result = await response.json() as { error?: string };
        setError(result.error ?? (locale === "ar" ? "تعذر تحديث الطلب." : "Could not update the request."));
        return;
      }
      router.refresh();
    } catch {
      setError(locale === "ar" ? "تعذر الاتصال بالفرع." : "Could not connect to the branch.");
    } finally {
      setUpdating(null);
    }
  }

  async function profileDecision(requestId: string, decision: "approve" | "reject") {
    setUpdating(requestId);
    setError("");
    try {
      const response = await fetch(`/api/b/${slug}/profile-changes/${requestId}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ decision }),
      });
      if (!response.ok) {
        const result = await response.json() as { error?: string };
        setError(result.error ?? (locale === "ar" ? "تعذر تحديث طلب تعديل البيانات." : "Could not update this profile request."));
        return;
      }
      router.refresh();
    } catch {
      setError(locale === "ar" ? "تعذر الاتصال بالفرع." : "Could not connect to the branch.");
    } finally {
      setUpdating(null);
    }
  }

  async function requestCommitteeJoin(committeeId: string) {
    setUpdating(committeeId);
    setError("");
    try {
      const response = await fetch(`/api/b/${slug}/committees/${committeeId}/join-requests`, { method: "POST" });
      if (!response.ok) {
        const result = await response.json() as { error?: string };
        setError(result.error ?? (locale === "ar" ? "تعذر إرسال طلب الانضمام." : "Could not send the join request."));
        return;
      }
      router.refresh();
    } catch {
      setError(locale === "ar" ? "تعذر الاتصال بالفرع." : "Could not connect to the branch.");
    } finally {
      setUpdating(null);
    }
  }

  async function reverseHours(entryId: string) {
    const reason = window.prompt(locale === "ar" ? "اكتب سبب عكس الساعات" : "Enter a reason for reversing these hours")?.trim();
    if (!reason) return;
    setUpdating(entryId);
    setError("");
    try {
      const response = await fetch(`/api/b/${slug}/hours/${entryId}/reverse`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reason }) });
      if (!response.ok) {
        const result = await response.json() as { error?: string };
        setError(result.error ?? (locale === "ar" ? "تعذر عكس الساعات." : "Could not reverse this entry."));
        return;
      }
      router.refresh();
    } catch {
      setError(locale === "ar" ? "تعذر الاتصال بالفرع." : "Could not connect to the branch.");
    } finally {
      setUpdating(null);
    }
  }

  return (
    <section className="collection-page" dir={direction}>
      <div className="collection-heading">
        <div>
          <span className="welcome-kicker"><UsersRound size={14} />{locale === "ar" ? "مساحة الفرع" : "Branch workspace"}</span>
          <h1>{title}</h1>
          <p>{description}</p>
        </div>
        <div className="collection-heading-actions">
          {(section === "events" && branchManager) && <BranchCreateDialog slug={slug} kind="event" seasonId={activeSeasonId} members={members} />}
          {(section === "tasks" && (branchManager || (!readOnly && role === "committee_head"))) && <BranchCreateDialog slug={slug} kind="task" seasonId={activeSeasonId} members={members} committeeHead={role === "committee_head"} />}
          {section === "committees" && branchManager && <BranchCommitteeDialog slug={slug} seasonId={activeSeasonId} />}
          {section === "hours" && branchManager && <HoursAdjustmentDialog slug={slug} seasonId={activeSeasonId} members={members} />}
          {section === "reports" && <a className="button button-secondary" href={`/api/b/${slug}/reports/export`}><Download size={15} />{locale === "ar" ? "تنزيل Excel" : "Export Excel"}</a>}
          <div className="collection-count"><strong>{rows.length}</strong><span>{locale === "ar" ? "سجل" : "records"}</span></div>
        </div>
      </div>

      <div className="surface-card collection-card">
        <label className="collection-search">
          <Search size={17} />
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={locale === "ar" ? "ابحث داخل السجلات..." : "Search records..."} />
        </label>
        {error && <div className="form-error collection-error" role="alert">{error}</div>}
        {section === "members" && branchManager && profileChanges.length > 0 && <div className="committee-requests profile-change-requests"><h2>{locale === "ar" ? "طلبات تعديل البيانات" : "Profile change requests"}<span className="platform-count">{profileChanges.length}</span></h2>{profileChanges.map((item) => <article className="profile-change-row" key={item.id}><div><strong>{item.memberName}</strong><small>{item.email}</small>{Object.entries(item.changes).map(([field, change]) => <span key={field}>{profileFieldLabel(field, locale)}: {String(change.before ?? (locale === "ar" ? "فارغ" : "empty"))} → {String(change.after ?? (locale === "ar" ? "فارغ" : "empty"))}</span>)}</div><div className="membership-actions"><button className="button button-primary" disabled={updating === item.id} onClick={() => void profileDecision(item.id, "approve")}>{locale === "ar" ? "اعتماد" : "Approve"}</button><button className="button button-secondary" disabled={updating === item.id} onClick={() => void profileDecision(item.id, "reject")}>{locale === "ar" ? "رفض" : "Reject"}</button></div></article>)}</div>}

        {section === "committees" && branchManager && committeeRequests.length > 0 && <div className="committee-requests"><h2>{locale === "ar" ? "طلبات الانضمام" : "Join requests"}<span className="platform-count">{committeeRequests.length}</span></h2>{committeeRequests.map((request) => <div className="committee-request-row" key={request.id}><div className="collection-avatar">{request.memberName.slice(0, 1)}</div><div><strong>{request.memberName}</strong><span>{request.committeeName} · {request.studentNumber ?? ""}</span></div><button className="button button-primary" disabled={updating === request.id} onClick={() => void committeeAction(request.id, "approve")}><Check size={13} />{locale === "ar" ? "اعتماد" : "Approve"}</button><button className="button button-secondary" disabled={updating === request.id} onClick={() => void committeeAction(request.id, "reject")}>{locale === "ar" ? "رفض" : "Reject"}</button></div>)}</div>}
        {filteredRows.length ? (
          <div className="collection-list">
            {filteredRows.map((row) => (
              <article className="collection-row" key={row.id}>
                <div className="collection-avatar">{row.title.trim().slice(0, 1)}</div>
                <div className="collection-main">
                  {section === "tasks" ? <Link className="collection-record-link" href={`/b/${slug}/tasks/${row.id}`}>{row.title}</Link> : section === "events" && row.status === "published" ? <Link className="collection-record-link" href={`/b/${slug}/event/${row.id}`}>{row.title}</Link> : <strong>{row.title}</strong>}
                  {row.subtitle && <span>{row.subtitle}</span>}
                  {row.detail && <small>{row.detail}</small>}
                </div>
                <span className={`collection-status state-${row.status}`}>{statusLabel[row.status]?.[locale] ?? row.status}</span>
                {section === "members" && row.status === "pending" && branchManager && <div className="membership-actions"><button className="button button-primary" disabled={updating === row.id} onClick={() => void membershipDecision(row.id, "approve")}>{locale === "ar" ? "اعتماد" : "Approve"}</button><button className="button button-secondary" disabled={updating === row.id} onClick={() => void membershipDecision(row.id, "reject")}>{locale === "ar" ? "رفض" : "Reject"}</button></div>}
                {section === "committees" && !readOnly && !platformView && !branchManager && ["member", "committee_head"].includes(role) && row.status === "active" && <div className="membership-actions">{row.memberState === "joined" || row.memberState === "head" ? <span className="collection-status state-active">{locale === "ar" ? row.memberState === "head" ? "رئيس اللجنة" : "عضو باللجنة" : row.memberState === "head" ? "Committee head" : "Member"}</span> : row.memberState === "pending" ? <span className="collection-status state-pending">{locale === "ar" ? "طلبك قيد المراجعة" : "Request pending"}</span> : role === "committee_head" ? <span className="collection-status">{locale === "ar" ? "رئيس لجنة في موسم آخر" : "Heads can lead one committee"}</span> : <button className="button button-secondary" disabled={updating === row.id} onClick={() => void requestCommitteeJoin(row.id)}>{locale === "ar" ? "طلب انضمام" : "Request to join"}</button>}</div>}
                {section === "committees" && branchManager && row.status === "active" && <div className="membership-actions"><BranchCommitteeRoster slug={slug} committeeId={row.id} members={members} roster={row.committeeMembers ?? []} /></div>}
                {section === "hours" && branchManager && row.reversible && <div className="membership-actions"><button className="button button-secondary" disabled={updating === row.id} onClick={() => void reverseHours(row.id)}><RotateCcw size={13} />{locale === "ar" ? "عكس السجل" : "Reverse entry"}</button></div>}
                {section === "events" && <div className="event-record-actions">
                  {branchManager && row.approvals?.map((approval) => <span className="event-approval-action" key={approval.id}><small>{locale === "ar" ? approval.stage === "external" ? "اعتماد الكلية" : "اعتماد داخلي" : `${approval.stage} approval`}</small><button className="button button-primary" disabled={updating === approval.id} onClick={() => void eventAction(row.id, "submit_for_approval", approval.id, "approve", approval.stage)}>{locale === "ar" ? "اعتماد" : "Approve"}</button><button className="button button-secondary" disabled={updating === approval.id} onClick={() => void eventAction(row.id, "submit_for_approval", approval.id, "reject", approval.stage)}>{locale === "ar" ? "رفض" : "Reject"}</button></span>)}
                  {branchManager && row.status === "draft" && <button className="button button-secondary" disabled={updating === row.id} onClick={() => void eventAction(row.id, "submit_for_approval")}>{locale === "ar" ? "إرسال للاعتماد" : "Request approval"}</button>}
                  {branchManager && row.status === "approved" && <button className="button button-primary" disabled={updating === row.id} onClick={() => void eventAction(row.id, "publish")}>{locale === "ar" ? "نشر الإيفنت" : "Publish event"}</button>}
                  {row.qrCodeDataUrl && <button className="button button-secondary" onClick={() => setQrRow(row)}><QrCode size={14} />{locale === "ar" ? "QR الحضور" : "Attendance QR"}</button>}
                  {row.canManageAttendance && <button className="button button-secondary" onClick={() => setAttendanceEvent(row)}><ClipboardCheck size={14} />{locale === "ar" ? "إدارة الحضور" : "Manage attendance"}</button>}
                </div>}
              </article>
            ))}
          </div>
        ) : (
          <div className="collection-empty">
            <span><UsersRound size={20} /></span>
            <strong>{search ? (locale === "ar" ? "مفيش نتيجة مطابقة" : "No matching records") : (locale === "ar" ? "لسه مفيش سجلات هنا" : "Nothing here yet")}</strong>
            <p>{search ? (locale === "ar" ? "جرّب كلمة بحث تانية." : "Try another search term.") : (locale === "ar" ? "أول ما الفرع يضيف بيانات، هتظهر هنا." : "Branch data will appear here as it is added.")}</p>
          </div>
        )}
      </div>
      {qrRow?.qrCodeDataUrl && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setQrRow(null); }}><section className="qr-modal" role="dialog" aria-modal="true" aria-labelledby="qr-heading"><header><div><span className="panel-kicker">{locale === "ar" ? "تسجيل الحضور" : "Attendance check-in"}</span><h2 id="qr-heading">{qrRow.title}</h2></div><button className="icon-button" aria-label={locale === "ar" ? "إغلاق" : "Close"} onClick={() => setQrRow(null)}><X size={17} /></button></header><img src={qrRow.qrCodeDataUrl} alt={locale === "ar" ? "رمز QR لتسجيل الحضور" : "Attendance QR code"} /><p>{locale === "ar" ? "اعرض الرمز للطلاب عشان يمسحوه من حساباتهم." : "Show this code so students can scan it while signed in."}</p></section></div>}
      {attendanceEvent && <BranchEventAttendanceDialog slug={slug} event={attendanceEvent} onClose={() => setAttendanceEvent(null)} />}
    </section>
  );
}

function profileFieldLabel(field: string, locale: "ar" | "en") {
  if (locale === "en") return ({ officialName: "Official name", studentNumber: "Student number", universityEmail: "University email" } as Record<string, string>)[field] ?? field;
  return ({ officialName: "الاسم الرسمي", studentNumber: "الرقم الجامعي", universityEmail: "الإيميل الجامعي" } as Record<string, string>)[field] ?? field;
}
