"""2D Symplectic Velocity-Verlet N-Body Gravitational Integrator."""

from __future__ import annotations

from dataclasses import dataclass
import math
from typing import Dict, List
import numpy as np


@dataclass
class Body:
    name: str
    mass: float
    x: float
    y: float
    vx: float
    vy: float


class NBodySimulation:
    """Exact 2D Velocity-Verlet N-Body gravity solver with energy & angular momentum tracking."""

    def __init__(self, bodies: List[Body], g_const: float = 1.0, softening: float = 0.02) -> None:
        self.names = [b.name for b in bodies]
        self.mass = np.array([b.mass for b in bodies], dtype=np.float64)
        self.pos = np.array([[b.x, b.y] for b in bodies], dtype=np.float64)
        self.vel = np.array([[b.vx, b.vy] for b in bodies], dtype=np.float64)
        self.g = float(g_const)
        self.eps2 = float(softening * softening)
        self.time = 0.0
        self.acc = self._accelerations(self.pos)

    def _accelerations(self, pos: np.ndarray) -> np.ndarray:
        n = len(self.mass)
        acc = np.zeros_like(pos)
        for i in range(n):
            diff = pos - pos[i]
            dist2 = np.sum(diff * diff, axis=1) + self.eps2
            inv_r3 = dist2 ** (-1.5)
            inv_r3[i] = 0.0
            acc[i] = self.g * np.sum((self.mass * inv_r3)[:, None] * diff, axis=0)
        return acc

    def step(self, dt: float = 0.005, n_steps: int = 1) -> None:
        """Advance system by n_steps using symplectic Velocity-Verlet."""
        for _ in range(n_steps):
            self.pos = self.pos + self.vel * dt + 0.5 * self.acc * (dt * dt)
            new_acc = self._accelerations(self.pos)
            self.vel = self.vel + 0.5 * (self.acc + new_acc) * dt
            self.acc = new_acc
            self.time += dt

    def energies(self) -> Dict[str, float]:
        """Compute kinetic, potential, total mechanical energy & z-angular momentum."""
        kinetic = float(0.5 * np.sum(self.mass * np.sum(self.vel * self.vel, axis=1)))
        potential = 0.0
        n = len(self.mass)
        for i in range(n):
            for j in range(i + 1, n):
                dx = self.pos[j, 0] - self.pos[i, 0]
                dy = self.pos[j, 1] - self.pos[i, 1]
                r = math.sqrt(dx * dx + dy * dy + self.eps2)
                potential -= self.g * self.mass[i] * self.mass[j] / r
        ang_mom = float(
            np.sum(self.mass * (self.pos[:, 0] * self.vel[:, 1] - self.pos[:, 1] * self.vel[:, 0]))
        )
        return {
            "time": round(self.time, 4),
            "kinetic": kinetic,
            "potential": potential,
            "total": kinetic + potential,
            "angular_momentum": ang_mom,
        }


def solar_preset() -> NBodySimulation:
    """Single star + two Keplerian planets (G = 1, M_star = 1)."""
    return NBodySimulation(
        [
            Body("Star", 1.0, 0.0, 0.0, 0.0, 0.0),
            Body("Inner", 0.001, 1.0, 0.0, 0.0, 1.0),
            Body("Outer", 0.005, 1.8, 0.0, 0.0, math.sqrt(1.0 / 1.8)),
        ],
        g_const=1.0,
        softening=0.005,
    )


def figure_eight_preset() -> NBodySimulation:
    """Famous Chenciner-Montgomery periodic 3-body figure-eight orbit (G=1, m=1)."""
    x1, y1 = 0.97000436, -0.24308753
    vx3, vy3 = -0.93240737, -0.86473146
    return NBodySimulation(
        [
            Body("A", 1.0, x1, y1, -vx3 / 2, -vy3 / 2),
            Body("B", 1.0, -x1, -y1, -vx3 / 2, -vy3 / 2),
            Body("C", 1.0, 0.0, 0.0, vx3, vy3),
        ],
        g_const=1.0,
        softening=0.001,
    )
