"""Method #11: Day-ahead electricity-style hourly forecasting (Ridge vs Lasso).

At fixed hourly cutoff t (strictly using <= B_{t-1}), uses prior days (t-24, t-48),
same hour last week (t-168), calendar harmonics (hour-of-day, day-of-week), and trailing
level/trend to forecast next executable hour (t+1) log-volume and volatility.
"""

from __future__ import annotations

import math
from dataclasses import dataclass

import numpy as np
from sklearn.linear_model import Lasso, Ridge
from sklearn.preprocessing import StandardScaler

from pot_research.simulator import LeagueMarketPanel


@dataclass(frozen=True)
class DayAheadEvalResult:
    league: str
    target: str  # "log_vol" | "volatility"
    model_name: str  # "ridge" | "lasso" | "naive_persistence"
    n_samples: int
    oos_r2: float
    oos_mae: float
    oos_corr: float


def build_day_ahead_features_for_asset(
    series: np.ndarray,
    hours_utc: list[object],
) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Build strictly causal day-ahead feature matrix X[k] predicting series[t+1] from <= t-1.

    Returns (t_indices, X, y) where row k corresponds to decision hour t = t_indices[k],
    obs = t - 1, target = series[t + 1] (2-bar forecast across 1h blind zone).
    """
    n_t = series.shape[0]
    if n_t < 175:
        return np.array([], dtype=np.int64), np.zeros((0, 11)), np.array([])

    t_list: list[int] = []
    x_list: list[list[float]] = []
    y_list: list[float] = []

    for t in range(170, n_t - 1):
        obs = t - 1
        y_val = series[t + 1]
        if not math.isfinite(y_val):
            continue
        v_obs = series[obs]
        v_24 = series[obs - 24]
        v_48 = series[obs - 48]
        v_168 = series[obs - 168]
        # Same target hour yesterday (t+1 - 24 = obs - 22) and last week (t+1 - 168 = obs - 166)
        v_same_hod_yest = series[obs - 22]
        v_same_hod_wk = series[obs - 166]
        if not all(math.isfinite(x) for x in (v_obs, v_24, v_48, v_168, v_same_hod_yest, v_same_hod_wk)):
            continue
        win6 = series[obs - 5 : obs + 1]
        win24 = series[obs - 23 : obs + 1]
        m6 = float(np.nanmean(win6))
        m24 = float(np.nanmean(win24))
        if not (math.isfinite(m6) and math.isfinite(m24)):
            continue

        target_dt = hours_utc[t + 1]
        hod = getattr(target_dt, "hour", (t + 1) % 24)
        dow = target_dt.weekday() if hasattr(target_dt, "weekday") else ((t + 1) // 24) % 7

        x_list.append(
            [
                float(v_obs),
                float(v_same_hod_yest),
                float(v_same_hod_wk),
                float(v_24),
                float(v_48),
                float(m6),
                float(m24),
                math.sin(2.0 * math.pi * hod / 24.0),
                math.cos(2.0 * math.pi * hod / 24.0),
                math.sin(2.0 * math.pi * dow / 7.0),
                math.cos(2.0 * math.pi * dow / 7.0),
            ]
        )
        t_list.append(t)
        y_list.append(float(y_val))

    if not x_list:
        return np.array([], dtype=np.int64), np.zeros((0, 11)), np.array([])
    return np.array(t_list, dtype=np.int64), np.array(x_list, dtype=np.float64), np.array(y_list, dtype=np.float64)


def evaluate_day_ahead_models_on_panel(
    panel: LeagueMarketPanel,
    asset_ids: list[str],
    *,
    train_frac: float = 0.50,
) -> tuple[list[DayAheadEvalResult], np.ndarray]:
    """Compare Ridge vs Lasso vs naive persistence on pooled liquid assets; also return causal predicted log_vol[T, A]."""
    n_t, n_a = panel.prices.shape
    log_vol = np.where(np.isfinite(panel.vol_ex) & (panel.vol_ex > 0), np.log1p(panel.vol_ex), np.nan)
    pred_log_vol = np.full((n_t, n_a), np.nan, dtype=np.float64)

    split_t = int(n_t * train_frac)
    results: list[DayAheadEvalResult] = []

    for target_name, matrix in (("log_vol", log_vol), ("volatility", panel.hourly_vol)):
        X_tr_all, y_tr_all = [], []
        X_te_all, y_te_all, t_te_all, a_te_all = [], [], [], []
        for aid in asset_ids:
            a_idx = panel.asset_index.get(aid)
            if a_idx is None:
                continue
            ts, X, y = build_day_ahead_features_for_asset(matrix[:, a_idx], panel.hours)
            if ts.size < 40:
                continue
            tr_m = ts < split_t
            te_m = ts >= split_t
            if int(np.sum(tr_m)) >= 20 and int(np.sum(te_m)) >= 20:
                X_tr_all.append(X[tr_m])
                y_tr_all.append(y[tr_m])
                X_te_all.append(X[te_m])
                y_te_all.append(y[te_m])
                t_te_all.append(ts[te_m])
                a_te_all.append(np.full(int(np.sum(te_m)), a_idx, dtype=np.int64))

        if not X_tr_all or not X_te_all:
            continue

        X_tr = np.vstack(X_tr_all)
        y_tr = np.concatenate(y_tr_all)
        X_te = np.vstack(X_te_all)
        y_te = np.concatenate(y_te_all)
        t_te = np.concatenate(t_te_all)
        a_te = np.concatenate(a_te_all)

        scaler = StandardScaler()
        X_tr_s = scaler.fit_transform(X_tr)
        X_te_s = scaler.transform(X_te)

        # Baseline: naive persistence y_hat = v_obs (feature col 0)
        y_naive = X_te[:, 0]
        models = [
            ("naive_persistence", y_naive),
        ]

        ridge = Ridge(alpha=10.0)
        ridge.fit(X_tr_s, y_tr)
        y_ridge = ridge.predict(X_te_s)
        models.append(("ridge", y_ridge))

        lasso = Lasso(alpha=0.005, max_iter=2000)
        lasso.fit(X_tr_s, y_tr)
        y_lasso = lasso.predict(X_te_s)
        models.append(("lasso", y_lasso))

        if target_name == "log_vol":
            # Populate causal OOS predictions for downstream ML ranker feature
            pred_log_vol[t_te, a_te] = y_ridge
            # For training half, use strictly causal same-hour-yesterday baseline so no in-sample leakage
            for aid in asset_ids:
                a_idx = panel.asset_index.get(aid)
                if a_idx is None:
                    continue
                for t in range(25, split_t):
                    obs = t - 1
                    v_yest = log_vol[obs - 22, a_idx]
                    v_now = log_vol[obs, a_idx]
                    if math.isfinite(v_yest) and math.isfinite(v_now):
                        pred_log_vol[t, a_idx] = 0.55 * v_now + 0.45 * v_yest

        ss_tot = float(np.sum((y_te - np.mean(y_te)) ** 2))
        for m_name, y_hat in models:
            ss_res = float(np.sum((y_te - y_hat) ** 2))
            r2 = 1.0 - ss_res / max(ss_tot, 1e-12)
            mae = float(np.mean(np.abs(y_te - y_hat)))
            corr = float(np.corrcoef(y_te, y_hat)[0, 1]) if np.std(y_hat) > 1e-12 and np.std(y_te) > 1e-12 else 0.0
            results.append(
                DayAheadEvalResult(
                    league=panel.league,
                    target=target_name,
                    model_name=m_name,
                    n_samples=int(y_te.size),
                    oos_r2=round(r2, 4),
                    oos_mae=round(mae, 4),
                    oos_corr=round(corr, 4),
                )
            )

    return results, pred_log_vol
