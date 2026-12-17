/**
 * Doppler Radial Velocity (Wobble Method) & Optical Balmer Redshift Lab
 * Solves Kepler's Equation M = E - e sin(E) via Newton-Raphson.
 */

const RV_PRESETS = {
  peg51: { mp: 0.47, ms: 1.11, p: 4.23, e: 0.01, inc: 90 },
  ecc: { mp: 3.9, ms: 0.98, p: 28.0, e: 0.65, inc: 85 },
  superj: { mp: 4.5, ms: 0.9, p: 6.5, e: 0.25, inc: 90 },
};

function solveKepler(M, e) {
  let E = e < 0.8 ? M : Math.PI;
  for (let k = 0; k < 25; k++) {
    const f = E - e * Math.sin(E) - M;
    const fp = 1 - e * Math.cos(E);
    const d = f / fp;
    E -= d;
    if (Math.abs(d) < 1e-10) break;
  }
  return E;
}

function semiAmplitudeK(mpJ, msSun, pDays, e, incDeg) {
  const sinI = Math.sin((incDeg * Math.PI) / 180);
  const pYr = Math.max(0.001, pDays / 365.25);
  return (
    (28.4329 * mpJ * sinI * Math.pow(pYr, -1 / 3) * Math.pow(Math.max(0.1, msSun), -2 / 3)) /
    Math.sqrt(1 - e * e)
  );
}

