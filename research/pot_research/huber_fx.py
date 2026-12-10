"""Method #4: Multi-currency Exchange Network Robust Valuation (Huber Log-Fit) & Low-Gold FX Routing.

Given a connected exchange graph with observed rates R_{ij} (1 unit of i -> R_{ij} units of j):
  1. Fit consistent log-valuations v_i (anchored at v_{exalted} = 0) via volume-weighted Huber IRLS:
       min_v sum_{(i,j)} w_{ij} * huber_delta(log(R_{ij}) - (v_i - v_j))
  2. Detect anomalous/mispriced edges via leave-one-edge-out residual inspection & main-currency shock diagnostics.
  3. Route conversions A -> B comparing direct 1-hop vs 2-hop hub transfers (Divine / Chaos / Exalted)
     by total friction = implied FX spread + receive-side gold cost * shadow price lambda_t.
"""

from __future__ import annotations

import math
from collections import defaultdict, deque
from dataclasses import dataclass
from typing import Any

import numpy as np
import polars as pl
from scipy import sparse
from scipy.sparse.linalg import spsolve

from pot_research.gold_fees import GoldFeeSchedule


@dataclass(frozen=True)
class DirectedFXEdge:
    from_id: str
    to_id: str
    from_name: str
    to_name: str
    from_cat: str
    to_cat: str
    rate: float  # 1 unit of from_id -> rate units of to_id
    volume_ex: float
    from_price_ex: float
    to_price_ex: float


@dataclass(frozen=True)
class EdgeAnomaly:
    from_id: str
    to_id: str
    from_name: str
    to_name: str
    observed_rate: float
    fitted_rate: float
    residual_log: float
    residual_pct: float
    loo_residual_pct: float
    volume_ex: float


@dataclass(frozen=True)
class FXRouteOption:
    path: list[str]
    hops: int
    output_units: float
    implied_value_loss_pct: float
    total_gold: int
    total_friction_ex: float


@dataclass
class HuberFXFitResult:
    slug: str
    anchor_id: str
    node_count: int
    edge_count: int
    log_values: dict[str, float]  # v_i (log Ex-equivalent consistent price)
    fair_prices_ex: dict[str, float]  # exp(v_i)
    hub_deviations_pct: dict[str, float]  # Direct observed vs Huber-fitted for Chaos/Divine
    top_anomalies: list[EdgeAnomaly]
    edges: list[DirectedFXEdge]
    node_categories: dict[str, str]
    node_names: dict[str, str]


