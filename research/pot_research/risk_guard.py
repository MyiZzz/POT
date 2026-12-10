"""Stage 2 Black-Swan Monitoring & Hard Risk Controls:
- Method #22: Multi-dimensional delayed-market anomaly detector (time-of-day median + MAD)
- Method #23: Two-sided online CUSUM changepoint detector on 1-step prediction residuals
- Method #24: Six hard risk circuit breakers & worst-jump stress-inverted position sizing
"""

from __future__ import annotations

import math
import warnings
from dataclasses import dataclass

import numpy as np


MAD_SCALE = 1.4826  # Consistency factor for normal distribution


@dataclass(frozen=True)
class AnomalyScore:
    ret_z: float
    vol_z: float
    range_z: float
    joint_score: float
    is_anomaly: bool


def compute_hourly_tod_mad_anomalies(
    prices: np.ndarray,
    vol_ex: np.ndarray,
    hours_utc: list[object],
    *,
    lookback_days: int = 7,
    min_samples: int = 5,
    joint_threshold: float = 4.2,
    single_dim_threshold: float = 5.5,
) -> tuple[np.ndarray, np.ndarray]:
    """Method #22: Strictly causal time-of-day (UTC hour 0..23) median/MAD multi-dim anomaly detector.

    Filters out normal 24h global timezone volume surges by comparing hour h against
    prior days' same UTC hour h (strictly <= t-1) across 3 dimensions:
      1. |1h log return|
      2. log1p(volume_ex)
      3. 3h trailing high/low log amplitude
    Returns:
      - anomaly_mask: bool[T, A] (True when asset a at bar t is flagged as anomalous)
      - joint_score: float64[T, A]
    """
    n_t, n_a = prices.shape
    anomaly_mask = np.zeros((n_t, n_a), dtype=bool)
    joint_score = np.zeros((n_t, n_a), dtype=np.float64)
    if n_t < 24:
        return anomaly_mask, joint_score

    with np.errstate(divide="ignore", invalid="ignore"):
        log_p = np.where(prices > 0, np.log(prices), np.nan)
    abs_ret = np.full((n_t, n_a), np.nan, dtype=np.float64)
    abs_ret[1:] = np.abs(log_p[1:] - log_p[:-1])

    log_vol = np.where(np.isfinite(vol_ex) & (vol_ex > 0), np.log1p(vol_ex), np.nan)

    # 3-hour trailing log amplitude (strictly causal: uses [t-2, t-1, t])
    amp3 = np.full((n_t, n_a), np.nan, dtype=np.float64)
    for lag in range(2, n_t):
        win = log_p[lag - 2 : lag + 1]
        with warnings.catch_warnings():
            warnings.simplefilter("ignore", RuntimeWarning)
            hi = np.nanmax(win, axis=0)
            lo = np.nanmin(win, axis=0)
        amp3[lag] = hi - lo

    # Group indices by UTC hour-of-day (0..23)
    tod = np.array([getattr(h, "hour", i % 24) for i, h in enumerate(hours_utc)], dtype=np.int64)

    for hod in range(24):
        idxs = np.flatnonzero(tod == hod)
        if idxs.size <= min_samples:
            continue
        for pos in range(min_samples, idxs.size):
            t = int(idxs[pos])
            hist_idxs = idxs[max(0, pos - lookback_days) : pos]
            if hist_idxs.size < min_samples:
                continue

            z_r = _robust_z_vec(abs_ret[t], abs_ret[hist_idxs], floor_scale=0.015)
            z_v = _robust_z_vec(log_vol[t], log_vol[hist_idxs], floor_scale=0.25)
            z_a = _robust_z_vec(amp3[t], amp3[hist_idxs], floor_scale=0.02)

            # Joint L2 norm across positive excess dimensions (high vol spike / sharp move / wide amplitude)
            jr = np.maximum(0.0, z_r)
            jv = np.maximum(0.0, z_v)
            ja = np.maximum(0.0, z_a)
            joint = np.sqrt((jr * jr + jv * jv + ja * ja) / 3.0)
            max_dim = np.maximum(np.maximum(jr, jv), ja)

            joint_score[t] = joint
            anomaly_mask[t] = (joint >= joint_threshold) | (max_dim >= single_dim_threshold)

    return anomaly_mask, joint_score


