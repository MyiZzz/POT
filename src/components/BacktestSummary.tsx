import { percent } from "@/lib/market/currencyUnits";
import type { Locale } from "@/lib/i18n";
import { strategyTypeLabel, uiText } from "@/lib/i18n";
import type { BacktestResult } from "@/lib/types";

export function BacktestSummary({ result, locale }: { result: BacktestResult; locale: Locale }) {
  const t = uiText[locale];
  return (
    <section className="panel">
      <div className="panelHeader">
        <div>
          <p className="eyebrow">{t.backtest}</p>
          <h2>{t.fixtureReplay}</h2>
        </div>
      </div>
      <div className="kpiGrid wide">
        <div><small>{t.totalNetRoi}</small><strong>{percent(result.totalNetRoi)}</strong></div>
        <div><small>{t.winRate}</small><strong>{percent(result.winRate)}</strong></div>
        <div><small>{t.maxDrawdown}</small><strong>{percent(result.maxDrawdown)}</strong></div>
        <div><small>{t.capitalUtilization}</small><strong>{percent(result.capitalUtilization)}</strong></div>
        <div><small>{t.goldConsumed}</small><strong>{result.goldConsumed}</strong></div>
        <div><small>{t.rejected}</small><strong>{result.strategiesRejected}</strong></div>
      </div>
      <div className="tableWrap">
        <table>
          <thead>
            <tr><th>{t.type}</th><th>{t.count}</th><th>{t.netRoiSum}</th><th>{t.winRate}</th></tr>
          </thead>
          <tbody>
            {Object.entries(result.byType).map(([type, stats]) => (
              <tr key={type}>
                <td>{strategyTypeLabel(type as keyof typeof result.byType, locale)}</td>
                <td>{stats.count}</td>
                <td>{percent(stats.netRoi)}</td>
                <td>{percent(stats.winRate)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
