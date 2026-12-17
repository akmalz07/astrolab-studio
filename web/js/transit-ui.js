/**
 * NASA Kepler Exoplanet Transit Light Curve Hunter
 * Generates photometric time-series, runs Box Least Squares (BLS) periodogram,
 * and phase-folds orbits to reveal exoplanet radius & habitability.
 */

const R_EARTH_IN_RSUN = 0.0091577;

const TRANSIT_PRESETS = {
  hd209: {
    p: 3.52, rp: 11.2, rs: 1.0, ms: 1.12, ts: 6065, noise: 1400,
    note: "HD 209458 b (Hot Jupiter): massive 11.2 R⊕ gas giant orbiting every 3.52 days, producing a deep ~1.05% transit dip.",
  },
  trappist: {
    p: 6.10, rp: 0.92, rs: 0.12, ms: 0.089, ts: 2566, noise: 900,
    note: "TRAPPIST-1e (Habitable Earth-size): orbits an ultra-cool M-dwarf (0.12 R☉), making a rocky Earth-sized planet produce a strong 0.49% dip!",
  },
  kepler: {
    p: 8.40, rp: 1.85, rs: 0.47, ms: 0.48, ts: 3755, noise: 600,
    note: "Kepler-186f-style Super-Earth around a red dwarf (period compressed to 8.40 d for 32-day viewing window).",
  },
  mystery: {
    p: 4.86, rp: 4.4, rs: 0.82, ms: 0.85, ts: 5200, noise: 1800,
    note: "Mystery Signal: A Mini-Neptune buried inside heavy telescope noise! Click 'Auto-Detect Period (BLS)' to uncover it.",
  },
};

function gaussianRandom() {
  let u = 0, v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
}

function transitDepth(rpEarth, rsSun) {
  const ratio = (rpEarth * R_EARTH_IN_RSUN) / Math.max(0.08, rsSun);
  return ratio * ratio;
}

function transitDuration(period, rsSun, msSun) {
  const aAU = Math.pow(Math.max(0.05, msSun) * Math.pow(period / 365.25, 2), 1 / 3);
  const aRsun = aAU * 215.032;
  return Math.max(0.03, Math.min(period * 0.18, (period / Math.PI) * (rsSun / Math.max(1.2, aRsun))));
}

function generateLightCurve({ period, rp, rs, ms, noisePpm, days = 32, nPts = 780 }) {
  const depth = transitDepth(rp, rs);
  const dur = transitDuration(period, rs, ms);
  const t0 = 1.65;
  const sigma = noisePpm * 1e-6;

  const time = new Float64Array(nPts);
  const flux = new Float64Array(nPts);
  const model = new Float64Array(nPts);
  const halfW = 0.5 * (dur / period);
  const ingress = 0.18 * halfW;

  for (let i = 0; i < nPts; i++) {
    const t = (i / (nPts - 1)) * days;
    time[i] = t;
    let ph = ((t - t0 + 0.5 * period) % period) / period;
    if (ph < 0) ph += 1;
    ph -= 0.5;
    const ap = Math.abs(ph);

    let m = 1.0;
    if (ap <= Math.max(0, halfW - ingress)) m = 1.0 - depth;
    else if (ap < halfW && ingress > 0) m = 1.0 - depth * ((halfW - ap) / ingress);

    model[i] = m;
    flux[i] = m + gaussianRandom() * sigma;
  }
  return { time, flux, model, depth, dur, t0 };
}

