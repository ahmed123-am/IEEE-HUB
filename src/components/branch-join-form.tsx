"use client";

import { Check, GraduationCap } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useLanguage } from "@/components/language-provider";
import { ThemeToggle } from "@/components/theme-toggle";

export function BranchJoinForm({ slug, email, defaultName = "" }: { slug: string; email: string; defaultName?: string }) {
  const router = useRouter();
  const { locale, direction } = useLanguage();
  const [officialName, setOfficialName] = useState(defaultName);
  const [studentNumber, setStudentNumber] = useState("");
  const [universityEmail, setUniversityEmail] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      const response = await fetch(`/api/b/${slug}/membership-requests`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ officialName, studentNumber, universityEmail: universityEmail || undefined }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) {
        setError(result.error ?? (locale === "ar" ? "حصلت مشكلة، جرّب تاني." : "Something went wrong. Try again."));
        return;
      }
      router.push(`/b/${slug}/join?requested=1`);
      router.refresh();
    } catch {
      setError(locale === "ar" ? "حصلت مشكلة، جرّب تاني." : "Something went wrong. Try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="auth-page" dir={direction}>
      <header className="auth-topbar"><div className="auth-brand"><span className="auth-brand-mark">IEEE</span><strong>IEEE Branch Hub</strong></div><ThemeToggle /></header>
      <div className="join-panel-wrap">
        <section className="auth-panel join-panel">
          <div className="auth-panel-head">
            <div className="panel-mark"><GraduationCap size={20} /></div>
            <span className="panel-kicker">{locale === "ar" ? "طلب انضمام للفرع" : "Branch membership request"}</span>
            <h2>{locale === "ar" ? "بياناتك في الفرع" : "Your branch profile"}</h2>
            <p>{locale === "ar" ? "اكتب اسمك الرسمي ورقمك الجامعي. المجلس هيعتمد طلب الانضمام." : "Enter your official name and student number. The council will review your request."}</p>
          </div>
          <div className="signed-in-note"><Check size={15} /><span>{email}</span></div>
          <form className="auth-form" onSubmit={submit}>
            <label className="form-label" htmlFor="official-name">{locale === "ar" ? "الاسم الرسمي" : "Official name"}</label>
            <input id="official-name" className="field-input" value={officialName} onChange={(event) => setOfficialName(event.target.value)} minLength={2} maxLength={180} required />
            <label className="form-label" htmlFor="student-number">{locale === "ar" ? "الرقم الجامعي" : "Student number"}</label>
            <input id="student-number" className="field-input" value={studentNumber} onChange={(event) => setStudentNumber(event.target.value)} maxLength={80} required />
            <label className="form-label" htmlFor="university-email">{locale === "ar" ? "الإيميل الجامعي (إن وجد)" : "University email (if available)"}</label>
            <input id="university-email" className="field-input" type="email" value={universityEmail} onChange={(event) => setUniversityEmail(event.target.value)} />
            {error && <div className="form-error" role="alert">{error}</div>}
            <button className="button button-primary auth-submit" type="submit" disabled={loading}>{loading ? (locale === "ar" ? "جارٍ الإرسال..." : "Sending...") : (locale === "ar" ? "إرسال طلب الانضمام" : "Request membership")}</button>
          </form>
        </section>
      </div>
    </main>
  );
}

export function BranchJoinUnavailable({ branchName }: { branchName: string }) {
  const { locale } = useLanguage();
  const ar = locale === "ar";
  return <main className="auth-page"><div className="join-panel-wrap"><section className="auth-panel request-success"><span className="panel-kicker">{branchName}</span><h2>{ar ? "الانضمام متوقف مؤقتًا" : "Membership is temporarily paused"}</h2><p>{ar ? "الفرع متاح للعرض فقط حاليًا. تواصل مع مسؤول الفرع بعد تجديد الاشتراك أو إعادة التفعيل." : "This branch is currently view-only. Contact its representative after the subscription is renewed or access is restored."}</p></section></div></main>;
}
