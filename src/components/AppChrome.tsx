import { BarChart3, BookOpen, Cpu, Database, Languages, LayoutDashboard, RefreshCw, ScanLine, Search, TrendingUp } from "lucide-react";
import Link from "next/link";
import { DEFAULT_LEAGUE } from "@/lib/types";
import type { ReactNode } from "react";
import type { Locale } from "@/lib/i18n";
import { localeHref, oppositeLocale, uiText } from "@/lib/i18n";

type AppChromeProps = {
  locale: Locale;
  active: "dashboard" | "scanner" | "backtest" | "detail" | "market" | "quant" | "sources" | "online";
  league?: string;
  updatedAt?: string;
  children: ReactNode;
  actions?: ReactNode;
  languageHref?: string;
};

export function AppChrome({ locale, active, league, updatedAt, children, actions, languageHref: requestedLanguageHref }: AppChromeProps) {
  const t = uiText[locale];
  const languageHref =
    requestedLanguageHref ??
    (active === "backtest"
      ? localeHref("/backtest", oppositeLocale(locale))
      : active === "market"
        ? localeHref("/market", oppositeLocale(locale))
        : active === "quant"
          ? localeHref("/quant", oppositeLocale(locale))
          : active === "online"
            ? localeHref("/online", oppositeLocale(locale))
            : active === "sources"
            ? localeHref("/sources", oppositeLocale(locale))
            : active === "scanner"
              ? localeHref("/scanner", oppositeLocale(locale))
      : localeHref("/", oppositeLocale(locale)));

  return (
    <main className="marketShell">
      <aside className="sideRail" aria-label={t.navigation}>
        <Link className="brandMark" href={localeHref("/", locale)}>
          <span>POT</span>
          <strong>Console</strong>
        </Link>

        <div className="leagueBlock">
          <span className="sideLabel">{t.league.toUpperCase()}</span>
          <div className="leagueSelect">{league ?? DEFAULT_LEAGUE}</div>
          <p className="updatedLine">{updatedAt ? `${t.updated} ${updatedAt}` : t.manualOnlyShort}</p>
        </div>

        <nav className="sideNav">
          <Link className={active === "dashboard" ? "active" : ""} href={localeHref("/", locale)}>
            <LayoutDashboard aria-hidden size={18} />
            <span>{t.dashboard}</span>
          </Link>
          <Link className={active === "scanner" ? "active" : ""} href={localeHref("/scanner", locale)}>
            <ScanLine aria-hidden size={18} />
            <span>{t.marketScanner}</span>
          </Link>
          <Link className={active === "backtest" ? "active" : ""} href={localeHref("/backtest", locale)}>
            <BarChart3 aria-hidden size={18} />
            <span>{t.backtest}</span>
          </Link>
          <Link className={active === "market" ? "active" : ""} href={localeHref("/market", locale)}>
            <Search aria-hidden size={18} />
            <span>Market</span>
          </Link>
          <Link className={active === "quant" ? "active" : ""} href={localeHref("/quant", locale)}>
            <TrendingUp aria-hidden size={18} />
            <span>Quant</span>
          </Link>
          <Link className={active === "online" ? "active" : ""} href={localeHref("/online", locale)}>
            <Cpu aria-hidden size={18} />
            <span>Online ML</span>
          </Link>
          <Link className={active === "sources" ? "active" : ""} href={localeHref("/sources", locale)}>
            <Database aria-hidden size={18} />
            <span>{t.sourceHealth}</span>
          </Link>
          <a href="#guide">
            <BookOpen aria-hidden size={18} />
            <span>{t.guides}</span>
          </a>
        </nav>

        <div className="sideFooter">
          <Link href={languageHref}>
            <Languages aria-hidden size={18} />
            <span>{locale === "zh-Hant" ? t.english : t.traditionalChinese}</span>
          </Link>
          <div>
            <RefreshCw aria-hidden size={18} />
            <span>{t.manualOnlyShort}</span>
          </div>
        </div>
      </aside>

      <section className="workspace">
        {actions ? <div className="actionDock">{actions}</div> : null}
        {children}
      </section>
    </main>
  );
}
