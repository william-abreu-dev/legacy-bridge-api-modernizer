const PII_RULES = [
  {
    type: "bearer_token",
    regex: /\bBearer\s+[A-Za-z0-9\-._~+/]+=*/gi,
    replacement: "Bearer [TOKEN_REDACTED]"
  },
  {
    type: "credit_card",
    regex: /\b(?:\d[ -]*?){13,16}\b/g,
    replacement: "[CARD_REDACTED]"
  },
  {
    type: "cnpj",
    regex: /\b\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}\b/g,
    replacement: "[CNPJ_REDACTED]"
  },
  {
    type: "cpf",
    regex: /\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g,
    replacement: "[CPF_REDACTED]"
  },
  {
    type: "email",
    regex: /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi,
    replacement: "[EMAIL_REDACTED]"
  },
  {
    type: "phone_br",
    regex: /(?:\+?55\s?)?(?:\(?\d{2}\)?\s?)?9?\d{4}-?\d{4}\b/g,
    replacement: "[PHONE_REDACTED]"
  }
];

export function maskPiiText(rawText) {
  let sanitized = String(rawText ?? "");
  const detectedTypes = new Set();
  let redactedCount = 0;

  for (const rule of PII_RULES) {
    sanitized = sanitized.replace(rule.regex, () => {
      detectedTypes.add(rule.type);
      redactedCount += 1;
      return rule.replacement;
    });
  }

  return {
    sanitizedText: sanitized,
    redactedCount,
    detectedTypes: Array.from(detectedTypes)
  };
}

export function anonymizeCustomerId(rawDoc) {
  const digits = String(rawDoc ?? "").replace(/\D/g, "");
  if (digits.length === 11) {
    return "ANON-CPF-***" + digits.slice(-2);
  }
  if (digits.length === 14) {
    return "ANON-CNPJ-***" + digits.slice(-2);
  }
  return "ANON-REF";
}
