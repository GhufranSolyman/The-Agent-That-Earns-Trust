# Trustline

Trustline is a dependency-free prototype of a trust layer for autonomous agents. It turns an agent's identity, signed claims, history, and scoped authority into an explainable policy decision.

## Run locally

Run the Streamlit app locally:

```powershell
python -m pip install -r requirements.txt
python -m streamlit run app.py
```

For a static preview without Streamlit, serve the folder:

```powershell
python -m http.server 8000
```

Then open <http://localhost:8000>.

## Deploy a live demo

On [Streamlit Community Cloud](https://share.streamlit.io/deploy), create an app from this public GitHub repository, select the deployment branch, and set `app.py` as the main file. Streamlit installs the dependencies from `requirements.txt` and provides the public app URL when deployment succeeds.

## Demo flow

1. The default policy evaluation allows Nova to negotiate a $2,500 renewal because its procurement credential and $5,000 spend limit are valid.
2. Click **Simulate spoofed agent** to evaluate a $6,000 payment-routing task using a forged agent key.
3. The policy engine blocks it because the identity key is unbound, the credential lacks payment-routing scope, and the task exceeds its $5,000 spending limit.
4. Click **Restore legitimate agent** to return to the allow state.
5. Click **Revoke active** and run the trust check; the revoked credential remains blocked even though its signature is valid.
6. Grant a scope to issue a fresh signed credential. Only the current task's scope and spend limit authorize it; payment-routing authority does not authorize the vendor-renewal task.
7. Click **Inspect signed claims** to verify the active credential's issuer signature.

## Architecture snapshot

**Identity → claims → verification → policy**

- **Identity:** a portable DID-like identifier (`did:tl:...`) identifies the agent and the key that signs an action.
- **Claims:** credentials describe capabilities, spending limits, issuer, expiry, and attestations.
- **Verification:** the relying party checks signatures, issuer trust, expiry, key binding, and revocation status.
- **Policy:** task-specific rules compare verified claims to the requested action and produce an allow/block decision with reasons.

The profile's reputation is used by policy evaluation, and its seeded history, success rate, completed-action count, and vouches are displayed for the demo agent. Newly evaluated actions are added to its in-memory activity history. A production implementation would replace these in-browser fixtures with a persistent signed credential registry and verifiable activity records.

## Product thesis (two years)

In two years, agent identity will be less like a login and more like a credit file: portable, contextual, and continuously updated. A useful reputation layer cannot be a single score. It will be a graph of signed claims, completed work, failures, disputes, and the principals willing to vouch for an agent. The winning standard will separate identity from authority: an agent can remain the same entity while its permission to spend, negotiate, or access data changes minute by minute.

Trust will therefore become a runtime primitive. Before an agent acts, a policy engine will collect credentials, check their provenance and freshness, compare them to the task, and produce an explainable decision. Humans will grant narrow capabilities, counterparties will contribute attestations, and agents will learn to refuse interactions that cannot prove enough context. Reputation will be portable across marketplaces, but scoped enough to prevent one successful domain from becoming a blanket permit in another. The result is not “trust the AI”; it is a shared protocol for deciding when an action is safe enough to authorize.

## Notes

- AI tools used: Copilot SDK in VS Code.
- Key decision: keep the demo static and dependency-free so a clean clone runs without a build step.
- Out of scope: production key management, a real credential issuer, persistent revocation, and a hosted deployment.
