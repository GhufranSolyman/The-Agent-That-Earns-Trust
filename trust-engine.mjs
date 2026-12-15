const encoder = new TextEncoder();

function stableJson(value) {
  if (Array.isArray(value)) {
    return `[${value.map(stableJson).join(",")}]`;
  }
  if (value && typeof value === "object") {
    return `{${Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stableJson(value[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
}

async function signObject(privateKey, value) {
  const signature = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    privateKey,
    encoder.encode(stableJson(value)),
  );
  return Array.from(new Uint8Array(signature), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

async function verifyObject(publicKey, value, signature) {
  const signatureBytes = Uint8Array.from(
    signature.match(/.{2}/g) ?? [],
    (byte) => Number.parseInt(byte, 16),
  );
  return crypto.subtle.verify(
    { name: "ECDSA", hash: "SHA-256" },
    publicKey,
    signatureBytes,
    encoder.encode(stableJson(value)),
  );
}

async function createKeyPair() {
  return crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    true,
    ["sign", "verify"],
  );
}

export async function createDemoTrust() {
  const issuerKeys = await createKeyPair();
  const agentKeys = await createKeyPair();
  const attackerKeys = await createKeyPair();
  const agentDid = "did:tl:7f9a...e21c";
  const issuerDid = "did:tl:trustline-issuer";
  const registry = new Map([[agentDid, agentKeys.publicKey]]);
  const profile = {
    reputation: 92,
    reputationThreshold: 80,
    successRate: 98.7,
    completedActions: 214,
    vouches: 8,
  };

  const credential = await issueCredential(issuerKeys.privateKey, {
    id: crypto.randomUUID(),
    issuer: issuerDid,
    subject: agentDid,
    scope: "procurement:vendor-renewal",
    spendLimitUsd: 5000,
    issuedAt: new Date().toISOString(),
    expiresAt: "2027-03-14T23:59:59.000Z",
  });

  return {
    agentDid,
    agentKeys,
    attackerKeys,
    credential,
    issuerDid,
    issuerKeys,
    profile,
    registry,
  };
}

export async function issueCredential(privateKey, claims) {
  return { claims, signature: await signObject(privateKey, claims) };
}

export async function verifyCredentialSignature(credential, issuerPublicKey) {
  return verifyObject(issuerPublicKey, credential.claims, credential.signature);
}

export async function evaluateTask({
  context,
  credential,
  revokedCredentialIds,
  task,
  reputation = 92,
  reputationThreshold = 80,
  spoofed = false,
}) {
  const signer = spoofed ? context.attackerKeys : context.agentKeys;
  const presentedDid = context.agentDid;
  const request = {
    agentDid: presentedDid,
    taskId: task.id,
    scope: task.scope,
    amountUsd: task.amountUsd,
  };
  const requestSignature = await signObject(signer.privateKey, request);
  const registeredKey = context.registry.get(presentedDid);
  const identityBound = Boolean(registeredKey) &&
    await verifyObject(registeredKey, request, requestSignature);
  const issuerTrusted = credential.claims.issuer === context.issuerDid &&
    await verifyCredentialSignature(credential, context.issuerKeys.publicKey);
  const subjectMatches = credential.claims.subject === presentedDid;
  const notExpired = Date.parse(credential.claims.expiresAt) > Date.now();
  const notRevoked = !revokedCredentialIds.has(credential.claims.id);
  const scopeCovers = credential.claims.scope === task.scope;
  const withinLimit = task.amountUsd <= credential.claims.spendLimitUsd;
  const reputationPasses = reputation >= reputationThreshold;

  const checks = {
    identityBound,
    issuerTrusted,
    subjectMatches,
    notExpired,
    notRevoked,
    scopeCovers,
    withinLimit,
    reputationPasses,
  };

  return {
    allowed: Object.values(checks).every(Boolean),
    checks,
  };
}
