"use client";

import Link from "next/link";
import {
  Activity,
  ArrowUpLeft,
  ArrowUpToLine,
  CalendarPlus,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  Clock3,
  FileCheck2,
  Award,
  Plus,
  Sparkles,
  UsersRound,
} from "lucide-react";
import { useLanguage } from "@/components/language-provider";
import type { DashboardData } from "@/lib/dashboard-data";

function MetricCard({
  icon: Icon,
  label,
  value,
  note,
  tone,
}: {
  icon: typeof UsersRound;
  label: string;
  value: string;
  note: string;
  tone: string;
}) {
  return (
    <article className="metric-card">
      <div className={`metric-icon ${tone}`}><Icon size={19} strokeWidth={1.9} /></div>
      <div className="metric-main">
        <span className="metric-label">{label}</span>
        <div className="metric-value-row">
          <strong className="metric-value">{value}</strong>
        </div>
        <span className="metric-note">{note}</span>
      </div>
      <div className="metric-sparkline" aria-hidden="true">
        <span /><span /><span /><span /><span /><span /><span />
      </div>
    </article>
  );
}

function SectionTitle({ title, action, href = "#" }: { title: string; action: string; href?: string }) {
  const { direction } = useLanguage();
  const Arrow = direction === "rtl" ? ChevronLeft : ChevronRight;
  return (
    <div className="section-title-row">
      <h2>{title}</h2>
      <Link className="text-link" href={href}>{action}<Arrow size={15} /></Link>
    </div>
  );
}

