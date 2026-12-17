"""End-to-end integration tests for AstroLab Studio web server, APIs, and DOM wiring."""

import json
from pathlib import Path
import re
import threading
import unittest
import urllib.request
from http.server import ThreadingHTTPServer

from app import AstroLabHandler

ROOT = Path(__file__).resolve().parent.parent


class TestAstroLabServerAndFrontend(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.server = ThreadingHTTPServer(("127.0.0.1", 0), AstroLabHandler)
        cls.port = cls.server.server_address[1]
        cls.opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls) -> None:
        cls.server.shutdown()
        cls.server.server_close()

    def _post(self, path: str, payload: dict) -> dict:
        req = urllib.request.Request(
            f"http://127.0.0.1:{self.port}{path}",
            data=json.dumps(payload).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with self.opener.open(req) as resp:
            self.assertEqual(resp.status, 200)
            return json.loads(resp.read().decode("utf-8"))

    def test_dom_element_ids_exist(self) -> None:
        html = (ROOT / "web" / "index.html").read_text(encoding="utf-8")
        html_ids = set(re.findall(r'id="([^"]+)"', html))
        for js_file in (ROOT / "web" / "js").glob("*.js"):
            src = js_file.read_text(encoding="utf-8")
            for target_id in re.findall(r'getElementById\("([^"]+)"\)', src):
                self.assertIn(
                    target_id,
                    html_ids,
                    f"{js_file.name} references missing HTML id '{target_id}'",
                )

    def test_static_assets_served(self) -> None:
        assets = [
            "/",
            "/styles.css",
            "/js/main.js",
            "/js/transit-ui.js",
            "/js/nbody-ui.js",
            "/js/doppler-ui.js",
            "/api/health",
        ]
        for path in assets:
            with self.opener.open(f"http://127.0.0.1:{self.port}{path}") as resp:
                self.assertEqual(resp.status, 200)
                if path.endswith(".js"):
                    self.assertIn("javascript", resp.headers.get("Content-Type", ""))
                self.assertGreater(len(resp.read()), 0)

    def test_api_endpoints(self) -> None:
        tr = self._post(
            "/api/transit",
            {"period_days": 3.52, "planet_radius_earth": 11.2, "noise_ppm": 900, "seed": 42},
        )
        self.assertLess(abs(tr["bls"]["best_period"] - 3.52), 0.2)

        rv = self._post("/api/doppler", {"planet_mass_jup": 0.47, "star_mass_sun": 1.11, "period_days": 4.23})
        self.assertGreater(rv["semi_amplitude_ms"], 50.0)

        nb = self._post("/api/nbody-check", {})
        self.assertAlmostEqual(nb["initial"]["total"], nb["final"]["total"], places=3)


if __name__ == "__main__":
    unittest.main(verbosity=2)
