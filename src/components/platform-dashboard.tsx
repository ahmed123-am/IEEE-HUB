"use client";

import { Check, Clock3, ExternalLink, Pause, Play, RefreshCw, University } from "lucide-react";
import { useEffect, useState } from "react";
import { useLanguage } from "@/components/language-provider";
import { ThemeToggle } from "@/components/theme-toggle";

export type PlatformApplication = {
  id: string;
  universityName: string;
  representativeName: string;
  representativeEmail: string;
  createdAt: Date;
};

type PlatformBranch = {
  id: string;
  branchName: string;
  universityName: string;
  slug: string;
  status: "active" | "suspended" | "pending";
  subscriptionStatus: "active" | "suspended" | "expired" | null;
  subscriptionEndsAt: string | null;
  durationMonths: number | null;
  representativeName: string | null;
  representativeEmail: string | null;
};

export function PlatformDashboard({ initialApplications }: { initialApplications: PlatformApplication[] }) {
  const { locale, direction, toggleLocale } = useLanguage();
  const [applications, setApplications] = useState(initialApplications);
  const [branches, setBranches] = useState<PlatformBranch[]>([]);
  const [duration, setDuration] = useState<Record<string, string>>({});
  const [activationMonths, setActivationMonths] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const ar = locale === "ar";

  async function refreshBranches() {
    const response = await fetch("/api/platform/branches", { cache: "no-store" });
    if (!response.ok) return;
    const result = await response.json() as { branches: PlatformBranch[] };
    setBranches(result.branches);
  }

  useEffect(() => { void refreshBranches(); }, []);

  async function decide(application: PlatformApplication, decision: "approve" | "reject") {
    setBusy(application.id);
    setNotice("");
    try {
      const response = await fetch(`/api/platform/applications/${application.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision, durationMonths: Number(activationMonths[application.id] || 12) }),
      });
      if (!response.ok) {
        const result = await response.json() as { error?: string };
        setNotice(result.error ?? (ar ? "تعذر تحديث الطلب." : "The request could not be updated."));
        return;
      }
      setApplications((current) => current.filter((item) => item.id !== application.id));
      await refreshBranches();
    } catch {
      setNotice(ar ? "تعذر الاتصال بالمنصة." : "Could not connect to the platform.");
    } finally {
      setBusy(null);
    }
  }

  async function subscriptionAction(branch: PlatformBranch, action: "suspend" | "resume" | "renew") {
    setBusy(branch.id);
    setNotice("");
    try {
      const response = await fetch(`/api/platform/branches/${branch.id}/subscription`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, durationMonths: Number(duration[branch.id] || 12) }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) {
        setNotice(result.error === "SUBSCRIPTION_EXPIRED" ? (ar ? "أضف مدة تجديد قبل إعادة التفعيل." : "Renew the subscription before resuming.") : result.error ?? (ar ? "تعذر تحديث الاشتراك." : "Could not update the subscription."));
        return;
      }
      await refreshBranches();
    } catch {
      setNotice(ar ? "تعذر الاتصال بالمنصة." : "Could not connect to the platform.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <main className="platform-page" dir={direction}>
      <header className="platform-topbar">
        <div className="auth-brand"><span className="auth-brand-mark">IEEE</span><strong>{ar ? "إدارة المنصة" : "Platform administration"}</strong></div>
        <div className="auth-topbar-actions"><ThemeToggle /><button className="auth-language" onClick={toggleLocale}>{ar ? "EN" : "عربي"}</button></div>
      </header>
      <div className="platform-content">
        <div className="platform-intro"><span className="welcome-kicker"><University size={15} />{ar ? "مسؤول المنصة" : "Platform owner"}</span><h1>{ar ? "فروع IEEE" : "IEEE branches"}</h1><p>{ar ? "اعتماد طلبات الفروع وإدارة الاشتراكات من مكان واحد." : "Approve branch requests and manage subscriptions from one place."}</p></div>
        {notice && <div className="form-error" role="alert">{notice}</div>}

        <section className="platform-section">
          <div className="section-title-row"><h2>{ar ? "طلبات الفروع" : "Branch applications"}<span className="platform-count">{applications.length}</span></h2></div>
          {applications.length ? <div className="platform-card-list">{applications.map((application) => (
            <article className="surface-card platform-request" key={application.id}>
              <div className="platform-request-icon"><University size={19} /></div>
              <div className="platform-request-copy"><strong>{application.universityName}</strong><span>{application.representativeName}</span><small>{application.representativeEmail}</small></div>
              <div className="platform-request-actions"><label className="activation-duration"><span>{ar ? "مدة التفعيل بالشهور" : "Activation months"}</span><input type="number" min={1} max={60} value={activationMonths[application.id] ?? "12"} onChange={(event) => setActivationMonths((current) => ({ ...current, [application.id]: event.target.value }))} /></label><button className="button button-primary" disabled={busy === application.id} onClick={() => void decide(application, "approve")}><Check size={15} />{ar ? "اعتماد الفرع" : "Approve branch"}</button><button className="button button-secondary" disabled={busy === application.id} onClick={() => void decide(application, "reject")}>{ar ? "رفض" : "Reject"}</button></div>
            </article>
          ))}</div> : <div className="surface-card platform-empty"><Check size={18} />{ar ? "مفيش طلبات جديدة." : "There are no new applications."}</div>}
        </section>

        <section className="platform-section">
          <div className="section-title-row"><h2>{ar ? "الاشتراكات والفروع" : "Branches and subscriptions"}<span className="platform-count">{branches.length}</span></h2></div>
          {branches.length ? <div className="platform-card-list">{branches.map((branch) => {
            const end = branch.subscriptionEndsAt ? new Date(branch.subscriptionEndsAt) : null;
            return <article className="surface-card platform-branch" key={branch.id}>
              <div className="platform-request-icon"><University size={19} /></div>
              <div className="platform-request-copy"><strong>{branch.universityName}</strong><span>{branch.representativeName} · {branch.representativeEmail}</span><small><a href={`/b/${branch.slug}`} target="_blank" rel="noreferrer">/b/{branch.slug}<ExternalLink size={12} /></a></small></div>
              <div className="subscription-info"><span className={`branch-status branch-${branch.subscriptionStatus === "expired" ? "expired" : branch.status}`}>{branch.subscriptionStatus === "expired" ? (ar ? "منتهي" : "Expired") : branch.status === "active" ? (ar ? "نشط" : "Active") : (ar ? "موقوف" : "Suspended")}</span><small><Clock3 size={13} />{end ? (ar ? `ينتهي ${end.toLocaleDateString("ar-EG")}` : `Ends ${end.toLocaleDateString("en-US")}`) : (ar ? "بدون مدة" : "No end date")}</small></div>
              <div className="subscription-actions"><label><span>{ar ? "مدة التجديد بالشهور" : "Renewal months"}</span><input type="number" min={1} max={60} value={duration[branch.id] ?? "12"} onChange={(event) => setDuration((current) => ({ ...current, [branch.id]: event.target.value }))} /></label><div>{branch.status === "suspended" && branch.subscriptionStatus !== "expired" ? <button className="icon-button" title={ar ? "إعادة التفعيل" : "Resume"} disabled={busy === branch.id} onClick={() => void subscriptionAction(branch, "resume")}><Play size={15} /></button> : branch.status === "active" ? <button className="icon-button" title={ar ? "إيقاف الفرع" : "Suspend"} disabled={busy === branch.id} onClick={() => void subscriptionAction(branch, "suspend")}><Pause size={15} /></button> : null}<button className="button button-secondary renew-button" disabled={busy === branch.id} onClick={() => void subscriptionAction(branch, "renew")}><RefreshCw size={14} />{ar ? "تجديد" : "Renew"}</button></div></div>
            </article>;
          })}</div> : <div className="surface-card platform-empty"><Clock3 size={18} />{ar ? "الفروع المعتمدة هتظهر هنا." : "Approved branches will appear here."}</div>}
        </section>
      </div>
    </main>
  );
}
