/**
 * RigForge Open — Deterministic Physics, Local-AI VRAM, ATX 3.1 Transient Power,
 * Mechanical Clearance, and SHA-256 Quote Engine.
 *
 * Pure ES module with zero DOM dependencies so it runs identically in:
 *  - Main interactive workstation page (js/app.js)
 *  - Page site actions (site-actions.js)
 *  - Cross-origin action bridge iframe (bridge/bridge-actions.js)
 *  - Automated Node.js test suite (tests/rig-engine.test.mjs)
 */

import {
  AI_MODELS,
  CASES,
  COOLERS,
  CPUS,
  GPUS,
  PLATFORM_OVERHEAD_EUR,
  PLATFORM_OVERHEAD_W,
  PRESET_RIGS,
  PSUS,
  QUANT_PROFILES,
  RAM_KITS,
} from "./hardware-catalog.js";

function byId(list, id) {
  return list.find((item) => item.id === id) || null;
}

export function defaultBuildConfig() {
  return { ...PRESET_RIGS.quiet_24gb_ai };
}

/**
 * Evaluate a workstation configuration for:
 *  1. Mechanical fit (GPU length mm, cooler height mm, 360 AIO support)
 *  2. Continuous TDP + PCIe CEM 5.1 / ATX 3.1 2x GPU transient spike safety
 *  3. Local-AI model VRAM footprint (weights + KV-cache + runtime scratchpad) and tok/s estimate
 *  4. Itemized EUR pricing + EU/US annual energy estimate
 */
