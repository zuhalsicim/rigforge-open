/**
 * RigForge Open — Local Site Actions registered with the Open Agentic Web runtime.
 *
 * Read actions run immediately; write actions update the live SVG workbench;
 * irreversible actions (commit_signed_bom_quote, revoke_bom_quote) always trigger
 * RigForge's explicit visitor confirmation dialog before execution.
 */

import {
  AI_MODELS,
  CASES,
  COOLERS,
  CPUS,
  GPUS,
  PRESET_RIGS,
  PSUS,
  QUANT_PROFILES,
  RAM_KITS,
} from "./js/hardware-catalog.js";
import { evaluateRig, searchCatalog } from "./js/rig-engine.js";
import { App } from "./js/app.js";

function ids(list) {
  return list.map((x) => x.id);
}

const PART_PROPERTIES = {
  gpuId: { type: "string", enum: ids(GPUS), description: "GPU catalog ID from website_get_rigforge_state." },
  cpuId: { type: "string", enum: ids(CPUS), description: "CPU catalog ID." },
  psuId: { type: "string", enum: ids(PSUS), description: "PSU catalog ID." },
  caseId: { type: "string", enum: ids(CASES), description: "Chassis catalog ID." },
  coolerId: { type: "string", enum: ids(COOLERS), description: "Cooler catalog ID." },
  ramId: { type: "string", enum: ids(RAM_KITS), description: "RAM kit catalog ID." },
  modelId: { type: "string", enum: ids(AI_MODELS), description: "Local-AI model ID to benchmark against VRAM." },
  quant: { type: "string", enum: Object.keys(QUANT_PROFILES), description: "Quantization profile (Q4_K_M..FP16)." },
  contextK: { type: "integer", minimum: 2, maximum: 128, description: "Context window in thousands of tokens (2..128)." },
};

export function registerActions(actions) {
  actions.register({
    name: "get_rigforge_state",
    description: "Read the active workstation configuration, live ATX 3.1 power/thermal/VRAM audit, catalog part IDs, presets, and latest sealed quote in this tab.",
    effect: "read",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    execute: () => App.workspace.snapshot(),
  });

  actions.register({
    name: "search_parts_catalog",
    description: "Filter RigForge Open's grounded PC hardware catalog by category (gpu, cpu, psu, case, cooler, ram, model) with optional maxPriceEur, minVramGb, and maxLengthMm.",
    effect: "read",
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
    description: "Evaluate any hypothetical or active build for LLM VRAM + KV-cache fit, tok/s decode speed, PCIe 5.1 / ATX 3.1 2x transient spikes, and mm mechanical clearances without changing the page.",
    effect: "read",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: PART_PROPERTIES,
    },
    execute: (args) => evaluateRig({ ...App.workspace.config, ...(args || {}) }),
  });

  actions.register({
    name: "quote_workstation_build",
    description: "Price a workstation build in EUR with annual EU kWh cost and engineering verdict without changing the page.",
    effect: "read",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: PART_PROPERTIES,
    },
    execute: (args) => {
      const res = evaluateRig({ ...App.workspace.config, ...(args || {}) });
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

  actions.register({
    name: "select_rig_part",
    description: "Update one or more parts or AI workload parameters on the live interactive RigForge workbench (immediately updates the parametric chassis SVG and telemetry).",
    effect: "write",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: PART_PROPERTIES,
    },
    execute: (args) => App.workspace.updatePart(args || {}),
  });

  actions.register({
    name: "apply_preset_rig",
    description: "Load one of RigForge Open's curated reference builds onto the live interactive workbench.",
    effect: "write",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["presetId"],
      properties: {
        presetId: { type: "string", enum: Object.keys(PRESET_RIGS), description: "Preset ID from website_get_rigforge_state." },
      },
    },
    execute: ({ presetId }) => App.workspace.applyPreset(presetId),
  });

  actions.register({
    name: "commit_signed_bom_quote",
    description: "Seal the current verified workstation BOM into an immutable SHA-256 quote receipt (RF-XXXX). Refuses BLOCKED builds. Always requires visitor confirmation.",
    effect: "irreversible",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["projectLabel", "recipientName"],
      properties: {
        projectLabel: { type: "string", minLength: 2, maxLength: 80, description: "Short name for this workstation build." },
        recipientName: { type: "string", minLength: 2, maxLength: 80, description: "Recipient or team name for the BOM receipt." },
      },
    },
    execute: (args) => App.workspace.commitQuote(args),
  });

  actions.register({
    name: "revoke_bom_quote",
    description: "Permanently mark an existing RF-XXXX BOM quote as REVOKED in the session ledger. Always requires visitor confirmation.",
    effect: "irreversible",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["code"],
      properties: {
        code: { type: "string", minLength: 4, maxLength: 16, description: "Quote code such as RF-7K2Q." },
      },
    },
    execute: (args) => App.workspace.revokeQuote(args),
  });
}
