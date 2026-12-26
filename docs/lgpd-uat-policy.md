# LGPD Anonymization & UAT Governance Policy

1. **Privacy Before Exposure:** Direct personal identifiers in legacy CSV/XML files are masked or pseudonymized (ANON-CPF-***XX) before entering modern REST payloads or reconciliation reports.
2. **Quarantine Without Pipeline Crash:** Corrupted legacy rows are isolated with explicit validation reasons while clean records remain traceable for UAT inspection.
3. **Mandatory UAT Sign-Off:** Production ledger writes remain locked (promotedToProd: false) until a named business/technical reviewer approves the reconciled batch.
