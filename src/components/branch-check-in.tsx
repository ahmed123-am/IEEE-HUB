"use client";

import { Check, QrCode } from "lucide-react";
import { useState } from "react";
import { useLanguage } from "@/components/language-provider";
import { ThemeToggle } from "@/components/theme-toggle";

export function BranchCheckIn({ slug, token }: { slug: string; token: string }) {
  const { locale, direction } = useLanguage();
  const [state, setState] = useState<"ready" | "done" | "error">("ready");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function checkIn() {
    setLoading(true);
    setMessage("");
    try {
      const response = await fetch(`/api/b/${slug}/attendance/check-in`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) {
        setState("error");
        setMessage(result.error === "REGISTRATION_REQUIRED"
          ? (locale === "ar" ? "سجّل في الإيفنت الأول وبعدها امسح الرمز تاني." : "Register for this event first, then scan again.")
          : result.error === "ATTENDANCE_ALREADY_RECORDED"
            ? (locale === "ar" ? "حضورك متسجل بالفعل." : "Your attendance is already recorded.")
            : (locale === "ar" ? "الرمز غير صالح أو الإيفنت مش مفتوح." : "The code is invalid or the event is not open."));
        return;
      }
      setState("done");
      setMessage(locale === "ar" ? "اتسجل حضورك ومستني اعتماد المسؤول." : "Check-in recorded and waiting for approval.");
    } catch {
      setState("error");
      setMessage(locale === "ar" ? "تعذر تسجيل الحضور، جرّب تاني." : "Could not check in. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return <main className="auth-page" dir={direction}><header className="auth-topbar"><div className="auth-brand"><span className="auth-brand-mark">IEEE</span><strong>IEEE Branch Hub</strong></div><ThemeToggle /></header><div className="join-panel-wrap"><section className="auth-panel checkin-panel"><div className={`success-icon ${state === "error" ? "error-icon" : ""}`}>{state === "done" ? <Check size={27} /> : <QrCode size={25} />}</div><span className="panel-kicker">{locale === "ar" ? "تسجيل الحضور" : "Attendance check-in"}</span><h2>{locale === "ar" ? state === "done" ? "تمام، حضورك اتسجل" : "تأكيد حضورك" : state === "done" ? "Check-in recorded" : "Confirm your attendance"}</h2><p>{message || (locale === "ar" ? "اضغط تأكيد عشان يتسجل حضورك في الإيفنت." : "Confirm to record your attendance for this event.")}</p>{state !== "done" && <button className="button button-primary auth-submit" disabled={loading} onClick={() => void checkIn()}>{loading ? (locale === "ar" ? "جارٍ التسجيل..." : "Checking in...") : (locale === "ar" ? "تأكيد الحضور" : "Confirm check-in")}</button>}</section></div></main>;
}
