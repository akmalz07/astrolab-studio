"""Zero-dependency HTTP & JSON API server for AstroLab Studio.

Run:
    python app.py
Then open http://127.0.0.1:8082 in your browser.
"""

from __future__ import annotations

import argparse
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import urllib.parse
import numpy as np

from astro_lab.doppler import radial_velocity_curve
from astro_lab.nbody import figure_eight_preset
from astro_lab.transit import bls_periodogram, estimate_planet_properties, simulate_transit_lightcurve

WEB_DIR = Path(__file__).resolve().parent / "web"


class AstroLabHandler(SimpleHTTPRequestHandler):
    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".js": "application/javascript; charset=utf-8",
        ".mjs": "application/javascript; charset=utf-8",
        ".css": "text/css; charset=utf-8",
        ".html": "text/html; charset=utf-8",
    }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(WEB_DIR), **kwargs)

    def _send_json(self, payload: dict, status: int = 200) -> None:
        raw = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(raw)

    def do_GET(self) -> None:
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path == "/api/health":
            self._send_json({"status": "ok", "engine": "numpy-astrolab-studio"})
            return
        super().do_GET()

    def do_POST(self) -> None:
        parsed = urllib.parse.urlparse(self.path)
        length = int(self.headers.get("Content-Length", "0"))
        body = self.rfile.read(length) if length > 0 else b"{}"
        try:
            data = json.loads(body.decode("utf-8"))
        except json.JSONDecodeError:
            self._send_json({"error": "Invalid JSON body"}, status=400)
            return

        try:
            if parsed.path == "/api/transit":
                lc = simulate_transit_lightcurve(
                    period_days=float(data.get("period_days", 3.52)),
                    planet_radius_earth=float(data.get("planet_radius_earth", 11.2)),
                    star_radius_sun=float(data.get("star_radius_sun", 1.0)),
                    noise_ppm=float(data.get("noise_ppm", 1200.0)),
                    duration_days=float(data.get("duration_days", 28.0)),
                    n_points=int(data.get("n_points", 700)),
                    seed=int(data["seed"]) if "seed" in data else None,
                )
                bls = bls_periodogram(
                    np.array(lc["time"]),
                    np.array(lc["flux"]),
                    min_period=float(data.get("min_period", 1.5)),
                    max_period=float(data.get("max_period", 9.0)),
                    n_periods=220,
                )
                props = estimate_planet_properties(
                    lc["depth"],
                    bls["best_period"],
                    star_radius_sun=float(data.get("star_radius_sun", 1.0)),
                )
                self._send_json({"lightcurve": lc, "bls": bls, "properties": props})
                return

            if parsed.path == "/api/doppler":
                rv = radial_velocity_curve(
                    planet_mass_jup=float(data.get("planet_mass_jup", 0.69)),
                    star_mass_sun=float(data.get("star_mass_sun", 1.0)),
                    period_days=float(data.get("period_days", 4.23)),
                    eccentricity=float(data.get("eccentricity", 0.15)),
                    inclination_deg=float(data.get("inclination_deg", 90.0)),
                )
                self._send_json(rv)
                return

            if parsed.path == "/api/nbody-check":
                sim = figure_eight_preset()
                e0 = sim.energies()
                sim.step(dt=0.002, n_steps=500)
                e1 = sim.energies()
                self._send_json({"initial": e0, "final": e1})
                return

            self._send_json({"error": "Not found"}, status=404)
        except Exception as exc:
            self._send_json({"error": str(exc)}, status=400)


def main() -> None:
    parser = argparse.ArgumentParser(description="Run AstroLab Studio web server.")
    parser.add_argument("--host", default="127.0.0.1", help="Bind address")
    parser.add_argument("--port", type=int, default=8082, help="Port number")
    args = parser.parse_args()

    os.chdir(str(Path(__file__).resolve().parent))
    server = ThreadingHTTPServer((args.host, args.port), AstroLabHandler)
    print(f"AstroLab Studio running at http://{args.host}:{args.port}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down AstroLab Studio.")
        server.server_close()


if __name__ == "__main__":
    main()