def build_directed_fx_edges_from_parquet(
    pairs_parquet: pl.DataFrame,
    slug: str,
    *,
    min_volume_ex: float = 1.0,
) -> list[DirectedFXEdge]:
    """Convert normalized bilateral snapshot pairs into directed FX edges with exact observed bilateral rates.

    In poe2scout SnapshotPairs:
      - When raw traded unit volumes (c1_volume_traded, c2_volume_traded) are present, the exact realized
        bilateral exchange rate is R_{1->2} = c2_volume_traded / c1_volume_traded.
      - Otherwise (e.g. legacy market-state.json snapshots), poe2scout defines:
          c1_relative_price_ex = R_{1->2} * G(c2),  c2_relative_price_ex = (1 / R_{1->2}) * G(c1)
        where G(exalted) = 1.0 identically. Thus when c2 == exalted, R_{1->2} = c1_relative_price_ex;
        when c1 == exalted, R_{1->2} = 1 / c2_relative_price_ex; and for non-exalted pairs, we estimate
        G(i) via volume-weighted median of observed relative_price_ex and recover
        R_{1->2} = sqrt((p1 / G(c2)) * (G(c1) / p2)), avoiding the squared-error bias of naive p1 / p2.
    """
    sub_rows = pairs_parquet.filter(pl.col("slug") == slug).to_dicts()

    # Pass 1: estimate global Ex reference price G(i) per asset for fallback on non-exalted pairs lacking raw volumes
    p_obs: dict[str, list[tuple[float, float]]] = defaultdict(list)
    for row in sub_rows:
        vol = float(row.get("pair_volume_ex") or 0.0)
        if vol < min_volume_ex:
            continue
        p1 = row.get("c1_relative_price_ex")
        p2 = row.get("c2_relative_price_ex")
        if p1 is not None and math.isfinite(p1) and p1 > 0:
            p_obs[str(row["c1_asset_id"])].append((float(p1), vol))
        if p2 is not None and math.isfinite(p2) and p2 > 0:
            p_obs[str(row["c2_asset_id"])].append((float(p2), vol))

    global_ex: dict[str, float] = {"exalted": 1.0}
    for aid, lst in p_obs.items():
        if aid == "exalted":
            continue
        lst.sort(key=lambda x: x[0])
        tot_w = sum(w for _, w in lst)
        acc = 0.0
        for val, w in lst:
            acc += w
            if acc >= 0.5 * tot_w:
                global_ex[aid] = val
                break

    # Pass 2: construct directed edges
    edges: list[DirectedFXEdge] = []
    for row in sub_rows:
        p1 = row.get("c1_relative_price_ex")
        p2 = row.get("c2_relative_price_ex")
        vol = float(row.get("pair_volume_ex") or 0.0)
        if p1 is None or p2 is None or not (math.isfinite(p1) and math.isfinite(p2) and p1 > 0 and p2 > 0):
            continue
        if vol < min_volume_ex:
            continue
        a1, a2 = str(row["c1_asset_id"]), str(row["c2_asset_id"])
        n1, n2 = str(row["c1_name"]), str(row["c2_name"])
        c1, c2 = str(row["c1_category"]), str(row["c2_category"])

        v1 = row.get("c1_volume_traded")
        v2 = row.get("c2_volume_traded")
        if v1 is not None and v2 is not None and math.isfinite(v1) and math.isfinite(v2) and v1 > 0 and v2 > 0:
            fwd_rate = float(v2) / float(v1)
        elif a2 == "exalted":
            fwd_rate = float(p1)
        elif a1 == "exalted":
            fwd_rate = 1.0 / float(p2)
        elif a1 in global_ex and a2 in global_ex:
            fwd_rate = math.sqrt((float(p1) / global_ex[a2]) * (global_ex[a1] / float(p2)))
        else:
            fwd_rate = float(p1) / float(p2)

        if not (math.isfinite(fwd_rate) and fwd_rate > 0):
            continue
        edges.append(DirectedFXEdge(a1, a2, n1, n2, c1, c2, fwd_rate, vol, float(p1), float(p2)))
        edges.append(DirectedFXEdge(a2, a1, n2, n1, c2, c1, 1.0 / fwd_rate, vol, float(p2), float(p1)))
    return edges


def _largest_connected_component(edges: list[DirectedFXEdge], anchor_id: str) -> set[str]:
    adj: dict[str, set[str]] = defaultdict(set)
    for e in edges:
        adj[e.from_id].add(e.to_id)
        adj[e.to_id].add(e.from_id)

    if anchor_id in adj:
        seeds = [anchor_id]
    else:
        seeds = list(adj.keys())

    visited: set[str] = set()
    best_comp: set[str] = set()
    for s in seeds:
        if s in visited:
            continue
        comp: set[str] = set()
        q = deque([s])
        comp.add(s)
        while q:
            u = q.popleft()
            for nxt in adj[u]:
                if nxt not in comp:
                    comp.add(nxt)
                    q.append(nxt)
        visited |= comp
        if anchor_id in comp:
            return comp
        if len(comp) > len(best_comp):
            best_comp = comp
    return best_comp


def _solve_huber_log_values(
    edges: list[DirectedFXEdge],
    nodes: list[str],
    anchor_idx: int,
    *,
    delta: float = 0.05,
    max_iter: int = 25,
    tol: float = 1e-6,
) -> np.ndarray:
    """Solve volume-weighted Huber IRLS for v_i - v_j ≈ log(R_{ij}) with v[anchor_idx] = 0."""
    n_nodes = len(nodes)
    n_edges = len(edges)
    node_idx = {nid: i for i, nid in enumerate(nodes)}

    # Build sparse design matrix A (excluding anchor column since v[anchor] = 0)
    col_map: dict[int, int] = {}
    c_i = 0
    for i in range(n_nodes):
        if i != anchor_idx:
            col_map[i] = c_i
            c_i += 1
    n_vars = n_nodes - 1
    if n_vars <= 0 or n_edges == 0:
        return np.zeros(n_nodes, dtype=np.float64)

    rows_idx: list[int] = []
    cols_idx: list[int] = []
    vals: list[float] = []
    y = np.zeros(n_edges, dtype=np.float64)
    base_w = np.zeros(n_edges, dtype=np.float64)

    for e_i, e in enumerate(edges):
        u = node_idx[e.from_id]
        v = node_idx[e.to_id]
        if u != anchor_idx:
            rows_idx.append(e_i)
            cols_idx.append(col_map[u])
            vals.append(1.0)
        if v != anchor_idx:
            rows_idx.append(e_i)
            cols_idx.append(col_map[v])
            vals.append(-1.0)
        y[e_i] = math.log(max(e.rate, 1e-12))
        base_w[e_i] = max(e.volume_ex, 1.0) ** 0.75

    A = sparse.csc_matrix((vals, (rows_idx, cols_idx)), shape=(n_edges, n_vars), dtype=np.float64)
    reg = sparse.eye(n_vars, format="csc", dtype=np.float64) * 1e-12
    theta = np.zeros(n_vars, dtype=np.float64)
    huber_w = np.ones(n_edges, dtype=np.float64)

    for _ in range(max_iter):
        W = sparse.diags(base_w * huber_w, format="csc")
        AtW = A.T @ W
        sol = np.asarray(spsolve(AtW @ A + reg, AtW @ y), dtype=np.float64)
        diff = float(np.max(np.abs(sol - theta)))
        theta = sol
        resid = A @ theta - y
        abs_r = np.abs(resid)
        huber_w = np.where(abs_r <= delta, 1.0, delta / np.maximum(abs_r, 1e-12))
        if diff < tol:
            break

    full_v = np.zeros(n_nodes, dtype=np.float64)
    for i, col in col_map.items():
        full_v[i] = theta[col]
    return full_v