export function DashboardOverview({ basePath = "", data, role }: { basePath?: string; data: DashboardData; role: string }) {
  const { locale, direction, t } = useLanguage();
  const canViewBranchReports = ["branch_admin", "supervisor", "council", "platform_viewer"].includes(role);
  const canManageBranch = ["branch_admin", "supervisor", "council", "platform_viewer"].includes(role);
  const monthLabel = (month: string) => new Intl.DateTimeFormat(locale === "ar" ? "ar-EG" : "en-US", { month: "short" }).format(new Date(`${month}-01T00:00:00.000Z`));
  const chartPoints = data.chart.map((point) => ({ month: monthLabel(point.month), total: point.total }));
  const chartMaximum = Math.max(...chartPoints.map((point) => point.total), 1);
  const upcomingRows = data.upcoming.map((event, index) => {
    const date = new Date(event.startsAt);
    const format = (targetLocale: "ar" | "en") => new Intl.DateTimeFormat(targetLocale === "ar" ? "ar-EG" : "en-US", { weekday: "long", hour: "numeric", minute: "2-digit" }).format(date);
    return {
      id: event.id,
      day: new Intl.DateTimeFormat(locale === "ar" ? "ar-EG" : "en-US", { day: "2-digit" }).format(date),
      month: new Intl.DateTimeFormat(locale === "ar" ? "ar-EG" : "en-US", { month: "short" }).format(date),
      title: { ar: event.title, en: event.titleEn ?? event.title },
      meta: { ar: `${format("ar")} · ${event.location ?? ""}`, en: `${format("en")} · ${event.location ?? ""}` },
      mode: event.mode,
      color: ["mint", "lavender", "peach"][index % 3],
    };
  });
  const displayReviews = data.reviews.map((review, index) => {
    const time = new Intl.DateTimeFormat(locale === "ar" ? "ar-EG" : "en-US", { dateStyle: "short", timeStyle: "short" }).format(new Date(review.submittedAt));
    return { initials: review.memberName.slice(0, 2), name: { ar: review.memberName, en: review.memberName }, task: { ar: review.taskTitle, en: review.taskTitleEn ?? review.taskTitle }, time: { ar: time, en: time }, color: ["coral", "blue", "purple"][index % 3], taskId: review.taskId };
  });
  const number = (value: number) => new Intl.NumberFormat(locale === "ar" ? "ar-EG" : "en-US", { maximumFractionDigits: 1 }).format(value);

  return (
    <div className="dashboard-page">
      <section className="welcome-row">
        <div>
          <div className="welcome-kicker"><Sparkles size={14} /> {data.seasonName}</div>
          <h1>{locale === "ar" ? "أهلاً بيكم في فرعكم" : "Welcome to your branch"}</h1>
          <p>{t("welcomeText")}</p>
        </div>
        {canManageBranch && <div className="welcome-actions">
          <Link href={`${basePath}/events?new=1`} className="button button-primary"><CalendarPlus size={17} />{t("createEvent")}</Link>
          <Link href={`${basePath}/members?new=1`} className="button button-secondary"><Plus size={17} />{t("inviteMember")}</Link>
        </div>}
      </section>

      <section className="metrics-grid" aria-label={locale === "ar" ? "إحصائيات الفرع" : "Branch statistics"}>
        <MetricCard icon={UsersRound} label={t("totalMembers")} value={number(data.totalMembers)} note={t("activeMembers")} tone="tone-mint" />
        <MetricCard icon={CalendarPlus} label={t("eventsThisSeason")} value={number(data.eventCount)} note={`${number(data.publishedEventCount)} ${t("publishedEvents")}`} tone="tone-blue" />
        <MetricCard icon={Clock3} label={t("earnedHours")} value={number(data.earnedHours)} note={t("hoursUnit")} tone="tone-violet" />
        <MetricCard icon={FileCheck2} label={t("openTasks")} value={number(data.openTasks)} note={`${number(data.needsReview)} ${t("needsReview")}`} tone="tone-amber" />
      </section>

      <section className="dashboard-grid-main">
        <article className="surface-card activity-card">
          <div className="card-heading-row">
            <div>
              <SectionTitle title={t("activity")} action={t("viewDetails")} href={`${basePath}/${canViewBranchReports ? "reports" : "hours"}`} />
              <p className="card-subtitle">{t("activityText")}</p>
            </div>
            <button className="select-pill">{locale === "ar" ? "آخر 6 شهور" : "Last 6 months"}<ChevronDownIcon direction={direction} /></button>
          </div>
          <div className="chart-wrap" role="img" aria-label={t("activityText")}>
            <div className="chart-grid-lines"><span>{number(chartMaximum)}</span><span>{number(chartMaximum * .75)}</span><span>{number(chartMaximum * .5)}</span><span>{number(chartMaximum * .25)}</span><span>0</span></div>
            <div className="chart-bars">
              {chartPoints.map((point, index) => (
                <div className="chart-column" key={point.month}>
                  <div className={`chart-bar ${index === chartPoints.length - 1 ? "chart-bar-current" : ""}`} style={{ height: point.total > 0 ? `${Math.max(5, point.total / chartMaximum * 88)}%` : "0%" }}>
                    {index === chartPoints.length - 1 && <span className="chart-tooltip">{number(point.total)} {t("hoursUnit")}</span>}
                  </div>
                  <span className="chart-month">{point.month}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="chart-footer">
            <div className="chart-legend"><i />{locale === "ar" ? "الساعات المعتمدة" : "Approved hours"}</div>
            <div className="chart-insight"><ArrowUpLeft size={14} />{locale === "ar" ? "الساعات المسجلة خلال آخر 6 شهور" : "Hours recorded over the last 6 months"}</div>
          </div>
        </article>

        <article className="surface-card pulse-card">
          <div className="pulse-orbit orbit-one" /><div className="pulse-orbit orbit-two" />
          <div className="pulse-top"><span className="pulse-label">{t("branchPulse")}</span><span className="pulse-live"><i />{locale === "ar" ? "من قاعدة البيانات" : "From database"}</span></div>
          <div className="pulse-symbol"><Activity size={24} /></div>
          <h2>{locale === "ar" ? "مؤشرات تحتاج متابعة" : "Items to follow up"}</h2>
          <p>{locale === "ar" ? "الملخص ده مبني على سجلات الفرع المسجلة." : "This summary is based on saved branch records."}</p>
          <div className="live-metrics"><div><span>{locale === "ar" ? "مهام للمراجعة" : "Tasks to review"}</span><strong>{number(data.needsReview)}</strong></div><div><span>{locale === "ar" ? "شهادات للاعتماد" : "Certificates to approve"}</span><strong>{number(data.pendingCertificates)}</strong></div><div><span>{locale === "ar" ? "إيفنتات قادمة" : "Upcoming events"}</span><strong>{number(data.upcoming.length)}</strong></div></div>
        </article>
      </section>

      <section className="dashboard-grid-lower">
        <article className="surface-card upcoming-card">
          <SectionTitle title={t("upcoming")} action={t("viewAll")} href={`${basePath}/events`} />
          <div className="event-list">
            {upcomingRows.map((event) => (
              <Link href={`${basePath}/events`} className="event-row" key={event.id}>
                <div className={`event-date ${event.color}`}><strong>{event.day}</strong><span>{event.month}</span></div>
                <div className="event-copy"><strong>{event.title[locale]}</strong><span>{event.meta[locale]}</span></div>
                <span className={`event-mode ${event.mode}`}>{event.mode === "online" ? t("online") : event.mode === "hybrid" ? t("hybrid") : t("onsite")}</span>
                <ChevronRight size={16} className="event-arrow" />
              </Link>
            ))}
            {!upcomingRows.length && <div className="collection-empty dashboard-empty"><strong>{locale === "ar" ? "مفيش إيفنتات قادمة" : "No upcoming events"}</strong></div>}
          </div>
          <Link className="bottom-link" href={`${basePath}/events`}>{locale === "ar" ? "التقويم الكامل" : "Open event calendar"}<ArrowUpToLine size={15} /></Link>
        </article>

        <article className="surface-card review-card">
          <div className="review-heading">
            <div><SectionTitle title={t("taskReview")} action={t("viewAll")} href={`${basePath}/tasks`} /><p className="card-subtitle">{t("taskReviewText")}</p></div>
            <span className="review-count">{data.needsReview}</span>
          </div>
          <div className="review-list">
            {displayReviews.map((row) => (
              <div className="review-row" key={row.taskId || row.name.en}>
                <div className={`member-avatar ${row.color}`}>{row.initials}</div>
                <div className="review-copy"><strong>{row.name[locale]}</strong><span>{row.task[locale]}</span></div>
                <div className="review-end"><span>{row.time[locale]}</span><Link href={row.taskId ? `${basePath}/tasks/${row.taskId}` : `${basePath}/tasks`} className="review-action">{t("review")}</Link></div>
              </div>
            ))}
            {!displayReviews.length && <div className="collection-empty dashboard-empty"><strong>{locale === "ar" ? "مفيش تسليمات مستنية المراجعة" : "No submissions waiting for review"}</strong></div>}
          </div>
          <div className="review-foot"><CircleCheck size={15} />{locale === "ar" ? "التسليمات المعروضة من سجلات الفرع" : "Submissions shown from branch records"}</div>
        </article>
      </section>

      <section className="bottom-strip">
        <div className="strip-icon"><Award size={19} /></div>
        <div className="strip-copy"><strong>{t("certificatesReady")}</strong><span>{locale === "ar" ? `${number(data.pendingCertificates)} شهادة مستنية الاعتماد` : `${number(data.pendingCertificates)} certificates waiting for approval`}</span></div>
        <Link href={`${basePath}/certificates`} className="button button-dark">{locale === "ar" ? "راجع الشهادات" : "Review certificates"}<ChevronRight size={15} /></Link>
      </section>
    </div>
  );
}

function ChevronDownIcon({ direction }: { direction: "rtl" | "ltr" }) {
  return <ChevronDown size={14} className={direction === "rtl" ? "mirror-icon" : undefined} />;
}
