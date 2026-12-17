# AstroLab Studio

An interactive **Computational Astrophysics & Time-Series Signal Processing Studio** pairing a **tested Python/NumPy library** with a **zero-build browser Web Studio**.

## Modules Included

### 1. NASA Kepler Exoplanet Transit Hunter (Time-Series Signal Processing)
- Generates realistic photometric starlight time-series with geometric transit dips $\Delta F / F = (R_p / R_*)^2$, Kepler's 3rd Law transit durations, and tunable Gaussian photometric noise (ppm).
- Runs a **Box Least Squares (BLS) Periodogram** to detect periodic exoplanet transits buried inside noisy data (including a **Mystery Signal** blind discovery challenge!).
- Click any peak on the BLS periodogram to **phase-fold** the light curve, derive exoplanet radius ($R_\oplus$), semi-major axis (AU), equilibrium temperature ($T_{\text{eq}}$), and a **Habitable Zone** verdict.
- Includes presets for **HD 209458 b**, **TRAPPIST-1e**, and **Kepler-186f**.

### 2. 2D N-Body Gravitational Orbit Sandbox (Symplectic Velocity-Verlet)
- Exact **Symplectic Velocity-Verlet** 2D gravity integrator with sub-stepping and live mechanical energy ($K, U, E = K+U$) and relative energy drift $|\Delta E / E_0|$ telemetry.
- **Click and drag anywhere in space** to sling new comets, rocky planets, gas giants, or stars into orbit.
- Includes presets for **Solar System**, **Binary Stars + Circumbinary Planet**, **Figure-8 Three-Body Choreography** (Chenciner–Montgomery), and **Rogue Star Slingshot**.

### 3. Doppler Radial Velocity & Spectral Redshift Lab
- Solves **Kepler's Equation** $M = E - e \sin E$ via Newton–Raphson to animate the host star's barycentric wobble and Keplerian radial velocity curve $v_r(\phi)$.
- Visualizes live **Hydrogen Balmer optical absorption line shifts** ($H_\alpha, H_\beta, H_\gamma, H_\delta$) transitioning between blueshift and redshift, plus $M_p \sin i$ mass estimation (**51 Pegasi b**, **HD 80606 b**, **Super-Jupiter**).

---

## Quickstart

### Launch the Interactive Web Studio
```bash
python app.py
```
Open **http://127.0.0.1:8082** in your browser.

### Run the Python/NumPy CLI Demo
```bash
python -m astro_lab.cli
```

### Run Unit & Integration Tests
```bash
python -m unittest discover -s tests -v
```