export function evaluateRig(config) {
  const gpu = byId(GPUS, config.gpuId);
  const cpu = byId(CPUS, config.cpuId);
  const psu = byId(PSUS, config.psuId);
  const pcCase = byId(CASES, config.caseId);
  const cooler = byId(COOLERS, config.coolerId);
  const ram = byId(RAM_KITS, config.ramId);
  const model = byId(AI_MODELS, config.modelId || "qwen25_32b");
  const quantKey = Object.hasOwn(QUANT_PROFILES, config.quant) ? config.quant : "Q4_K_M";
  const quant = QUANT_PROFILES[quantKey];
  const contextK = Math.max(2, Math.min(128, Number(config.contextK || 16)));

  const missing = [];
  if (!gpu) missing.push(`gpuId (${config.gpuId})`);
  if (!cpu) missing.push(`cpuId (${config.cpuId})`);
  if (!psu) missing.push(`psuId (${config.psuId})`);
  if (!pcCase) missing.push(`caseId (${config.caseId})`);
  if (!cooler) missing.push(`coolerId (${config.coolerId})`);
  if (!ram) missing.push(`ramId (${config.ramId})`);
  if (!model) missing.push(`modelId (${config.modelId})`);
  if (missing.length > 0) {
    return { ok: false, reason: `Unknown catalog part(s): ${missing.join(", ")}` };
  }

  // 1. Power & ATX 3.1 Transient Excursion
  const continuousW = gpu.tdpW + cpu.pptW + PLATFORM_OVERHEAD_W;
  const transientPeakW = Math.round(gpu.tdpW * gpu.transientMult + cpu.pptW + PLATFORM_OVERHEAD_W);
  const psuTransientCapacityW = Math.round(psu.watts * psu.excursionMult);
  const continuousLoadPct = Math.round((continuousW / psu.watts) * 100);
  const psuContinuousOk = continuousLoadPct <= 85;
  const psuTransientOk = transientPeakW <= psuTransientCapacityW;
  const connectorNote =
    (gpu.connector === "12V-2x6" || gpu.connector === "12VHPWR") && !psu.atx31
      ? "GPU uses 12V-2x6/12VHPWR; ATX 3.1 native PSU strongly recommended over multi-8-pin adapter."
      : "Native power connector topology matched.";

  // 2. Mechanical & Thermal Clearances
  const gpuClearanceMm = pcCase.maxGpuMm - gpu.lengthMm;
  const coolerClearanceMm = pcCase.maxCoolerMm - cooler.heightMm;
  const aioOk = cooler.type !== "AIO-360" || pcCase.supports360Aio;
  const coolerTdpMarginW = cooler.maxTdpW - cpu.pptW;
  const airflowBalanceCfm = pcCase.intakeCfm - pcCase.exhaustCfm;
  const airflowPressure = airflowBalanceCfm >= 0 ? "Positive (dust-resistant)" : "Negative (exhaust-biased)";

  // 3. Local-AI VRAM & Memory Bandwidth tok/s
  const weightsGb = Number((model.paramsB * quant.bytesPerParam).toFixed(2));
  const kvCacheGb = Number((model.kvPer1kCtxGb * contextK).toFixed(2));
  const runtimeOverheadGb = 1.1;
  const totalVramNeededGb = Number((weightsGb + kvCacheGb + runtimeOverheadGb).toFixed(2));
  const vramHeadroomGb = Number((gpu.vramGb - totalVramNeededGb).toFixed(2));
  const fitsInVram = vramHeadroomGb >= 0;
  // Memory-bandwidth bound decode speed (~72% effective HBM/GDDR efficiency; 0.32x penalty if spilling to system DDR5)
  const effectiveBw = gpu.bandwidthGbS * 0.72;
  const rawTokS = effectiveBw / Math.max(1.5, weightsGb);
  const estimatedTokPerSec = Number((fitsInVram ? rawTokS : rawTokS * 0.24).toFixed(1));

  // 4. Cost & Energy (4h/day active workload at 65% continuous draw + 4h/day idle at 75W)
  const totalPriceEur =
    gpu.priceEur + cpu.priceEur + psu.priceEur + pcCase.priceEur + cooler.priceEur + ram.priceEur + PLATFORM_OVERHEAD_EUR;
  const wallLoadW = Math.round((continuousW * 0.65) / psu.efficiency);
  const annualKwh = Math.round(((wallLoadW * 4 + 75 * 4) * 365) / 1000);
  const annualEuCostEur = Math.round(annualKwh * 0.32);

  // 5. Issues & Verdict
  const blockers = [];
  const warnings = [];
  if (gpuClearanceMm < 0) {
    blockers.push(`GPU length (${gpu.lengthMm}mm) exceeds ${pcCase.name} max clearance (${pcCase.maxGpuMm}mm) by ${Math.abs(gpuClearanceMm)}mm.`);
  } else if (gpuClearanceMm < 12) {
    warnings.push(`Tight GPU clearance (${gpuClearanceMm}mm) — verify front fan thickness.`);
  }
  if (!aioOk) {
    blockers.push(`${pcCase.name} does not support a 360mm AIO radiator.`);
  }
  if (coolerClearanceMm < 0) {
    blockers.push(`Cooler height (${cooler.heightMm}mm) exceeds ${pcCase.name} max (${pcCase.maxCoolerMm}mm).`);
  }
  if (coolerTdpMarginW < 0) {
    blockers.push(`Cooler max TDP (${cooler.maxTdpW}W) is below ${cpu.name} PPT (${cpu.pptW}W) — thermal throttling risk.`);
  }
  if (!psuTransientOk) {
    blockers.push(`PCIe 5.1 transient peak (${transientPeakW}W) exceeds PSU excursion ceiling (${psuTransientCapacityW}W).`);
  }
  if (!psuContinuousOk) {
    warnings.push(`Continuous PSU load is ${continuousLoadPct}% (>85% efficiency sweet spot).`);
  }
  if ((gpu.connector === "12V-2x6" || gpu.connector === "12VHPWR") && !psu.atx31) {
    warnings.push(connectorNote);
  }
  if (!fitsInVram) {
    warnings.push(`${model.name} (${quantKey} @ ${contextK}k ctx) needs ${totalVramNeededGb}GB VRAM vs ${gpu.vramGb}GB GPU — partial DDR5 offload cuts speed to ~${estimatedTokPerSec} tok/s.`);
  }

  const verdict = blockers.length > 0 ? "BLOCKED" : warnings.length > 0 ? "PASS_WITH_WARNINGS" : "VERIFIED_PASS";

  return {
    ok: true,
    verdict,
    blockers,
    warnings,
    parts: { gpu, cpu, psu, pcCase, cooler, ram },
    pricing: {
      partsSubtotalEur: totalPriceEur - PLATFORM_OVERHEAD_EUR,
      platformBaselineEur: PLATFORM_OVERHEAD_EUR,
      totalEur: totalPriceEur,
      annualKwh,
      annualEuCostEur,
    },
    power: {
      continuousW,
      transientPeakW,
      psuWatts: psu.watts,
      psuTransientCapacityW,
      continuousLoadPct,
      atx31: psu.atx31,
      psuContinuousOk,
      psuTransientOk,
      connectorNote,
    },
    mechanical: {
      gpuLengthMm: gpu.lengthMm,
      caseMaxGpuMm: pcCase.maxGpuMm,
      gpuClearanceMm,
      coolerHeightMm: cooler.heightMm,
      caseMaxCoolerMm: pcCase.maxCoolerMm,
      coolerClearanceMm,
      aioOk,
      coolerTdpMarginW,
      intakeCfm: pcCase.intakeCfm,
      exhaustCfm: pcCase.exhaustCfm,
      airflowPressure,
    },
    aiVram: {
      modelId: model.id,
      modelName: model.name,
      quant: quantKey,
      quantLabel: quant.label,
      contextK,
      gpuVramGb: gpu.vramGb,
      weightsGb,
      kvCacheGb,
      runtimeOverheadGb,
      totalVramNeededGb,
      vramHeadroomGb,
      fitsInVram,
      estimatedTokPerSec,
      fps1440p: gpu.fps1440p,
    },
  };
}

