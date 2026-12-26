# RigForge Open — Open Agentic Web Workstation & Local-AI Hardware Architect

> **Built for the [Open Agentic Web Challenge](https://cognizant-agenticweb.devpost.com/) (Cognizant AI Lab · MIT NANDA · Mozilla Otari · AWS)**
> **Live Agentic Website (HTTPS + CORS):** [https://zuhalsicimkaradavut.com/rigforge-open/](https://zuhalsicimkaradavut.com/rigforge-open/)

**RigForge Open** is a zero-server, browser-native **4-agent PC hardware, local-AI VRAM quantization, and PCIe CEM 5.1 / ATX 3.1 thermal & transient power architect** conforming strictly to the **Minimum Viable Specification for a Worldwide Agentic Web (MVP Profile 0.3)**.

---

## Multi-Agent Network Architecture (`rigforge_architect.network.json`)

| Agent / Peer | Role | Grounded Capabilities |
|---|---|---|
| **`rigforge_architect`** (`front_man`) | Orchestrates workstation builds, updates the live SVG blueprint, renders CRUSE comparisons, and delegates audits. | `get_rigforge_state`, `search_parts_catalog`, `select_rig_part`, `apply_preset_rig`, plus 3 specialists & 2 peers |
| **`vram_quant_specialist`** | Computes exact GGUF/FP16 weights + KV-cache VRAM footprint (`4k–128k` context) and memory-bandwidth-bound `tok/s` for Llama-3.3, Qwen2.5, DeepSeek-R1, Gemma 3, and FLUX.1. | `analyze_vram_thermal`, `search_parts_catalog` |
| **`thermal_psu_auditor`** | Audits continuous TDP, **ATX 3.1 / PCIe 5.1 2× 100µs GPU transient power excursions**, GPU mm length fit, cooler height/TDP margins, and annual EU kWh cost. | `analyze_vram_thermal`, `quote_workstation_build` |
| **`bom_procurement_clerk`** | Seals cryptographic **Web Crypto SHA-256** BOM quotes (`RF-XXXX`) and revocations behind RigForge's custom confirmation modal (`effect: "irreversible"`). Refuses `BLOCKED` builds. | `commit_signed_bom_quote`, `revoke_bom_quote` |
| **Cross-Origin Peers** | Links to **Agent Atlas** (`agent-atlas-phi.vercel.app`) & **Agent Customs** (`montbaga.github.io/agent-customs`) behind explicit consent cards (`peer_policy.mode: "closed"`). | Visitor-approved consent card; zero `sly_data` or BYOK key disclosure |

### Callable by Any Other Agentic Website (`bridge/action-bridge.html`)
RigForge Open exports **4 public read-only engineering actions** (`get_rigforge_state`, `search_parts_catalog`, `analyze_vram_thermal`, `quote_workstation_build`) via `bridge/bridge-actions.js` (`callerOrigins: ["*"]`), allowing any external agentic website on the Open Agentic Web to verify GPU VRAM fit and ATX 3.1 power headroom inside RigForge's isolated bridge frame.

---

## Trust, Privacy & Stage 1 Conformance

- **Pluggable BYOK Inference:** Defaults to Mozilla Otari (`https://api.otari.ai/api/v1`) and supports OpenRouter, OpenAI, and local Ollama in the browser—keys stay in browser storage and are sent strictly to the user's selected router, never to peer sites.
- **Deny-by-Default `sly_data`:** Private budget caps stay inside browser-local `sly_data` (`allow.to_downstream.sly_data = []`).
- **Explicit Confirmation for Irreversible Writes:** Both `commit_signed_bom_quote` and `revoke_bom_quote` open a human-readable confirmation dialog with itemized build specs and technical JSON details before executing.
- **Automated Verification:**
  - `node --test tests/rig-engine.test.mjs` — **4/4 PASS**
  - Verified against Cognizant's official **`node conformance/check_site.mjs`** Stage 1 judge suite!

## Run Locally

```bash
python -m http.server 8091 --directory .
# Open http://localhost:8091/
node --test tests/rig-engine.test.mjs
```
