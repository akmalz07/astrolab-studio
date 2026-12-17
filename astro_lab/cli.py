"""CLI demonstration for AstroLab Studio (`python -m astro_lab.cli`)."""

from __future__ import annotations

import numpy as np
from .doppler import radial_velocity_curve
from .nbody import figure_eight_preset
from .transit import bls_periodogram, estimate_planet_properties, simulate_transit_lightcurve


def run_demo() -> None:
    print("=" * 68)
    print("  ASTROLAB STUDIO — Computational Astrophysics & Signal Processing")
    print("=" * 68)

    # 1. Kepler Transit Simulation & BLS Detection
    lc = simulate_transit_lightcurve(
        period_days=3.52,
        planet_radius_earth=11.2,
        star_radius_sun=1.0,
        noise_ppm=1200.0,
        duration_days=28.0,
        n_points=800,
        seed=42,
    )
    bls = bls_periodogram(np.array(lc["time"]), np.array(lc["flux"]), min_period=1.5, max_period=8.0, n_periods=300)
    props = estimate_planet_properties(lc["depth"], bls["best_period"])
    print("\n[1] Exoplanet Transit Light Curve & BLS Periodogram (HD 209458 b model)")
    print(f"    True Period = 3.520 d  |  BLS Detected Period = {bls['best_period']} d")
    print(
        f"    Transit Depth = {lc['depth']*100:.3f}%, Est. Radius = {props['radius_earth']} R_earth, "
        f"T_eq = {props['equilibrium_temp_k']} K"
    )

    # 2. Symplectic 3-Body Figure-Eight Conservation
    sim = figure_eight_preset()
    e0 = sim.energies()
    sim.step(dt=0.002, n_steps=1500)
    e1 = sim.energies()
    drift = abs(e1["total"] - e0["total"]) / abs(e0["total"])
    print("\n[2] 2D Symplectic Velocity-Verlet N-Body (Figure-8 Three-Body Orbit)")
    print(f"    Initial E = {e0['total']:.6f}  |  Final E (t={e1['time']}) = {e1['total']:.6f}")
    print(f"    Relative Energy Drift = {drift:.2e}, Angular Momentum Lz = {e1['angular_momentum']:.6f}")

    # 3. Doppler Radial Velocity
    rv = radial_velocity_curve(planet_mass_jup=0.69, star_mass_sun=1.12, period_days=3.52, eccentricity=0.15)
    print("\n[3] Keplerian Doppler Radial Velocity (Wobble Method)")
    print(f"    Semi-amplitude K = {rv['semi_amplitude_ms']} m/s (range {rv['min_rv_ms']} .. +{rv['max_rv_ms']} m/s)")
    print("\nLaunch the interactive Web Studio with: python app.py\n")


if __name__ == "__main__":
    run_demo()
