#!/usr/bin/env python3
"""Idempotently upload POT research Parquet dataset, domain configs, Stage 0 reports, and notebooks to Google Drive."""

from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import time
from pathlib import Path


def run_gdrive(account: str, args: list[str], max_retries: int = 6) -> str:
    env = dict(os.environ, AGY_ACCOUNT=account)
    backoff = 5.0
    for attempt in range(max_retries):
        res = subprocess.run(["gdrive", *args], env=env, capture_output=True, text=True)
        if res.returncode == 0:
            return res.stdout.strip()
        err = (res.stderr or res.stdout or "").strip()
        if any(tok in err for tok in ("RATE_LIMIT_EXCEEDED", "rateLimitExceeded", "429", "503", "500")):
            if attempt + 1 < max_retries:
                print(f"  [RETRY {attempt + 1}/{max_retries - 1}] Drive rate limit/transient error, sleeping {backoff:.0f}s...")
                time.sleep(backoff)
                backoff = min(backoff * 2.0, 45.0)
                continue
        raise RuntimeError(f"gdrive {' '.join(args)} failed (rc={res.returncode}): {err}")
    raise RuntimeError("unreachable")


def list_children(account: str, folder_id: str) -> dict[str, str]:
    raw = run_gdrive(account, ["readonly", "ls", folder_id, "--json"])
    items = json.loads(raw) if raw else []
    return {str(it["name"]): str(it["id"]) for it in items if isinstance(it, dict) and "name" in it and "id" in it}


def ensure_folder(account: str, name: str, parent_id: str | None, existing: dict[str, str] | None = None) -> str:
    if existing is None and parent_id is not None:
        existing = list_children(account, parent_id)
    if existing and name in existing:
        print(f"EXISTS DIR  {name} -> {existing[name]}")
        return existing[name]
    args = ["mutate", "mkdir", name]
    if parent_id is not None:
        args += ["--parent", parent_id]
    out = run_gdrive(account, args)
    m = re.search(r"\(ID:\s*([^)]+)\)", out)
    if not m:
        raise RuntimeError(f"Failed to parse folder ID from: {out}")
    fid = m.group(1).strip()
    print(f"CREATED DIR {name} -> {fid}")
    return fid


def sync_file(account: str, local_path: Path, parent_id: str, existing: dict[str, str], mime: str | None = None) -> str:
    name = local_path.name
    if name in existing:
        fid = existing[name]
        args = ["mutate", "update", fid, str(local_path)]
        if mime:
            args += ["--mime-type", mime]
        run_gdrive(account, args)
        print(f"UPDATED     {local_path} -> {fid}")
        return fid
    args = ["mutate", "upload", str(local_path), "--parent", parent_id]
    if mime:
        args += ["--mime-type", mime]
    out = run_gdrive(account, args)
    m = re.search(r"\(ID:\s*([^)]+)\)", out)
    fid = m.group(1).strip() if m else "uploaded"
    print(f"UPLOADED    {local_path} -> {fid}")
    return fid


