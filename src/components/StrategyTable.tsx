"use client";

import { ExternalLink, SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { StrategyGlyph } from "@/components/StrategyGlyph";
import type { Locale } from "@/lib/i18n";
import { localeHref, relativeTimeLabel, riskLabel, strategyTypeLabel, translateAssetName, uiText } from "@/lib/i18n";
import { ex, percent, score } from "@/lib/market/currencyUnits";
import type { Strategy } from "@/lib/types";

function compactNumber(value: number): string {
  if (value >= 1000000) {
    return `${(value / 1000000).toFixed(1)}M`;
  }
  if (value >= 1000) {
    return `${(value / 1000).toFixed(1)}K`;
  }
  return value.toFixed(value >= 10 ? 0 : 1);
}

function primaryAsset(strategy: Strategy): string {
  if (strategy.type === "recipe_3_to_1") {
    return strategy.steps.find((step) => step.action === "sell")?.assetName ?? strategy.steps[0]?.assetName ?? strategy.title;
  }
  return strategy.steps[0]?.assetName.replace(" source spread", "") ?? strategy.title.replace(" source spread", "");
}

function pathLabel(strategy: Strategy, locale: Locale): string {
  if (strategy.type === "recipe_3_to_1") {
    return locale === "zh-Hant" ? "3:1 重鑄" : "3:1 reforge";
  }
  if (strategy.type === "cross_currency_flip") {
    return locale === "zh-Hant" ? "來源價差" : "source spread";
  }
  const route = strategy.steps.map((step) => step.assetName).join(" / ");
  return route.length > 44 ? `${route.slice(0, 44)}...` : route;
}

export function StrategyTable({ strategies, locale }: { strategies: Strategy[]; locale: Locale }) {
  const [minRoi, setMinRoi] = useState(3);
  const [risk, setRisk] = useState("all");
  const [type, setType] = useState("all");
  const t = uiText[locale];
  const filtered = useMemo(() => {
    return strategies.filter((strategy) => {
      if (strategy.netRoi * 100 < minRoi) {
        return false;
      }
      if (risk !== "all" && strategy.riskLevel !== risk) {
        return false;
      }
      if (type !== "all" && strategy.type !== type) {
        return false;
      }
      return true;
    });
  }, [strategies, minRoi, risk, type]);

  return (
    <section className="panel strategyPanel">
      <div className="panelHeader">
        <div>
          <p className="eyebrow">{t.dryRunScanner}</p>
          <h2>{t.topManualCandidates}</h2>
          <p className="panelSubtle">{filtered.length} {t.candidatesSubtitle}</p>
        </div>
        <div className="filterBar">
          <SlidersHorizontal aria-hidden size={16} />
          <label>
            {t.minProfitLoss}
            <input type="number" min="0" max="50" value={minRoi} onChange={(event) => setMinRoi(Number(event.target.value))} />
          </label>
          <label>
            {t.risk}
            <select value={risk} onChange={(event) => setRisk(event.target.value)}>
              <option value="all">{t.all}</option>
              <option value="low">{t.low}</option>
              <option value="medium">{t.medium}</option>
              <option value="high">{t.high}</option>
            </select>
          </label>
          <label>
            {t.type}
            <select value={type} onChange={(event) => setType(event.target.value)}>
              <option value="all">{t.all}</option>
              <option value="recipe_3_to_1">{strategyTypeLabel("recipe_3_to_1", locale)}</option>
              <option value="cross_currency_flip">{strategyTypeLabel("cross_currency_flip", locale)}</option>
              <option value="triangular">{strategyTypeLabel("triangular", locale)}</option>
              <option value="quadrilateral">{strategyTypeLabel("quadrilateral", locale)}</option>
              <option value="multi_hop">{strategyTypeLabel("multi_hop", locale)}</option>
            </select>
          </label>
        </div>
      </div>
      <div className="tableWrap">
        <table>
          <thead>
            <tr>
              <th>{t.item}</th>
              <th>{t.path}</th>
              <th>{t.profitLoss}</th>
              <th>{t.net}</th>
              <th>{t.suggestedSize}</th>
              <th>{t.goldCost}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((strategy) => {
              const asset = primaryAsset(strategy);
              const translated = translateAssetName(asset);
              return (
                <tr key={strategy.id}>
                  <td>
                    <div className="itemCell">
                      <StrategyGlyph type={strategy.type} />
                      <span>
                        <Link href={localeHref(`/strategies/${strategy.id}`, locale)}>{asset}</Link>
                        {locale === "zh-Hant" && translated ? <small>{translated}</small> : null}
                      </span>
                    </div>
                  </td>
                  <td>
                    <span className="routeText">{pathLabel(strategy, locale)}</span>
                    <small>{strategyTypeLabel(strategy.type, locale)}</small>
                  </td>
                  <td className={strategy.netRoi >= 0 ? "profitCell" : "lossCell"}>
                    {percent(strategy.netRoi)}
                    <small>{riskLabel(strategy.riskLevel, locale)} / {relativeTimeLabel(strategy.generatedAt, locale)}</small>
                  </td>
                  <td>{ex(strategy.netProfitEx)}</td>
                  <td>
                    {ex(strategy.maxRecommendedSizeEx)}
                    <small>{t.liquidity} {score(strategy.liquidityScore)} / {t.prediction} {score(strategy.predictionScore)}</small>
                  </td>
                  <td>
                    {compactNumber(strategy.wear.goldCost)}
                    <small>{ex(strategy.wear.totalWearEx)}</small>
                  </td>
                  <td className="iconActions">
                    <Link href={localeHref(`/strategies/${strategy.id}`, locale)} title={t.openDetail} aria-label={t.openDetail}>
                      <ExternalLink aria-hidden size={16} />
                    </Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {filtered.length === 0 ? <p className="muted">{t.noCandidates}</p> : null}
    </section>
  );
}
