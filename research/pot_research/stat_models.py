"""Stage 2 Statistical & Econometric Models:
- Method #8: OU process half-life & blind-zone decay formula
- Method #9: Cointegration (Engle-Granger) & Error Correction Model (ECM)
- Method #10: Rate-limited forward Kalman filter with black-swan freeze
"""

from __future__ import annotations

import math
from dataclasses import dataclass

import numpy as np


@dataclass(frozen=True)
class OUEstimate:
    phi: float  # AR(1) persistence coefficient on spread
    half_life_hours: float  # T_{1/2} = -ln(2) / ln(phi)
    mean: float
    sigma_eq: float  # Stationary std of spread
    valid: bool


def estimate_ou_parameters(spread: np.ndarray) -> OUEstimate:
    """Estimate discrete-time OU / AR(1) parameters: s_t - mu = phi * (s_{t-1} - mu) + eps."""
    clean = spread[np.isfinite(spread)]
    if clean.size < 24:
        return OUEstimate(phi=1.0, half_life_hours=math.inf, mean=0.0, sigma_eq=0.0, valid=False)

    mu = float(np.mean(clean))
    y = clean - mu
    x_prev = y[:-1]
    y_next = y[1:]
    denom = float(np.dot(x_prev, x_prev))
    if denom <= 1e-12:
        return OUEstimate(phi=1.0, half_life_hours=math.inf, mean=mu, sigma_eq=0.0, valid=False)

    phi = float(np.dot(x_prev, y_next) / denom)
    sigma_eq = float(np.std(y))
    if not (0.05 < phi < 0.995) or sigma_eq <= 1e-9:
        return OUEstimate(phi=phi, half_life_hours=math.inf, mean=mu, sigma_eq=sigma_eq, valid=False)

    half_life = -math.log(2.0) / math.log(phi)
    return OUEstimate(
        phi=phi,
        half_life_hours=half_life,
        mean=mu,
        sigma_eq=sigma_eq,
        valid=math.isfinite(half_life) and half_life > 0.0,
    )


def ou_expected_convergence(
    deviation_abs: float,
    delay_hours: float,
    hold_hours: float,
    half_life_hours: float,
) -> float:
    """Method #8 exact blind-zone decay formula:
    G(a, d, H) = |a| * 2^(-d / T_{1/2}) * (1 - 2^(-H / T_{1/2}))
    """
    a = abs(float(deviation_abs))
    if a <= 0.0 or not math.isfinite(half_life_hours) or half_life_hours <= 0.0:
        return 0.0
    if hold_hours <= 0.0:
        return 0.0
    surviving_after_lag = math.pow(2.0, -max(0.0, float(delay_hours)) / half_life_hours)
    captured_during_hold = 1.0 - math.pow(2.0, -float(hold_hours) / half_life_hours)
    return a * surviving_after_lag * captured_during_hold


@dataclass(frozen=True)
class CointegrationResult:
    alpha: float
    beta: float
    adf_t_stat: float
    ecm_gamma: float  # Error correction speed (negative = mean-reverting)
    half_life_hours: float
    residual_std: float
    passed: bool


