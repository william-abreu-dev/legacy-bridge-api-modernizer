# Legacy Cutover & Parallel-Run Runbook

1. **Parallel Run (Shadow Mode):** Run legacy batch export alongside the API Bridge in UAT and compare reconciled totals daily.
2. **Quarantine Triage:** Review CONTRACT_QUARANTINE divergences with the legacy system owner before re-exporting fixed source records.
3. **Safe Replay:** Re-submit corrected files freely — previously accepted rows are safely skipped via SHA-256 idempotency keys.
4. **Controlled Cutover:** After consecutive clean UAT approvals, switch downstream consumers to the documented OpenAPI endpoints.
