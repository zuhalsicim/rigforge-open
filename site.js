/**
 * RigForge Open — Open Agentic Web Browser Runtime Mount.
 *
 * Boots the official MVP Profile 0.3 browser runtime (`./runtime/index.js`) inside
 * `#agent-app`, wires custom human-readable confirmation dialogs for irreversible
 * BOM sealing/revocation, and manages accessible consent card focus.
 */

import { App } from "./js/app.js";
import { ChatFollow } from "./chat-follow.js";

export class AssistantMount {
  static GREETING =
    "I'm the RigForge Open 4-agent workstation architect. Ask me to size local-LLM VRAM & tok/s, audit PCIe 5.1 / ATX 3.1 transient power spikes and chassis clearances, update your live rig, or seal a SHA-256 BOM quote.";

  static DIALOGS = {
    commit_signed_bom_quote: {
      title: "Seal SHA-256 Workstation BOM Quote?",
      sentence: "This creates an immutable SHA-256 verification receipt in your session ledger. No real purchase or charge occurs.",
      confirm: "Seal SHA-256 Quote",
      decline: "Keep Editing",
    },
    revoke_bom_quote: {
      title: "Revoke Sealed BOM Quote?",
      sentence: "This permanently marks the quote below as REVOKED in your session ledger.",
      confirm: "Revoke Quote",
      decline: "Keep Active",
    },
  };

  static async start() {
    const status = document.querySelector("#assistant-status");
    const siteBase = new URL("./", import.meta.url).href;
    try {
      const { boot } = await import("./runtime/index.js");
      const booted = await boot("#agent-app", {
        originUrl: siteBase,
        sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href,
      });
      AssistantMount.engine = booted.engine;
      AssistantMount.defaultReview = booted.engine.onActionConfirm;
      booted.engine.onActionConfirm = AssistantMount.review;
      AssistantMount.defaultConsent = booted.engine.onConsent;
      booted.engine.onConsent = AssistantMount.consent;
      ChatFollow.start(document.querySelector("#agent-app"));
      const needsKey = AssistantMount.needsKey(booted.engine);
      if (status) {
        status.textContent = needsKey
          ? "Assistant ready — enter your Mozilla Otari / OpenRouter / OpenAI / local Ollama key in AI model settings below, or use the live workstation workbench above with zero key."
          : "Open Agentic Web 4-agent assistant connected to RigForge Open.";
      }
      if (!needsKey) AssistantMount.greet();
      return booted.engine;
    } catch (error) {
      if (status) {
        status.textContent = "Assistant could not load in this browser context. The full interactive workstation workbench above remains active.";
      }
      console.error("RigForge Assistant startup failed", error);
      return null;
    }
  }

  static needsKey(engine) {
    return !engine.mockLLM && !engine.publisherFundedLLM && (!engine.byokKey || engine.byokKey === "demo");
  }

  static greet() {
    const first = document.querySelector("#ns-msgs .ns-msg.bot");
    if (first) first.textContent = AssistantMount.GREETING;
  }

  static async review(items) {
    let confirmed = false;
    const pageOrigin = new URL(document.URL).origin;
    if (items.length > 1) {
      for (const item of items) {
        if (item.origin === pageOrigin && Object.hasOwn(AssistantMount.DIALOGS, item.action)) {
          throw new Error(`Nothing ran. "${AssistantMount.DIALOGS[item.action].confirm}" requires its own confirmation dialog.`);
        }
      }
    }
    const own = items.length === 1 && items[0].origin === pageOrigin;
    if (own && Object.hasOwn(AssistantMount.DIALOGS, items[0].action)) {
      const content = AssistantMount.dialogContent(items[0]);
      if (content.refusal) throw new Error(content.refusal);
      confirmed = await new Promise(AssistantMount.openDialog.bind(null, content));
    } else {
      confirmed = await AssistantMount.defaultReview(items);
    }
    AssistantMount.keepFocusInChat();
    return confirmed;
  }

  static async consent(info) {
    const answer = AssistantMount.defaultConsent(info);
    AssistantMount.focusConsentCard();
    const decision = await answer;
    AssistantMount.keepFocusInChat();
    return decision;
  }

