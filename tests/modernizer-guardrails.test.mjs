import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { LegacyBridgeModernizer } from "../src/bridgeModernizer.mjs";

test("1. CSV legacy batch is modernized to canonical REST JSON with LGPD anonymization", () => {
  const modernizer = new LegacyBridgeModernizer();
  const csv = fs.readFileSync(path.resolve("samples/legacy-orders.csv"), "utf8");
  const batch = modernizer.ingestLegacyBatch({ format: "csv", payload: csv, batchLabel: "erp-csv-nightly" });

  assert.equal(batch.state, "staged_in_uat_pending_human_approval");
  assert.equal(batch.promotedToProd, false);
  assert.equal(batch.accepted.length, 2);
  assert.equal(batch.quarantined.length, 0);
  assert.equal(batch.accepted[0].amountBrl, 1250.5);
  assert.equal(batch.accepted[0].issuedAt, "2026-12-22");
  assert.equal(batch.accepted[0].status, "settled");

  const serialized = JSON.stringify(batch.accepted);
  assert.equal(serialized.includes("123.456.789-01"), false);
  assert.equal(serialized.includes("financeiro@cliente.com.br"), false);
  assert.equal(serialized.includes("99988-7766"), false);
  assert.ok(batch.lgpd.totalRedactions >= 4);
});

test("2. XML legacy batch isolates malformed records into quarantine and reports divergences", () => {
  const modernizer = new LegacyBridgeModernizer();
  const xml = fs.readFileSync(path.resolve("samples/legacy-invoices.xml"), "utf8");
  const batch = modernizer.ingestLegacyBatch({ format: "xml", payload: xml, batchLabel: "soap-xml-sync" });

  assert.equal(batch.accepted.length, 1);
  assert.equal(batch.quarantined.length, 1);
  assert.equal(batch.quarantined[0].legacyId, "NF-702");
  assert.ok(batch.reconciliation.divergences.some((d) => d.type === "CONTRACT_QUARANTINE"));
  assert.ok(batch.reconciliation.ruleDocumentation.includes("Legacy Business Rules"));
});

test("3. Idempotency blocks duplicate records when the same legacy batch is replayed", () => {
  const modernizer = new LegacyBridgeModernizer();
  const csv = fs.readFileSync(path.resolve("samples/legacy-orders.csv"), "utf8");

  const first = modernizer.ingestLegacyBatch({ format: "csv", payload: csv });
  const replay = modernizer.ingestLegacyBatch({ format: "csv", payload: csv });

  assert.equal(first.accepted.length, 2);
  assert.equal(replay.accepted.length, 0);
  assert.equal(replay.skippedDuplicates.length, 2);
  assert.ok(replay.reconciliation.divergences.some((d) => d.type === "IDEMPOTENCY_DUPLICATE_SKIPPED"));
});

test("4. UAT Human-in-the-Loop Gate blocks production promotion until explicit reviewer sign-off", () => {
  const modernizer = new LegacyBridgeModernizer();
  const csv = fs.readFileSync(path.resolve("samples/legacy-orders.csv"), "utf8");
  const batch = modernizer.ingestLegacyBatch({ format: "csv", payload: csv });

  assert.equal(modernizer.productionLedger.length, 0);
  assert.throws(
    () => modernizer.reviewUatBatch(batch.batchId, { decision: "promote_to_prod", reviewer: "" }),
    /reviewer/i
  );

  const rejected = modernizer.reviewUatBatch(batch.batchId, {
    decision: "reject_batch",
    reviewer: "analista.uat@lab",
    note: "Validar divergencia contabil antes da carga."
  });
  assert.equal(rejected.promotedToProd, false);
  assert.equal(modernizer.productionLedger.length, 0);

  const promoted = modernizer.reviewUatBatch(batch.batchId, {
    decision: "promote_to_prod",
    reviewer: "lider.integracao@lab",
    note: "Conciliacao UAT validada com area de negocio."
  });
  assert.equal(promoted.promotedToProd, true);
  assert.equal(modernizer.productionLedger.length, 2);
});

test("5. Cannot promote a batch with zero valid records to production", () => {
  const modernizer = new LegacyBridgeModernizer();
  const badCsv = "legacy_id;cpf_cnpj;email;valor;data_emissao;status;observacao\n;123.456.789-01;a@b.com;-10;invalid;ABERTO;erro";
  const batch = modernizer.ingestLegacyBatch({ format: "csv", payload: badCsv });

  assert.equal(batch.accepted.length, 0);
  assert.equal(batch.quarantined.length, 1);
  assert.throws(
    () => modernizer.reviewUatBatch(batch.batchId, { decision: "promote_to_prod", reviewer: "qa@lab" }),
    /zero valid records/i
  );
});

test("6. OpenAPI 3.1 contract specification exists and declares all core Strangler Fig endpoints", () => {
  const spec = fs.readFileSync(path.resolve("openapi/legacy-bridge-openapi.yaml"), "utf8");
  assert.ok(spec.includes("openapi: 3.1.0"));
  assert.ok(spec.includes("/legacy/ingest:"));
  assert.ok(spec.includes("/legacy/reconciliation/{batchId}:"));
  assert.ok(spec.includes("/legacy/uat/{batchId}/review:"));
});
