/**
 * RigForge Open — Cross-Origin Action Bridge (Public Read-Only Actions).
 *
 * Allows ANY Open Agentic Web peer site to invoke RigForge's deterministic
 * hardware catalog, local-AI VRAM calculator, and ATX 3.1 transient power/clearance
 * verifier inside this origin's isolated hidden bridge frame.
 * Never exposes write or irreversible actions cross-origin.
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
} from "../js/hardware-catalog.js";
import { defaultBuildConfig, evaluateRig, searchCatalog } from "../js/rig-engine.js";

const PUBLIC_CALLERS = ["*"];

function ids(list) {
  return list.map((x) => x.id);
}

const EVAL_PROPERTIES = {
  gpuId: { type: "string", enum: ids(GPUS), description: "GPU catalog ID." },
  cpuId: { type: "string", enum: ids(CPUS), description: "CPU catalog ID." },
  psuId: { type: "string", enum: ids(PSUS), description: "PSU catalog ID." },
  caseId: { type: "string", enum: ids(CASES), description: "Chassis catalog ID." },
  coolerId: { type: "string", enum: ids(COOLERS), description: "Cooler catalog ID." },
  ramId: { type: "string", enum: ids(RAM_KITS), description: "RAM kit catalog ID." },
  modelId: { type: "string", enum: ids(AI_MODELS), description: "Target local-AI model ID." },
  quant: { type: "string", enum: Object.keys(QUANT_PROFILES), description: "Quantization profile (Q4_K_M..FP16)." },
  contextK: { type: "integer", minimum: 2, maximum: 128, description: "Context window in thousands of tokens (2..128)." },
};

export function registerActions(actions) {
  actions.register({
    name: "get_rigforge_state",
    description: "Read RigForge Open's default workstation configuration, full catalog IDs, and deterministic VRAM/ATX 3.1 engineering evaluation.",
    effect: "read",
    availability: "bridge",
    callerOrigins: PUBLIC_CALLERS,
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    execute: () => ({
      site: "RigForge Open",
      mode: "cross-origin-bridge-read",
      config: defaultBuildConfig(),
      evaluation: evaluateRig(defaultBuildConfig()),
      catalogIds: {
        gpus: ids(GPUS),
        cpus: ids(CPUS),
        psus: ids(PSUS),
        cases: ids(CASES),
        coolers: ids(COOLERS),
        rams: ids(RAM_KITS),
        models: ids(AI_MODELS),
        quants: Object.keys(QUANT_PROFILES),
      },
    }),
  });

  actions.register({
    name: "search_parts_catalog",
    description: "Search RigForge Open's grounded hardware catalog by category (gpu, cpu, psu, case, cooler, ram, model) with optional price, VRAM, and mm length filters.",
    effect: "read",
    availability: "bridge",
    callerOrigins: PUBLIC_CALLERS,
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["category"],
      properties: {
        category: { type: "string", enum: ["gpu", "cpu", "psu", "case", "cooler", "ram", "model"] },
        maxPriceEur: { type: "number", minimum: 1, maximum: 10000 },
        minVramGb: { type: "number", minimum: 1, maximum: 128 },
        maxLengthMm: { type: "number", minimum: 100, maximum: 500 },
      },
    },
    execute: (args) => searchCatalog(args),
  });

  actions.register({
    name: "analyze_vram_thermal",
    description: "Run deterministic local-AI VRAM/KV-cache tok/s sizing, PCIe 5.1 ATX 3.1 2x transient power verification, and mechanical clearance checks for any component combination.",
    effect: "read",
    availability: "bridge",
    callerOrigins: PUBLIC_CALLERS,
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: EVAL_PROPERTIES,
    },
    execute: (args) => evaluateRig({ ...defaultBuildConfig(), ...(args || {}) }),
  });

  actions.register({
    name: "quote_workstation_build",
    description: "Return itemized EUR pricing, annual EU kWh cost, and engineering verdict for a proposed workstation build without mutating state.",
    effect: "read",
    availability: "bridge",
    callerOrigins: PUBLIC_CALLERS,
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: EVAL_PROPERTIES,
    },
    execute: (args) => {
      const res = evaluateRig({ ...defaultBuildConfig(), ...(args || {}) });
      if (!res.ok) return res;
      return {
        ok: true,
        verdict: res.verdict,
        blockers: res.blockers,
        warnings: res.warnings,
        pricing: res.pricing,
        aiVram: res.aiVram,
        power: res.power,
      };
    },
  });
}