  static focusConsentCard() {
    const cards = document.querySelectorAll("#ns-msgs .ns-consent");
    const card = cards[cards.length - 1];
    const title = card ? card.querySelector(".ns-consent-title") : null;
    if (!title) return;
    card.setAttribute("role", "group");
    card.setAttribute("aria-label", title.textContent);
    const active = document.activeElement;
    if (active && active !== document.body && !active.closest("#agent-app")) return;
    title.tabIndex = -1;
    title.focus();
  }

  static dialogContent(item) {
    let details = {};
    try {
      details = AssistantMount.reviewDetails(item.action, item.arguments) || {};
    } catch (error) {
      console.error("Failed to build confirmation details", error);
    }
    return {
      ...AssistantMount.DIALOGS[item.action],
      details,
      refusal: details.refusal,
      exact: `${item.action} on ${item.origin} (${item.effect})\n${JSON.stringify(item.arguments, null, 2)}`,
    };
  }

  static reviewDetails(action, args) {
    if (action === "commit_signed_bom_quote") {
      const check = App.workspace.checkCommitQuote(args || {});
      if (!check.ok) return { refusal: check.reason };
      return {
        "Build Label": check.projectLabel,
        Recipient: check.recipientName,
        GPU: check.evaluation.parts.gpu.name,
        CPU: check.evaluation.parts.cpu.name,
        PSU: `${check.evaluation.parts.psu.name} (2× peak ${check.evaluation.power.transientPeakW}W)`,
        "AI Benchmark": `${check.evaluation.aiVram.modelName} ${check.evaluation.aiVram.quant} → ${check.evaluation.aiVram.estimatedTokPerSec} tok/s`,
        Verdict: check.evaluation.verdict,
        "Estimated Total": `€${check.evaluation.pricing.totalEur} (simulated ledger, €0 billed)`,
      };
    }
    if (action === "revoke_bom_quote") {
      const check = App.workspace.checkRevokeQuote(args || {});
      if (!check.ok) return { refusal: check.reason };
      return {
        "Quote Code": check.quote.code,
        "Build Label": check.quote.projectLabel,
        Recipient: check.quote.recipientName,
        Total: `€${check.quote.totalEur}`,
      };
    }
    return {};
  }

  static openDialog(content, resolve) {
    const dialog = document.createElement("dialog");
    dialog.className = "assistant-review";
    dialog.setAttribute("aria-labelledby", "assistant-review-title");
    const heading = document.createElement("h2");
    heading.id = "assistant-review-title";
    heading.textContent = content.title;
    heading.tabIndex = -1;
    heading.autofocus = true;
    const sentence = document.createElement("p");
    sentence.textContent = content.sentence;
    dialog.append(heading, sentence);

    const exact = document.createElement("details");
    const exactLabel = document.createElement("summary");
    exactLabel.textContent = "Technical details";
    const exactText = document.createElement("pre");
    exactText.textContent = content.exact;
    exact.append(exactLabel, exactText);

    const entries = Object.entries(content.details || {});
    if (entries.length) {
      const list = document.createElement("dl");
      for (const [label, value] of entries) {
        const dt = document.createElement("dt");
        dt.textContent = label;
        const dd = document.createElement("dd");
        dd.textContent = String(value);
        list.append(dt, dd);
      }
      dialog.append(list);
    } else {
      exact.open = true;
    }

    const confirmButton = document.createElement("button");
    confirmButton.textContent = content.confirm;
    confirmButton.addEventListener("click", () => dialog.close("confirm"));
    const declineButton = document.createElement("button");
    declineButton.className = "assistant-decline";
    declineButton.textContent = content.decline;
    declineButton.addEventListener("click", () => dialog.close("decline"));
    dialog.addEventListener("close", () => {
      dialog.remove();
      resolve(dialog.returnValue === "confirm");
    });
    dialog.append(exact, confirmButton, declineButton);
    document.body.append(dialog);
    dialog.showModal();
  }

  static keepFocusInChat() {
    if (document.activeElement === document.body || document.activeElement === null) {
      document.querySelector("#ns-input")?.focus();
    }
  }
}

if (typeof window !== "undefined") {
  await AssistantMount.start();
}
