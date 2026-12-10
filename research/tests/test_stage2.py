"""Unit tests for Stage 2 statistical models (#8/#9/#10), risk guards (#22/#23/#24), and strategies (#5/#6)."""

from __future__ import annotations

import math
from datetime import datetime, timedelta, timezone

import numpy as np

from pot_research.risk_guard import (
    HardRiskConfig,
    TwoSidedCUSUM,
    compute_hourly_tod_mad_anomalies,
    season_end_scale_factor,
    stress_inverted_max_notional_ex,
)
from pot_research.stat_models import (
    RateLimitedKalmanPairFilter,
    engle_granger_ecm_test,
    estimate_ou_parameters,
    ou_expected_convergence,
)


def test_ou_blind_zone_decay_formula_exact() -> None:
    # Half-life = 4h, delay = 4h -> 2^(-4/4) = 0.5 survives; hold = 4h -> (1 - 0.5) = 0.5 captured => 0.25 * |a|
    g = ou_expected_convergence(deviation_abs=0.20, delay_hours=4.0, hold_hours=4.0, half_life_hours=4.0)
    assert math.isclose(g, 0.05, rel_tol=1e-9)

    # Very fast mean reversion (half_life = 0.5h) loses almost everything during 2h blind zone
    g_fast = ou_expected_convergence(deviation_abs=0.20, delay_hours=2.0, hold_hours=6.0, half_life_hours=0.5)
    g_slow = ou_expected_convergence(deviation_abs=0.20, delay_hours=2.0, hold_hours=24.0, half_life_hours=12.0)
    assert g_fast < 0.015
    assert g_slow > g_fast * 8


def test_cointegration_ecm_distinguishes_cointegrated_vs_random_walk() -> None:
    rng = np.random.default_rng(42)
    n = 300
    x_b = np.cumsum(rng.normal(0.0, 0.03, size=n)) + 4.0
    # Stationary AR(1) residual with phi = 0.90 => half-life ~ 6.6h
    e = np.zeros(n)
    for t in range(1, n):
        e[t] = 0.90 * e[t - 1] + rng.normal(0.0, 0.02)
    x_a = 0.5 + 1.2 * x_b + e

    res_good = engle_granger_ecm_test(x_a, x_b)
    assert res_good.passed is True
    assert 0.9 < res_good.beta < 1.5
    assert 3.0 <= res_good.half_life_hours <= 20.0

    # Independent random walk should fail cointegration
    x_indep = np.cumsum(rng.normal(0.0, 0.03, size=n)) + 4.0
    res_bad = engle_granger_ecm_test(x_indep, x_b)
    assert res_bad.passed is False


def test_kalman_filter_rate_limit_and_black_swan_freeze() -> None:
    kf = RateLimitedKalmanPairFilter(alpha0=0.0, beta0=1.0, obs_var=0.01, max_delta_beta=0.01, max_delta_alpha=0.02)
    # Normal update moves beta slightly within rate limit
    kf.predict_and_update(log_p_a=2.2, log_p_b=2.0, freeze_update=False)
    assert abs(kf.beta - 1.0) <= 0.01 + 1e-12
    assert abs(kf.alpha - 0.0) <= 0.02 + 1e-12

    # Frozen update on black swan must NOT mutate alpha or beta at all
    a_before, b_before = kf.alpha, kf.beta
    innov, _ = kf.predict_and_update(log_p_a=5.0, log_p_b=2.0, freeze_update=True)
    assert innov > 2.5
    assert kf.alpha == a_before
    assert kf.beta == b_before
    assert kf.frozen_steps == 1


def test_tod_mad_anomaly_and_cusum_and_hard_risk() -> None:
    n_t = 24 * 10  # 10 days
    t0 = datetime(2026, 9, 5, 0, 0, tzinfo=timezone.utc)
    hours = [t0 + timedelta(hours=i) for i in range(n_t)]
    rng = np.random.default_rng(7)
    prices = np.exp(np.cumsum(rng.normal(0.0, 0.01, size=(n_t, 2)), axis=0)) * 50.0
    # Regular daily volume tide (peak at UTC hour 18) should NOT trigger anomaly
    hod = np.array([h.hour for h in hours])
    tide = 1000.0 + 4000.0 * np.exp(-0.5 * ((hod - 18) / 2.5) ** 2)
    vol_ex = np.column_stack([tide, tide]) * rng.uniform(0.95, 1.05, size=(n_t, 2))

    # Inject a black-swan shock on day 9, hour 10 for asset 0 only
    shock_idx = 9 * 24 + 10
    prices[shock_idx, 0] *= 1.85
    vol_ex[shock_idx, 0] *= 15.0

    mask, _ = compute_hourly_tod_mad_anomalies(prices, vol_ex, hours)
    assert bool(mask[shock_idx, 0]) is True
    assert bool(mask[shock_idx, 1]) is False
    # Normal peak hour on day 9 hour 18 should not be falsely flagged
    assert bool(mask[9 * 24 + 18, 1]) is False

    # CUSUM catches persistent structural shift
    cusum = TwoSidedCUSUM(slack_k=0.5, threshold_h=4.0)
    triggered = any(cusum.update(2.2) for _ in range(5))
    assert triggered is True

    # Season-end shrink & stress-inverted sizing
    assert season_end_scale_factor(100, 2000, shrink_days=14) == 1.0
    assert 0.0 < season_end_scale_factor(1850, 2000, shrink_days=14) < 1.0
    assert season_end_scale_factor(1990, 2000, shrink_days=14) == 0.0

    cfg = HardRiskConfig(max_single_trade_real_loss_frac=0.015, min_stress_jump_frac=0.12)
    calm_cap = stress_inverted_max_notional_ex(1000.0, np.full(100, 0.01), cfg, base_max_fraction=0.20)
    wild_cap = stress_inverted_max_notional_ex(1000.0, np.full(100, 0.40), cfg, base_max_fraction=0.20)
    assert wild_cap < calm_cap