export function initDopplerLab() {
  const presetSel = document.getElementById("rv-preset");
  const mpSlider = document.getElementById("rv-mp");
  const msSlider = document.getElementById("rv-ms");
  const pSlider = document.getElementById("rv-p");
  const eSlider = document.getElementById("rv-e");
  const iSlider = document.getElementById("rv-i");
  const playBtn = document.getElementById("rv-play");

  const mpVal = document.getElementById("rv-mp-val");
  const msVal = document.getElementById("rv-ms-val");
  const pVal = document.getElementById("rv-p-val");
  const eVal = document.getElementById("rv-e-val");
  const iVal = document.getElementById("rv-i-val");

  const kValEl = document.getElementById("rv-k-val");
  const msiniEl = document.getElementById("rv-msini");
  const liveVrEl = document.getElementById("rv-live-vr");
  const shiftBadge = document.getElementById("rv-shift-badge");
  const hAlphaEl = document.getElementById("rv-halpha-nm");

  const orbitCanvas = document.getElementById("rv-orbit-canvas");
  const curveCanvas = document.getElementById("rv-curve-canvas");
  const specCanvas = document.getElementById("rv-spectrum-canvas");

  const omega = (60 * Math.PI) / 180;
  let phase = 0;
  let running = true;

  function getParams() {
    const mp = parseFloat(mpSlider.value);
    const ms = parseFloat(msSlider.value);
    const p = parseFloat(pSlider.value);
    const e = parseFloat(eSlider.value);
    const inc = parseFloat(iSlider.value);
    const K = semiAmplitudeK(mp, ms, p, e, inc);
    return { mp, ms, p, e, inc, K };
  }

  function rvAtPhase(ph, params) {
    const M = 2 * Math.PI * ph;
    const E = solveKepler(M, params.e);
    const nu = 2 * Math.atan2(
      Math.sqrt(1 + params.e) * Math.sin(E / 2),
      Math.sqrt(1 - params.e) * Math.cos(E / 2)
    );
    const vr = params.K * (Math.cos(nu + omega) + params.e * Math.cos(omega));
    return { nu, vr };
  }

  function drawOrbit(params, nu, vr) {
    const ctx = orbitCanvas.getContext("2d");
    const w = orbitCanvas.width;
    const h = orbitCanvas.height;
    ctx.clearRect(0, 0, w, h);

    const cx = w / 2;
    const cy = h / 2 - 10;
    const aPlan = 108;
    const aStar = 24;
    const e = params.e;

    // Draw planet & star Keplerian ellipses (focus at barycenter cx, cy)
    const drawEllipse = (a, rot, color, dashed) => {
      ctx.beginPath();
      for (let k = 0; k <= 120; k++) {
        const th = (k / 120) * Math.PI * 2;
        const r = (a * (1 - e * e)) / (1 + e * Math.cos(th));
        const px = cx + r * Math.cos(th + rot);
        const py = cy + r * Math.sin(th + rot);
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.5;
      if (dashed) ctx.setLineDash([4, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
    };

    drawEllipse(aPlan, omega, "rgba(56, 189, 248, 0.35)", true);
    drawEllipse(aStar, omega + Math.PI, "rgba(245, 158, 11, 0.45)", false);

    // Barycenter crosshair
    ctx.strokeStyle = "rgba(255,255,255,0.45)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(cx - 6, cy); ctx.lineTo(cx + 6, cy);
    ctx.moveTo(cx, cy - 6); ctx.lineTo(cx, cy + 6);
    ctx.stroke();

    // Positions along ellipse
    const rP = (aPlan * (1 - e * e)) / (1 + e * Math.cos(nu));
    const rS = (aStar * (1 - e * e)) / (1 + e * Math.cos(nu));
    const px = cx + rP * Math.cos(nu + omega);
    const py = cy + rP * Math.sin(nu + omega);
    const sx = cx - rS * Math.cos(nu + omega);
    const sy = cy - rS * Math.sin(nu + omega);

    // Connecting line
    ctx.strokeStyle = "rgba(148, 163, 184, 0.25)";
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(px, py);
    ctx.stroke();

    // Host Star tinted subtly blue/red by radial velocity
    const starColor = vr > 5 ? "#fb7185" : vr < -5 ? "#38bdf8" : "#f59e0b";
    ctx.save();
    ctx.shadowColor = starColor;
    ctx.shadowBlur = 24;
    ctx.fillStyle = starColor;
    ctx.beginPath();
    ctx.arc(sx, sy, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Exoplanet
    ctx.fillStyle = "#a78bfa";
    ctx.beginPath();
    ctx.arc(px, py, 6.5, 0, Math.PI * 2);
    ctx.fill();

    // Observer label at bottom
    ctx.fillStyle = "#93a3c7";
    ctx.font = '600 11px "Inter", sans-serif';
    ctx.textAlign = "center";
    ctx.fillText("🔭 Observer Telescope (Line of Sight ↑)", cx, h - 12);
  }

  function drawRVCurve(params, curPh, curVr) {
    const ctx = curveCanvas.getContext("2d");
    const w = curveCanvas.width;
    const h = curveCanvas.height;
    ctx.clearRect(0, 0, w, h);

    const padL = 52, padR = 16, padT = 16, padB = 28;
    const pw = w - padL - padR, ph = h - padT - padB;
    const vMax = Math.max(10, params.K * (1 + params.e) * 1.18);

    const toX = (p) => padL + p * pw;
    const toY = (v) => padT + ((vMax - v) / (2 * vMax)) * ph;

    // Zero line
    const y0 = toY(0);
    ctx.strokeStyle = "rgba(255,255,255,0.22)";
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(padL, y0);
    ctx.lineTo(w - padR, y0);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = "#93a3c7";
    ctx.font = '500 10px "JetBrains Mono", monospace';
    ctx.textAlign = "right";
    ctx.fillText(`+${Math.round(vMax)}`, padL - 6, padT + 8);
    ctx.fillText("0 m/s", padL - 6, y0 + 3);
    ctx.fillText(`-${Math.round(vMax)}`, padL - 6, h - padB);

    // RV Curve
    ctx.beginPath();
    for (let k = 0; k <= 160; k++) {
      const p = k / 160;
      const { vr } = rvAtPhase(p, params);
      const x = toX(p);
      const y = toY(vr);
      if (k === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = "#f59e0b";
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // Live phase dot
    const cx = toX(curPh);
    const cy = toY(curVr);
    ctx.fillStyle = curVr >= 0 ? "#fb7185" : "#38bdf8";
    ctx.beginPath();
    ctx.arc(cx, cy, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 1.8;
    ctx.stroke();
  }

  function drawSpectrum(vr, K) {
    const ctx = specCanvas.getContext("2d");
    const w = specCanvas.width;
    const h = specCanvas.height;
    ctx.clearRect(0, 0, w, h);

    // Optical rainbow continuum (390 nm -> 700 nm)
    const grad = ctx.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0.0, "#3b0764");
    grad.addColorStop(0.16, "#2563eb");
    grad.addColorStop(0.35, "#06b6d4");
    grad.addColorStop(0.55, "#22c55e");
    grad.addColorStop(0.72, "#eab308");
    grad.addColorStop(0.86, "#f97316");
    grad.addColorStop(1.0, "#dc2626");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 8, w, h - 16);

    // Hydrogen Balmer lines (nm): H-delta, H-gamma, H-beta, H-alpha
    const linesNm = [410.2, 434.0, 486.1, 656.28];
    const normShift = (vr / Math.max(25, K)) * 16; // Exaggerated px shift for clear visual readout

    for (const nm of linesNm) {
      const restX = ((nm - 390) / (700 - 390)) * w;
      // Dotted rest reference
      ctx.strokeStyle = "rgba(255, 255, 255, 0.45)";
      ctx.setLineDash([2, 2]);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(restX, 4);
      ctx.lineTo(restX, h - 4);
      ctx.stroke();
      ctx.setLineDash([]);

      // Shifted dark absorption line
      ctx.fillStyle = "#040610";
      ctx.fillRect(restX + normShift - 2, 8, 4, h - 16);
    }

    // Physical Doppler shift lambda = lambda0 * (1 + vr / c)
    const c = 299792458;
    const hAlphaObs = 656.28 * (1 + vr / c);
    hAlphaEl.textContent = `Hα = ${hAlphaObs.toFixed(6)} nm`;
  }

  function loop() {
    const params = getParams();
    mpVal.textContent = `${params.mp.toFixed(2)} M_J`;
    msVal.textContent = `${params.ms.toFixed(2)} M☉`;
    pVal.textContent = `${params.p.toFixed(1)} d`;
    eVal.textContent = params.e.toFixed(2);
    iVal.textContent = `${params.inc}°`;

    kValEl.textContent = `${params.K.toFixed(1)} m/s`;
    const msini = params.mp * Math.sin((params.inc * Math.PI) / 180);
    msiniEl.textContent = `${msini.toFixed(2)} M_J`;

    if (running) {
      phase = (phase + 0.0045) % 1;
    }

    const { nu, vr } = rvAtPhase(phase, params);
    liveVrEl.textContent = `v_r = ${vr >= 0 ? "+" : ""}${vr.toFixed(1)} m/s`;

    if (vr > 4) {
      shiftBadge.className = "badge rose mono";
      shiftBadge.textContent = "REDSHIFT (Receding)";
    } else if (vr < -4) {
      shiftBadge.className = "badge cyan mono";
      shiftBadge.textContent = "BLUESHIFT (Approaching)";
    } else {
      shiftBadge.className = "badge gold mono";
      shiftBadge.textContent = "ZERO CROSSING";
    }

    drawOrbit(params, nu, vr);
    drawRVCurve(params, phase, vr);
    drawSpectrum(vr, params.K);

    requestAnimationFrame(loop);
  }

  presetSel.addEventListener("change", () => {
    const pr = RV_PRESETS[presetSel.value];
    if (!pr) return;
    mpSlider.value = String(pr.mp);
    msSlider.value = String(pr.ms);
    pSlider.value = String(pr.p);
    eSlider.value = String(pr.e);
    iSlider.value = String(pr.inc);
  });

  playBtn.addEventListener("click", () => {
    running = !running;
    playBtn.textContent = running ? "Pause Orbit" : "Resume Orbit";
  });

  loop();
}
