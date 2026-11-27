"use client";

import { Moon, Sun } from "lucide-react";
import { useLanguage } from "@/components/language-provider";
import { useTheme } from "@/components/theme-provider";

export function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();
  const { locale } = useLanguage();
  const ar = locale === "ar";
  const isDark = theme === "dark";

  return <button
    className="icon-button theme-toggle"
    type="button"
    onClick={toggleTheme}
    aria-label={isDark ? (ar ? "تفعيل الوضع الفاتح" : "Switch to light mode") : (ar ? "تفعيل الوضع الداكن" : "Switch to dark mode")}
    title={isDark ? (ar ? "الوضع الفاتح" : "Light mode") : (ar ? "الوضع الداكن" : "Dark mode")}
  >{isDark ? <Sun size={17} /> : <Moon size={17} />}</button>;
}