def fit_huber_fx_network(
    edges: list[DirectedFXEdge],
    slug: str,
    *,
    anchor_id: str = "exalted",
    delta: float = 0.05,
    top_anomalies: int = 15,
) -> HuberFXFitResult:
    """Fit full connected exchange network with Huber loss + Leave-One-Edge-Out anomaly detection."""
    comp = _largest_connected_component(edges, anchor_id)
    comp_edges = [e for e in edges if e.from_id in comp and e.to_id in comp]
    nodes = sorted(comp)
    if anchor_id not in comp:
        anchor_id = nodes[0]
    anchor_idx = nodes.index(anchor_id)
    node_idx = {nid: i for i, nid in enumerate(nodes)}

    node_categories: dict[str, str] = {}
    node_names: dict[str, str] = {}
    for e in comp_edges:
        node_categories[e.from_id] = e.from_cat
        node_categories[e.to_id] = e.to_cat
        node_names[e.from_id] = e.from_name
        node_names[e.to_id] = e.to_name

    # Deduplicate undirected pair observations for symmetric Huber fitting
    # Use one canonical edge per (min_id, max_id) keeping highest volume
    undirected_best: dict[tuple[str, str], DirectedFXEdge] = {}
    for e in comp_edges:
        key = (min(e.from_id, e.to_id), max(e.from_id, e.to_id))
        cur = undirected_best.get(key)
        if cur is None or e.volume_ex > cur.volume_ex:
            undirected_best[key] = e
    fit_edges = list(undirected_best.values())

    v = _solve_huber_log_values(fit_edges, nodes, anchor_idx, delta=delta)
    log_values = {nid: float(v[i]) for i, nid in enumerate(nodes)}
    fair_prices = {nid: float(math.exp(v[i])) for i, nid in enumerate(nodes)}

    # Check direct hub deviation vs Huber-fitted fair price for Divine & Chaos
    hub_deviations: dict[str, float] = {}
    for hub in ("divine", "chaos"):
        if hub not in log_values:
            continue
        direct = [e for e in comp_edges if e.from_id == hub and e.to_id == anchor_id]
        if direct:
            obs_p = max(direct, key=lambda x: x.volume_ex).rate
            fit_p = fair_prices[hub]
            hub_deviations[hub] = round((obs_p - fit_p) / max(fit_p, 1e-9) * 100.0, 3)

    # Identify top residual edges and verify via Leave-One-Edge-Out (LOO) refit
    scored_edges: list[tuple[float, int, DirectedFXEdge, float]] = []
    for idx, e in enumerate(fit_edges):
        pred_log = log_values[e.from_id] - log_values[e.to_id]
        obs_log = math.log(max(e.rate, 1e-12))
        r_log = obs_log - pred_log
        scored_edges.append((abs(r_log), idx, e, r_log))

    scored_edges.sort(key=lambda x: (-x[0], -x[2].volume_ex))
    anomalies: list[EdgeAnomaly] = []
    for _, drop_idx, e, r_log in scored_edges[:top_anomalies]:
        # Leave-One-Edge-Out refit (exclude this single pair and re-check discrepancy)
        loo_edges = [fe for k, fe in enumerate(fit_edges) if k != drop_idx]
        # Verify both endpoints remain connected after removing edge
        deg_from = sum(1 for fe in loo_edges if fe.from_id == e.from_id or fe.to_id == e.from_id)
        deg_to = sum(1 for fe in loo_edges if fe.from_id == e.to_id or fe.to_id == e.to_id)
        if deg_from > 0 and deg_to > 0:
            v_loo = _solve_huber_log_values(loo_edges, nodes, anchor_idx, delta=delta, max_iter=12)
            loo_pred_log = float(v_loo[node_idx[e.from_id]] - v_loo[node_idx[e.to_id]])
            loo_r_log = math.log(max(e.rate, 1e-12)) - loo_pred_log
        else:
            loo_r_log = r_log

        fitted_rate = math.exp(log_values[e.from_id] - log_values[e.to_id])
        anomalies.append(
            EdgeAnomaly(
                from_id=e.from_id,
                to_id=e.to_id,
                from_name=e.from_name,
                to_name=e.to_name,
                observed_rate=e.rate,
                fitted_rate=fitted_rate,
                residual_log=round(r_log, 4),
                residual_pct=round((math.exp(r_log) - 1.0) * 100.0, 2),
                loo_residual_pct=round((math.exp(loo_r_log) - 1.0) * 100.0, 2),
                volume_ex=round(e.volume_ex, 2),
            )
        )

    return HuberFXFitResult(
        slug=slug,
        anchor_id=anchor_id,
        node_count=len(nodes),
        edge_count=len(fit_edges),
        log_values=log_values,
        fair_prices_ex=fair_prices,
        hub_deviations_pct=hub_deviations,
        top_anomalies=anomalies,
        edges=comp_edges,
        node_categories=node_categories,
        node_names=node_names,
    )