def _robust_z_vec(current: np.ndarray, history_2d: np.ndarray, floor_scale: float) -> np.ndarray:
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", RuntimeWarning)
        med = np.nanmedian(history_2d, axis=0)
        mad = np.nanmedian(np.abs(history_2d - med), axis=0)
    scale = np.maximum(MAD_SCALE * np.where(np.isfinite(mad), mad, 0.0), floor_scale)
    z = np.where(np.isfinite(current) & np.isfinite(med), (current - med) / scale, 0.0)
    return np.clip(z, -20.0, 20.0)


class TwoSidedCUSUM:
    """Method #23: Two-sided online CUSUM changepoint detector on standardized 1-step residuals."""

    def __init__(self, slack_k: float = 0.5, threshold_h: float = 4.5) -> None:
        self.k = float(slack_k)
        self.h = float(threshold_h)
        self.s_pos = 0.0
        self.s_neg = 0.0
        self.breach_count = 0

    def reset(self) -> None:
        self.s_pos = 0.0
        self.s_neg = 0.0

    def update(self, standardized_residual: float) -> bool:
        """Update S+ and S-. Returns True if a structural break is detected."""
        z = float(np.clip(standardized_residual, -8.0, 8.0))
        self.s_pos = max(0.0, self.s_pos + z - self.k)
        self.s_neg = max(0.0, self.s_neg - z - self.k)
        if self.s_pos >= self.h or self.s_neg >= self.h:
            self.breach_count += 1
            return True
        return False


@dataclass
class HardRiskConfig:
    """Method #24: Six hard risk controls + worst-jump stress-inverted sizing."""

    rule_change_halt: bool = False  # Gate 1: external patch/rule halt switch
    frozen_spread_stop_z: float = 3.5  # Gate 2: stop loss using entry-frozen spread scale sigma_0
    cusum_break_cooldown_hours: int = 48  # Gate 3: hedge breakdown cooldown
    time_stop_half_life_mult: float = 2.5  # Gate 4: exit if held > 2.5 * T_{1/2}
    max_hold_hours_cap: int = 72  # Gate 4 hard upper cap
    min_hourly_vol_ex: float = 250.0  # Gate 5: liquidity floor
    season_end_shrink_days: int = 14  # Gate 6: linear shrink of perishable inventory into league reset
    max_single_trade_real_loss_frac: float = 0.015  # Stress-inverted sizing: max 1.5% real equity loss at worst jump
    stress_jump_quantile: float = 0.99  # 99th percentile adverse jump in lookback window
    min_stress_jump_frac: float = 0.12  # Floor adverse jump assumption (12%)


def season_end_scale_factor(
    current_hour_idx: int,
    total_league_hours: int,
    *,
    shrink_days: int = 14,
) -> float:
    """Gate 6: Linearly shrink directional/inventory cap to 0 during the final shrink_days before league reset.

    Note: In live trading, total_league_hours uses announced/expected league length (~90d = 2160h);
    in historical backtests we use known league end minus shrink_days only as an explicit end-of-season schedule.
    """
    shrink_hours = max(24, shrink_days * 24)
    remaining = total_league_hours - current_hour_idx
    if remaining >= shrink_hours:
        return 1.0
    if remaining <= 24:
        return 0.0
    return max(0.0, min(1.0, (remaining - 24) / float(shrink_hours - 24)))


def stress_inverted_max_notional_ex(
    equity_ex: float,
    recent_log_returns: np.ndarray,
    cfg: HardRiskConfig,
    *,
    base_max_fraction: float = 0.08,
) -> float:
    """Method #24 stress-inverted sizing: cap notional so worst-jump adverse move <= max_single_trade_real_loss_frac."""
    clean = np.abs(recent_log_returns[np.isfinite(recent_log_returns)])
    if clean.size >= 24:
        q_jump = float(np.quantile(clean, cfg.stress_jump_quantile))
        worst_jump = max(cfg.min_stress_jump_frac, min(0.60, 1.0 - math.exp(-q_jump)))
    else:
        worst_jump = max(cfg.min_stress_jump_frac, 0.20)

    stress_cap = (equity_ex * cfg.max_single_trade_real_loss_frac) / worst_jump
    return max(0.0, min(equity_ex * base_max_fraction, stress_cap))
