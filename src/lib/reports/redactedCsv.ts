import { csvCell } from "@/lib/reports/csvCell";

export type RedactedCsvOptions = {
  databaseUrls?: boolean;
  bearerTokens?: boolean;
  wideSecretAssignments?: boolean;
};

const DATABASE_URL_PATTERN = /postgres(?:ql)?:\/\/\S+/gi;
const BEARER_TOKEN_PATTERN = /Bearer\s+[^\s;,]+/gi;
const SECRET_ASSIGNMENT_PATTERN = /((?:password|credential|secret|token)[\w-]*=)[^\s;,]+/gi;
const WIDE_SECRET_ASSIGNMENT_PATTERN = /((?:authorization|password|credential|secret|token)[\w-]*\s*[=:]\s*)[^\s;,]+/gi;

function csvOptions(options: RedactedCsvOptions | number | undefined): RedactedCsvOptions {
  return typeof options === "object" && options !== null ? options : {};
}

export function redactedCsvText(value: unknown, options?: RedactedCsvOptions | number): string {
  const resolvedOptions = csvOptions(options);
  let text = String(value ?? "");
  if (resolvedOptions.databaseUrls !== false) {
    text = text.replace(DATABASE_URL_PATTERN, "[redacted database url]");
  }
  if (resolvedOptions.bearerTokens) {
    text = text.replace(BEARER_TOKEN_PATTERN, "Bearer [redacted]");
  }
  return text.replace(
    resolvedOptions.wideSecretAssignments ? WIDE_SECRET_ASSIGNMENT_PATTERN : SECRET_ASSIGNMENT_PATTERN,
    "$1[redacted]",
  );
}

export function redactedCsvCell(value: unknown, options?: RedactedCsvOptions | number): string {
  if (typeof value === "number" || typeof value === "boolean") {
    return csvCell(value);
  }
  return csvCell(redactedCsvText(value, options));
}

export function redactedCsvList(values: readonly string[], options?: RedactedCsvOptions): string {
  return values.map((value) => redactedCsvText(value, options)).join("; ");
}
