"use client";

import { Printer } from "lucide-react";
import { useLanguage } from "@/components/language-provider";
import { ThemeToggle } from "@/components/theme-toggle";

export type CertificateField = "recipientName" | "studentNumber" | "recipientRole" | "branchName" | "universityName" | "seasonName" | "hours" | "issueDate";
const fieldLabels: Record<CertificateField, [string, string]> = {
  recipientName: ["مُنحت إلى", "Presented to"], studentNumber: ["الرقم الجامعي", "Student number"],
  recipientRole: ["الصفة", "Role"], branchName: ["فرع IEEE", "IEEE Branch"], universityName: ["الجامعة", "University"],
  seasonName: ["الموسم", "Season"], hours: ["ساعات المشاركة", "Participation hours"], issueDate: ["تاريخ الإصدار", "Issue date"],
};

export function CertificatePrintView({
  fields,
  snapshot,
  backgroundDataUrl,
  wordDownloadUrl,
}: {
  fields: CertificateField[];
  snapshot: Record<string, unknown>;
  backgroundDataUrl?: string;
  wordDownloadUrl?: string;
}) {
  const { locale } = useLanguage();
  const ar = locale === "ar";
  const recipientName = String(snapshot.recipientName ?? "");
  const visibleFields = fields.filter((field) => field !== "recipientName" && snapshot[field] !== undefined && snapshot[field] !== "");
  return <main className="certificate-print-page" dir={ar ? "rtl" : "ltr"}>
    <div className="certificate-print-toolbar"><div><strong>{ar ? "نسخة الشهادة" : "Certificate preview"}</strong><span>{ar ? "استخدم الطباعة واختر الحفظ PDF." : "Print and choose Save as PDF."}</span></div><div><ThemeToggle /><button className="button button-primary" onClick={() => window.print()}><Printer size={15} />{ar ? "طباعة / حفظ PDF" : "Print / Save PDF"}</button>{wordDownloadUrl && <a className="button button-secondary" href={wordDownloadUrl}>{ar ? "تنزيل Word" : "Download Word"}</a>}</div></div>
    <section className="certificate-sheet" style={backgroundDataUrl ? { backgroundImage: `url("${backgroundDataUrl}")` } : undefined}>
      <div className="certificate-sheet-content">
        <span className="certificate-kicker">{ar ? "شهادة تقدير ومشاركة" : "Certificate of Participation"}</span>
        {recipientName && <h1>{recipientName}</h1>}
        <div className="certificate-values">{visibleFields.map((field) => <div className={`certificate-value certificate-value-${field}`} key={field}><span>{fieldLabels[field][ar ? 0 : 1]}</span><strong>{String(snapshot[field])}{field === "hours" ? (ar ? " ساعة" : " hours") : ""}</strong></div>)}</div>
        <span className="certificate-signature-line">{ar ? "IEEE Student Branch" : "IEEE Student Branch"}</span>
      </div>
    </section>
  </main>;
}
