"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, KeyRound, Mail, ShieldCheck, Sparkles } from "lucide-react";
import { useState, type FormEvent } from "react";
import { authClient } from "@/lib/auth-client";
import { useLanguage } from "@/components/language-provider";
import { ThemeToggle } from "@/components/theme-toggle";

type AuthMode = "signin" | "register" | "signup" | "reset";
type AuthStep =
  | "password"
  | "email"
  | "otp"
  | "details"
  | "sent"
  | "signup"
  | "signup-sent"
  | "forgot"
  | "forgot-sent"
  | "reset"
  | "reset-done";

export function AuthCard({
  mode = "signin",
  destination = "/dashboard",
  allowBranchRequest = true,
  resetToken,
  invalidResetToken = false,
}: {
  mode?: AuthMode;
  destination?: string;
  allowBranchRequest?: boolean;
  resetToken?: string;
  invalidResetToken?: boolean;
}) {
  const router = useRouter();
  const { locale, direction, t, toggleLocale } = useLanguage();
  const [step, setStep] = useState<AuthStep>(
    mode === "signup" ? "signup" : mode === "reset" ? "reset" : mode === "register" ? "email" : "password",
  );
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [universityName, setUniversityName] = useState("");
  const [representativeName, setRepresentativeName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const isBranchRequest = mode === "register";
  const BackIcon = direction === "rtl" ? ArrowRight : ArrowLeft;
  const passwordLabel = locale === "ar" ? "كلمة المرور" : "Password";
  const passwordPlaceholder = locale === "ar" ? "اكتب كلمة المرور" : "Enter your password";

  function showError(message?: string) {
    setError(message || t("loginError"));
  }

  async function signInWithPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
      const result = await authClient.signIn.email({ email: email.trim(), password });
      if (result.error) {
        showError(result.error.message);
        return;
      }
      router.push(destination);
      router.refresh();
    } catch {
      showError();
    } finally {
      setLoading(false);
    }
  }

  async function createAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (password !== confirmPassword) {
      showError(locale === "ar" ? "كلمتا المرور مش متطابقتين." : "The passwords do not match.");
      return;
    }
    setLoading(true);
    try {
      const result = await authClient.signUp.email({
        name: fullName.trim(),
        email: email.trim(),
        password,
        callbackURL: `${window.location.origin}/dashboard`,
      });
      if (result.error) {
        showError(result.error.message);
        return;
      }
      setStep("signup-sent");
    } catch {
      showError();
    } finally {
      setLoading(false);
    }
  }

  async function requestPasswordReset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
      const result = await authClient.requestPasswordReset({
        email: email.trim(),
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (result.error) {
        showError(result.error.message);
        return;
      }
      setStep("forgot-sent");
    } catch {
      showError();
    } finally {
      setLoading(false);
    }
  }

  async function saveNewPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!resetToken || invalidResetToken) {
      showError(locale === "ar" ? "رابط الاستعادة غير صالح أو انتهت صلاحيته." : "This reset link is invalid or has expired.");
      return;
    }
    if (password !== confirmPassword) {
      showError(locale === "ar" ? "كلمتا المرور مش متطابقتين." : "The passwords do not match.");
      return;
    }
    setLoading(true);
    try {
      const result = await authClient.resetPassword({ newPassword: password, token: resetToken });
      if (result.error) {
        showError(result.error.message);
        return;
      }
      setStep("reset-done");
    } catch {
      showError();
    } finally {
      setLoading(false);
    }
  }

  async function sendCode() {
    setLoading(true);
    setError("");
    try {
      const result = await authClient.emailOtp.sendVerificationOtp({ email: email.trim(), type: "sign-in" });
      if (result.error) {
        showError(result.error.message);
        return;
      }
      setStep("otp");
    } catch {
      showError();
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
        name: isBranchRequest ? "Branch representative" : "IEEE branch member",
      });
      if (result.error) {
        showError(result.error.message);
        return;
      }
      if (isBranchRequest) {
        setStep("details");
        return;
      }
      router.push(destination);
      router.refresh();
    } catch {
      showError();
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
        showError(result.error);
        return;
      }
      setStep("sent");
    } catch {
      showError();
    } finally {
      setLoading(false);
    }
  }

  const success = step === "sent" || step === "signup-sent" || step === "forgot-sent" || step === "reset-done";
  const title = step === "signup" ? t("createAccount")
    : step === "forgot" || step === "forgot-sent" ? t("forgotPassword")
    : step === "reset" || step === "reset-done" ? t("resetPassword")
    : step === "otp" ? t("code")
    : isBranchRequest ? (step === "sent" ? t("requestSent") : t("registerTitle"))
    : t("loginTitle");
  const subtitle = step === "signup" ? t("signupSubtitle")
    : step === "forgot" ? t("forgotPasswordSubtitle")
    : step === "forgot-sent" ? t("resetEmailSent")
    : step === "reset" ? t("resetPasswordSubtitle")
    : step === "reset-done" ? t("passwordChanged")
    : step === "signup-sent" ? t("verifyEmailSent")
    : step === "otp" ? t("securityNote")
    : isBranchRequest ? t("registerSubtitle")
    : t("loginSubtitle");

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
            <div><span><KeyRound size={17} /></span><div><strong>{locale === "ar" ? "اختار طريقة الدخول" : "Flexible sign-in"}</strong><small>{locale === "ar" ? "كلمة مرور أو كود على الإيميل" : "Password or email code"}</small></div></div>
          </div>
          <div className="story-decoration" aria-hidden="true"><div className="decor-card decor-card-back" /><div className="decor-card decor-card-front"><div className="decor-top"><span /><span /><span /></div><div className="decor-lines"><i /><i /><i /></div><div className="decor-bottom"><span /><span /><b /></div></div><div className="decor-badge"><Check size={16} /></div></div>
        </section>

        <section className="auth-panel-wrap">
          <div className="auth-panel">
            {success ? (
              <div className="request-success">
                <div className="success-icon"><Check size={28} /></div>
                <span className="panel-kicker">{step === "sent" ? t("requestBranch") : t("brand")}</span>
                <h2>{step === "sent" ? t("requestSent")
                  : step === "signup-sent" ? t("verifyEmailSent")
                  : step === "forgot-sent" ? t("resetEmailSent")
                  : t("passwordChanged")}</h2>
                <p>{step === "sent" ? t("requestSentText")
                  : step === "signup-sent" ? t("verifyEmailSentText")
                  : step === "forgot-sent" ? t("resetEmailSentText")
                  : t("passwordChangedText")}</p>
                <Link href="/" className="button button-primary auth-submit">{t("backToSignIn")}</Link>
              </div>
            ) : (
              <>
                <div className="auth-panel-head">
                  <div className="panel-mark"><Mail size={19} /></div>
                  <span className="panel-kicker">{isBranchRequest ? t("requestBranch") : step === "signup" ? t("createAccount") : step === "reset" || step === "forgot" ? t("accountRecovery") : t("signIn")}</span>
                  <h2>{title}</h2>
                  <p>{subtitle}</p>
                </div>

                {step === "password" && (
                  <form className="auth-form" onSubmit={signInWithPassword}>
                    <label className="form-label" htmlFor="email-input">{t("email")}</label>
                    <input id="email-input" className="field-input" type="email" autoComplete="email" placeholder={t("emailPlaceholder")} value={email} onChange={(event) => setEmail(event.target.value)} required />
                    <label className="form-label" htmlFor="password-input">{passwordLabel}</label>
                    <input id="password-input" className="field-input" type="password" autoComplete="current-password" placeholder={passwordPlaceholder} value={password} onChange={(event) => setPassword(event.target.value)} required />
                    <div className="auth-inline-actions"><button type="button" className="text-button" onClick={() => { setError(""); setStep("forgot"); }}>{t("forgotPassword")}</button></div>
                    {error && <div className="form-error" role="alert">{error}</div>}
                    <button className="button button-primary auth-submit" type="submit" disabled={loading}>
                      {loading ? <span className="button-spinner" /> : <KeyRound size={17} />}
                      {loading ? (locale === "ar" ? "لحظة..." : "Working...") : t("signIn")}
                    </button>
                    <button type="button" className="resend-button" onClick={() => { setError(""); setStep("email"); }}>{t("useEmailCode")}</button>
                  </form>
                )}

                {step === "signup" && (
                  <form className="auth-form" onSubmit={createAccount}>
                    <label className="form-label" htmlFor="name-input">{t("fullName")}</label>
                    <input id="name-input" className="field-input" autoComplete="name" value={fullName} onChange={(event) => setFullName(event.target.value)} required minLength={2} maxLength={120} />
                    <label className="form-label" htmlFor="signup-email-input">{t("email")}</label>
                    <input id="signup-email-input" className="field-input" type="email" autoComplete="email" placeholder={t("emailPlaceholder")} value={email} onChange={(event) => setEmail(event.target.value)} required />
                    <label className="form-label" htmlFor="signup-password-input">{passwordLabel}</label>
                    <input id="signup-password-input" className="field-input" type="password" autoComplete="new-password" placeholder={passwordPlaceholder} value={password} onChange={(event) => setPassword(event.target.value)} required minLength={8} />
                    <label className="form-label" htmlFor="confirm-password-input">{t("confirmPassword")}</label>
                    <input id="confirm-password-input" className="field-input" type="password" autoComplete="new-password" placeholder={locale === "ar" ? "اكتب كلمة المرور مرة تانية" : "Enter your password again"} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} required minLength={8} />
                    {error && <div className="form-error" role="alert">{error}</div>}
                    <button className="button button-primary auth-submit" type="submit" disabled={loading}>
                      {loading ? <span className="button-spinner" /> : <Mail size={17} />}
                      {loading ? (locale === "ar" ? "جارٍ إنشاء الحساب..." : "Creating account...") : t("createAccount")}
                    </button>
                  </form>
                )}

                {step === "email" || step === "otp" ? (
                  <form className="auth-form" onSubmit={step === "email" ? requestCode : verifyCode}>
                    <label className="form-label" htmlFor="otp-email-input">{t("email")}</label>
                    <input id="otp-email-input" className="field-input" type="email" autoComplete="email" placeholder={t("emailPlaceholder")} value={email} onChange={(event) => setEmail(event.target.value)} required disabled={step === "otp"} />
                    {step === "otp" && <>
                      <div className="otp-label-row"><label className="form-label" htmlFor="otp-input">{t("code")}</label><button type="button" className="text-button" onClick={() => setStep("email")}><BackIcon size={13} />{t("back")}</button></div>
                      <input id="otp-input" className="field-input otp-input" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} placeholder={t("codePlaceholder")} value={otp} onChange={(event) => setOtp(event.target.value.replace(/\D/g, ""))} required />
                      <small className="field-hint">{t("securityNote")}</small>
                    </>}
                    {error && <div className="form-error" role="alert">{error}</div>}
                    <button className="button button-primary auth-submit" type="submit" disabled={loading}>
                      {loading ? <span className="button-spinner" /> : step === "email" ? <Mail size={17} /> : <KeyRound size={17} />}
                      {loading ? (locale === "ar" ? "لحظة..." : "Working...") : step === "email" ? t("sendCode") : t("verifyCode")}
                    </button>
                    {step === "otp" && <button type="button" className="resend-button" onClick={() => void sendCode()} disabled={loading}>{t("resendCode")}</button>}
                  </form>
                ) : null}

                {step === "forgot" && (
                  <form className="auth-form" onSubmit={requestPasswordReset}>
                    <label className="form-label" htmlFor="recovery-email-input">{t("email")}</label>
                    <input id="recovery-email-input" className="field-input" type="email" autoComplete="email" placeholder={t("emailPlaceholder")} value={email} onChange={(event) => setEmail(event.target.value)} required />
                    {error && <div className="form-error" role="alert">{error}</div>}
                    <button className="button button-primary auth-submit" type="submit" disabled={loading}>
                      {loading ? <span className="button-spinner" /> : <Mail size={17} />}
                      {loading ? (locale === "ar" ? "جارٍ الإرسال..." : "Sending...") : t("sendResetLink")}
                    </button>
                    <button type="button" className="resend-button" onClick={() => { setError(""); setStep("password"); }}><BackIcon size={13} />{t("backToSignIn")}</button>
                  </form>
                )}

                {step === "reset" && (
                  invalidResetToken || !resetToken ? (
                    <div className="auth-form"><div className="form-error" role="alert">{t("invalidResetLink")}</div><Link className="button button-primary auth-submit" href="/">{t("requestNewResetLink")}</Link></div>
                  ) : (
                    <form className="auth-form" onSubmit={saveNewPassword}>
                      <label className="form-label" htmlFor="new-password-input">{t("newPassword")}</label>
                      <input id="new-password-input" className="field-input" type="password" autoComplete="new-password" placeholder={passwordPlaceholder} value={password} onChange={(event) => setPassword(event.target.value)} required minLength={8} />
                      <label className="form-label" htmlFor="new-password-confirm-input">{t("confirmPassword")}</label>
                      <input id="new-password-confirm-input" className="field-input" type="password" autoComplete="new-password" placeholder={locale === "ar" ? "اكتب كلمة المرور مرة تانية" : "Enter your password again"} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} required minLength={8} />
                      {error && <div className="form-error" role="alert">{error}</div>}
                      <button className="button button-primary auth-submit" type="submit" disabled={loading}>
                        {loading ? <span className="button-spinner" /> : <KeyRound size={17} />}
                        {loading ? (locale === "ar" ? "جارٍ الحفظ..." : "Saving...") : t("saveNewPassword")}
                      </button>
                    </form>
                  )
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

                {mode === "signin" && (step === "password" || step === "email") && (
                  <div className="auth-switch">
                    {t("noAccount")} <Link href="/sign-up">{t("createAccount")}</Link>
                    {allowBranchRequest && <><span className="auth-switch-separator"> · </span><Link href="/register-branch">{t("requestBranch")}</Link></>}
                  </div>
                )}
                {mode === "signup" && step === "signup" && <div className="auth-switch">{t("haveAccount")} <Link href="/">{t("signIn")}</Link></div>}
                {isBranchRequest && step === "email" && <div className="auth-switch">{t("haveAccount")} <Link href="/">{t("signIn")}</Link></div>}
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