function computeBLS(time, flux, minP = 1.4, maxP = 10.2, nPeriods = 240) {
  let mean = 0;
  for (let i = 0; i < flux.length; i++) mean += flux[i];
  mean /= flux.length;

  const periods = new Float64Array(nPeriods);
  const power = new Float64Array(nPeriods);
  const nBins = 26;
  const counts = new Float64Array(nBins);
  const sums = new Float64Array(nBins);

  let bestIdx = 0;
  let bestVal = -Infinity;

  for (let k = 0; k < nPeriods; k++) {
    const p = minP + (k / (nPeriods - 1)) * (maxP - minP);
    periods[k] = p;
    counts.fill(0);
    sums.fill(0);

    for (let i = 0; i < time.length; i++) {
      const ph = (time[i] % p) / p;
      const b = Math.min(nBins - 1, Math.floor(ph * nBins));
      counts[b]++;
      sums[b] += flux[i] - mean;
    }

    let maxBinScore = 0;
    for (let b = 0; b < nBins; b++) {
      if (counts[b] > 2) {
        const s = -sums[b] / Math.sqrt(counts[b]);
        if (s > maxBinScore) maxBinScore = s;
      }
    }
    power[k] = maxBinScore;
    if (maxBinScore > bestVal) {
      bestVal = maxBinScore;
      bestIdx = k;
    }
  }

  // Normalize to Signal Detection Efficiency (SDE)
  let pMean = 0;
  for (let k = 0; k < nPeriods; k++) pMean += power[k];
  pMean /= nPeriods;
  let pVar = 0;
  for (let k = 0; k < nPeriods; k++) pVar += (power[k] - pMean) ** 2;
  const pStd = Math.sqrt(pVar / nPeriods) || 1e-9;
  const sde = new Float64Array(nPeriods);
  for (let k = 0; k < nPeriods; k++) sde[k] = Math.max(0, (power[k] - pMean) / pStd);

  return { periods, sde, bestPeriod: periods[bestIdx], peakSde: sde[bestIdx] };
}