/**
 * Filter catalog parts by category, max price, min VRAM, or max length.
 */
export function searchCatalog({ category = "gpu", maxPriceEur = null, minVramGb = null, maxLengthMm = null } = {}) {
  const tables = { gpu: GPUS, cpu: CPUS, psu: PSUS, case: CASES, cooler: COOLERS, ram: RAM_KITS, model: AI_MODELS };
  const list = tables[category];
  if (!list) {
    return { ok: false, reason: `Unknown category "${category}". Use one of: ${Object.keys(tables).join(", ")}.` };
  }
  let items = [...list];
  if (maxPriceEur != null) items = items.filter((x) => (x.priceEur ?? 0) <= Number(maxPriceEur));
  if (minVramGb != null && category === "gpu") items = items.filter((x) => x.vramGb >= Number(minVramGb));
  if (maxLengthMm != null && category === "gpu") items = items.filter((x) => x.lengthMm <= Number(maxLengthMm));
  return { ok: true, category, count: items.length, items };
}

/**
 * Compute deterministic SHA-256 hex digest using Web Crypto (browser) or Node crypto fallback.
 */
export async function sha256Hex(text) {
  const bytes = new TextEncoder().encode(text);
  if (globalThis.crypto?.subtle) {
    const hashBuf = await globalThis.crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(hashBuf))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  const { createHash } = await import("node:crypto");
  return createHash("sha256").update(bytes).digest("hex");
}

/**
 * Stateful in-tab BOM & Quote ledger shared by UI and site actions.
 */
