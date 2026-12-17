/**
 * 2D Symplectic Velocity-Verlet N-Body Gravitational Orbit Sandbox
 * Click-and-drag anywhere on the space canvas to sling new comets, planets, or stars!
 */

const G = 420;
const EPS2 = 64; // softening^2 in px^2

const BODY_TYPES = {
  comet: { mass: 0.01, radius: 3.5, color: "#93c5fd" },
  planet: { mass: 0.08, radius: 6, color: "#38bdf8" },
  giant: { mass: 0.4, radius: 9.5, color: "#a78bfa" },
  star: { mass: 10.0, radius: 15, color: "#f59e0b" },
};

function makePreset(name, cx, cy) {
  if (name === "solar") {
    const M = 16;
    const vCirc = (r) => Math.sqrt((G * M) / Math.sqrt(r * r + EPS2));
    return [
      { mass: M, x: cx, y: cy, vx: 0, vy: 0, r: 17, color: "#f59e0b", trail: [] },
      { mass: 0.04, x: cx + 72, y: cy, vx: 0, vy: vCirc(72), r: 4.5, color: "#94a3b8", trail: [] },
      { mass: 0.08, x: cx + 118, y: cy, vx: 0, vy: vCirc(118), r: 6.2, color: "#38bdf8", trail: [] },
      { mass: 0.06, x: cx - 162, y: cy, vx: 0, vy: -vCirc(162), r: 5.5, color: "#fb7185", trail: [] },
      { mass: 0.35, x: cx, y: cy - 208, vx: vCirc(208), vy: 0, r: 9.2, color: "#a78bfa", trail: [] },
    ];
  }
  if (name === "binary") {
    const M = 9.0;
    const d = 56;
    const vStar = Math.sqrt((G * M) / (4 * d));
    const rPlan = 185;
    const vPlan = Math.sqrt((G * 2 * M) / rPlan);
    return [
      { mass: M, x: cx - d, y: cy, vx: 0, vy: vStar, r: 13.5, color: "#f59e0b", trail: [] },
      { mass: M, x: cx + d, y: cy, vx: 0, vy: -vStar, r: 13.5, color: "#38bdf8", trail: [] },
      { mass: 0.08, x: cx, y: cy - rPlan, vx: vPlan, vy: 0, r: 6, color: "#34d399", trail: [] },
      { mass: 0.04, x: cx + 230, y: cy, vx: 0, vy: Math.sqrt((G * 2 * M) / 230), r: 4.5, color: "#c084fc", trail: [] },
    ];
  }
  if (name === "fig8") {
    // Chenciner-Montgomery 3-body figure-8 scaled to canvas units
    const L = 145;
    const M = 6.0;
    const V = Math.sqrt((G * M) / L);
    const x1 = 0.97000436 * L;
    const y1 = -0.24308753 * L;
    const vx3 = -0.93240737 * V;
    const vy3 = -0.86473146 * V;
    return [
      { mass: M, x: cx + x1, y: cy + y1, vx: -vx3 / 2, vy: -vy3 / 2, r: 10.5, color: "#f59e0b", trail: [] },
      { mass: M, x: cx - x1, y: cy - y1, vx: -vx3 / 2, vy: -vy3 / 2, r: 10.5, color: "#38bdf8", trail: [] },
      { mass: M, x: cx, y: cy, vx: vx3, vy: vy3, r: 10.5, color: "#a78bfa", trail: [] },
    ];
  }
  // Rogue star slingshot
  const M = 14;
  const vCirc = (r) => Math.sqrt((G * M) / Math.sqrt(r * r + EPS2));
  return [
    { mass: M, x: cx - 40, y: cy, vx: 0, vy: 0, r: 15, color: "#f59e0b", trail: [] },
    { mass: 0.08, x: cx - 40 + 95, y: cy, vx: 0, vy: vCirc(95), r: 6, color: "#38bdf8", trail: [] },
    { mass: 0.1, x: cx - 40, y: cy - 150, vx: vCirc(150), vy: 0, r: 6.5, color: "#34d399", trail: [] },
    { mass: 7.5, x: cx + 380, y: cy - 170, vx: -5.2, vy: 2.3, r: 12.5, color: "#fb7185", trail: [] },
  ];
}

