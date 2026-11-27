"use client";

import { Check, ClipboardCheck, LoaderCircle, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { useLanguage } from "@/components/language-provider";
import type { BranchCollectionRow } from "@/lib/branch-data";

type Registration = {
  id: string;
  userId: string | null;
  guestName: string | null;
  guestEmail: string | null;
  answers: Array<{ labelAr: string; labelEn: string; value: string }>;
  officialName: string | null;
  studentNumber: string | null;
  attendanceId: string | null;
  attendanceStatus: string | null;
  captureMethod: string | null;
  checkedInAt: string | null;
};

export function BranchEventAttendanceDialog({ slug, event, onClose }: { slug: string; event: BranchCollectionRow; onClose: () => void }) {
  const router = useRouter();
  const { locale } = useLanguage();
  const ar = locale === "ar";
  const [registrations, setRegistrations] = useState<Registration[]>([]);
  const [canApprove, setCanApprove] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch(`/api/b/${slug}/events/${event.id}/registrations`, { cache: "no-store" });
      const result = await response.json() as { registrations?: Registration[]; canApprove?: boolean; error?: string };
      if (!response.ok) {
        setNotice(result.error ?? (ar ? "تعذر تحميل المسجلين." : "Could not load registrations."));
        return;
      }
      setRegistrations(result.registrations ?? []);
      setCanApprove(Boolean(result.canApprove));
      setNotice("");
    } catch {
      setNotice(ar ? "تعذر الاتصال بالفرع." : "Could not connect to the branch.");
    } finally {
      setLoading(false);
    }
  }, [ar, event.id, slug]);

  useEffect(() => { void load(); }, [load]);

  async function record(registration: Registration) {
    setBusy(registration.id);
    setNotice("");
    try {
      const response = await fetch(`/api/b/${slug}/events/${event.id}/attendances`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ registrationId: registration.id }),
      });
      const result = await response.json() as { error?: string; alreadyRecorded?: boolean };
      if (!response.ok) setNotice(result.error ?? (ar ? "تعذر تسجيل الحضور." : "Could not record attendance."));
      else {
        setNotice(result.alreadyRecorded ? (ar ? "الحضور مسجل بالفعل." : "Attendance is already recorded.") : (ar ? "اتسجل الحضور يدويًا وبقى جاهز للاعتماد." : "Attendance was recorded and is ready for approval."));
        await load();
        router.refresh();
      }
    } catch {
      setNotice(ar ? "تعذر الاتصال بالفرع." : "Could not connect to the branch.");
    } finally {
      setBusy(null);
    }
  }

  async function decide(registration: Registration, decision: "approve" | "reject") {
    if (!registration.attendanceId) return;
    const note = decision === "reject" ? window.prompt(ar ? "سبب رفض الحضور (اختياري)" : "Reason for rejecting attendance (optional)")?.trim() : undefined;
    setBusy(registration.id);
    setNotice("");
    try {
      const response = await fetch(`/api/b/${slug}/attendance/${registration.attendanceId}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision, note: note || undefined }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) setNotice(result.error ?? (ar ? "تعذر اعتماد الحضور." : "Could not review attendance."));
      else {
        setNotice(decision === "approve" ? (ar ? "اتعتمد الحضور واتضافت الساعات." : "Attendance approved and hours credited.") : (ar ? "اترفض الحضور." : "Attendance rejected."));
        await load();
        router.refresh();
      }
    } catch {
      setNotice(ar ? "تعذر الاتصال بالفرع." : "Could not connect to the branch.");
    } finally {
      setBusy(null);
    }
  }

  return <div className="modal-backdrop attendance-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="attendance-modal" role="dialog" aria-modal="true" aria-labelledby="attendance-heading">
      <header><div><span className="panel-kicker">{ar ? "تسجيل ومراجعة الحضور" : "Attendance check-in and review"}</span><h2 id="attendance-heading">{event.title}</h2></div><button className="icon-button" aria-label={ar ? "إغلاق" : "Close"} onClick={onClose}><X size={17} /></button></header>
      {notice && <p className="settings-success" role="status">{notice}</p>}
      {loading ? <div className="attendance-loading"><LoaderCircle size={18} className="spin-icon" />{ar ? "جارٍ تحميل قائمة التسجيل..." : "Loading registrations..."}</div> : registrations.length === 0 ? <div className="collection-empty"><strong>{ar ? "مفيش تسجيلات للإيفنت" : "No registrations yet"}</strong></div> : <div className="attendance-list">{registrations.map((registration) => {
        const name = registration.officialName || registration.guestName || (ar ? "ضيف" : "Guest");
        const status = registration.attendanceStatus;
        return <article className="attendance-row" key={registration.id}>
          <div className="collection-avatar">{name.slice(0, 1)}</div>
          <div className="attendance-person"><strong>{name}</strong><small>{registration.studentNumber || registration.guestEmail || (registration.userId ? "" : (ar ? "ضيف" : "Guest"))}</small>{registration.answers.map((answer, index) => <small key={`${answer.labelAr}-${index}`}>{ar ? answer.labelAr : answer.labelEn}: {answer.value}</small>)}{status && <small>{ar ? `${registration.captureMethod === "manual" ? "تسجيل يدوي" : "مسح QR"} · ${status === "pending" ? "بانتظار الاعتماد" : status === "approved" ? "معتمد" : "مرفوض"}` : `${registration.captureMethod === "manual" ? "Manual entry" : "QR scan"} · ${status}`}</small>}</div>
          <div className="attendance-actions">
            {(!status || status === "rejected") && <button className="button button-secondary" disabled={busy === registration.id} onClick={() => void record(registration)}><ClipboardCheck size={14} />{ar ? "تسجيل يدوي" : "Mark present"}</button>}
            {status === "pending" && canApprove && <><button className="button button-primary" disabled={busy === registration.id} onClick={() => void decide(registration, "approve")}><Check size={14} />{ar ? "اعتماد" : "Approve"}</button><button className="button button-secondary" disabled={busy === registration.id} onClick={() => void decide(registration, "reject")}>{ar ? "رفض" : "Reject"}</button></>}
            {status === "approved" && <span className="collection-status state-approved">{ar ? "معتمد" : "Approved"}</span>}
          </div>
        </article>;
      })}</div>}
      <footer><span>{ar ? `${registrations.length} تسجيل` : `${registrations.length} registrations`}</span><button className="button button-secondary" onClick={() => void load()}>{ar ? "تحديث القائمة" : "Refresh list"}</button></footer>
    </section>
  </div>;
}
