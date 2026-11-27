"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, ChevronLeft, KeyRound, Mail, ShieldCheck, Sparkles } from "lucide-react";
import { useState, type FormEvent } from "react";
import { authClient } from "@/lib/auth-client";
import { useLanguage } from "@/components/language-provider";
import { ThemeToggle } from "@/components/theme-toggle";

type AuthMode = "signin" | "register";
type AuthStep = "email" | "otp" | "details" | "sent";

export function AuthCard({
  mode = "signin",
  demoEnabled = false,
  destination = "/dashboard",
  allowBranchRequest = true,
}: {
  mode?: AuthMode;
  demoEnabled?: boolean;
  destination?: string;
  allowBranchRequest?: boolean;
}) {
  const router = useRouter();
  const { locale, direction, t, toggleLocale } = useLanguage();
  const [step, setStep] = useState<AuthStep>("email");
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [universityName, setUniversityName] = useState("");
  const [representativeName, setRepresentativeName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const isRegister = mode === "register";
  const BackIcon = direction === "rtl" ? ArrowRight : ArrowLeft;

  async function sendCode() {
    setLoading(true);
    setError("");
    try {
      const result = await authClient.emailOtp.sendVerificationOtp({ email: email.trim(), type: "sign-in" });
      if (result.error) {
        setError(result.error.message ?? t("loginError"));
        return;
      }
      setStep("otp");
    } catch {
      setError(t("loginError"));
    } finally {
      setLoading(false);
    }
  }

  async function requestCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await sendCode();
  }

  async function verifyCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
      const result = await authClient.signIn.emailOtp({
        email: email.trim(),
        otp: otp.trim(),
        name: isRegister ? "Branch representative" : "IEEE branch member",
      });
      if (result.error) {
        setError(result.error.message ?? t("loginError"));
        return;
      }
      if (isRegister) {
        setStep("details");
        return;
      }
      router.push(destination);
      router.refresh();
    } catch {
      setError(t("loginError"));
    } finally {
      setLoading(false);
    }
  }

  async function submitApplication(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/branch-applications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ universityName, representativeName }),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(result.error ?? t("loginError"));
        return;
      }
      setStep("sent");
    } catch {
      setError(t("loginError"));
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="auth-page" dir={direction}>
      <div className="auth-background-shape shape-a" />
      <div className="auth-background-shape shape-b" />
      <header className="auth-topbar">
        <Link href="/" className="auth-brand"><span className="auth-brand-mark">IEEE</span><strong>{t("brand")}</strong></Link>
        <div className="auth-topbar-actions">
          <ThemeToggle />
          <button className="auth-language" onClick={toggleLocale} aria-label={locale === "ar" ? "Switch to English" : "التبديل إلى العربية"}>
            <span>{locale === "ar" ? "EN" : "عربي"}</span>
          </button>
        </div>
      </header>

      <div className="auth-layout">
        <section className="auth-story">
          <div className="story-pill"><Sparkles size={14} />{locale === "ar" ? "مساحة واحدة لشغل الفرع كله" : "One workspace for your whole branch"}</div>
          <h1>{locale === "ar" ? <>شغلكم أكبر من<br /><span>مجرد تنظيم.</span></> : <>Your branch does<br /><span>more together.</span></>}</h1>
          <p>{locale === "ar" ? "من أول إيفنت في الموسم لحد آخر شهادة، كل التفاصيل واضحة وفي مكانها." : "From the first event to the final certificate, keep every detail in view."}</p>
          <div className="story-points">
            <div><span><CalendarIcon /></span><div><strong>{locale === "ar" ? "إيفنتات ومهام أوضح" : "Clearer events & tasks"}</strong><small>{locale === "ar" ? "تخطيط ومتابعة من غير زحمة شات" : "Plan and follow up without chat clutter"}</small></div></div>
            <div><span><ShieldCheck size={17} /></span><div><strong>{locale === "ar" ? "سجل موثوق للساعات" : "A reliable hour record"}</strong><small>{locale === "ar" ? "كل إضافة أو تعديل موثق" : "Every credit and adjustment is tracked"}</small></div></div>
            <div><span><KeyRound size={17} /></span><div><strong>{locale === "ar" ? "دخول بكود آمن" : "Secure code sign-in"}</strong><small>{locale === "ar" ? "من غير كلمة مرور" : "No password to remember"}</small></div></div>
          </div>
          <div className="story-decoration" aria-hidden="true"><div className="decor-card decor-card-back" /><div className="decor-card decor-card-front"><div className="decor-top"><span /><span /><span /></div><div className="decor-lines"><i /><i /><i /></div><div className="decor-bottom"><span /><span /><b /></div></div><div className="decor-badge"><Check size={16} /></div></div>
        </section>

        <section className="auth-panel-wrap">
          <div className="auth-panel">
            {step === "sent" ? (
              <div className="request-success">
                <div className="success-icon"><Check size={28} /></div>
                <span className="panel-kicker">{locale === "ar" ? "تم إرسال الطلب" : "Request submitted"}</span>
                <h2>{t("requestSent")}</h2>
                <p>{t("requestSentText")}</p>
                <Link href="/" className="button button-primary auth-submit">{t("back")}</Link>
              </div>
            ) : (
              <>
                <div className="auth-panel-head">
                  <div className="panel-mark"><Mail size={19} /></div>
                  <span className="panel-kicker">{isRegister ? t("requestBranch") : t("signIn")}</span>
                  <h2>{isRegister ? t("registerTitle") : t("loginTitle")}</h2>
                  <p>{isRegister ? t("registerSubtitle") : t("loginSubtitle")}</p>
                </div>

                {(step === "email" || step === "otp") && (
                  <form className="auth-form" onSubmit={step === "email" ? requestCode : verifyCode}>
                    <label className="form-label" htmlFor="email-input">{t("email")}</label>
                    <input
                      id="email-input"
                      className="field-input"
                      type="email"
                      autoComplete="email"
                      placeholder={t("emailPlaceholder")}
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      required
                      disabled={step === "otp"}
                    />
                    {step === "otp" && <>
                      <div className="otp-label-row"><label className="form-label" htmlFor="otp-input">{t("code")}</label><button type="button" className="text-button" onClick={() => setStep("email")}><BackIcon size={13} />{t("back")}</button></div>
                      <input
                        id="otp-input"
                        className="field-input otp-input"
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        pattern="[0-9]{6}"
                        maxLength={6}
                        placeholder={t("codePlaceholder")}
                        value={otp}
                        onChange={(event) => setOtp(event.target.value.replace(/\D/g, ""))}
                        required
                      />
                      <small className="field-hint">{t("securityNote")}</small>
                    </>}
                    {error && <div className="form-error" role="alert">{error}</div>}
                    <button className="button button-primary auth-submit" type="submit" disabled={loading}>
                      {loading ? <span className="button-spinner" /> : step === "email" ? <Mail size={17} /> : <KeyRound size={17} />}
                      {loading ? (locale === "ar" ? "لحظة..." : "Working...") : step === "email" ? t("sendCode") : t("verifyCode")}
                    </button>
                    {step === "otp" && <button type="button" className="resend-button" onClick={() => void sendCode()} disabled={loading}>{t("resendCode")}</button>}
                  </form>
                )}

                {step === "details" && (
                  <form className="auth-form" onSubmit={submitApplication}>
                    <div className="signed-in-note"><Check size={15} /><span>{email}</span></div>
                    <label className="form-label" htmlFor="university-input">{t("university")}</label>
                    <input id="university-input" className="field-input" value={universityName} onChange={(event) => setUniversityName(event.target.value)} required minLength={2} maxLength={180} />
                    <label className="form-label" htmlFor="representative-input">{t("representative")}</label>
                    <input id="representative-input" className="field-input" value={representativeName} onChange={(event) => setRepresentativeName(event.target.value)} required minLength={2} maxLength={160} />
                    {error && <div className="form-error" role="alert">{error}</div>}
                    <button className="button button-primary auth-submit" type="submit" disabled={loading}>
                      {loading ? <span className="button-spinner" /> : <ArrowForward direction={direction} />}
                      {loading ? (locale === "ar" ? "جارٍ الإرسال..." : "Sending...") : t("submitRequest")}
                    </button>
                  </form>
                )}

                {allowBranchRequest && step === "email" && !isRegister && <div className="auth-switch">{t("noAccount")} <Link href="/register-branch">{t("requestBranch")}</Link></div>}
                {isRegister && step === "email" && <div className="auth-switch">{locale === "ar" ? "عندك حساب بالفعل؟" : "Already have an account?"} <Link href="/">{t("signIn")}</Link></div>}
                {demoEnabled && !isRegister && <Link href="/dashboard" className="demo-link">{t("tryDemo")}<ChevronLeft size={15} /></Link>}
              </>
            )}
          </div>
          <div className="auth-panel-foot"><span><ShieldCheck size={14} />{locale === "ar" ? "بيانات كل فرع مستقلة" : "Each branch has its own workspace"}</span><span>{t("allRights")} © 2026</span></div>
        </section>
      </div>
    </main>
  );
}

function CalendarIcon() {
  return <span className="calendar-mini"><i /><i /></span>;
}

function ArrowForward({ direction }: { direction: "rtl" | "ltr" }) {
  return direction === "rtl" ? <ArrowLeft size={17} /> : <ArrowRight size={17} />;
}
