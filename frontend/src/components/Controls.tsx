import { Languages, Moon, Sun } from "lucide-react";
import clsx from "clsx";
import { useTheme } from "../context/ThemeContext";
import { useI18n, type Lang } from "../i18n/I18nContext";
import { api, getToken } from "../lib/api";

function logUiEvent(event: "theme_change" | "language_change", value: string) {
  if (!getToken()) return;
  api.post("/audit/ui-event", { event, value }).catch(() => undefined);
}

export function ThemeToggle({ className }: { className?: string }) {
  const { theme, toggleTheme } = useTheme();
  const { t } = useI18n();
  const next = theme === "dark" ? "light" : "dark";
  return (
    <button
      type="button"
      onClick={() => {
        toggleTheme();
        logUiEvent("theme_change", next);
      }}
      className={clsx(
        "rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800",
        className
      )}
      title={theme === "dark" ? t("theme.light") : t("theme.dark")}
      aria-label={t("theme.toggle")}
    >
      {theme === "dark" ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
    </button>
  );
}

export function LanguageToggle({ className }: { className?: string }) {
  const { lang, setLang, t } = useI18n();

  const change = (value: Lang) => {
    if (value === lang) return;
    setLang(value);
    logUiEvent("language_change", value);
  };

  return (
    <div
      className={clsx(
        "inline-flex items-center gap-0.5 rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px] font-bold",
        className
      )}
      role="group"
      aria-label={t("lang.toggle")}
    >
      <Languages className="ml-1 h-3.5 w-3.5 text-slate-400" aria-hidden />
      {(["es", "en"] as Lang[]).map((code) => (
        <button
          key={code}
          type="button"
          onClick={() => change(code)}
          className={clsx(
            "rounded-md px-1.5 py-1 uppercase transition",
            lang === code
              ? "bg-surface text-accent-700 shadow-sm ring-1 ring-slate-200"
              : "text-slate-500 hover:text-slate-800"
          )}
          aria-pressed={lang === code}
          title={code === "es" ? t("lang.spanish") : t("lang.english")}
        >
          {code}
        </button>
      ))}
    </div>
  );
}
