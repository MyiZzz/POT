"""Method #16: Directional versioned gold fee schedule (receive-side per-unit pricing)."""

from __future__ import annotations

import json
import math
from dataclasses import dataclass
from pathlib import Path
from typing import Any


@dataclass(frozen=True)
class GoldFeeSchedule:
    version: str
    fee_side: str
    refund_on_cancel: bool
    rounding: str
    min_order_gold: int
    unit_gold_by_asset_id: dict[str, float]
    unit_gold_by_category_default: dict[str, float]
    fallback_tiers: list[dict[str, Any]]

    @classmethod
    def from_file(cls, path: str | Path) -> "GoldFeeSchedule":
        raw = json.loads(Path(path).read_text(encoding="utf-8"))
        return cls(
            version=str(raw["version"]),
            fee_side=str(raw.get("fee_side", "receive")),
            refund_on_cancel=bool(raw.get("refund_on_cancel", False)),
            rounding=str(raw.get("rounding", "ceil")),
            min_order_gold=int(raw.get("min_order_gold", 100)),
            unit_gold_by_asset_id={k: float(v) for k, v in raw.get("unit_gold_by_asset_id", {}).items()},
            unit_gold_by_category_default={
                k: float(v) for k, v in raw.get("unit_gold_by_category_default", {}).items()
            },
            fallback_tiers=list(raw.get("fallback_unit_gold_by_price_ex_tier", [])),
        )

    def unit_gold(self, asset_id: str, category: str | None, price_ex: float, multiplier: float = 1.0) -> float:
        aid = asset_id.strip().lower()
        if aid in self.unit_gold_by_asset_id:
            base = self.unit_gold_by_asset_id[aid]
        elif category and category.strip().lower() in self.unit_gold_by_category_default:
            base = self.unit_gold_by_category_default[category.strip().lower()]
        else:
            base = 120.0
            for tier in self.fallback_tiers:
                max_p = tier.get("max_price_ex")
                if max_p is None or price_ex <= float(max_p):
                    base = float(tier["unit_gold"])
                    break
        return max(0.0, base * multiplier)

    def leg_gold_cost(
        self,
        *,
        pay_asset_id: str,
        pay_qty: float,
        pay_category: str | None,
        pay_price_ex: float,
        receive_asset_id: str,
        receive_qty: float,
        receive_category: str | None,
        receive_price_ex: float,
        multiplier: float = 1.0,
    ) -> int:
        """Compute gold charged for one Alva/Ange Currency Exchange leg.

        By default fee_side='receive': gold scales with received ('You Want') unit count & tier.
        """
        if self.fee_side == "pay":
            qty = max(0.0, float(pay_qty))
            unit = self.unit_gold(pay_asset_id, pay_category, pay_price_ex, multiplier)
        else:
            qty = max(0.0, float(receive_qty))
            unit = self.unit_gold(receive_asset_id, receive_category, receive_price_ex, multiplier)

        if qty <= 0.0:
            return 0
        raw_gold = qty * unit
        if self.rounding == "ceil":
            rounded = math.ceil(raw_gold)
        elif self.rounding == "floor":
            rounded = math.floor(raw_gold)
        else:
            rounded = round(raw_gold)
        return max(self.min_order_gold, int(rounded))


def legacy_wear_gold_cost(capital_ex: float, steps: int) -> int:
    """Exact replica of src/lib/market/wear.ts linear-in-Exalted gold estimate (for Baseline audit)."""
    cap = max(0.0, float(capital_ex)) if math.isfinite(capital_ex) else 0.0
    st = max(0, int(steps))
    return max(0, round(900 + cap * 115 + st * 350))


def legacy_wear_total_ex(
    *,
    capital_ex: float,
    trade_value_ex: float,
    steps: int,
    freshness_minutes: float = 60.0,
    source_disagreement: float = 0.0,
    volatility: float = 0.08,
    liquidity_score: float = 55.0,
    risk_multiplier: float = 0.5,
) -> tuple[float, int]:
    """Exact replica of src/lib/market/wear.ts calculateWear() for Baseline strategy filtering."""
    gold_cost = legacy_wear_gold_cost(capital_ex, steps)
    stale_bps = 18 if freshness_minutes <= 60 else 18 + min(160, (freshness_minutes - 60) * 2)
    liq_clamped = min(100.0, max(0.0, liquidity_score))
    liq_penalty_bps = round((100.0 - liq_clamped) * 0.9)
    slippage_bps = 35 + liq_penalty_bps
    disagree_bps = round(min(0.5, max(0.0, source_disagreement)) * 10_000 * 0.35)
    vol_bps = round(min(0.8, max(0.0, volatility)) * 10_000 * risk_multiplier)
    gold_ex = gold_cost * 0.000007
    total = (
        gold_ex
        + trade_value_ex * (slippage_bps + stale_bps + disagree_bps + vol_bps) / 10_000.0
    )
    return total, gold_cost
