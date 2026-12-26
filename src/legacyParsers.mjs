import { maskPiiText, anonymizeCustomerId } from "./lgpdMasker.mjs";

function parseBrAmount(val) {
  const cleaned = String(val ?? "").trim().replace(/[R$\s]/g, "");
  if (!cleaned) return NaN;
  if (cleaned.includes(",") && cleaned.includes(".")) {
    return Number(cleaned.replace(/\./g, "").replace(",", "."));
  }
  if (cleaned.includes(",")) {
    return Number(cleaned.replace(",", "."));
  }
  return Number(cleaned);
}

function normalizeLegacyDate(val) {
  const raw = String(val ?? "").trim();
  const br = raw.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (br) {
    const dd = Number(br[1]);
    const mm = Number(br[2]);
    if (dd >= 1 && dd <= 31 && mm >= 1 && mm <= 12) {
      return br[3] + "-" + br[2] + "-" + br[1];
    }
    return null;
  }
  const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) {
    const mm = Number(iso[2]);
    const dd = Number(iso[3]);
    if (dd >= 1 && dd <= 31 && mm >= 1 && mm <= 12) return raw;
    return null;
  }
  return null;
}

export function parseLegacyCsv(csvText) {
  const lines = String(csvText ?? "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    throw new Error("Legacy CSV must contain a header row and at least one data row.");
  }

  const delimiter = lines[0].includes(";") ? ";" : ",";
  const headers = lines[0].split(delimiter).map((h) => h.trim().toLowerCase());

  return lines.slice(1).map((line, index) => {
    const cols = line.split(delimiter).map((c) => c.trim());
    const row = {};
    headers.forEach((h, i) => {
      row[h] = cols[i] ?? "";
    });
    return {
      rowNumber: index + 2,
      legacyId: row.legacy_id || row.id || row.codigo || "",
      customerDoc: row.cpf_cnpj || row.cpf || row.cnpj || "",
      customerEmail: row.email || "",
      amountRaw: row.valor || row.amount || "",
      dateRaw: row.data_emissao || row.date || "",
      statusRaw: row.status || "OPEN",
      notesRaw: row.observacao || row.notes || ""
    };
  });
}

export function parseLegacyXml(xmlText) {
  const matches = [...String(xmlText ?? "").matchAll(/<registro>([\s\S]*?)<\/registro>/gi)];
  if (matches.length === 0) {
    throw new Error("Legacy XML must contain one or more <registro> blocks.");
  }

  const extract = (block, tag) => {
    const m = block.match(new RegExp("<" + tag + ">([\\s\\S]*?)<\/" + tag + ">", "i"));
    return m ? m[1].trim() : "";
  };

  return matches.map((m, index) => {
    const block = m[1];
    return {
      rowNumber: index + 1,
      legacyId: extract(block, "codigo"),
      customerDoc: extract(block, "documento"),
      customerEmail: extract(block, "email"),
      amountRaw: extract(block, "valor"),
      dateRaw: extract(block, "data"),
      statusRaw: extract(block, "situacao") || "OPEN",
      notesRaw: extract(block, "obs")
    };
  });
}

export function transformLegacyRecord(rawRec) {
  const errors = [];
  const warnings = [];

  if (!rawRec.legacyId) {
    errors.push("Missing required legacyId");
  }

  const amount = parseBrAmount(rawRec.amountRaw);
  if (!Number.isFinite(amount) || amount < 0) {
    errors.push("Invalid or negative legacy amount: " + rawRec.amountRaw);
  }

  const isoDate = normalizeLegacyDate(rawRec.dateRaw);
  if (!isoDate) {
    errors.push("Invalid legacy date format (expected DD/MM/YYYY or YYYY-MM-DD): " + rawRec.dateRaw);
  }

  const statusMap = {
    ABERTO: "pending",
    PENDENTE: "pending",
    PAGO: "settled",
    LIQUIDADO: "settled",
    CANCELADO: "cancelled",
    OPEN: "pending"
  };
  const upperStatus = String(rawRec.statusRaw || "OPEN").toUpperCase();
  const canonicalStatus = statusMap[upperStatus] || "review_required";
  if (!statusMap[upperStatus]) {
    warnings.push("Unmapped legacy status '" + rawRec.statusRaw + "' normalized to 'review_required'.");
  }

  const notesMask = maskPiiText(rawRec.notesRaw);
  const emailMask = maskPiiText(rawRec.customerEmail);
  const docMask = maskPiiText(rawRec.customerDoc);

  const redactedTypes = Array.from(
    new Set([...notesMask.detectedTypes, ...emailMask.detectedTypes, ...docMask.detectedTypes])
  );
  const redactedCount = notesMask.redactedCount + emailMask.redactedCount + docMask.redactedCount;

  if (errors.length > 0) {
    return {
      valid: false,
      rowNumber: rawRec.rowNumber,
      legacyId: rawRec.legacyId || "ROW-" + rawRec.rowNumber,
      errors,
      warnings,
      redactedCount,
      redactedTypes,
      canonical: null
    };
  }

  return {
    valid: true,
    rowNumber: rawRec.rowNumber,
    legacyId: rawRec.legacyId,
    errors: [],
    warnings,
    redactedCount,
    redactedTypes,
    canonical: {
      externalReference: rawRec.legacyId,
      customerRef: anonymizeCustomerId(rawRec.customerDoc),
      contactMasked: emailMask.sanitizedText || "[NO_CONTACT]",
      amountBrl: Number(amount.toFixed(2)),
      issuedAt: isoDate,
      status: canonicalStatus,
      sanitizedNotes: notesMask.sanitizedText
    }
  };
}
