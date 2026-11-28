"use client";

import Link from "next/link";
import { ArrowUpLeft, GraduationCap, Mail, ShieldCheck } from "lucide-react";
import { useLanguage } from "@/components/language-provider";

type BranchChoice = { slug: string; branchName: string; role: string };
type PendingMembership = { slug: string; branchName: string; branchStatus: string };

export function DashboardEntry({
  branches,
  pendingMemberships,
  application,
  databaseUnavailable = false,
}: {
  branches: BranchChoice[];
  pendingMemberships: PendingMembership[];
  application: { universityName: string; status: string } | null;
  databaseUnavailable?: boolean;
}) {
  const { locale, direction } = useLanguage();
  const ar = locale === "ar";
  const roleName = (role: string) => ar
    ? ({ branch_admin: "مسؤول الفرع", supervisor: "المشرف", council: "المجلس", committee_head: "رئيس لجنة", member: "عضو" } as Record<string, string>)[role] ?? "عضو"
    : role.replaceAll("_", " ");

  return (
    <main className="workspace-entry-page" dir={direction}>
      <header className="workspace-entry-brand"><span><GraduationCap size={19} /></span><strong>IEEE Branch Hub</strong></header>
      <section className="workspace-entry-card">
        <div className="workspace-entry-icon"><ShieldCheck size={22} /></div>
        <p className="welcome-kicker">{databaseUnavailable ? (ar ? "إعداد المنصة" : "Platform setup") : (ar ? "بيانات حقيقية من قاعدة البيانات" : "Live branch data")}</p>
        <h1>{databaseUnavailable ? (ar ? "قاعدة البيانات غير متصلة" : "Database is not connected") : branches.length > 1 ? (ar ? "اختار الفرع" : "Choose a branch") : (ar ? "حسابك جاهز" : "Your account is ready")}</h1>

        {databaseUnavailable ? (
          <p>{ar ? "الداشبورد مش هيعرض أرقام تجريبية. وصّل قاعدة البيانات عشان تظهر بيانات الفرع الفعلية." : "The dashboard will not show sample numbers. Connect the database to load actual branch data."}</p>
        ) : branches.length > 0 ? (
          <>
            <p>{ar ? "اختار مساحة الفرع اللي عايز تفتحها." : "Choose the branch workspace you want to open."}</p>
            <div className="workspace-entry-list">
              {branches.map((branch) => (
                <Link className="workspace-entry-branch" href={`/b/${branch.slug}/dashboard`} key={branch.slug}>
                  <span className="workspace-entry-branch-icon"><GraduationCap size={18} /></span>
                  <span className="workspace-entry-branch-copy"><strong>{branch.branchName}</strong><small>{roleName(branch.role)}</small></span>
                  <ArrowUpLeft size={17} />
                </Link>
              ))}
            </div>
          </>
        ) : pendingMemberships.length > 0 ? (
          <>
            <p>{ar ? "طلب انضمامك لسه مستني اعتماد الفرع. هتظهر البيانات بعد الموافقة." : "Your branch membership is waiting for approval. Your workspace will appear after approval."}</p>
            <div className="workspace-entry-list">
              {pendingMemberships.map((membership) => (
                membership.branchStatus === "active" ? (
                  <Link className="workspace-entry-branch" href={`/b/${membership.slug}/join?requested=1`} key={membership.slug}>
                    <span className="workspace-entry-branch-icon"><GraduationCap size={18} /></span>
                    <span className="workspace-entry-branch-copy"><strong>{membership.branchName}</strong><small>{ar ? "طلب الانضمام قيد المراجعة" : "Membership request pending"}</small></span>
                    <ArrowUpLeft size={17} />
                  </Link>
                ) : (
                  <div className="workspace-entry-branch" key={membership.slug}>
                    <span className="workspace-entry-branch-icon"><GraduationCap size={18} /></span>
                    <span className="workspace-entry-branch-copy"><strong>{membership.branchName}</strong><small>{ar ? "الفرع لسه تحت المراجعة" : "Branch setup is under review"}</small></span>
                  </div>
                )
              ))}
            </div>
          </>
        ) : application?.status === "pending" ? (
          <div className="workspace-entry-notice"><Mail size={18} /><span>{ar ? `طلب إنشاء فرع ${application.universityName} وصل للإدارة ومستني المراجعة.` : `Your branch request for ${application.universityName} is waiting for review.`}</span></div>
        ) : application?.status === "rejected" ? (
          <div className="workspace-entry-notice"><Mail size={18} /><span>{ar ? `طلب إنشاء فرع ${application.universityName} لم تتم الموافقة عليه. تواصل مع إدارة المنصة لمعرفة التفاصيل.` : `The branch request for ${application.universityName} was not approved. Contact platform support for details.`}</span></div>
        ) : (
          <p>{ar ? "حسابك لسه مش مربوط بفرع. افتح رابط فرعك للانضمام، أو قدّم طلب إنشاء فرع." : "Your account is not linked to a branch yet. Open your branch invitation link, or submit a branch request."}</p>
        )}

        {!databaseUnavailable && !branches.length && !pendingMemberships.length && application?.status !== "pending" && (
          <Link className="button button-primary workspace-entry-action" href="/register-branch">{ar ? "طلب إنشاء فرع" : "Request a branch"}</Link>
        )}
      </section>
    </main>
  );
}
