/**
 * RigForge Open — Interactive UI Controller & Parametric Chassis/VRAM/Power SVG Renderer.
 * Shares a single RigWorkspace instance (`App.workspace`) with `site-actions.js` so
 * both manual clicks and AI agent actions update the live blueprint in lockstep.
 */

import {
  AI_MODELS,
  CASES,
  COOLERS,
  CPUS,
  GPUS,
  PSUS,
  QUANT_PROFILES,
  RAM_KITS,
} from "./hardware-catalog.js";
import { RigWorkspace } from "./rig-engine.js";

function fillSelect(el, items, labelFn) {
  if (!el) return;
  el.innerHTML = "";
  for (const item of items) {
    const opt = document.createElement("option");
    opt.value = item.id;
    opt.textContent = labelFn(item);
    el.append(opt);
  }
}

function escapeXml(str) {
  return String(str).replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&#39;" }[c]));
}

function renderBlueprintSvg(svg, evalRes) {
  if (!svg || !evalRes?.ok) return;
  const { mechanical, power, aiVram, parts } = evalRes;
  const caseScale = 300 / Math.max(420, mechanical.caseMaxGpuMm);
  const caseW = Math.round(mechanical.caseMaxGpuMm * caseScale);
  const gpuW = Math.round(mechanical.gpuLengthMm * caseScale);
  const gpuFits = mechanical.gpuClearanceMm >= 0;
  const psuSafe = power.psuTransientOk;

  const vramBarTotal = 260;
  const usedRatio = Math.min(1, aiVram.totalVramNeededGb / Math.max(1, aiVram.gpuVramGb));
  const weightsW = Math.round(Math.min(1, aiVram.weightsGb / aiVram.gpuVramGb) * vramBarTotal);
  const kvW = Math.round(Math.min(1 - weightsW / vramBarTotal, aiVram.kvCacheGb / aiVram.gpuVramGb) * vramBarTotal);
  const peakRatio = Math.min(1, power.transientPeakW / Math.max(1, power.psuTransientCapacityW));

  svg.innerHTML = `
    <defs>
      <linearGradient id="gpuGrad" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stop-color="${gpuFits ? "#10b981" : "#ef4444"}" stop-opacity="0.88"/>
        <stop offset="100%" stop-color="${gpuFits ? "#06b6d4" : "#f97316"}" stop-opacity="0.88"/>
      </linearGradient>
    </defs>

    <!-- Left half: Parametric Chassis Side Elevation -->
    <text x="20" y="24" fill="#94a3b8" font-size="11" font-weight="700" letter-spacing="1">PARAMETRIC CHASSIS FIT (${escapeXml(parts.pcCase.formFactor)})</text>
    <rect x="20" y="38" width="${caseW + 30}" height="248" rx="12" fill="#0d1629" stroke="${gpuFits && mechanical.coolerClearanceMm >= 0 && mechanical.aioOk ? "#334155" : "#ef4444"}" stroke-width="2"/>

    <!-- Airflow Intake Arrows -->
    <text x="28" y="56" fill="#38bdf8" font-size="10">IN ${mechanical.intakeCfm} CFM →</text>
    <text x="${caseW - 52}" y="56" fill="#fbbf24" font-size="10">OUT ${mechanical.exhaustCfm} CFM →</text>

    <!-- CPU & Cooler Block -->
    <rect x="46" y="72" width="110" height="62" rx="8" fill="#172542" stroke="${mechanical.coolerTdpMarginW >= 0 && mechanical.aioOk ? "#38bdf8" : "#ef4444"}" stroke-width="1.5"/>
    <text x="54" y="92" fill="#e2e8f0" font-size="11" font-weight="700">${escapeXml(parts.cpu.name.split(" (")[0])}</text>
    <text x="54" y="109" fill="#93c5fd" font-size="10">${escapeXml(parts.cooler.type)} · ${mechanical.coolerHeightMm}/${mechanical.caseMaxCoolerMm}mm</text>
    <text x="54" y="124" fill="${mechanical.coolerTdpMarginW >= 0 ? "#6ee7b7" : "#fca5a5"}" font-size="10">TDP margin: ${mechanical.coolerTdpMarginW >= 0 ? "+" : ""}${mechanical.coolerTdpMarginW}W</text>

    <!-- GPU Clearance Envelope -->
    <line x1="36" y1="154" x2="${36 + caseW}" y2="154" stroke="#475569" stroke-dasharray="4 3"/>
    <text x="36" y="149" fill="#94a3b8" font-size="10">Case GPU Bay Max: ${mechanical.caseMaxGpuMm} mm</text>
    <rect x="36" y="164" width="${Math.min(gpuW, 330)}" height="48" rx="7" fill="url(#gpuGrad)" stroke="${gpuFits ? "#6ee7b7" : "#fecaca"}" stroke-width="1.5"/>
    <text x="46" y="185" fill="#04131c" font-size="11" font-weight="800">${escapeXml(parts.gpu.name)}</text>
    <text x="46" y="201" fill="#04131c" font-size="10" font-weight="700">${mechanical.gpuLengthMm} mm · ${gpuFits ? `+${mechanical.gpuClearanceMm} mm clear` : `OVERFLOW ${Math.abs(mechanical.gpuClearanceMm)} mm`}</text>

    <!-- PSU Shroud -->
    <rect x="36" y="228" width="210" height="44" rx="7" fill="#131e36" stroke="${psuSafe ? "#10b981" : "#ef4444"}" stroke-width="1.5"/>
    <text x="46" y="247" fill="#e2e8f0" font-size="11" font-weight="700">${power.psuWatts}W ${power.atx31 ? "ATX 3.1" : "ATX 3.0"} PSU</text>
    <text x="46" y="263" fill="${psuSafe ? "#6ee7b7" : "#fca5a5"}" font-size="10">Load ${power.continuousW}W (${power.continuousLoadPct}%) · 2× Peak ${power.transientPeakW}W</text>

    <!-- Right half: Local-AI VRAM Partition & ATX 3.1 Spike Meter -->
    <g transform="translate(415, 0)">
      <text x="0" y="24" fill="#94a3b8" font-size="11" font-weight="700" letter-spacing="1">LOCAL-AI VRAM BUDGET (${aiVram.gpuVramGb} GB GPU)</text>
      <rect x="0" y="38" width="325" height="118" rx="12" fill="#0d1629" stroke="#223252"/>
      <text x="16" y="60" fill="#e2e8f0" font-size="12" font-weight="700">${escapeXml(aiVram.modelName)}</text>
      <text x="16" y="77" fill="#93c5fd" font-size="10.5">${escapeXml(aiVram.quantLabel)} · ${aiVram.contextK}k ctx · Est. ${aiVram.estimatedTokPerSec} tok/s</text>

      <!-- VRAM Stacked Bar -->
      <rect x="16" y="92" width="${vramBarTotal}" height="22" rx="6" fill="#1e293b"/>
      <rect x="16" y="92" width="${weightsW}" height="22" rx="6" fill="#38bdf8"/>
      <rect x="${16 + weightsW}" y="92" width="${kvW}" height="22" fill="#a855f7"/>
      <text x="16" y="132" fill="${aiVram.fitsInVram ? "#6ee7b7" : "#fcd34d"}" font-size="10.5" font-weight="700">
        Need ${aiVram.totalVramNeededGb} GB (${aiVram.weightsGb}GB wt + ${aiVram.kvCacheGb}GB KV) · ${aiVram.fitsInVram ? `+${aiVram.vramHeadroomGb} GB free` : "SPILLS TO DDR5"}
      </text>

      <!-- ATX 3.1 Transient Excursion Meter -->
      <text x="0" y="182" fill="#94a3b8" font-size="11" font-weight="700" letter-spacing="1">PCIe CEM 5.1 / ATX 3.1 2× TRANSIENT SPIKE</text>
      <rect x="0" y="194" width="325" height="92" rx="12" fill="#0d1629" stroke="${psuSafe ? "#223252" : "#ef4444"}"/>
      <text x="16" y="217" fill="#e2e8f0" font-size="11.5" font-weight="700">100µs Peak: ${power.transientPeakW}W / ${power.psuTransientCapacityW}W Cap</text>
      <rect x="16" y="230" width="${vramBarTotal}" height="18" rx="6" fill="#1e293b"/>
      <rect x="16" y="230" width="${Math.round(peakRatio * vramBarTotal)}" height="18" rx="6" fill="${psuSafe ? "#10b981" : "#ef4444"}"/>
      <text x="16" y="268" fill="${psuSafe ? "#6ee7b7" : "#fca5a5"}" font-size="10.5">
        ${psuSafe ? "SAFE: ATX excursion headroom verified" : "RISK: Transient excursion exceeds PSU cap"} · ~${evalRes.pricing.annualKwh} kWh/yr
      </text>
    </g>
  `;
}

