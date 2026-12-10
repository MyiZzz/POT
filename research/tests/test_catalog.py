"""Unit tests validating completeness of the 17-category poe2scout Currency Exchange SSOT catalog."""

from __future__ import annotations

import json
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
CATALOG_PATH = REPO_ROOT / "config/domain/currency_exchange_catalog.v1.json"
GOLD_CFG_PATH = REPO_ROOT / "config/domain/gold_fee_schedule.v1.json"


def test_currency_exchange_catalog_covers_all_17_poe2scout_categories() -> None:
    catalog = json.loads(CATALOG_PATH.read_text(encoding="utf-8"))
    gold_cfg = json.loads(GOLD_CFG_PATH.read_text(encoding="utf-8"))

    expected_categories = {
        "abyss",
        "breach",
        "currency",
        "delirium",
        "essences",
        "expedition",
        "fragments",
        "idol",
        "incursion",
        "lineagesupportgems",
        "ritual",
        "runes",
        "ultimatum",
        "uncutgems",
        "vaal",
        "vaultkeys",
        "verisium",
    }
    actual_categories = {c["api_id"] for c in catalog["categories"]}
    assert actual_categories == expected_categories
    assert catalog["total_unique_assets"] >= 600
    assert catalog["total_hourly_rows_all_leagues"] >= 5_000_000

    # Every catalog category must have an explicit default gold fee entry
    cat_defaults = set(gold_cfg["unit_gold_by_category_default"].keys())
    assert expected_categories.issubset(cat_defaults)

    # All 3 reference hubs must exist and be classified S_hub
    by_id = {a["asset_id"]: a for a in catalog["assets"]}
    for hub in ("exalted", "chaos", "divine"):
        assert hub in by_id
        assert by_id[hub]["is_reference_currency"] is True
        assert by_id[hub]["liquidity_tier"] == "S_hub"
