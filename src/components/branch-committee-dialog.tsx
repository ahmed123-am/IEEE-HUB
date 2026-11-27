"use client";

import { Plus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useLanguage } from "@/components/language-provider";

export function BranchCommitteeDialog({ slug, seasonId }: { slug: string; seasonId?: string }) {
  const router = useRouter();
  const { locale } = useLanguage();
  const ar = locale === "ar";
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!seasonId) {
      setError(ar ? "لازم يكون فيه موسم نشط الأول." : "Create an active season first.");
      return;
    }
    setLoading(true);
    setError("");
    const form = new FormData(event.currentTarget);
    const response = await fetch(`/api/b/${slug}/committees`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ seasonId, nameAr: form.get("nameAr"), nameEn: form.get("nameEn"), descriptionAr: form.get("descriptionAr"), color: form.get("color") }),
    });
    const result = await response.json() as { error?: string };
    setLoading(false);
    if (!response.ok) {
      setError(result.error ?? (ar ? "تعذر إنشاء اللجنة." : "Could not create the committee."));
      return;
    }
    setOpen(false);
    router.refresh();
  }

  return <><button className="button button-primary" onClick={() => setOpen(true)}><Plus size={15} />{ar ? "لجنة جديدة" : "New committee"}</button>{open && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(false); }}><section className="create-modal committee-modal" role="dialog" aria-modal="true" dir={ar ? "rtl" : "ltr"}><header className="create-modal-head"><div><span className="panel-kicker">{ar ? "تشكيل الموسم" : "Season structure"}</span><h2>{ar ? "إضافة لجنة" : "Add a committee"}</h2></div><button className="icon-button" aria-label={ar ? "إغلاق" : "Close"} onClick={() => setOpen(false)}><X size={17} /></button></header><form className="create-form" onSubmit={(event) => void submit(event)}><label>{ar ? "اسم اللجنة بالعربي" : "Arabic committee name"}<input name="nameAr" required minLength={2} maxLength={140} /></label><label>{ar ? "اسم اللجنة بالإنجليزي (اختياري)" : "English committee name (optional)"}<input name="nameEn" maxLength={140} /></label><label>{ar ? "وصف مختصر" : "Short description"}<textarea name="descriptionAr" rows={3} maxLength={3000} /></label><label>{ar ? "لون اللجنة" : "Committee color"}<input name="color" type="color" defaultValue="#29B7A5" /></label>{error && <div className="form-error" role="alert">{error}</div>}<footer className="create-modal-actions"><button className="button button-secondary" type="button" onClick={() => setOpen(false)}>{ar ? "إلغاء" : "Cancel"}</button><button className="button button-primary" type="submit" disabled={loading}>{loading ? (ar ? "جارٍ الحفظ..." : "Saving...") : (ar ? "حفظ اللجنة" : "Save committee")}</button></footer></form></section></div>}</>;
}
