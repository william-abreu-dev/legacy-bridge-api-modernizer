import crypto from "node:crypto";
import { parseLegacyCsv, parseLegacyXml, transformLegacyRecord } from "./legacyParsers.mjs";
import { buildReconciliationReport } from "./reconciliationAssistant.mjs";

export class LegacyBridgeModernizer {
  constructor() {
    this.ingestedRecordKeys = new Set();
    this.uatBatches = new Map();
    this.productionLedger = [];
    this.auditLog = [];
  }

  ingestLegacyBatch({ format = "csv", payload, batchLabel = "legacy-sync" }) {
    const normalizedFormat = String(format).toLowerCase();
    let parsedRows;
    if (normalizedFormat === "csv") {
      parsedRows = parseLegacyCsv(payload);
    } else if (normalizedFormat === "xml") {
      parsedRows = parseLegacyXml(payload);
    } else {
      throw new Error("Unsupported legacy format: " + format + ". Use 'csv' or 'xml'.");
    }

    const batchId = "MIG-" + crypto.randomBytes(2).toString("hex").toUpperCase();
    const accepted = [];
    const quarantined = [];
    const skippedDuplicates = [];
    let totalRedactions = 0;
    const allRedactedTypes = new Set();

    for (const rawRow of parsedRows) {
      const transformed = transformLegacyRecord(rawRow);
      totalRedactions += transformed.redactedCount;
      transformed.redactedTypes.forEach((t) => allRedactedTypes.add(t));

      if (!transformed.valid) {
        quarantined.push(transformed);
        continue;
      }

      const idempotencyKey =
        "rec_" +
        crypto
          .createHash("sha256")
          .update(transformed.canonical.externalReference + "|" + transformed.canonical.issuedAt + "|" + transformed.canonical.amountBrl)
          .digest("hex")
          .slice(0, 14);

      if (this.ingestedRecordKeys.has(idempotencyKey)) {
        skippedDuplicates.push({
          legacyId: transformed.legacyId,
          rowNumber: transformed.rowNumber,
          idempotencyKey
        });
        continue;
      }

      this.ingestedRecordKeys.add(idempotencyKey);
      accepted.push({
        idempotencyKey,
        ...transformed.canonical,
        warnings: transformed.warnings
      });
    }

    const reconciliation = buildReconciliationReport({
      batchId,
      sourceFormat: normalizedFormat,
      totalSourceRows: parsedRows.length,
      accepted,
      quarantined,
      skippedDuplicates
    });

    const uatBatch = {
      batchId,
      batchLabel,
      state: "staged_in_uat_pending_human_approval",
      promotedToProd: false,
      accepted,
      quarantined,
      skippedDuplicates,
      reconciliation,
      lgpd: {
        totalRedactions,
        redactedTypes: Array.from(allRedactedTypes)
      },
      createdAt: new Date().toISOString()
    };

    this.uatBatches.set(batchId, uatBatch);
    this.auditLog.push({
      step: "batch_staged_in_uat",
      batchId,
      accepted: accepted.length,
      quarantined: quarantined.length,
      skippedDuplicates: skippedDuplicates.length,
      totalRedactions,
      promotedToProd: false,
      at: uatBatch.createdAt
    });

    return uatBatch;
  }

  reviewUatBatch(batchId, { decision, reviewer, note = "" }) {
    const batch = this.uatBatches.get(batchId);
    if (!batch) {
      throw new Error("UAT batch not found: " + batchId);
    }
    if (!reviewer || !String(reviewer).trim()) {
      throw new Error("Human UAT reviewer identifier is required for audit trail.");
    }
    if (decision !== "promote_to_prod" && decision !== "reject_batch") {
      throw new Error("Decision must be 'promote_to_prod' or 'reject_batch'.");
    }
    if (decision === "promote_to_prod" && batch.accepted.length === 0) {
      throw new Error("Cannot promote an empty batch with zero valid records.");
    }

    batch.state = decision === "promote_to_prod" ? "promoted_to_production" : "rejected_in_uat";
    batch.reviewer = reviewer;
    batch.reviewNote = note;
    batch.reviewedAt = new Date().toISOString();
    batch.promotedToProd = decision === "promote_to_prod";

    if (batch.promotedToProd) {
      this.productionLedger.push(...batch.accepted);
    }

    this.auditLog.push({
      step: "uat_" + decision,
      batchId,
      reviewer,
      promotedToProd: batch.promotedToProd,
      recordsPromoted: batch.promotedToProd ? batch.accepted.length : 0,
      at: batch.reviewedAt
    });

    return batch;
  }
}