def engle_granger_ecm_test(
    log_p_a: np.ndarray,
    log_p_b: np.ndarray,
    *,
    min_obs: int = 72,
    adf_t_threshold: float = -2.85,
    min_half_life: float = 3.0,
    max_half_life: float = 72.0,
    min_beta: float = 0.25,
    max_beta: float = 4.0,
) -> CointegrationResult:
    """Method #9: Fixed-parameter Engle-Granger cointegration + ECM speed check.

    Fits log(P_A) = alpha + beta * log(P_B) + e_t, then tests DF regression
    Delta e_t = gamma * e_{t-1} + u_t for stationarity (t-stat < adf_t_threshold)
    and checks half-life bounds suitable for 1h-delayed execution.
    """
    mask = np.isfinite(log_p_a) & np.isfinite(log_p_b)
    xa = log_p_a[mask]
    xb = log_p_b[mask]
    n = xa.size
    if n < min_obs:
        return CointegrationResult(0.0, 1.0, 0.0, 0.0, math.inf, 0.0, False)

    # OLS: xa = alpha + beta * xb
    xb_mean = float(np.mean(xb))
    xa_mean = float(np.mean(xa))
    dx_b = xb - xb_mean
    var_b = float(np.dot(dx_b, dx_b))
    if var_b <= 1e-10:
        return CointegrationResult(0.0, 1.0, 0.0, 0.0, math.inf, 0.0, False)

    beta = float(np.dot(dx_b, xa - xa_mean) / var_b)
    alpha = xa_mean - beta * xb_mean
    if not (min_beta <= beta <= max_beta):
        return CointegrationResult(alpha, beta, 0.0, 0.0, math.inf, 0.0, False)

    resid = xa - (alpha + beta * xb)
    resid_std = float(np.std(resid))
    if resid_std <= 1e-6:
        return CointegrationResult(alpha, beta, 0.0, 0.0, math.inf, resid_std, False)

    # Dickey-Fuller regression: diff(e) = gamma * e_{t-1} + u_t
    e_prev = resid[:-1]
    de = resid[1:] - e_prev
    denom = float(np.dot(e_prev, e_prev))
    if denom <= 1e-12:
        return CointegrationResult(alpha, beta, 0.0, 0.0, math.inf, resid_std, False)

    gamma = float(np.dot(e_prev, de) / denom)
    u = de - gamma * e_prev
    dof = max(1, e_prev.size - 1)
    s2 = float(np.dot(u, u) / dof)
    se_gamma = math.sqrt(max(s2 / denom, 1e-18))
    t_stat = gamma / se_gamma

    ou = estimate_ou_parameters(resid)
    passed = (
        ou.valid
        and t_stat <= adf_t_threshold
        and gamma < 0.0
        and min_half_life <= ou.half_life_hours <= max_half_life
    )
    return CointegrationResult(
        alpha=alpha,
        beta=beta,
        adf_t_stat=t_stat,
        ecm_gamma=gamma,
        half_life_hours=ou.half_life_hours,
        residual_std=resid_std,
        passed=passed,
    )


class RateLimitedKalmanPairFilter:
    """Method #10: Forward 2D Kalman filter for slowly drifting (alpha_t, beta_t).

    Observation model: log(P_A,t) = alpha_t + beta_t * log(P_B,t) + v_t
    Enforces:
      - Rate limit on per-step |Delta beta_t| and |Delta alpha_t|
      - Hard bounds on beta_t
      - Instant freeze when black-swan anomaly / CUSUM break is flagged
    """

    def __init__(
        self,
        alpha0: float,
        beta0: float,
        obs_var: float,
        *,
        process_var_alpha: float = 1e-5,
        process_var_beta: float = 5e-6,
        max_delta_beta: float = 0.015,
        max_delta_alpha: float = 0.03,
        beta_bounds: tuple[float, float] = (0.20, 4.50),
    ) -> None:
        self.theta = np.array([float(alpha0), float(beta0)], dtype=np.float64)
        self.P = np.diag([max(obs_var, 1e-4), 1e-3]).astype(np.float64)
        self.Q = np.diag([process_var_alpha, process_var_beta]).astype(np.float64)
        self.R = max(float(obs_var), 1e-5)
        self.max_delta_beta = float(max_delta_beta)
        self.max_delta_alpha = float(max_delta_alpha)
        self.beta_bounds = beta_bounds
        self.frozen_steps = 0

    @property
    def alpha(self) -> float:
        return float(self.theta[0])

    @property
    def beta(self) -> float:
        return float(self.theta[1])

    def predict_and_update(
        self,
        log_p_a: float,
        log_p_b: float,
        *,
        freeze_update: bool = False,
    ) -> tuple[float, float]:
        """Compute 1-step-ahead innovation & innovation std, then optionally update state.

        Returns (innovation, innovation_std). Strictly causal: innovation is computed BEFORE update.
        """
        h = np.array([1.0, float(log_p_b)], dtype=np.float64)
        P_pred = self.P + self.Q
        y_hat = float(np.dot(h, self.theta))
        innovation = float(log_p_a) - y_hat
        S = float(np.dot(h, P_pred @ h)) + self.R
        innov_std = math.sqrt(max(S, 1e-10))

        if freeze_update:
            self.frozen_steps += 1
            return innovation, innov_std

        K = (P_pred @ h) / max(S, 1e-10)
        delta = K * innovation
        # Rate-limit updates so transient jumps cannot corrupt the hedge ratio
        delta[0] = float(np.clip(delta[0], -self.max_delta_alpha, self.max_delta_alpha))
        delta[1] = float(np.clip(delta[1], -self.max_delta_beta, self.max_delta_beta))

        new_theta = self.theta + delta
        new_theta[1] = float(np.clip(new_theta[1], self.beta_bounds[0], self.beta_bounds[1]))
        self.theta = new_theta
        # Joseph-form covariance update for numerical stability
        I_kh = np.eye(2) - np.outer(K, h)
        self.P = I_kh @ P_pred @ I_kh.T + np.outer(K, K) * self.R
        return innovation, innov_std
