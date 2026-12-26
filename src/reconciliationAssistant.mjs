export function buildReconciliationReport({ batchId, sourceFormat, totalSourceRows, accepted, quarantined, skippedDuplicates }) {
  const sourceTotalBrl = accepted.reduce((acc, r) => acc + r.amountBrl, 0);
  const divergences = [];

  for (const q of quarantined) {
    divergences.push({
      type: "CONTRACT_QUARANTINE",
      legacyId: q.legacyId,
      rowNumber: q.rowNumber,
      details: q.errors.join("; ")
    });
  }

  for (const dup of skippedDuplicates) {
    divergences.push({
      type: "IDEMPOTENCY_DUPLICATE_SKIPPED",
      legacyId: dup.legacyId,
      rowNumber: dup.rowNumber,
      details: "Record already ingested previously; duplicate write prevented."
    });
  }

  const ruleDocumentation = [
    "# Legacy Business Rules & Mapping Summary (" + batchId + ")",
    "",
    "- **Source Format:** " + sourceFormat.toUpperCase(),
    "- **Date Normalization:** Legacy DD/MM/YYYY converted to ISO-8601 (YYYY-MM-DD).",
    "- **Currency Parsing:** Brazilian decimal/thousand separators normalized to numeric BRL (2 decimals).",
    "- **LGPD Privacy Enforcement:** CPF/CNPJ replaced with irreversible masked reference (ANON-*); email, phone and tokens scrubbed before modern API/AI layers.",
    "- **Status Mapping:** ABERTO/PENDENTE -> pending | PAGO/LIQUIDADO -> settled | CANCELADO -> cancelled."
  ].join("\n");

  return {
    batchId,
    sourceFormat,
    summary: {
      totalSourceRows,
      acceptedCount: accepted.length,
      quarantinedCount: quarantined.length,
      skippedDuplicatesCount: skippedDuplicates.length,
      reconciledAmountBrl: Number(sourceTotalBrl.toFixed(2)),
      readyForUatReview: accepted.length > 0
    },
    divergences,
    ruleDocumentation
  };
}