export function initNBodyLab() {
  const canvas = document.getElementById("nbody-canvas");
  const ctx = canvas.getContext("2d");

  const presetSel = document.getElementById("nbody-preset");
  const playBtn = document.getElementById("nbody-play");
  const resetBtn = document.getElementById("nbody-reset");
  const clearBtn = document.getElementById("nbody-clear");
  const speedSlider = document.getElementById("nb-speed");
  const speedVal = document.getElementById("nb-speed-val");
  const trailsChk = document.getElementById("nb-trails");
  const vectorsChk = document.getElementById("nb-vectors");

  const countEl = document.getElementById("nb-count");
  const keEl = document.getElementById("nb-ke");
  const peEl = document.getElementById("nb-pe");
  const totEl = document.getElementById("nb-tot");
  const driftEl = document.getElementById("nb-drift");

  // Static twinkling background stars
  const bgStars = Array.from({ length: 140 }, () => ({
    x: Math.random() * canvas.width,
    y: Math.random() * canvas.height,
    r: 0.6 + Math.random() * 1.4,
    a: 0.2 + Math.random() * 0.55,
  }));

  let bodies = [];
  let running = true;
  let launchType = "planet";
  let initialEnergy = null;
  let dragStart = null;
  let dragCurr = null;

  function computeAccelerations(list) {
    const n = list.length;
    const ax = new Float64Array(n);
    const ay = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const dx = list[j].x - list[i].x;
        const dy = list[j].y - list[i].y;
        const d2 = dx * dx + dy * dy + EPS2;
        const invR3 = 1 / (d2 * Math.sqrt(d2));
        const fx = G * dx * invR3;
        const fy = G * dy * invR3;
        ax[i] += fx * list[j].mass;
        ay[i] += fy * list[j].mass;
        ax[j] -= fx * list[i].mass;
        ay[j] -= fy * list[i].mass;
      }
    }
    return { ax, ay };
  }

  function computeEnergies(list) {
    let ke = 0;
    let pe = 0;
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      ke += 0.5 * b.mass * (b.vx * b.vx + b.vy * b.vy);
      for (let j = i + 1; j < list.length; j++) {
        const dx = list[j].x - b.x;
        const dy = list[j].y - b.y;
        pe -= (G * b.mass * list[j].mass) / Math.sqrt(dx * dx + dy * dy + EPS2);
      }
    }
    return { ke, pe, total: ke + pe };
  }

  function stepVerlet(dt, substeps = 8) {
    if (bodies.length === 0) return;
    const h = dt / substeps;
    let { ax, ay } = computeAccelerations(bodies);
    for (let s = 0; s < substeps; s++) {
      for (let i = 0; i < bodies.length; i++) {
        bodies[i].x += bodies[i].vx * h + 0.5 * ax[i] * h * h;
        bodies[i].y += bodies[i].vy * h + 0.5 * ay[i] * h * h;
      }
      const next = computeAccelerations(bodies);
      for (let i = 0; i < bodies.length; i++) {
        bodies[i].vx += 0.5 * (ax[i] + next.ax[i]) * h;
        bodies[i].vy += 0.5 * (ay[i] + next.ay[i]) * h;
      }
      ax = next.ax;
      ay = next.ay;
    }

    // Record orbit trails
    for (const b of bodies) {
      b.trail.push([b.x, b.y]);
      if (b.trail.length > 220) b.trail.shift();
    }
  }

  function loadPreset() {
    bodies = makePreset(presetSel.value, canvas.width / 2, canvas.height / 2);
    initialEnergy = computeEnergies(bodies).total;
  }

  function canvasCoords(e) {
    const rect = canvas.getBoundingClientRect();
    const pt = e.touches ? e.touches[0] : e;
    return {
      x: ((pt.clientX - rect.left) / rect.width) * canvas.width,
      y: ((pt.clientY - rect.top) / rect.height) * canvas.height,
    };
  }

  canvas.addEventListener("mousedown", (e) => {
    dragStart = canvasCoords(e);
    dragCurr = dragStart;
  });
  window.addEventListener("mousemove", (e) => {
    if (dragStart) dragCurr = canvasCoords(e);
  });
  window.addEventListener("mouseup", () => {
    if (!dragStart || !dragCurr) return;
    const spec = BODY_TYPES[launchType];
    const vx = (dragCurr.x - dragStart.x) * 0.085;
    const vy = (dragCurr.y - dragStart.y) * 0.085;
    bodies.push({
      mass: spec.mass,
      x: dragStart.x,
      y: dragStart.y,
      vx,
      vy,
      r: spec.radius,
      color: spec.color,
      trail: [],
    });
    initialEnergy = computeEnergies(bodies).total;
    dragStart = null;
    dragCurr = null;
  });

  function render() {
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Background stars
    for (const s of bgStars) {
      ctx.fillStyle = `rgba(226, 232, 255, ${s.a})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    if (running) {
      const spd = parseFloat(speedSlider.value);
      stepVerlet(0.32 * spd, 8);
    }

    // Orbit trails
    if (trailsChk.checked) {
      for (const b of bodies) {
        if (b.trail.length < 2) continue;
        ctx.beginPath();
        for (let i = 0; i < b.trail.length; i++) {
          const [tx, ty] = b.trail[i];
          if (i === 0) ctx.moveTo(tx, ty);
          else ctx.lineTo(tx, ty);
        }
        ctx.strokeStyle = b.color;
        ctx.globalAlpha = 0.42;
        ctx.lineWidth = b.mass >= 5 ? 2 : 1.4;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }

    // Bodies
    for (const b of bodies) {
      ctx.save();
      if (b.mass >= 5) {
        ctx.shadowColor = b.color;
        ctx.shadowBlur = 22;
      } else {
        ctx.shadowColor = b.color;
        ctx.shadowBlur = 8;
      }
      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      if (vectorsChk.checked) {
        ctx.strokeStyle = "rgba(52, 211, 153, 0.8)";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(b.x, b.y);
        ctx.lineTo(b.x + b.vx * 8, b.y + b.vy * 8);
        ctx.stroke();
      }
    }

    // Slingshot preview vector while dragging
    if (dragStart && dragCurr) {
      const spec = BODY_TYPES[launchType];
      ctx.strokeStyle = "#34d399";
      ctx.setLineDash([5, 4]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(dragStart.x, dragStart.y);
      ctx.lineTo(dragCurr.x, dragCurr.y);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = spec.color;
      ctx.beginPath();
      ctx.arc(dragStart.x, dragStart.y, spec.radius, 0, Math.PI * 2);
      ctx.fill();
    }

    // Update physics telemetry
    const e = computeEnergies(bodies);
    countEl.textContent = String(bodies.length);
    keEl.textContent = e.ke.toFixed(1);
    peEl.textContent = e.pe.toFixed(1);
    totEl.textContent = e.total.toFixed(1);
    const driftPct =
      initialEnergy && Math.abs(initialEnergy) > 1e-6
        ? (Math.abs(e.total - initialEnergy) / Math.abs(initialEnergy)) * 100
        : 0;
    driftEl.textContent = `${driftPct.toFixed(4)}%`;

    requestAnimationFrame(render);
  }

  document.querySelectorAll("#body-type-group .seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#body-type-group .seg-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      launchType = btn.dataset.type;
    });
  });

  speedSlider.addEventListener("input", () => {
    speedVal.textContent = `${parseFloat(speedSlider.value).toFixed(1)}×`;
  });
  presetSel.addEventListener("change", loadPreset);
  resetBtn.addEventListener("click", loadPreset);
  clearBtn.addEventListener("click", () => {
    bodies = [];
    initialEnergy = null;
  });
  playBtn.addEventListener("click", () => {
    running = !running;
    playBtn.textContent = running ? "Pause" : "Resume";
  });

  loadPreset();
  render();
}
