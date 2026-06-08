import Link from "next/link";
import { AppChrome } from "@/components/AppChrome";
import { BacktestSummary } from "@/components/BacktestSummary";
import { PriceChart } from "@/components/PriceChart";
import { getDashboardData } from "@/lib/dashboard";
import { localeHref, oppositeLocale, resolveLocale, uiText } from "@/lib/i18n";

export default async function BacktestPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const locale = resolveLocale(await searchParams);
  const t = uiText[locale];
  const { backtest } = await getDashboardData();
  return (
    <AppChrome locale={locale} active="backtest" league={backtest.league}>
      <header className="workspaceHeader">
        <div>
          <p className="eyebrow">{t.simulation}</p>
          <h1>{t.backtestReview}</h1>
        </div>
        <Link className="textLink" href={localeHref("/backtest", oppositeLocale(locale))}>{locale === "zh-Hant" ? t.english : t.traditionalChinese}</Link>
      </header>
      <section className="panel">
        <div className="panelHeader">
          <div>
            <p className="eyebrow">{t.equityCurve}</p>
            <h2>{backtest.from} {t.to} {backtest.to}</h2>
          </div>
        </div>
        <PriceChart data={backtest.equityCurve} />
      </section>
      <BacktestSummary result={backtest} locale={locale} />
    </AppChrome>
  );
}
