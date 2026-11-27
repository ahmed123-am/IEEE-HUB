"use client";

import { Plus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useLanguage } from "@/components/language-provider";

export function HoursAdjustmentDialog({ slug, seasonId, members }: { slug: string; seasonId?: string; members: Array<{ userId: string; name: string }> }) {
  const router = useRouter();
  const { locale } = useLanguage();
  const ar = locale === "ar";
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!seasonId) { setError(ar ? "لازم يكون فيه موسم نشط." : "An active season is required."); return; }
    setBusy(true);
    setError("");
    const form = new FormData(event.currentTarget);
    const response = await fetch(`/api/b/${slug}/hours`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: form.get("userId"), seasonId, delta: Number(form.get("delta")), reason: form.get("reason") }),
    });
    const result = await response.json() as { error?: string };
    setBusy(false);
    if (!response.ok) { setError(result.error ?? (ar ? "تعذر تسجيل تعديل الساعات." : "Could not record the hour adjustment.")); return; }
    setOpen(false);
    router.refresh();
  }

  return <><button className="button button-primary" onClick={() => setOpen(true)}><Plus size={15} />{ar ? "تعديل ساعات" : "Adjust hours"}</button>{open && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(false); }}><section className="create-modal committee-modal" role="dialog" aria-modal="true" dir={ar ? "rtl" : "ltr"}><header className="create-modal-head"><div><span className="panel-kicker">{ar ? "سجل الساعات" : "Hour ledger"}</span><h2>{ar ? "إضافة تعديل موثق" : "Add a documented adjustment"}</h2></div><button className="icon-button" aria-label={ar ? "إغلاق" : "Close"} onClick={() => setOpen(false)}><X size={17} /></button></header><form className="create-form" onSubmit={(event) => void submit(event)}><label>{ar ? "العضو" : "Member"}<select name="userId" required defaultValue=""><option value="" disabled>{ar ? "اختار عضو" : "Select a member"}</option>{members.map((member) => <option key={member.userId} value={member.userId}>{member.name}</option>)}</select></label><label>{ar ? "مقدار الساعات (+ أو -)" : "Hours (+ or -)"}<input name="delta" type="number" step="0.25" min="-1000" max="1000" required /></label><label>{ar ? "سبب التعديل" : "Reason for adjustment"}<textarea name="reason" minLength={3} maxLength={2000} rows={3} required /></label>{error && <div className="form-error" role="alert">{error}</div>}<footer className="create-modal-actions"><button type="button" className="button button-secondary" onClick={() => setOpen(false)}>{ar ? "إلغاء" : "Cancel"}</button><button className="button button-primary" disabled={busy}>{busy ? (ar ? "جارٍ الحفظ..." : "Saving...") : (ar ? "حفظ التعديل" : "Save adjustment")}</button></footer></form></section></div>}</>;
}
