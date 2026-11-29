"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  Award,
  Bell,
  CalendarDays,
  ChevronDown,
  CircleHelp,
  ClipboardList,
  FileBarChart,
  Globe2,
  GraduationCap,
  LayoutDashboard,
  Menu,
  Settings2,
  UsersRound,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useLanguage } from "@/components/language-provider";
import { ThemeToggle } from "@/components/theme-toggle";

const navItems = [
  { href: "/dashboard", key: "dashboard", icon: LayoutDashboard },
  { href: "/members", key: "members", icon: UsersRound },
  { href: "/committees", key: "committees", icon: GraduationCap },
  { href: "/events", key: "events", icon: CalendarDays },
  { href: "/tasks", key: "tasks", icon: ClipboardList },
  { href: "/hours", key: "hours", icon: Activity },
  { href: "/certificates", key: "certificates", icon: Award },
  { href: "/reports", key: "reports", icon: FileBarChart },
  { href: "/settings", key: "settings", icon: Settings2 },
] as const;

type InboxNotification = { id: string; branchName: string | null; category: string; titleAr: string; titleEn: string | null; bodyAr: string; bodyEn: string | null; createdAt: string; readAt: string | null };

type NavKey = (typeof navItems)[number]["key"];

function BrandMark() {
  return (
    <div className="brand-mark" aria-hidden="true">
      <span>IEEE</span>
      <i />
    </div>
  );
}

