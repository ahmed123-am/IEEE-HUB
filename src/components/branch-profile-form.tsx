"use client";

import { Check, UserRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useLanguage } from "@/components/language-provider";

export function BranchProfileForm({ slug, officialName, studentNumber, universityEmail, loginEmail, pending, editable }: {
  slug: string;
  officialName: string;
  studentNumber: string;
  universityEmail: string;
  loginEmail: string;
  pending: boolean;
  editable: boolean;
}) {
  const router = useRouter();
  const { locale, direction } = useLanguage();
  const ar = locale === "ar";
  const [name, setName] = useState(officialName);
  const [number, setNumber] = useState(studentNumber);
  const [email, setEmail] = useState(universityEmail);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setNotice("");
    try {
      const response = await fetch(`/api/b/${slug}/profile-changes`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ officialName: name, studentNumber: number, universityEmail: email }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) {
        setNotice(result.error === "PROFILE_CHANGE_ALREADY_PENDING" ? (ar ? "عندك طلب تعديل مستني الاعتماد بالفعل." : "A profile change request is already pending.") : result.error ?? (ar ? "تعذر إرسال الطلب." : "Could not send the request."));
        return;
      }
      setNotice(ar ? "اترسل طلب التعديل للمشرف أو المجلس." : "Your change request was sent for approval.");
      router.refresh();
    } catch {
      setNotice(ar ? "تعذر الاتصال بالفرع." : "Could not connect to the branch.");
    } finally {
      setBusy(false);
    }
  }

  return <section className="profile-page" dir={direction}><div className="collection-heading"><div><span className="welcome-kicker"><UserRound size={14} />{ar ? "حسابك في الفرع" : "Your branch account"}</span><h1>{ar ? "الملف الشخصي" : "My profile"}</h1><p>{ar ? "تاريخك وساعاتك محفوظين حتى لو غادرت الفرع." : "Your activity and hours stay on record even if you leave the branch."}</p></div></div>
    {pending && <div className="profile-pending-note"><Check size={15} />{ar ? "طلب التعديل الحالي مستني اعتماد المشرف أو المجلس." : "Your profile update is waiting for supervisor or council approval."}</div>}
    {notice && <div className="settings-success" role="status">{notice}</div>}
    <article className="surface-card profile-card"><form className="settings-fields profile-fields" onSubmit={(event) => void submit(event)}><label>{ar ? "الاسم الرسمي" : "Official name"}<input value={name} onChange={(event) => setName(event.target.value)} required maxLength={180} disabled={!editable || pending} /></label><label>{ar ? "الرقم الجامعي" : "Student number"}<input value={number} onChange={(event) => setNumber(event.target.value)} required maxLength={80} disabled={!editable || pending} /></label><label>{ar ? "الإيميل الجامعي (إن وجد)" : "University email (if available)"}<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} disabled={!editable || pending} /></label><div className="profile-primary-email"><span>{ar ? "إيميل تسجيل الدخول" : "Sign-in email"}<strong>{loginEmail}</strong></span><small>{ar ? "يُستخدم كحساب الدخول بكود التحقق." : "Used for verification-code sign-in."}</small></div>{editable && <button className="button button-primary" disabled={busy || pending}>{busy ? (ar ? "جارٍ الإرسال..." : "Sending...") : (ar ? "طلب تعديل البيانات" : "Request a profile change")}</button>}</form></article>
  </section>;
}