export function initTransitLab() {
  const presetSel = document.getElementById("transit-preset");
  const pSlider = document.getElementById("tr-p");
  const rpSlider = document.getElementById("tr-rp");
  const rsSlider = document.getElementById("tr-rs");
  const noiseSlider = document.getElementById("tr-noise");
  const foldSlider = document.getElementById("tr-fold");

  const pVal = document.getElementById("tr-p-val");
  const rpVal = document.getElementById("tr-rp-val");
  const rsVal = document.getElementById("tr-rs-val");
  const noiseVal = document.getElementById("tr-noise-val");
  const foldVal = document.getElementById("tr-fold-val");
  const noteEl = document.getElementById("tr-preset-note");

  const kpiBlsP = document.getElementById("kpi-bls-p");
  const kpiBlsSnr = document.getElementById("kpi-bls-snr");
  const kpiDepth = document.getElementById("kpi-depth");
  const kpiRp = document.getElementById("kpi-rp");
  const kpiClass = document.getElementById("kpi-class");
  const kpiTeq = document.getElementById("kpi-teq");
  const kpiAu = document.getElementById("kpi-au");
  const kpiHzCard = document.getElementById("kpi-hz-card");
  const kpiHz = document.getElementById("kpi-hz");
  const kpiHzSub = document.getElementById("kpi-hz-sub");
  const blsBadge = document.getElementById("bls-peak-badge");
  const foldBadge = document.getElementById("fold-status-badge");

  const rawCanvas = document.getElementById("transit-raw-canvas");
  const blsCanvas = document.getElementById("transit-bls-canvas");
  const foldCanvas = document.getElementById("transit-fold-canvas");

  let starMass = 1.12;
  let starTemp = 6065;
  let lc = null;
  let bls = null;
  let isMystery = false;

  function drawRaw() {
    const ctx = rawCanvas.getContext("2d");
    const w = rawCanvas.width;
    const h = rawCanvas.height;
    ctx.clearRect(0, 0, w, h);

    const padL = 58, padR = 18, padT = 16, padB = 30;
    const pw = w - padL - padR, ph = h - padT - padB;

    let minF = Infinity, maxF = -Infinity;
    for (let i = 0; i < lc.flux.length; i++) {
      if (lc.flux[i] < minF) minF = lc.flux[i];
      if (lc.flux[i] > maxF) maxF = lc.flux[i];
    }
    const margin = Math.max(0.0005, (maxF - minF) * 0.12);
    minF -= margin;
    maxF += margin;

    const toX = (t) => padL + (t / 32) * pw;
    const toY = (f) => padT + ((maxF - f) / (maxF - minF)) * ph;

    // Grid
    ctx.strokeStyle = "rgba(148, 163, 184, 0.13)";
    ctx.fillStyle = "#93a3c7";
    ctx.font = '500 10px "JetBrains Mono", monospace';
    ctx.textAlign = "right";
    for (let g = 0; g <= 3; g++) {
      const f = minF + (g / 3) * (maxF - minF);
      const y = toY(f);
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(w - padR, y);
      ctx.stroke();
      ctx.fillText(f.toFixed(4), padL - 6, y + 3);
    }
    ctx.textAlign = "center";
    for (let d = 0; d <= 32; d += 4) {
      ctx.fillText(`Day ${d}`, toX(d), h - 8);
    }

    // Scatter points
    ctx.fillStyle = "rgba(56, 189, 248, 0.62)";
    for (let i = 0; i < lc.time.length; i++) {
      ctx.fillRect(toX(lc.time[i]) - 1.2, toY(lc.flux[i]) - 1.2, 2.4, 2.4);
    }

    // Underlying model (hidden in mystery mode until user runs BLS)
    if (!isMystery) {
      ctx.beginPath();
      for (let i = 0; i < lc.time.length; i++) {
        const px = toX(lc.time[i]);
        const py = toY(lc.model[i]);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.strokeStyle = "#f59e0b";
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  function drawBLS() {
    const ctx = blsCanvas.getContext("2d");
    const w = blsCanvas.width;
    const h = blsCanvas.height;
    ctx.clearRect(0, 0, w, h);

    const padL = 44, padR = 16, padT = 18, padB = 32;
    const pw = w - padL - padR, ph = h - padT - padB;
    const minP = bls.periods[0];
    const maxP = bls.periods[bls.periods.length - 1];
    const maxSde = Math.max(4, bls.peakSde * 1.15);

    const toX = (p) => padL + ((p - minP) / (maxP - minP)) * pw;
    const toY = (s) => padT + (1 - s / maxSde) * ph;

    // Grid
    ctx.strokeStyle = "rgba(148, 163, 184, 0.13)";
    ctx.fillStyle = "#93a3c7";
    ctx.font = '500 10px "JetBrains Mono", monospace';
    ctx.textAlign = "center";
    for (let p = 2; p <= 10; p += 2) {
      const x = toX(p);
      ctx.beginPath();
      ctx.moveTo(x, padT);
      ctx.lineTo(x, h - padB);
      ctx.stroke();
      ctx.fillText(`${p}d`, x, h - 10);
    }

    // Selected fold period marker
    const trialP = parseFloat(foldSlider.value);
    const tx = toX(trialP);
    ctx.strokeStyle = "rgba(52, 211, 153, 0.65)";
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(tx, padT);
    ctx.lineTo(tx, h - padB);
    ctx.stroke();
    ctx.setLineDash([]);

    // Fill area under BLS curve
    ctx.beginPath();
    ctx.moveTo(padL, h - padB);
    for (let k = 0; k < bls.periods.length; k++) {
      ctx.lineTo(toX(bls.periods[k]), toY(bls.sde[k]));
    }
    ctx.lineTo(w - padR, h - padB);
    ctx.closePath();
    ctx.fillStyle = "rgba(245, 158, 11, 0.2)";
    ctx.fill();

    // Stroke BLS curve
    ctx.beginPath();
    for (let k = 0; k < bls.periods.length; k++) {
      const px = toX(bls.periods[k]);
      const py = toY(bls.sde[k]);
      if (k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = "#f59e0b";
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // Peak highlight dot
    const bx = toX(bls.bestPeriod);
    const by = toY(bls.peakSde);
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.arc(bx, by, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#f59e0b";
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  function drawFolded() {
    const ctx = foldCanvas.getContext("2d");
    const w = foldCanvas.width;
    const h = foldCanvas.height;
    ctx.clearRect(0, 0, w, h);

    const padL = 52, padR = 16, padT = 18, padB = 32;
    const pw = w - padL - padR, ph = h - padT - padB;
    const trialP = parseFloat(foldSlider.value);

    let minF = Infinity, maxF = -Infinity;
    for (let i = 0; i < lc.flux.length; i++) {
      if (lc.flux[i] < minF) minF = lc.flux[i];
      if (lc.flux[i] > maxF) maxF = lc.flux[i];
    }
    const margin = Math.max(0.0005, (maxF - minF) * 0.14);
    minF -= margin;
    maxF += margin;

    const toX = (phVal) => padL + (phVal + 0.5) * pw;
    const toY = (f) => padT + ((maxF - f) / (maxF - minF)) * ph;

    // Axes
    ctx.strokeStyle = "rgba(148, 163, 184, 0.14)";
    ctx.fillStyle = "#93a3c7";
    ctx.font = '500 10px "JetBrains Mono", monospace';
    ctx.textAlign = "center";
    for (const pv of [-0.5, -0.25, 0, 0.25, 0.5]) {
      const x = toX(pv);
      ctx.beginPath();
      ctx.moveTo(x, padT);
      ctx.lineTo(x, h - padB);
      ctx.stroke();
      ctx.fillText(pv.toFixed(2), x, h - 10);
    }

    // Folded points & binned average curve
    const bins = 40;
    const bSum = new Float64Array(bins);
    const bCnt = new Float64Array(bins);

    ctx.fillStyle = "rgba(56, 189, 248, 0.36)";
    for (let i = 0; i < lc.time.length; i++) {
      let phVal = ((lc.time[i] - lc.t0 + 0.5 * trialP) % trialP) / trialP;
      if (phVal < 0) phVal += 1;
      phVal -= 0.5;
      ctx.fillRect(toX(phVal) - 1.3, toY(lc.flux[i]) - 1.3, 2.6, 2.6);

      const b = Math.min(bins - 1, Math.floor((phVal + 0.5) * bins));
      bSum[b] += lc.flux[i];
      bCnt[b]++;
    }

    // Binned clean transit curve
    ctx.beginPath();
    let started = false;
    for (let b = 0; b < bins; b++) {
      if (bCnt[b] === 0) continue;
      const phCenter = -0.5 + (b + 0.5) / bins;
      const avg = bSum[b] / bCnt[b];
      const px = toX(phCenter);
      const py = toY(avg);
      if (!started) {
        ctx.moveTo(px, py);
        started = true;
      } else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = "#34d399";
    ctx.lineWidth = 2.6;
    ctx.stroke();

    const trueP = parseFloat(pSlider.value);
    const aligned = Math.abs(trialP - trueP) / trueP < 0.025;
    foldBadge.className = "badge mono " + (aligned ? "emerald" : "rose");
    foldBadge.textContent = aligned ? "Transit Locked!" : "Off-Period (Unfolded)";
  }

  function updateKPIs() {
    const rs = parseFloat(rsSlider.value);
    const detectedP = bls.bestPeriod;
    const depth = lc.depth;
    const rpDerived = (Math.sqrt(depth) * rs) / R_EARTH_IN_RSUN;
    const aAU = Math.pow(Math.max(0.05, starMass) * Math.pow(detectedP / 365.25, 2), 1 / 3);
    const aRsun = aAU * 215.032;
    const teq = starTemp * Math.sqrt(rs / Math.max(1.0, 2.0 * aRsun)) * Math.pow(0.7, 0.25);

    kpiBlsP.textContent = `${detectedP.toFixed(2)} d`;
    kpiBlsSnr.textContent = `Peak SDE = ${bls.peakSde.toFixed(1)}σ`;
    blsBadge.textContent = `Peak: ${detectedP.toFixed(2)} d`;
    kpiDepth.textContent = `${(depth * 100).toFixed(3)}%`;
    kpiRp.textContent = `${rpDerived.toFixed(2)} R⊕`;
    kpiClass.textContent =
      rpDerived < 1.6 ? "Rocky Terrestrial" : rpDerived < 3.5 ? "Super-Earth / Mini-Neptune" : rpDerived < 7 ? "Ice Giant" : "Gas Giant";
    kpiTeq.textContent = `${Math.round(teq)} K`;
    kpiAu.textContent = `a = ${aAU.toFixed(3)} AU`;

    const inHz = teq >= 190 && teq <= 320;
    kpiHzCard.className = "card kpi-card " + (inHz ? "hz-yes" : "hz-no");
    kpiHz.textContent = inHz ? "HABITABLE ZONE" : teq > 320 ? "TOO HOT" : "TOO COLD";
    kpiHz.className = "kpi-value mono " + (inHz ? "emerald-txt" : teq > 320 ? "rose-txt" : "cyan-txt");
    kpiHzSub.textContent = inHz ? "Liquid water possible (190–320 K)" : teq > 320 ? "Above runaway greenhouse" : "Surface water frozen";
  }

  function rebuildAll(syncFold = true) {
    const period = parseFloat(pSlider.value);
    const rp = parseFloat(rpSlider.value);
    const rs = parseFloat(rsSlider.value);
    const noisePpm = parseFloat(noiseSlider.value);

    pVal.textContent = isMystery ? "??? (Hidden)" : `${period.toFixed(2)} d`;
    rpVal.textContent = `${rp.toFixed(1)} R⊕`;
    rsVal.textContent = `${rs.toFixed(2)} R☉`;
    noiseVal.textContent = `${noisePpm} ppm`;

    lc = generateLightCurve({ period, rp, rs, ms: starMass, noisePpm });
    bls = computeBLS(lc.time, lc.flux);

    if (syncFold && !isMystery) {
      foldSlider.value = period.toFixed(2);
    }
    foldVal.textContent = `${parseFloat(foldSlider.value).toFixed(2)} d`;

    updateKPIs();
    drawRaw();
    drawBLS();
    drawFolded();
  }

  presetSel.addEventListener("change", () => {
    const key = presetSel.value;
    const pr = TRANSIT_PRESETS[key];
    if (!pr) return;
    isMystery = key === "mystery";
    starMass = pr.ms;
    starTemp = pr.ts;
    pSlider.value = String(pr.p);
    rpSlider.value = String(pr.rp);
    rsSlider.value = String(pr.rs);
    noiseSlider.value = String(pr.noise);
    noteEl.textContent = pr.note;
    if (isMystery) foldSlider.value = "2.20";
    rebuildAll(!isMystery);
  });

  [pSlider, rpSlider, rsSlider, noiseSlider].forEach((el) => {
    el.addEventListener("input", () => {
      isMystery = false;
      rebuildAll(true);
    });
  });

  foldSlider.addEventListener("input", () => {
    foldVal.textContent = `${parseFloat(foldSlider.value).toFixed(2)} d`;
    drawBLS();
    drawFolded();
  });

  document.getElementById("btn-run-bls").addEventListener("click", () => {
    isMystery = false;
    foldSlider.value = bls.bestPeriod.toFixed(2);
    foldVal.textContent = `${bls.bestPeriod.toFixed(2)} d`;
    pVal.textContent = `${parseFloat(pSlider.value).toFixed(2)} d`;
    drawRaw();
    drawBLS();
    drawFolded();
  });

  document.getElementById("btn-resample-noise").addEventListener("click", () => rebuildAll(false));

  // Click anywhere on BLS periodogram to fold at that period!
  blsCanvas.addEventListener("click", (e) => {
    const rect = blsCanvas.getBoundingClientRect();
    const xRatio = ((e.clientX - rect.left) / rect.width) * blsCanvas.width;
    const padL = 44, padR = 16;
    const frac = Math.max(0, Math.min(1, (xRatio - padL) / (blsCanvas.width - padL - padR)));
    const minP = bls.periods[0];
    const maxP = bls.periods[bls.periods.length - 1];
    const picked = minP + frac * (maxP - minP);
    foldSlider.value = picked.toFixed(2);
    foldVal.textContent = `${picked.toFixed(2)} d`;
    drawBLS();
    drawFolded();
  });

  rebuildAll(true);
}
