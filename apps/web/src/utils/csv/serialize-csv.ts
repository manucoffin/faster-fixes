type CsvRow = Record<string, unknown>;

function formatCell(value: unknown) {
  if (value === null || value === undefined) {
    return "";
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (typeof value === "string") {
    return value;
  }
  if (
    typeof value === "number" ||
    typeof value === "boolean" ||
    typeof value === "bigint"
  ) {
    return String(value);
  }
  return JSON.stringify(value);
}

function escapeField(field: string) {
  return /[",\r\n]/.test(field) ? `"${field.replaceAll('"', '""')}"` : field;
}

/** Serializes rows as RFC 4180 CSV, with one column per key met, in order of first appearance. */
export function serializeCsv(rows: CsvRow[]) {
  const columns = [...new Set(rows.flatMap((row) => Object.keys(row)))];

  const lines = [
    columns,
    ...rows.map((row) => columns.map((column) => formatCell(row[column]))),
  ];

  return lines.map((line) => line.map(escapeField).join(",")).join("\r\n");
}