export class App {
  static workspace = new RigWorkspace();

  static init() {
    if (typeof document === "undefined") return;
    fillSelect(document.querySelector("#sel-gpuId"), GPUS, (x) => `${x.name} (${x.vramGb}GB, ${x.lengthMm}mm) — €${x.priceEur}`);
    fillSelect(document.querySelector("#sel-cpuId"), CPUS, (x) => `${x.name} (${x.pptW}W PPT) — €${x.priceEur}`);
    fillSelect(document.querySelector("#sel-psuId"), PSUS, (x) => `${x.name} — €${x.priceEur}`);
    fillSelect(document.querySelector("#sel-caseId"), CASES, (x) => `${x.name} (GPU ≤${x.maxGpuMm}mm) — €${x.priceEur}`);
    fillSelect(document.querySelector("#sel-coolerId"), COOLERS, (x) => `${x.name} (${x.maxTdpW}W) — €${x.priceEur}`);
    fillSelect(document.querySelector("#sel-ramId"), RAM_KITS, (x) => `${x.name} — €${x.priceEur}`);
    fillSelect(document.querySelector("#sel-modelId"), AI_MODELS, (x) => `${x.name} (${x.paramsB}B)`);

    const quantSel = document.querySelector("#sel-quant");
    if (quantSel) {
      quantSel.innerHTML = "";
      for (const [k, v] of Object.entries(QUANT_PROFILES)) {
        const opt = document.createElement("option");
        opt.value = k;
        opt.textContent = v.label;
        quantSel.append(opt);
      }
    }

    document.querySelector("#rig-form")?.addEventListener("change", (ev) => {
      const target = ev.target;
      if (!target?.name) return;
      const val = target.name === "contextK" ? Number(target.value) : target.value;
      App.workspace.updatePart({ [target.name]: val });
    });

    document.querySelectorAll("[data-preset]").forEach((btn) => {
      btn.addEventListener("click", () => App.workspace.applyPreset(btn.dataset.preset));
    });

    document.querySelector("#private-budget")?.addEventListener("input", (ev) => {
      App.workspace.privateContext.private_budget_cap_eur = Number(ev.target.value || 0);
      App.render(App.workspace.snapshot());
    });

    document.querySelector("#quote-form")?.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const projectLabel = document.querySelector("#quote-label")?.value || "";
      const recipientName = document.querySelector("#quote-recipient")?.value || "";
      const res = await App.workspace.commitQuote({ projectLabel, recipientName });
      if (!res.ok) {
        const box = document.querySelector("#audit-messages");
        if (box) {
          const p = document.createElement("div");
          p.className = "msg-blocker";
          p.textContent = res.reason;
          box.prepend(p);
        }
      }
    });

    App.workspace.subscribe((snap) => App.render(snap));
    App.render(App.workspace.snapshot());
  }

  static render(snap) {
    const { config, evaluation } = snap;
    for (const key of ["gpuId", "cpuId", "psuId", "caseId", "coolerId", "ramId", "modelId", "quant", "contextK"]) {
      const el = document.querySelector(`#sel-${key}`);
      if (el) el.value = String(config[key]);
    }

    const badge = document.querySelector("#verdict-badge");
    if (badge) {
      badge.textContent = evaluation.verdict.replace(/_/g, " ");
      badge.className =
        evaluation.verdict === "VERIFIED_PASS"
          ? "badge badge-pass"
          : evaluation.verdict === "PASS_WITH_WARNINGS"
            ? "badge badge-warn"
            : "badge badge-fail";
    }

    const priceEl = document.querySelector("#price-total");
    if (priceEl) priceEl.textContent = `€${evaluation.pricing.totalEur.toLocaleString()}`;

    const cap = App.workspace.privateContext.private_budget_cap_eur;
    const budgetEl = document.querySelector("#budget-check");
    if (budgetEl) {
      const diff = cap - evaluation.pricing.totalEur;
      budgetEl.textContent =
        diff >= 0
          ? `Within private browser budget cap (€${diff} under €${cap}).`
          : `Over private browser budget cap by €${Math.abs(diff)} (cap €${cap}).`;
      budgetEl.className = diff >= 0 ? "small budget-ok" : "small budget-over";
    }

    renderBlueprintSvg(document.querySelector("#rig-blueprint"), evaluation);

    const kpiStrip = document.querySelector("#kpi-strip");
    if (kpiStrip) {
      kpiStrip.innerHTML = `
        <div class="kpi">
          <div class="kpi-label">Local LLM Speed</div>
          <div class="kpi-val">${evaluation.aiVram.estimatedTokPerSec} tok/s</div>
          <div class="kpi-sub">${evaluation.aiVram.fitsInVram ? "100% GPU VRAM" : "DDR5 Spillover"}</div>
        </div>
        <div class="kpi">
          <div class="kpi-label">ATX 3.1 Peak</div>
          <div class="kpi-val">${evaluation.power.transientPeakW} W</div>
          <div class="kpi-sub">Cap ${evaluation.power.psuTransientCapacityW} W</div>
        </div>
        <div class="kpi">
          <div class="kpi-label">GPU Clearance</div>
          <div class="kpi-val">${evaluation.mechanical.gpuClearanceMm >= 0 ? "+" : ""}${evaluation.mechanical.gpuClearanceMm} mm</div>
          <div class="kpi-sub">${evaluation.mechanical.gpuLengthMm} / ${evaluation.mechanical.caseMaxGpuMm} mm</div>
        </div>
        <div class="kpi">
          <div class="kpi-label">1440p Ultra FPS</div>
          <div class="kpi-val">${evaluation.aiVram.fps1440p} FPS</div>
          <div class="kpi-sub">~€${evaluation.pricing.annualEuCostEur}/yr EU power</div>
        </div>
      `;
    }

    const msgBox = document.querySelector("#audit-messages");
    if (msgBox) {
      msgBox.innerHTML = "";
      if (evaluation.blockers.length === 0 && evaluation.warnings.length === 0) {
        const div = document.createElement("div");
        div.className = "msg-ok";
        div.textContent = `All mechanical, ATX 3.1 transient power, thermal TDP, and ${evaluation.aiVram.modelName} VRAM checks passed cleanly.`;
        msgBox.append(div);
      }
      for (const b of evaluation.blockers) {
        const div = document.createElement("div");
        div.className = "msg-blocker";
        div.textContent = `BLOCKER: ${b}`;
        msgBox.append(div);
      }
      for (const w of evaluation.warnings) {
        const div = document.createElement("div");
        div.className = "msg-warn";
        div.textContent = `ADVISORY: ${w}`;
        msgBox.append(div);
      }
    }

    const qList = document.querySelector("#quote-list");
    if (qList) {
      qList.innerHTML = "";
      if (App.workspace.quotes.length === 0) {
        qList.innerHTML = `<p class="small">No sealed BOM quotes yet. Click "Seal SHA-256 Quote" or ask the RigForge agent to seal one.</p>`;
      } else {
        for (const q of App.workspace.quotes) {
          const item = document.createElement("div");
          item.className = `quote-item${q.status === "REVOKED" ? " revoked" : ""}`;
          item.innerHTML = `
            <div>
              <strong>${q.code}</strong> · ${q.projectLabel} (${q.recipientName}) — <strong>€${q.totalEur}</strong> [${q.verdict}]<br>
              <span class="quote-hash">SHA-256: ${q.sha256.slice(0, 32)}…</span>
            </div>
          `;
          if (q.status === "ACTIVE") {
            const revBtn = document.createElement("button");
            revBtn.type = "button";
            revBtn.className = "btn-danger";
            revBtn.textContent = "Revoke";
            revBtn.addEventListener("click", () => App.workspace.revokeQuote({ code: q.code }));
            item.append(revBtn);
          }
          qList.append(item);
        }
      }
    }
  }
}

if (typeof window !== "undefined") {
  App.init();
}
