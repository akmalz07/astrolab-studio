"""Unit tests verifying Kepler transit BLS recovery, N-body energy conservation & Doppler RV."""

import math
import unittest
import numpy as np

from astro_lab.doppler import radial_velocity_curve, rv_semi_amplitude, solve_kepler
from astro_lab.nbody import figure_eight_preset, solar_preset
from astro_lab.transit import (
    bls_periodogram,
    estimate_planet_properties,
    simulate_transit_lightcurve,
    transit_depth,
)


class TestExoplanetTransit(unittest.TestCase):
    def test_bls_recovers_true_period(self) -> None:
        true_p = 4.25
        lc = simulate_transit_lightcurve(
            period_days=true_p,
            planet_radius_earth=10.0,
            star_radius_sun=1.0,
            noise_ppm=900.0,
            duration_days=32.0,
            n_points=900,
            seed=7,
        )
        bls = bls_periodogram(
            np.array(lc["time"]),
            np.array(lc["flux"]),
            min_period=1.8,
            max_period=7.0,
            n_periods=320,
        )
        # Allow exact period or 2x/0.5x harmonic check; primary peak should match true_p within 3%
        err = abs(bls["best_period"] - true_p) / true_p
        self.assertLess(err, 0.03)

    def test_habitable_zone_earth_estimate(self) -> None:
        d = transit_depth(1.0, 1.0)
        props = estimate_planet_properties(d, period_days=365.25, star_radius_sun=1.0, star_mass_sun=1.0, star_temp_k=5778.0)
        self.assertAlmostEqual(props["radius_earth"], 1.0, places=2)
        self.assertAlmostEqual(props["semi_major_au"], 1.0, places=2)
        self.assertTrue(props["habitable_zone"])


class TestNBodyGravity(unittest.TestCase):
    def test_figure_eight_energy_and_momentum_conservation(self) -> None:
        sim = figure_eight_preset()
        e0 = sim.energies()
        sim.step(dt=0.002, n_steps=1000)
        e1 = sim.energies()
        rel_err = abs(e1["total"] - e0["total"]) / abs(e0["total"])
        self.assertLess(rel_err, 1e-4)
        self.assertAlmostEqual(e1["angular_momentum"], e0["angular_momentum"], places=5)

    def test_solar_circular_orbit_stability(self) -> None:
        sim = solar_preset()
        e0 = sim.energies()
        sim.step(dt=0.005, n_steps=1200)
        e1 = sim.energies()
        self.assertLess(abs(e1["total"] - e0["total"]) / abs(e0["total"]), 1e-3)


class TestDopplerRV(unittest.TestCase):
    def test_kepler_equation_accuracy(self) -> None:
        for e in (0.0, 0.3, 0.75):
            for m_anom in (0.2, 1.5, 4.1):
                ea = solve_kepler(m_anom, e)
                residual = abs(ea - e * math.sin(ea) - m_anom)
                self.assertLess(residual, 1e-9)

    def test_51_pegasi_b_semi_amplitude(self) -> None:
        # 51 Peg b: ~0.47 M_J, P = 4.23 d, M_* = 1.11 M_sun -> K ~ 55 m/s
        k = rv_semi_amplitude(planet_mass_jup=0.47, star_mass_sun=1.11, period_days=4.23)
        self.assertGreater(k, 50.0)
        self.assertLess(k, 62.0)

        curve = radial_velocity_curve(planet_mass_jup=1.0, eccentricity=0.4)
        self.assertEqual(len(curve["rv_ms"]), 200)
        self.assertGreater(curve["max_rv_ms"], 0.0)
        self.assertLess(curve["min_rv_ms"], 0.0)


if __name__ == "__main__":
    unittest.main(verbosity=2)
