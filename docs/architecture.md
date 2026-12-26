# Architecture & Right-Sized Complexity (Strangler Fig Legacy Bridge)

## Why Strangler Fig beats big-bang legacy rewrites
Rewriting a 15-year-old ERP or financial batch process from scratch carries extreme delivery risk. The Strangler Fig approach introduces a thin, testable API Bridge in front of legacy files/tables (CSV, XML, SQL) so new digital channels consume a clean OpenAPI REST contract while legacy systems remain stable during phased cutover.

| Layer | Component | Responsibility |
|---|---|---|
| **Ingestion & Parsing** | src/legacyParsers.mjs | Parses legacy CSV/XML exports, normalizes dates (ISO-8601) and Brazilian currency strings, and validates contract fields. |
| **LGPD Anonymization** | src/lgpdMasker.mjs | Redacts CPF, CNPJ, emails, phone numbers, cards, and tokens before records reach downstream APIs or AI reconciliation assistants. |
| **Idempotency Engine** | src/bridgeModernizer.mjs | Computes deterministic SHA-256 record keys so re-running a nightly legacy file never creates duplicate production entries. |
| **Reconciliation & Docs** | src/reconciliationAssistant.mjs | Compares source vs. target totals, isolates malformed rows into quarantine, and documents legacy transformation rules. |
| **UAT HITL Gate** | src/bridgeModernizer.mjs | Holds every modernized batch in UAT staging until an authorized human reviewer approves promotion to production. |
