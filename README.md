# Legacy Bridge API Modernizer

**Independent Engineering Lab by William Abreu**

Practical **Strangler Fig** adapter for modernizing standalone and legacy systems (ERP CSV exports, SOAP/XML feeds, undocumented tables) without risky big-bang rewrites: validates data contracts, applies deterministic **LGPD PII anonymization**, enforces **SHA-256 idempotency** on batch replays, exposes a documented **OpenAPI 3.1 REST contract**, generates source-vs-target reconciliation reports, and pauses every batch at a mandatory **Human-in-the-Loop UAT gate** before production promotion.

- **Interactive Live Simulator (GitHub Pages):** https://william-abreu-dev.github.io/legacy-bridge-api-modernizer/
- **OpenAPI 3.1 Specification:** openapi/legacy-bridge-openapi.yaml
- **Legacy Sample Files:** samples/legacy-orders.csv · samples/legacy-invoices.xml
- **Supply Chain Hygiene:** Zero external npm dependencies (0 vulnerabilities).

---

## Architecture Flow (Strangler Fig Pattern)

```mermaid
flowchart LR
    A[Legacy ERP CSV / XML / SQL Export] --> B[Contract Validator & Parser]
    B -->|Malformed Row| Q[Contract Quarantine Report]
    B -->|Valid Row| C[LGPD PII Anonymization]
    C --> D[SHA-256 Idempotency Guard]
    D -->|Already Ingested| S[Skip Duplicate Safely]
    D -->|New Record| E[Modern REST / OpenAPI 3.1 Contract]
    E --> F[Reconciliation Assistant & Rule Docs]
    F --> G[UAT Staging & Human-in-the-Loop Gate]
    G -->|Approved by UAT Reviewer| H[Promoted to Production]
    G -->|Rejected| R[Hold in UAT - Prod Untouched]
```

---

## Verified Engineering Guardrails

| Guardrail | Implementation | Verified By |
|---|---|---|
| **Contract Normalization & Quarantine** | Parses legacy CSV/XML, normalizes DD/MM/YYYY dates and BRL decimals, and isolates broken rows without crashing the batch. | tests/modernizer-guardrails.test.mjs |
| **LGPD Anonymization** | Pseudonymizes CPF/CNPJ (ANON-CPF-***XX) and redacts emails, BR phone numbers, cards, and tokens before downstream exposure. | tests/modernizer-guardrails.test.mjs |
| **Idempotent Batch Replay** | SHA-256 record fingerprinting guarantees re-running legacy exports never duplicates production records. | tests/modernizer-guardrails.test.mjs |
| **OpenAPI 3.1 Contract** | Formal specification documenting ingestion, reconciliation, and UAT review endpoints. | openapi/legacy-bridge-openapi.yaml |
| **Mandatory UAT HITL Gate** | Every batch stays staged (promotedToProd: false) until explicit human sign-off; empty/corrupted batches cannot be promoted. | tests/modernizer-guardrails.test.mjs |

---

## Quick Start (Local)

```bash
npm test
npm run build:pages
```

---

## Documentation
- [Architecture & Right-Sized Complexity](docs/architecture.md)
- [LGPD Anonymization & UAT Governance Policy](docs/lgpd-uat-policy.md)
- [Legacy Cutover & Parallel-Run Runbook](docs/migration-runbook.md)