def main() -> None:
    parser = argparse.ArgumentParser(description="Idempotently sync POT research artifacts to Google Drive.")
    parser.add_argument("--account", default="willzeng03@gmail.com")
    parser.add_argument("--root-folder-id", default="1Fa9RhfgDFkcs0Ao5BOAPNddD5CfLL0c7")
    parser.add_argument("--parquet-dir", default="research/data/parquet")
    parser.add_argument("--skip-existing", action="store_true", default=True)
    args = parser.parse_args()

    acct = args.account
    root_id = args.root_folder_id
    root_children = list_children(acct, root_id)

    data_id = ensure_folder(acct, "data", root_id, root_children)
    notebooks_id = ensure_folder(acct, "notebooks", root_id, root_children)
    reports_id = ensure_folder(acct, "reports", root_id, root_children)
    config_id = ensure_folder(acct, "config", root_id, root_children)
    models_id = ensure_folder(acct, "models", root_id, root_children)

    data_children = list_children(acct, data_id)
    parquet_id = ensure_folder(acct, "parquet", data_id, data_children)
    parquet_children = list_children(acct, parquet_id)

    reports_children = list_children(acct, reports_id)
    stage0_rep_id = ensure_folder(acct, "stage0", reports_id, reports_children)
    stage1_rep_id = ensure_folder(acct, "stage1", reports_id, reports_children)
    stage2_rep_id = ensure_folder(acct, "stage2", reports_id, reports_children)
    stage3_rep_id = ensure_folder(acct, "stage3", reports_id, reports_children)
    stage4_rep_id = ensure_folder(acct, "stage4", reports_id, reports_children)

    # 1. Sync manifest and top-level catalog/pair Parquets
    for top_name in ("dataset_manifest.json", "currency_exchange_catalog.parquet", "exchange_pairs_snapshot.parquet"):
        top_file = Path(args.parquet_dir) / top_name
        if top_file.exists():
            sync_file(acct, top_file, parquet_id, parquet_children)
            time.sleep(1.5)

    # 2. Sync each league parquet folder
    for league_dir in sorted(Path(args.parquet_dir).glob("league=*")):
        if not league_dir.is_dir():
            continue
        lid = ensure_folder(acct, league_dir.name, parquet_id, parquet_children)
        l_children = list_children(acct, lid)
        for pf in sorted(league_dir.glob("*.parquet")):
            if args.skip_existing and pf.name in l_children:
                print(f"SKIP EXISTS {pf} ({l_children[pf.name]})")
                continue
            sync_file(acct, pf, lid, l_children)
            time.sleep(1.5)

    # 3. Sync Colab notebooks
    nb_children = list_children(acct, notebooks_id)
    for nb in sorted(Path("research/notebooks").glob("*.ipynb")):
        sync_file(acct, nb, notebooks_id, nb_children, mime="application/vnd.google.colaboratory")
        time.sleep(1.5)

    # 4. Sync Stage 0 & Stage 1 reports
    rep_children = list_children(acct, stage0_rep_id)
    for rf in [Path("docs/research/stage0_baseline_audit.md"), Path("docs/research/stage0_baseline_audit.json")]:
        if rf.exists():
            sync_file(acct, rf, stage0_rep_id, rep_children)
            time.sleep(1.5)

    rep1_children = list_children(acct, stage1_rep_id)
    for rf in [Path("docs/research/stage1_ablation_report.md"), Path("docs/research/stage1_ablation_report.json")]:
        if rf.exists():
            sync_file(acct, rf, stage1_rep_id, rep1_children)
            time.sleep(1.5)

    rep2_children = list_children(acct, stage2_rep_id)
    for rf in [Path("docs/research/stage2_ablation_report.md"), Path("docs/research/stage2_ablation_report.json")]:
        if rf.exists():
            sync_file(acct, rf, stage2_rep_id, rep2_children)
            time.sleep(1.5)

    rep3_children = list_children(acct, stage3_rep_id)
    for rf in [
        Path("docs/research/phase1_huber_fx_and_s1b_clean.md"),
        Path("docs/research/phase1_huber_fx_and_s1b_clean.json"),
        Path("docs/research/stage3_ablation_report.md"),
        Path("docs/research/stage3_ablation_report.json"),
    ]:
        if rf.exists():
            sync_file(acct, rf, stage3_rep_id, rep3_children)
            time.sleep(1.5)

    for doc_name in ("poe2scout_currency_exchange_catalog.md", "route_a_online_deployment_and_calibration.md"):
        doc_p = Path("docs/research") / doc_name
        if doc_p.exists():
            sync_file(acct, doc_p, reports_id, reports_children)
            time.sleep(1.5)

    rep4_children = list_children(acct, stage4_rep_id)
    for rf in [Path("docs/research/stage4_deep_ablation_report.md"), Path("docs/research/stage4_deep_ablation_report.json")]:
        if rf.exists():
            sync_file(acct, rf, stage4_rep_id, rep4_children)
            time.sleep(1.5)

    # 5. Sync SSOT domain configs
    cfg_children = list_children(acct, config_id)
    for cf in sorted(Path("config/domain").glob("*.json")):
        sync_file(acct, cf, config_id, cfg_children)
        time.sleep(1.5)

    # 6. Sync exported model artifacts (JSON trees + golden fixtures)
    models_root_dir = Path("artifacts/models")
    if models_root_dir.exists():
        models_children = list_children(acct, models_id)
        for mdir in sorted(models_root_dir.iterdir()):
            if not mdir.is_dir():
                continue
            mid = ensure_folder(acct, mdir.name, models_id, models_children)
            m_children = list_children(acct, mid)
            for mf in sorted(mdir.glob("*.json")):
                sync_file(acct, mf, mid, m_children)
                time.sleep(1.5)

    print("DRIVE_SYNC_COMPLETE")


if __name__ == "__main__":
    main()
