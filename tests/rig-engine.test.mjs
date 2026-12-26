import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { evaluateRig, RigWorkspace, searchCatalog } from "../js/rig-engine.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("Default quiet_24gb_ai workstation passes mechanical, ATX 3.1, and Qwen2.5-32B Q4_K_M VRAM checks", () => {
  const ws = new RigWorkspace();
  const snap = ws.snapshot();
  assert.equal(snap.evaluation.ok, true);
  assert.equal(snap.evaluation.verdict, "VERIFIED_PASS");
  assert.equal(snap.evaluation.aiVram.fitsInVram, true);
  assert.ok(snap.evaluation.aiVram.estimatedTokPerSec > 30);
  assert.equal(snap.evaluation.power.psuTransientOk, true);
});

test("RTX 5090 (358mm, 575W) inside compact mATX (342mm) with 750W ATX 3.0 triggers mechanical & transient blockers", () => {
  const res = evaluateRig({
    gpuId: "rtx_5090_32g",
    cpuId: "ryzen_9_9950x",
    psuId: "psu_750_atx30",
    caseId: "case_matx_compact",
    coolerId: "cooler_aio_360",
    ramId: "ram_64_6000",
    modelId: "qwen25_32b",
    quant: "Q6_K",
    contextK: 32,
  });
  assert.equal(res.verdict, "BLOCKED");
  assert.ok(res.mechanical.gpuClearanceMm < 0);
  assert.equal(res.mechanical.aioOk, false);
  assert.equal(res.power.psuTransientOk, false);
  assert.ok(res.blockers.length >= 3);
});

test("SHA-256 BOM quote seals valid builds, refuses BLOCKED builds, and revokes cleanly", async () => {
  const ws = new RigWorkspace();
  const sealed = await ws.commitQuote({ projectLabel: "Studio Node", recipientName: "Zuhal" });
  assert.equal(sealed.ok, true);
  assert.match(sealed.quote.code, /^RF-[A-Z0-9]{4}$/);
  assert.equal(sealed.quote.sha256.length, 64);

  const revoked = ws.revokeQuote({ code: sealed.quote.code });
  assert.equal(revoked.ok, true);
  assert.equal(revoked.status, "REVOKED");

  // Force BLOCKED state and verify refusal
  ws.updatePart({ gpuId: "rtx_5090_32g", caseId: "case_sff_itx", psuId: "psu_750_atx30" });
  const refused = await ws.commitQuote({ projectLabel: "Bad Fit", recipientName: "Zuhal" });
  assert.equal(refused.ok, false);
  assert.match(refused.reason, /BLOCKED/);
});

test("Published Open Agentic Web MVP Profile 0.3 artifacts parse cleanly and align with manifest", () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "agent-manifest.json"), "utf8"));
  const network = JSON.parse(fs.readFileSync(path.join(ROOT, "rigforge_architect.network.json"), "utf8"));
  const links = JSON.parse(fs.readFileSync(path.join(ROOT, "links.json"), "utf8"));

  assert.equal(manifest.networks[0].name, "rigforge_architect");
  assert.equal(manifest.networks[0].front_man, "rigforge_architect");
  assert.equal(network.tools[0].name, "rigforge_architect");
  assert.equal(links.version, 1);
  assert.ok(Array.isArray(manifest.actions.agentTools));
  assert.equal(manifest.actions.agentTools.length, 8);
  assert.equal(searchCatalog({ category: "gpu", minVramGb: 24 }).count, 3);
});
