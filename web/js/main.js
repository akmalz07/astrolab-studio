/**
 * AstroLab Studio main entry point.
 */

import { initTransitLab } from "./transit-ui.js";
import { initNBodyLab } from "./nbody-ui.js";
import { initDopplerLab } from "./doppler-ui.js";

function activateTab(tabId) {
  document.querySelectorAll(".nav-tab").forEach((btn) => {
    const isTarget = btn.dataset.tab === tabId;
    btn.classList.toggle("active", isTarget);
    btn.setAttribute("aria-selected", String(isTarget));
  });
  document.querySelectorAll(".tab-panel").forEach((panel) => {
    panel.classList.toggle("active", panel.id === `tab-${tabId}`);
  });
}

document.addEventListener("DOMContentLoaded", () => {
  initTransitLab();
  initNBodyLab();
  initDopplerLab();

  document.querySelectorAll(".nav-tab").forEach((btn) => {
    btn.addEventListener("click", () => activateTab(btn.dataset.tab));
  });
});
