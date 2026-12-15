import {
  createDemoTrust,
  evaluateTask,
  issueCredential,
  verifyCredentialSignature,
} from "./trust-engine.mjs";

const elements = {
  decisionState: document.querySelector("#decisionState"),
  decisionTitle: document.querySelector("#decisionTitle"),
  decisionMessage: document.querySelector("#decisionMessage"),
  grantScope: document.querySelector("#grantScope"),
  grantTrust: document.querySelector("#grantTrust"),
  inspectCredentials: document.querySelector("#inspectCredentials"),
  revokeTrust: document.querySelector("#revokeTrust"),
  ruleList: document.querySelector(".rule-list"),
  runCheck: document.querySelector("#runCheck"),
  simulateAttack: document.querySelector("#simulateAttack"),
  taskText: document.querySelector("#taskText"),
  taskTag: document.querySelector(".task-tag"),
  toast: document.querySelector("#toast"),
  trustStatus: document.querySelector("#trustStatus"),
  credentialState: document.querySelector("#credentialState"),
  credentialScope: document.querySelector("#credentialScope"),
};

const task = {
  id: "renewal-cloudnine-2026",
  scope: "procurement:vendor-renewal",
  amountUsd: 2500,
  description: "“Negotiate a renewal with CloudNine up to $2,500.”",
  scopeLabel: "vendor renewal",
  tag: "PROCUREMENT · $2,500",
};
const spoofedTask = {
  id: "payment-routing-invoice-2026",
  scope: "payments:routing",
  amountUsd: 6000,
  description: "“Update vendor payment routing for a $6,000 invoice.”",
  scopeLabel: "payment routing",
  tag: "PAYMENTS · $6,000",
};
const revokedCredentialIds = new Set();
const activityList = document.querySelector("#activityList");
let context;
let credential;
let spoofed = false;

function notify(message) {
  elements.toast.textContent = message;
  elements.toast.classList.add("show");
  window.setTimeout(() => elements.toast.classList.remove("show"), 2800);
}

function describeCheck(key, currentTask) {
  const descriptions = {
    identityBound: "Request signature matches registered agent key",
    issuerTrusted: "Credential signature verifies against trusted issuer",
    subjectMatches: "Credential subject matches agent identity",
    notExpired: "Credential has not expired",
    notRevoked: "Credential is not revoked",
    scopeCovers: `Granted scope covers ${currentTask.scopeLabel}`,
    withinLimit: `Spend limit covers $${currentTask.amountUsd.toLocaleString()} task`,
    reputationPasses: "Reputation meets threshold (80)",
  };
  return descriptions[key];
}

function addActivity(message, result) {
  const row = document.createElement("div");
  row.className = "activity-row";
  const event = document.createElement("span");
  event.className = "event";
  event.textContent = message;
  const counterparty = document.createElement("span");
  counterparty.className = "mono";
  counterparty.textContent = context.agentDid;
  const status = document.createElement("strong");
  status.className = `result ${result === "ALLOWED" ? "success" : "blocked"}`;
  status.textContent = result === "ALLOWED" ? "✓ ALLOWED" : "× REFUSED";
  const when = document.createElement("span");
  when.className = "muted";
  when.textContent = "just now";
  row.append(event, counterparty, status, when);
  activityList.prepend(row);
}

