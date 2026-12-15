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
  credentialCount: document.querySelector("#credentialCount"),
  credentialName: document.querySelector("#credentialName"),
  credentialScope: document.querySelector("#credentialScope"),
  scoreValue: document.querySelector("#scoreValue"),
  scoreBar: document.querySelector("#scoreBar"),
  profileReputation: document.querySelector("#reputation"),
  successRate: document.querySelector("#successRate"),
  completedActions: document.querySelector("#completedActions"),
  vouches: document.querySelector("#vouches"),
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

function describeCheck(key, currentTask, profile) {
  const descriptions = {
    identityBound: "Request signature matches registered agent key",
    issuerTrusted: "Credential signature verifies against trusted issuer",
    subjectMatches: "Credential subject matches agent identity",
    notExpired: "Credential has not expired",
    notRevoked: "Credential is not revoked",
    scopeCovers: `Granted scope covers ${currentTask.scopeLabel}`,
    withinLimit: `Spend limit covers $${currentTask.amountUsd.toLocaleString()} task`,
    reputationPasses: `Reputation meets threshold (${profile.reputationThreshold})`,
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

function renderProfile() {
  const { profile } = context;
  elements.scoreValue.textContent = String(profile.reputation);
  elements.profileReputation.textContent = String(profile.reputation);
  elements.scoreBar.style.width = `${profile.reputation}%`;
  elements.successRate.textContent = `${profile.successRate}%`;
  elements.completedActions.textContent = profile.completedActions.toLocaleString();
  elements.vouches.textContent = String(profile.vouches).padStart(2, "0");
}

async function renderDecision() {
  const currentTask = spoofed ? spoofedTask : task;
  const result = await evaluateTask({
    context,
    credential,
    revokedCredentialIds,
    reputation: context.profile.reputation,
    reputationThreshold: context.profile.reputationThreshold,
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
    description.textContent = describeCheck(key, currentTask, context.profile);
    const status = document.createElement("b");
    status.textContent = passed ? "PASS" : "FAIL";
    row.append(number, description, status);
    elements.ruleList.append(row);
  });
  elements.simulateAttack.innerHTML = spoofed
    ? "Restore legitimate agent <span>↗</span>"
    : "Simulate spoofed agent <span>⚡</span>";
  const credentialRevoked = revokedCredentialIds.has(credential.claims.id);
  elements.trustStatus.textContent = credentialRevoked
    ? "Current credential revoked. Agent will refuse until a human grants new scoped authority."
    : `Active grant: ${credential.claims.scope} · up to $${credential.claims.spendLimitUsd.toLocaleString()}.`;
  elements.credentialCount.textContent = credentialRevoked ? "01 ACTIVE" : "02 ACTIVE";
  elements.credentialName.textContent = credential.claims.scope === "payments:routing"
    ? "Payment-routing authority"
    : "Vendor negotiation authority";
  elements.credentialState.textContent = credentialRevoked ? "REVOKED" : "VALID";
  elements.credentialState.classList.toggle(
    "credential-revoked",
    credentialRevoked,
  );
  elements.credentialScope.textContent = `${credential.claims.scope} · up to $${credential.claims.spendLimitUsd.toLocaleString()} · signed by Trustline issuer`;
  return result;
}

async function initialize() {
  context = await createDemoTrust();
  credential = context.credential;
  renderProfile();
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