export function AppShell({
  children,
  demo = false,
  basePath = "",
  branchName,
  memberName,
  memberRole,
  activeSeasonName,
  readOnly = false,
  readOnlyReason = "suspended",
}: {
  children: React.ReactNode;
  demo?: boolean;
  basePath?: string;
  branchName?: string;
  memberName?: string;
  memberRole?: string;
  activeSeasonName?: string;
  readOnly?: boolean;
  readOnlyReason?: "platform" | "suspended" | "history" | "subscription";
}) {
  const pathname = usePathname();
  const { locale, direction, toggleLocale, t } = useLanguage();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notifications, setNotifications] = useState<InboxNotification[]>([]);
  const [notificationsLoading, setNotificationsLoading] = useState(false);
  const navPath = basePath && pathname.startsWith(basePath) ? pathname.slice(basePath.length) || "/dashboard" : pathname;
  const activeItem = navItems.find((item) => navPath === item.href || navPath.startsWith(`${item.href}/`));
  const canViewBranchReports = ["branch_admin", "supervisor", "council", "platform_viewer"].includes(memberRole ?? "");
  const visibleNavItems = navItems.filter((item) => canViewBranchReports || !["reports", "settings"].includes(item.key));

  useEffect(() => {
    if (!notificationsOpen) return;
    void fetch("/api/notifications", { cache: "no-store" }).then(async (response) => {
      if (!response.ok) return;
      const result = await response.json() as { notifications?: InboxNotification[] };
      setNotifications(result.notifications ?? []);
    }).catch(() => undefined).finally(() => setNotificationsLoading(false));
  }, [notificationsOpen]);

  async function markNotificationRead(notification: InboxNotification) {
    if (notification.readAt) return;
    await fetch(`/api/notifications/${notification.id}`, { method: "PATCH" });
    setNotifications((current) => current.map((item) => item.id === notification.id ? { ...item, readAt: new Date().toISOString() } : item));
  }

  return (
    <div className={`workspace-frame ${direction === "rtl" ? "is-rtl" : "is-ltr"}`} dir={direction}>
      {mobileOpen && <button className="sidebar-scrim" aria-label={t("closeMenu")} onClick={() => setMobileOpen(false)} />}
      <aside className={`sidebar ${mobileOpen ? "sidebar-open" : ""}`}>
        <div className="sidebar-brand">
          <BrandMark />
          <div className="brand-copy">
            <strong>{t("brand")}</strong>
            <span>{t("tagline")}</span>
          </div>
          <button className="icon-button sidebar-close" aria-label={t("closeMenu")} onClick={() => setMobileOpen(false)}>
            <X size={18} />
          </button>
        </div>

        <div className="branch-switcher">
          <div className="branch-avatar"><GraduationCap size={19} /></div>
          <div className="branch-copy">
            <span className="eyebrow">{t("branch")}</span>
            <strong>{branchName ?? t("branchName")}</strong>
          </div>
          <ChevronDown size={16} className="muted-icon" />
        </div>

        <div className="nav-label">{t("navigation")}</div>
        <nav className="primary-nav" aria-label={t("navigation")}>
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const selected = activeItem?.key === item.key;
            return (
              <Link
                key={item.href}
                href={`${basePath}${item.href}`}
                className={`nav-link ${selected ? "nav-link-active" : ""}`}
                aria-current={selected ? "page" : undefined}
                onClick={() => setMobileOpen(false)}
              >
                <Icon size={18} strokeWidth={selected ? 2.2 : 1.8} />
                <span>{t(item.key as NavKey)}</span>
              </Link>
            );
          })}
        </nav>

        <div className="sidebar-spacer" />
        <div className="sidebar-help">
          <div className="help-icon"><CircleHelp size={18} /></div>
          <div>
            <strong>{locale === "ar" ? "محتاج مساعدة؟" : "Need a hand?"}</strong>
            <span>{locale === "ar" ? "دليل سريع لاستخدام المنصة" : "A quick guide to the hub"}</span>
          </div>
          <ChevronDown size={15} className="muted-icon" />
        </div>
        <div className="sidebar-footnote">© 2026 IEEE Branch Hub<br />Developed by Ahmed Galal</div>
      </aside>

      <div className="workspace-content">
        <header className="topbar">
          <div className="topbar-start">
            <button className="icon-button menu-trigger" aria-label={t("openMenu")} onClick={() => setMobileOpen(true)}>
              <Menu size={20} />
            </button>
            <div className="breadcrumb">
              <span>{branchName ?? t("branchName")}</span>
              <span className="breadcrumb-divider">/</span>
              <strong>{activeItem ? t(activeItem.key as NavKey) : t("dashboard")}</strong>
            </div>
          </div>

          <div className="topbar-tools">
            <ThemeToggle />
            <div className="season-select">
              <span>{t("season")}</span>
              <strong>{activeSeasonName || (locale === "ar" ? "لا يوجد موسم نشط" : "No active season")}</strong>
            </div>
            <button className="icon-button language-button" onClick={toggleLocale} aria-label={locale === "ar" ? "Switch to English" : "التبديل إلى العربية"}>
              <Globe2 size={18} />
              <span>{locale === "ar" ? "EN" : "ع"}</span>
            </button>
            <div className="notification-wrap">
              <button
                className={`icon-button notification-button ${notificationsOpen ? "icon-button-selected" : ""}`}
                aria-label={t("notifications")}
                aria-expanded={notificationsOpen}
                onClick={() => {
                  const opening = !notificationsOpen;
                  if (opening) setNotificationsLoading(true);
                  setNotificationsOpen(opening);
                }}
              >
                <Bell size={18} />
                {notifications.some((item) => !item.readAt) && <i className="notification-dot" />}
              </button>
              {notificationsOpen && (
                <div className="notification-popover" role="region" aria-label={t("notifications")}>
                  <strong>{t("notifications")}</strong>
                  {notificationsLoading ? <p>{locale === "ar" ? "جارٍ التحميل..." : "Loading..."}</p> : notifications.length === 0 ? <p>{t("noNotifications")}</p> : <div className="notification-list">{notifications.map((notification) => <button className={`notification-item ${notification.readAt ? "notification-read" : "notification-unread"}`} key={notification.id} onClick={() => void markNotificationRead(notification)}><span>{locale === "ar" ? notification.titleAr : notification.titleEn || notification.titleAr}</span><small>{locale === "ar" ? notification.bodyAr : notification.bodyEn || notification.bodyAr}</small><time>{new Date(notification.createdAt).toLocaleDateString(locale === "ar" ? "ar-EG" : "en-US")}</time></button>)}</div>}
                </div>
              )}
            </div>
            {memberRole === "platform_viewer" ? <div className="profile-chip">
              <span className="profile-avatar">{memberName?.trim().slice(0, 1) ?? "P"}</span>
              <span className="profile-copy"><strong>{memberName ?? (locale === "ar" ? "مسؤول المنصة" : "Platform admin")}</strong><small>{roleTitle(memberRole, locale)}</small></span>
            </div> : <Link className="profile-chip" href={`${basePath}/profile`}>
              <span className="profile-avatar">{memberName?.trim().slice(0, 1) ?? "ن"}</span>
              <span className="profile-copy"><strong>{memberName || (locale === "ar" ? "حسابي" : "My account")}</strong><small>{memberRole ? roleTitle(memberRole, locale) : t("role")}</small></span>
              <ChevronDown size={15} />
            </Link>}
          </div>
        </header>

        {demo && <div className="demo-ribbon"><span />{t("demo")} · {locale === "ar" ? "البيانات المعروضة للتجربة" : "Sample data for preview"}</div>}
        {readOnly && <div className="demo-ribbon read-only-ribbon"><span />{readOnlyReason === "platform"
          ? (locale === "ar" ? "عرض مسؤول المنصة — بيانات الفرع للقراءة فقط" : "Platform view — branch data is read-only")
          : readOnlyReason === "subscription"
            ? (locale === "ar" ? "انتهت صلاحية الاشتراك — البيانات متاحة للعرض فقط حتى التجديد" : "Subscription expired — data is view-only until renewal")
          : readOnlyReason === "history"
            ? (locale === "ar" ? "سجل العضوية السابق — البيانات متاحة للعرض فقط" : "Former member record — data is view-only")
            : (locale === "ar" ? "الفرع موقوف مؤقتًا — البيانات متاحة للعرض فقط" : "Branch suspended — data is view-only")}</div>}
        <main className="page-content">{children}</main>
      </div>
    </div>
  );
}

function roleTitle(role: string, locale: "ar" | "en") {
  if (locale === "en") return role.replaceAll("_", " ");
  return ({ branch_admin: "مسؤول الفرع", supervisor: "المشرف", council: "المجلس", committee_head: "رئيس لجنة", member: "عضو", platform_viewer: "مسؤول المنصة" } as Record<string, string>)[role] ?? role;
}