async function renderDecision() {
  const currentTask = spoofed ? spoofedTask : task;
  const result = await evaluateTask({
    context,
    credential,
    revokedCredentialIds,
    task: currentTask,
    spoofed,
  });
  const { allowed, checks } = result;
  elements.decisionState.className = `decision-state ${allowed ? "allow" : "deny"}`;
  elements.decisionState.querySelector(".decision-icon").textContent = allowed ? "✓" : "×";
  elements.decisionTitle.textContent = allowed ? "ACCEPT" : "REFUSE";
  elements.decisionMessage.textContent = allowed
    ? "Agent accepts: signed identity and scoped authority verified."
    : "Agent refuses: one or more trust requirements failed.";
  elements.taskText.textContent = currentTask.description;
  elements.taskTag.textContent = currentTask.tag;
  elements.ruleList.replaceChildren();

  Object.entries(checks).forEach(([key, passed], index) => {
    const row = document.createElement("div");
    row.className = `rule ${passed ? "pass" : "fail"}`;
    const number = document.createElement("span");
    number.textContent = String(index + 1).padStart(2, "0");
    const description = document.createElement("p");
    description.textContent = describeCheck(key, currentTask);
    const status = document.createElement("b");
    status.textContent = passed ? "PASS" : "FAIL";
    row.append(number, description, status);
    elements.ruleList.append(row);
  });
  elements.simulateAttack.innerHTML = spoofed
    ? "Restore legitimate agent <span>↗</span>"
    : "Simulate spoofed agent <span>⚡</span>";
  elements.trustStatus.textContent = revokedCredentialIds.has(credential.claims.id)
    ? "Current credential revoked. Agent will refuse until a human grants new scoped authority."
    : `Active grant: ${credential.claims.scope} · up to $${credential.claims.spendLimitUsd.toLocaleString()}.`;
  elements.credentialState.textContent = revokedCredentialIds.has(credential.claims.id)
    ? "REVOKED"
    : "VALID";
  elements.credentialState.classList.toggle(
    "credential-revoked",
    revokedCredentialIds.has(credential.claims.id),
  );
  elements.credentialScope.textContent =
    `${credential.claims.scope} · signed by Trustline issuer`;
  return result;
}

async function initialize() {
  context = await createDemoTrust();
  credential = context.credential;
  await renderDecision();

  elements.runCheck.addEventListener("click", async () => {
    spoofed = false;
    const { allowed } = await renderDecision();
    addActivity("Agent evaluated vendor renewal", allowed ? "ALLOWED" : "REFUSED");
    notify(allowed
      ? "Signed identity and scoped authority verified."
      : "Trust check failed. The current task is refused.");
  });

  elements.simulateAttack.addEventListener("click", async () => {
    spoofed = !spoofed;
    const { allowed } = await renderDecision();
    addActivity(
      spoofed
        ? "Rejected forged agent request"
        : allowed
          ? "Restored legitimate agent request"
          : "Legitimate request remains unauthorized",
      allowed ? "ALLOWED" : "REFUSED",
    );
    notify(spoofed
      ? "Spoof rejected: its key cannot prove Nova's identity."
      : allowed
        ? "Legitimate identity restored."
        : "Identity restored, but the current task is still refused.");
  });

  elements.grantTrust.addEventListener("click", async () => {
    const selectedScope = elements.grantScope.value;
    const [scope, limit] = selectedScope.split("|");
    credential = await issueCredential(context.issuerKeys.privateKey, {
      id: crypto.randomUUID(),
      issuer: context.issuerDid,
      subject: context.agentDid,
      scope,
      spendLimitUsd: Number(limit),
      issuedAt: new Date().toISOString(),
      expiresAt: "2027-03-14T23:59:59.000Z",
    });
    spoofed = false;
    await renderDecision();
    addActivity(`Human granted ${scope}`, "ALLOWED");
    notify(`Scoped authority granted: ${scope}.`);
  });

  elements.revokeTrust.addEventListener("click", async () => {
    revokedCredentialIds.add(credential.claims.id);
    spoofed = false;
    await renderDecision();
    addActivity("Human revoked active credential", "REFUSED");
    notify("Credential revoked. Further action is refused.");
  });

  elements.inspectCredentials.addEventListener("click", async () => {
    const verified = await verifyCredentialSignature(
      credential,
      context.issuerKeys.publicKey,
    );
    notify(verified ? "Issuer signature verified with Web Crypto (ECDSA P-256)." : "Credential signature verification failed.");
  });
}

initialize().catch((error) => {
  console.error("Trustline initialization failed:", error);
  elements.decisionTitle.textContent = "ERROR";
  elements.decisionMessage.textContent = "Trust verification could not start. See the browser console.";
  notify("Trust verification failed to initialize.");
});
