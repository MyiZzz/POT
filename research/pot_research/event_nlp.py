"""Method #21: External Patch/KOL NLP Event Extractor (Python mirror of src/lib/online/eventMonitor.ts).

Shares SSOT config/domain/event_lexicon.v1.json and config/domain/recipes.v1.json.
Strictly stamps system `first_known_utc` and deduplicates by SHA-256 content hash.
"""

from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


@dataclass(frozen=True)
class ExtractedEvent:
    event_id: str
    content_hash: str
    first_known_utc: str
    source: str
    title: str
    direction: str
    trigger_hard_freeze: bool
    confidence: float
    matched_keywords: list[str]
    affected_categories: list[str]
    affected_asset_ids: list[str]
    impacted_recipe_ids: list[str]


def extract_market_event_from_text(
    text: str,
    *,
    config_dir: Path,
    title: str | None = None,
    source: str = "manual_text",
    first_known_utc: str | None = None,
) -> ExtractedEvent:
    lexicon = json.loads((config_dir / "event_lexicon.v1.json").read_text(encoding="utf-8"))
    recipes_cfg = json.loads((config_dir / "recipes.v1.json").read_text(encoding="utf-8"))
    catalog_path = config_dir / "currency_exchange_catalog.v1.json"
    catalog_assets: list[dict[str, Any]] = []
    if catalog_path.exists():
        catalog_assets = json.loads(catalog_path.read_text(encoding="utf-8")).get("assets", [])

    raw = text.strip()
    ttl = (title.strip() if title else (raw.splitlines()[0] if raw else "Untitled"))[:140]
    combined = f"{ttl}\n{raw}".lower()
    content_hash = hashlib.sha256(combined.encode("utf-8")).hexdigest()[:16]
    ts = first_known_utc or datetime.now(timezone.utc).isoformat()

    dir_order = ["rule_change_freeze", "supply_down", "supply_up", "demand_up", "demand_down"]
    matched_kw: list[str] = []
    dir_scores: dict[str, int] = {}
    for d in dir_order:
        pats = lexicon["direction_patterns"].get(d, [])
        hits = 0
        for p in pats:
            if p.lower() in combined:
                hits += 1
                matched_kw.append(p)
        if hits > 0:
            dir_scores[d] = hits

    if dir_scores.get("rule_change_freeze", 0) > 0:
        direction = "rule_change_freeze"
    elif dir_scores:
        direction = max(dir_scores.items(), key=lambda kv: kv[1])[0]
    else:
        direction = "neutral_watch"

    affected_cats: set[str] = set()
    for cat, kws in lexicon.get("category_keywords", {}).items():
        if any(kw.lower() in combined for kw in kws):
            affected_cats.add(cat)

    affected_assets: set[str] = set()
    for a in catalog_assets:
        nm = str(a.get("name", ""))
        aid = str(a.get("asset_id", ""))
        if len(nm) >= 5 and nm.lower() in combined:
            affected_assets.add(aid)
            affected_cats.add(str(a.get("category", "")))

    impacted_recipes: set[str] = set()
    for rec in recipes_cfg.get("deterministic_recipes", []):
        rec_aids: set[str] = set()
        for inp in rec.get("inputs", []):
            rec_aids.add(inp["asset_id"])
            rec_aids.update(inp.get("aliases", []))
            if inp["name"].lower() in combined:
                affected_assets.add(inp["asset_id"])
        for out in rec.get("outputs", []):
            rec_aids.add(out["asset_id"])
            rec_aids.update(out.get("aliases", []))
            if out["name"].lower() in combined:
                affected_assets.add(out["asset_id"])
        fam = rec.get("family", "")
        touches_asset = bool(rec_aids & affected_assets)
        touches_cat = (
            (fam == "delirium_emotion_3to1" and "delirium" in affected_cats)
            or (fam == "splinter_combine" and bool({"breach", "delirium"} & affected_cats))
            or (fam == "shard_combine" and "currency" in affected_cats)
        )
        if touches_asset or touches_cat:
            impacted_recipes.add(rec["id"])

    trigger_freeze = direction == "rule_change_freeze" and (
        bool(impacted_recipes) or bool(affected_cats) or len(matched_kw) >= 2
    )
    conf = min(0.98, round(0.45 + 0.12 * len(matched_kw) + 0.08 * len(affected_assets), 2))
    return ExtractedEvent(
        event_id=f"evt_{content_hash}",
        content_hash=content_hash,
        first_known_utc=ts,
        source=source,
        title=ttl,
        direction=direction,
        trigger_hard_freeze=trigger_freeze,
        confidence=conf,
        matched_keywords=sorted(set(matched_kw))[:12],
        affected_categories=sorted(affected_cats),
        affected_asset_ids=sorted(affected_assets)[:20],
        impacted_recipe_ids=sorted(impacted_recipes),
    )
