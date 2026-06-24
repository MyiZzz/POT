import type { ReactNode } from "react";
import Link from "next/link";
import { Activity, TrendingDown, TrendingUp } from "lucide-react";
import { assetNameLabel, type Locale } from "@/lib/i18n";
import { ex, percent } from "@/lib/market/currencyUnits";
import type { MarketMover, MarketMovers, MarketPriceUnit } from "@/lib/market/browser";

function assetHref(assetKey: string, locale: Locale, unit: MarketPriceUnit): string {
  const search = new URLSearchParams();
  if (unit !== "ex") {
    search.set("unit", unit);
  }
  if (locale === "zh-Hant") {
    search.set("lang", "zh-Hant");
  }
  const query = search.toString();
  return `/market/${encodeURIComponent(assetKey)}${query ? `?${query}` : ""}`;
}

function moverPriceLabel(mover: MarketMover, unit: MarketPriceUnit): string {
  if (unit === "div") {
    return mover.toPriceDiv === null ? "n/a Divine" : `${mover.toPriceDiv.toFixed(3)} Divine`;
  }
  if (unit === "chaos") {
    return mover.toPriceChaos === null ? "n/a Chaos" : `${mover.toPriceChaos.toFixed(3)} Chaos`;
  }
  return ex(mover.toPriceEx);
}

function MoverList({
  empty,
  icon,
  locale,
  movers,
  title,
  unit,
  value,
}: {
  empty: string;
  icon: ReactNode;
  locale: Locale;
  movers: MarketMover[];
  title: string;
  unit: MarketPriceUnit;
  value: (mover: MarketMover) => string;
}) {
  return (
    <div className="moverColumn">
      <h3>{icon}{title}</h3>
      {movers.length ? (
        <ol className="moverList">
          {movers.map((mover) => (
            <li key={`${title}-${mover.assetKey}`}>
              <span>
                <Link href={assetHref(mover.assetKey, locale, unit)}>{assetNameLabel(mover.assetName, locale)}</Link>
                <small>{mover.category} / {moverPriceLabel(mover, unit)}</small>
              </span>
              <strong>{value(mover)}</strong>
            </li>
          ))}
        </ol>
      ) : (
        <p className="muted">{empty}</p>
      )}
    </div>
  );
}

export function MarketMoversPanel({
  category,
  locale,
  movers,
  unit,
}: {
  category?: string;
  locale: Locale;
  movers: MarketMovers;
  unit: MarketPriceUnit;
}) {
  return (
    <section className="panel">
      <div className="panelHeader">
        <div>
          <p className="eyebrow">Market movers</p>
          <h2>{category ?? "All categories"}</h2>
        </div>
      </div>
      <div className="moverGrid">
        <MoverList
          empty="No positive price movers in the current filter."
          icon={<TrendingUp aria-hidden size={16} />}
          locale={locale}
          movers={movers.gainers}
          title="Gainers"
          unit={unit}
          value={(mover) => percent(mover.changePercent)}
        />
        <MoverList
          empty="No negative price movers in the current filter."
          icon={<TrendingDown aria-hidden size={16} />}
          locale={locale}
          movers={movers.decliners}
          title="Decliners"
          unit={unit}
          value={(mover) => percent(mover.changePercent)}
        />
        <MoverList
          empty="No volume proxy expansion in the current filter."
          icon={<Activity aria-hidden size={16} />}
          locale={locale}
          movers={movers.volumeExpansion}
          title="Volume expansion"
          unit={unit}
          value={(mover) => percent(mover.quantityChangePercent ?? 0)}
        />
      </div>
    </section>
  );
}
