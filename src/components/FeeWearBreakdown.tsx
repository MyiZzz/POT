import { ex } from "@/lib/market/currencyUnits";
import type { Locale } from "@/lib/i18n";
import { uiText } from "@/lib/i18n";
import type { WearBreakdown } from "@/lib/types";

export function FeeWearBreakdown({ wear, locale }: { wear: WearBreakdown; locale: Locale }) {
  const t = uiText[locale];
  const rows = [
    [t.goldCost, `${wear.goldCost} ${t.gold}`, ex(wear.goldCostExEquivalent)],
    [t.slippageWear, "", ex(wear.slippageWearEx)],
    [t.staleDataWear, "", ex(wear.staleDataWearEx)],
    [t.sourceDisagreementWear, "", ex(wear.sourceDisagreementWearEx)],
    [t.volatilityWear, "", ex(wear.volatilityWearEx)],
    [t.totalWear, "", ex(wear.totalWearEx)],
  ];

  return (
    <div className="breakdown">
      {rows.map(([label, detail, value]) => (
        <div className="breakdownRow" key={label}>
          <span>{label}</span>
          <small>{detail}</small>
          <strong>{value}</strong>
        </div>
      ))}
    </div>
  );
}