def find_lowest_friction_fx_routes(
    fit: HuberFXFitResult,
    from_id: str,
    to_id: str,
    input_qty: float,
    fee_schedule: GoldFeeSchedule,
    *,
    lambda_ex_per_gold: float = 0.001,  # Shadow price of gold in Ex/Gold (~200Ex/Div * 0.25 / 50k)
    hubs: tuple[str, ...] = ("divine", "chaos", "exalted"),
) -> list[FXRouteOption]:
    """Compare direct 1-hop vs 2-hop hub conversion routes by total friction (FX spread + gold * lambda_t)."""
    if from_id not in fit.fair_prices_ex or to_id not in fit.fair_prices_ex:
        return []

    edge_map: dict[tuple[str, str], DirectedFXEdge] = {}
    for e in fit.edges:
        k = (e.from_id, e.to_id)
        if k not in edge_map or e.volume_ex > edge_map[k].volume_ex:
            edge_map[k] = e

    fair_in_ex = input_qty * fit.fair_prices_ex[from_id]
    fair_to_px = fit.fair_prices_ex[to_id]
    options: list[FXRouteOption] = []

    def eval_path(path: list[str]) -> FXRouteOption | None:
        qty = float(input_qty)
        total_gold = 0
        for u, v in zip(path[:-1], path[1:]):
            e = edge_map.get((u, v))
            if e is None:
                return None
            # Apply 0.5% conservative per-hop market spread
            out_qty = qty * e.rate * 0.995
            if out_qty <= 0:
                return None
            leg_g = fee_schedule.leg_gold_cost(
                pay_asset_id=u,
                pay_qty=qty,
                pay_category=fit.node_categories.get(u, "currency"),
                pay_price_ex=fit.fair_prices_ex.get(u, 1.0),
                receive_asset_id=v,
                receive_qty=out_qty,
                receive_category=fit.node_categories.get(v, "currency"),
                receive_price_ex=fit.fair_prices_ex.get(v, 1.0),
            )
            total_gold += leg_g
            qty = out_qty

        out_val_ex = qty * fair_to_px
        fx_loss_ex = max(0.0, fair_in_ex - out_val_ex)
        total_friction_ex = fx_loss_ex + total_gold * lambda_ex_per_gold
        loss_pct = (fx_loss_ex / max(fair_in_ex, 1e-9)) * 100.0
        return FXRouteOption(
            path=path,
            hops=len(path) - 1,
            output_units=round(qty, 4),
            implied_value_loss_pct=round(loss_pct, 3),
            total_gold=total_gold,
            total_friction_ex=round(total_friction_ex, 3),
        )

    # 1-hop direct
    direct = eval_path([from_id, to_id])
    if direct is not None:
        options.append(direct)

    # 2-hop via hubs
    for hub in hubs:
        if hub == from_id or hub == to_id:
            continue
        r = eval_path([from_id, hub, to_id])
        if r is not None:
            options.append(r)

    options.sort(key=lambda o: (o.total_friction_ex, o.total_gold))
    return options
