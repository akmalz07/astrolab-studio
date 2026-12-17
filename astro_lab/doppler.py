"""Keplerian Radial Velocity (Doppler Wobble) & Spectral Shift Calculations."""

from __future__ import annotations

import math
from typing import Dict
import numpy as np


def solve_kepler(mean_anomaly: float, eccentricity: float, tol: float = 1e-10) -> float:
    """Solve Kepler's equation M = E - e*sin(E) for eccentric anomaly E via Newton-Raphson."""
    e = min(0.95, max(0.0, eccentricity))
    ea = mean_anomaly if e < 0.8 else math.pi
    for _ in range(30):
        f = ea - e * math.sin(ea) - mean_anomaly
        fp = 1.0 - e * math.cos(ea)
        delta = f / fp
        ea -= delta
        if abs(delta) < tol:
            break
    return ea


def rv_semi_amplitude(
    planet_mass_jup: float = 1.0,
    star_mass_sun: float = 1.0,
    period_days: float = 4.23,
    eccentricity: float = 0.0,
    inclination_deg: float = 90.0,
) -> float:
    """Compute stellar radial velocity semi-amplitude K (m/s).

    Standard astrophysical scaling:
        K = 28.4329 m/s * (M_p sin i / M_J) * (P / 1 yr)^(-1/3) * (M_* / M_sun)^(-2/3) / sqrt(1 - e^2)
    """
    e = min(0.9, max(0.0, eccentricity))
    sin_i = math.sin(math.radians(inclination_deg))
    p_yr = max(0.001, period_days / 365.25)
    k = (
        28.4329
        * planet_mass_jup
        * sin_i
        * (p_yr ** (-1.0 / 3.0))
        * (max(0.08, star_mass_sun) ** (-2.0 / 3.0))
        / math.sqrt(1.0 - e * e)
    )
    return float(k)


def radial_velocity_curve(
    planet_mass_jup: float = 1.0,
    star_mass_sun: float = 1.0,
    period_days: float = 4.23,
    eccentricity: float = 0.0,
    inclination_deg: float = 90.0,
    omega_deg: float = 60.0,
    n_points: int = 200,
) -> Dict[str, object]:
    """Generate one full orbital cycle of Keplerian radial velocity v_r(phase)."""
    k = rv_semi_amplitude(planet_mass_jup, star_mass_sun, period_days, eccentricity, inclination_deg)
    e = min(0.9, max(0.0, eccentricity))
    omega = math.radians(omega_deg)

    phases = np.linspace(0.0, 1.0, n_points)
    vr = np.zeros(n_points, dtype=np.float64)
    for idx, ph in enumerate(phases):
        m_anom = 2.0 * math.pi * ph
        ea = solve_kepler(m_anom, e)
        true_anom = 2.0 * math.atan2(
            math.sqrt(1.0 + e) * math.sin(ea / 2.0),
            math.sqrt(1.0 - e) * math.cos(ea / 2.0),
        )
        vr[idx] = k * (math.cos(true_anom + omega) + e * math.cos(omega))

    return {
        "phase": phases.tolist(),
        "rv_ms": vr.tolist(),
        "semi_amplitude_ms": round(k, 3),
        "max_rv_ms": round(float(np.max(vr)), 3),
        "min_rv_ms": round(float(np.min(vr)), 3),
    }
