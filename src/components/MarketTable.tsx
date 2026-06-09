import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { assetNameLabel, localeHref, relativeTimeLabel, type Locale } from "@/lib/i18n";
import { ex, score } from "@/lib/market/currencyUnits";
import { priceInUnit, type MarketAssetSummary, type MarketPriceUnit } from "@/lib/market/browser";

function unitLabel(unit: MarketPriceUnit): string {
  return unit === "div" ? "Div" : unit === "chaos" ? "Chaos" : "Ex";
}

function formatNumber(value: number | null, digits = 3): string {
  return value === null ? "n/a" : value.toFixed(digits);
}

function compact(value: number | null): string {
  if (value === null) {
    return "n/a";
  }
  if (value >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(1)}M`;
  }
  if (value >= 1_000) {
    return `${(value / 1_000).toFixed(1)}K`;
  }
  return value.toFixed(value >= 10 ? 0 : 1);
}

export function MarketTable({
  assets,
  locale,
  unit,
}: {
  assets: MarketAssetSummary[];
  locale: Locale;
  unit: MarketPriceUnit;
}) {
  return (
    <div className="tableWrap marketTable">
      <table>
        <thead>
          <tr>
            <th>Asset</th>
            <th>Category</th>
            <th>Price ({unitLabel(unit)})</th>
            <th>Price Ex</th>
            <th>Volume</th>
            <th>Sources</th>
            <th>Updated</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {assets.map((asset) => (
            <tr key={asset.assetKey}>
              <td>
                <div className="assetCell">
                  <span
                    aria-hidden
                    className={asset.iconUrl ? "assetIcon" : "assetIcon assetIconFallback"}
                    style={asset.iconUrl ? { backgroundImage: `url(${asset.iconUrl})` } : undefined}
                  />
                  <span>
                    <Link href={localeHref(`/market/${encodeURIComponent(asset.assetKey)}`, locale)}>
                      {assetNameLabel(asset.assetName, locale)}
                    </Link>
                    <small>{asset.assetId}</small>
                  </span>
                </div>
              </td>
              <td>{asset.category}</td>
              <td className="profitCell">{formatNumber(priceInUnit(asset, unit))}</td>
              <td>{ex(asset.priceEx)}</td>
              <td>
                {compact(asset.volume24h)}
                <small>supply {compact(asset.supply)} / demand {compact(asset.demand)}</small>
              </td>
              <td>
                {asset.sourceCount}
                <small>{asset.sourceIds.join(", ")}</small>
              </td>
              <td>
                {relativeTimeLabel(asset.latestCapturedAt, locale)}
                <small>{score(asset.confidence * 100)}</small>
              </td>
              <td className="iconActions">
                <Link href={localeHref(`/market/${encodeURIComponent(asset.assetKey)}`, locale)} title="Open asset">
                  <ExternalLink aria-hidden size={16} />
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