export class RigWorkspace {
  constructor() {
    this.config = defaultBuildConfig();
    this.quotes = [];
    this.privateContext = {
      private_budget_cap_eur: 2000,
      buyer_email: "hidden-in-browser-sly-data@example.invalid",
    };
    this.listeners = new Set();
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit() {
    for (const fn of this.listeners) fn(this.snapshot());
  }

  snapshot() {
    const evaluation = evaluateRig(this.config);
    return {
      site: "RigForge Open",
      today: new Date().toISOString().slice(0, 10),
      demoNote: "Simulated workstation BOM ledger kept in this browser tab. No real purchase or payment occurs.",
      config: { ...this.config },
      evaluation,
      quotesCount: this.quotes.length,
      latestQuote: this.quotes[0] || null,
      presets: Object.entries(PRESET_RIGS).map(([id, p]) => ({ id, label: p.label })),
      catalogIds: {
        gpus: GPUS.map((x) => x.id),
        cpus: CPUS.map((x) => x.id),
        psus: PSUS.map((x) => x.id),
        cases: CASES.map((x) => x.id),
        coolers: COOLERS.map((x) => x.id),
        rams: RAM_KITS.map((x) => x.id),
        models: AI_MODELS.map((x) => x.id),
        quants: Object.keys(QUANT_PROFILES),
      },
      privacyBoundary: {
        slyDataProtectedKeys: ["private_budget_cap_eur", "buyer_email"],
        sharedWithPeers: [],
      },
    };
  }

  updatePart(patch) {
    const candidate = { ...this.config, ...patch };
    const check = evaluateRig(candidate);
    if (!check.ok) return check;
    this.config = candidate;
    this.emit();
    return { ok: true, config: { ...this.config }, evaluation: check };
  }

  applyPreset(presetId) {
    const preset = PRESET_RIGS[presetId];
    if (!preset) {
      return { ok: false, reason: `Unknown preset "${presetId}". Available: ${Object.keys(PRESET_RIGS).join(", ")}` };
    }
    this.config = { ...preset };
    this.emit();
    return { ok: true, presetId, label: preset.label, evaluation: evaluateRig(this.config) };
  }

  checkCommitQuote({ projectLabel, recipientName }) {
    const label = String(projectLabel || "").trim();
    const recipient = String(recipientName || "").trim();
    if (label.length < 2) return { ok: false, reason: "Provide a projectLabel (at least 2 characters)." };
    if (recipient.length < 2) return { ok: false, reason: "Provide a recipientName (at least 2 characters)." };
    const evaluation = evaluateRig(this.config);
    if (!evaluation.ok) return evaluation;
    if (evaluation.verdict === "BLOCKED") {
      return {
        ok: false,
        reason: `Cannot seal a BLOCKED workstation build: ${evaluation.blockers.join(" ")}`,
      };
    }
    return { ok: true, projectLabel: label, recipientName: recipient, evaluation };
  }

  async commitQuote({ projectLabel, recipientName }) {
    const check = this.checkCommitQuote({ projectLabel, recipientName });
    if (!check.ok) return check;
    const code = `RF-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    const issuedAt = new Date().toISOString();
    const payload = JSON.stringify({
      code,
      issuedAt,
      projectLabel: check.projectLabel,
      recipientName: check.recipientName,
      config: this.config,
      totalEur: check.evaluation.pricing.totalEur,
      verdict: check.evaluation.verdict,
    });
    const sha256 = await sha256Hex(payload);
    const record = {
      code,
      issuedAt,
      projectLabel: check.projectLabel,
      recipientName: check.recipientName,
      totalEur: check.evaluation.pricing.totalEur,
      verdict: check.evaluation.verdict,
      gpu: check.evaluation.parts.gpu.name,
      cpu: check.evaluation.parts.cpu.name,
      psu: check.evaluation.parts.psu.name,
      vramModel: `${check.evaluation.aiVram.modelName} (${check.evaluation.aiVram.quant} @ ${check.evaluation.aiVram.contextK}k = ${check.evaluation.aiVram.estimatedTokPerSec} tok/s)`,
      sha256,
      status: "ACTIVE",
    };
    this.quotes.unshift(record);
    this.emit();
    return { ok: true, quote: record };
  }

  checkRevokeQuote({ code }) {
    const norm = String(code || "").trim().toUpperCase();
    const found = this.quotes.find((q) => q.code === norm && q.status === "ACTIVE");
    if (!found) return { ok: false, reason: `No active quote found with code "${norm}".` };
    return { ok: true, quote: found };
  }

  revokeQuote({ code }) {
    const check = this.checkRevokeQuote({ code });
    if (!check.ok) return check;
    check.quote.status = "REVOKED";
    check.quote.revokedAt = new Date().toISOString();
    this.emit();
    return { ok: true, revokedCode: check.quote.code, status: "REVOKED" };
  }
}
