import type { ReactNode } from "react";
import Link from "next/link";
import { Activity, TrendingDown, TrendingUp } from "lucide-react";
import { assetNameLabel } from "@/lib/i18n";
import { ex, percent } from "@/lib/market/currencyUnits";
import type { MarketMover, MarketMovers, MarketPriceUnit } from "@/lib/market/browser";
import { marketAssetHref, type MarketNavigationContext } from "@/lib/market/navigation";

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
  movers,
  navigation,
  title,
  value,
}: {
  empty: string;
  icon: ReactNode;
  movers: MarketMover[];
  navigation: MarketNavigationContext;
  title: string;
  value: (mover: MarketMover) => string;
}) {
  const { locale, unit } = navigation;
  return (
    <div className="moverColumn">
      <h3>{icon}{title}</h3>
      {movers.length ? (
        <ol className="moverList">
          {movers.map((mover) => (
            <li key={`${title}-${mover.assetKey}`}>
              <span>
                <Link href={marketAssetHref(mover.assetKey, navigation)}>{assetNameLabel(mover.assetName, locale)}</Link>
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
  movers,
  navigation,
}: {
  movers: MarketMovers;
  navigation: MarketNavigationContext;
}) {
  const { category } = navigation;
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
          movers={movers.gainers}
          navigation={navigation}
          title="Gainers"
          value={(mover) => percent(mover.changePercent)}
        />
        <MoverList
          empty="No negative price movers in the current filter."
          icon={<TrendingDown aria-hidden size={16} />}
          movers={movers.decliners}
          navigation={navigation}
          title="Decliners"
          value={(mover) => percent(mover.changePercent)}
        />
        <MoverList
          empty="No volume proxy expansion in the current filter."
          icon={<Activity aria-hidden size={16} />}
          movers={movers.volumeExpansion}
          navigation={navigation}
          title="Volume expansion"
          value={(mover) => percent(mover.quantityChangePercent ?? 0)}
        />
      </div>
    </section>
  );
}
