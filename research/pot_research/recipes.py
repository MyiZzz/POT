"""Recipe registry resolver: verified deterministic recipes vs legacy POT prefix heuristic."""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any


@dataclass(frozen=True)
class ResolvedRecipe:
    id: str
    family: str
    station: str
    irreversible: bool
    verified: str
    input_asset_id: str
    input_name: str
    input_category: str
    input_qty: int
    output_asset_id: str
    output_name: str
    output_category: str
    output_qty: int
    craft_gold_fee: int = 0


def _norm_key(name: str) -> str:
    return " ".join(name.strip().lower().split())


def resolve_verified_deterministic_recipes(
    recipes_config_path: str | Path,
    assets: list[dict[str, Any]],
) -> list[ResolvedRecipe]:
    """Resolve explicit deterministic recipes + verified pattern rules against a league's asset table."""
    cfg = json.loads(Path(recipes_config_path).read_text(encoding="utf-8"))
    by_asset_id = {str(a["asset_id"]).strip().lower(): a for a in assets}
    by_norm_name = {_norm_key(str(a["asset_name"])): a for a in assets}
    resolved: dict[str, ResolvedRecipe] = {}

    def match_leg(leg: dict[str, Any]) -> dict[str, Any] | None:
        candidates = [leg["asset_id"], *(leg.get("aliases") or [])]
        for cid in candidates:
            hit = by_asset_id.get(str(cid).strip().lower())
            if hit is not None:
                return hit
        return by_norm_name.get(_norm_key(str(leg["name"])))

    for rec in cfg.get("deterministic_recipes", []):
        inputs = rec.get("inputs") or []
        outputs = rec.get("outputs") or []
        if len(inputs) != 1 or len(outputs) != 1:
            continue
        in_asset = match_leg(inputs[0])
        out_asset = match_leg(outputs[0])
        if in_asset is None or out_asset is None:
            continue
        resolved[rec["id"]] = ResolvedRecipe(
            id=rec["id"],
            family=rec["family"],
            station=rec["station"],
            irreversible=bool(rec.get("irreversible", True)),
            verified=str(rec.get("verified", "verified_wiki")),
            input_asset_id=str(in_asset["asset_id"]),
            input_name=str(in_asset["asset_name"]),
            input_category=str(in_asset["category"]),
            input_qty=int(inputs[0]["qty"]),
            output_asset_id=str(out_asset["asset_id"]),
            output_name=str(out_asset["asset_name"]),
            output_category=str(out_asset["category"]),
            output_qty=int(outputs[0]["qty"]),
            craft_gold_fee=int(rec.get("craft_gold_fee", 0)),
        )

    # Verified pattern rules (e.g., Lesser X Rune -> X Rune -> Greater X Rune)
    for rule in cfg.get("deterministic_pattern_rules", []):
        cat = str(rule["category"]).strip().lower()
        in_pref = str(rule["input_prefix"])
        out_pref = str(rule["output_prefix"])
        for asset in assets:
            if str(asset["category"]).strip().lower() != cat:
                continue
            name = str(asset["asset_name"])
            if in_pref:
                if not name.startswith(in_pref):
                    continue
                base = name[len(in_pref) :]
            else:
                if any(name.startswith(p) for p in ("Lesser ", "Greater ", "Perfect ")):
                    continue
                base = name
            target_name = f"{out_pref}{base}"
            out_asset = by_norm_name.get(_norm_key(target_name))
            if out_asset is None or str(out_asset["category"]).strip().lower() != cat:
                continue
            rid = f"{rule['id']}:{asset['asset_id']}->{out_asset['asset_id']}"
            resolved[rid] = ResolvedRecipe(
                id=rid,
                family=str(rule["family"]),
                station="reforging_bench",
                irreversible=bool(rule.get("irreversible", True)),
                verified=str(rule.get("verified", "verified_wiki")),
                input_asset_id=str(asset["asset_id"]),
                input_name=name,
                input_category=str(asset["category"]),
                input_qty=int(rule["input_qty"]),
                output_asset_id=str(out_asset["asset_id"]),
                output_name=str(out_asset["asset_name"]),
                output_category=str(out_asset["category"]),
                output_qty=int(rule["output_qty"]),
                craft_gold_fee=int(rule.get("craft_gold_fee", 0)),
            )

    return sorted(resolved.values(), key=lambda r: r.id)


def resolve_legacy_pot_prefix_recipes(assets: list[dict[str, Any]]) -> list[ResolvedRecipe]:
    """Exact replica of src/lib/strategies/recipeRules.ts prefix heuristic (for Baseline comparison)."""
    allowed_cats = {"runes", "essences", "delirium", "fragments", "breach", "verisium", "vaal"}
    by_norm = {_norm_key(str(a["asset_name"])): a for a in assets}
    resolved: dict[str, ResolvedRecipe] = {}

    def possible_next(name: str) -> list[str]:
        if name.startswith("Lesser "):
            base = name[len("Lesser ") :]
            return [base, f"Greater {base}"]
        if name.startswith("Greater "):
            base = name[len("Greater ") :]
            return [f"Perfect {base}"]
        if not any(name.startswith(p) for p in ("Lesser ", "Greater ", "Perfect ")):
            return [f"Greater {name}", f"Perfect {name}"]
        return []

    for asset in assets:
        if str(asset["category"]).strip().lower() not in allowed_cats:
            continue
        name = str(asset["asset_name"])
        for out_name in possible_next(name):
            out_asset = by_norm.get(_norm_key(out_name))
            if out_asset is None:
                continue
            rid = f"legacy_recipe:{asset['asset_id']}->{out_asset['asset_id']}"
            # Flag whether this legacy guess is actually known to be non-deterministic (e.g., essences)
            cat = str(asset["category"]).strip().lower()
            verified = "legacy_probabilistic_misclassified" if cat in ("essences", "breach") else "legacy_heuristic"
            resolved[rid] = ResolvedRecipe(
                id=rid,
                family=f"legacy_{cat}_3to1",
                station="reforging_bench",
                irreversible=True,
                verified=verified,
                input_asset_id=str(asset["asset_id"]),
                input_name=name,
                input_category=str(asset["category"]),
                input_qty=3,
                output_asset_id=str(out_asset["asset_id"]),
                output_name=str(out_asset["asset_name"]),
                output_category=str(out_asset["category"]),
                output_qty=1,
                craft_gold_fee=0,
            )

    return sorted(resolved.values(), key=lambda r: r.id)
