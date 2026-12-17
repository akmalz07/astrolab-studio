"""Exoplanet Transit Light-Curve Simulation, Phase Folding & Box Least Squares (BLS)."""

from __future__ import annotations

import math
from typing import Dict, Optional, Tuple
import numpy as np

R_EARTH_IN_RSUN = 0.0091577


def transit_depth(planet_radius_earth: float, star_radius_sun: float) -> float:
    """Geometric transit depth delta_F = (R_p / R_*)^2."""
    ratio = (planet_radius_earth * R_EARTH_IN_RSUN) / max(0.05, star_radius_sun)
    return float(ratio * ratio)


def transit_duration_days(
    period_days: float,
    star_radius_sun: float = 1.0,
    star_mass_sun: float = 1.0,
) -> float:
    """Approximate equatorial transit duration T_dur in days via Kepler's 3rd Law."""
    # a [AU] = (M_* * (P/365.25)^2)^(1/3); 1 AU = 215.032 R_sun
    a_au = (max(0.05, star_mass_sun) * (period_days / 365.25) ** 2) ** (1.0 / 3.0)
    a_rsun = a_au * 215.032
    dur = (period_days / math.pi) * (star_radius_sun / max(1.0, a_rsun))
    return float(max(0.02, min(period_days * 0.2, dur)))


def simulate_transit_lightcurve(
    period_days: float = 3.52,
    planet_radius_earth: float = 11.2,
    star_radius_sun: float = 1.0,
    star_mass_sun: float = 1.0,
    noise_ppm: float = 1200.0,
    duration_days: float = 30.0,
    n_points: int = 900,
    t0: float = 1.4,
    seed: Optional[int] = None,
) -> Dict[str, object]:
    """Generate a synthetic Kepler-style normalized transit light curve."""
    rng = np.random.default_rng(seed)
    t = np.linspace(0.0, duration_days, n_points)
    depth = transit_depth(planet_radius_earth, star_radius_sun)
    dur = transit_duration_days(period_days, star_radius_sun, star_mass_sun)

    # Fold phase into [-0.5, 0.5)
    phase = ((t - t0 + 0.5 * period_days) % period_days) / period_days - 0.5
    half_w = 0.5 * (dur / period_days)
    ingress = 0.18 * half_w

    model = np.ones_like(t)
    abs_p = np.abs(phase)
    # Smooth trapezoid transit profile
    in_flat = abs_p <= max(0.0, half_w - ingress)
    in_edge = (abs_p > max(0.0, half_w - ingress)) & (abs_p < half_w)
    model[in_flat] = 1.0 - depth
    if np.any(in_edge) and ingress > 0:
        frac = (half_w - abs_p[in_edge]) / ingress
        model[in_edge] = 1.0 - depth * frac

    sigma = noise_ppm * 1e-6
    flux = model + rng.normal(0.0, sigma, size=n_points)

    return {
        "time": t.tolist(),
        "flux": flux.tolist(),
        "model": model.tolist(),
        "depth": depth,
        "duration_days": dur,
        "period_days": period_days,
    }


def bls_periodogram(
    time: np.ndarray,
    flux: np.ndarray,
    min_period: float = 1.0,
    max_period: float = 12.0,
    n_periods: int = 240,
    duty_cycle: float = 0.05,
) -> Dict[str, object]:
    """Simplified Box Least Squares (BLS) periodogram for detecting periodic transit dips."""
    t = np.asarray(time, dtype=np.float64)
    y = np.asarray(flux, dtype=np.float64) - np.mean(flux)
    periods = np.linspace(min_period, max_period, n_periods)
    power = np.zeros(n_periods, dtype=np.float64)

    n_bins = max(12, int(round(1.0 / max(0.015, duty_cycle))))
    for idx, p in enumerate(periods):
        phase = (t % p) / p
        bin_idx = np.clip((phase * n_bins).astype(int), 0, n_bins - 1)
        counts = np.bincount(bin_idx, minlength=n_bins).astype(np.float64)
        sums = np.bincount(bin_idx, weights=y, minlength=n_bins)
        valid = counts > 0
        # Negative dip produces strong negative mean in transit bin -> score = -sum / sqrt(count)
        scores = np.zeros(n_bins)
        scores[valid] = -sums[valid] / np.sqrt(counts[valid])
        power[idx] = float(np.max(scores))

    best_idx = int(np.argmax(power))
    return {
        "periods": periods.tolist(),
        "power": power.tolist(),
        "best_period": round(float(periods[best_idx]), 4),
        "peak_power": round(float(power[best_idx]), 6),
    }


def phase_fold(
    time: np.ndarray,
    flux: np.ndarray,
    period: float,
    t0: float = 0.0,
) -> Tuple[np.ndarray, np.ndarray]:
    """Fold light curve on trial period into phase [-0.5, 0.5)."""
    t = np.asarray(time, dtype=np.float64)
    f = np.asarray(flux, dtype=np.float64)
    phase = ((t - t0 + 0.5 * period) % period) / period - 0.5
    order = np.argsort(phase)
    return phase[order], f[order]


def estimate_planet_properties(
    depth: float,
    period_days: float,
    star_radius_sun: float = 1.0,
    star_mass_sun: float = 1.0,
    star_temp_k: float = 5778.0,
) -> Dict[str, object]:
    """Derive exoplanet radius, semi-major axis, equilibrium temp & habitable zone verdict."""
    rp_earth = math.sqrt(max(0.0, depth)) * star_radius_sun / R_EARTH_IN_RSUN
    a_au = (max(0.05, star_mass_sun) * (period_days / 365.25) ** 2) ** (1.0 / 3.0)
    # T_eq = T_* * sqrt(R_* / (2a)) * (1 - A)^0.25 with Bond albedo A = 0.3
    a_rsun = a_au * 215.032
    t_eq = star_temp_k * math.sqrt(star_radius_sun / max(1.0, 2.0 * a_rsun)) * (0.7 ** 0.25)
    in_hz = 190.0 <= t_eq <= 320.0
    return {
        "radius_earth": round(rp_earth, 2),
        "semi_major_au": round(a_au, 4),
        "equilibrium_temp_k": round(t_eq, 1),
        "habitable_zone": in_hz,
    }
