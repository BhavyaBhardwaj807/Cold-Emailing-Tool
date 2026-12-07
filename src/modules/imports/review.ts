import type { Mapping, Review, RowIssue, SpreadsheetRow } from "./contract";
import { validateRow, type Contact } from "./validation";

export function prepareContacts(rows: SpreadsheetRow[], mapping: Mapping) {
  const candidates = new Map<string, { row: number; contact: Contact }>();
  const issues: RowIssue[] = [];
  let invalid = 0;
  for (const row of rows) {
    const result = validateRow(row, mapping);
    if (!result.success) {
      invalid++;
      issues.push({
        row: row.number,
        kind: "invalid",
        messages: result.error.issues.map(({ message }) => message),
      });
    } else if (candidates.has(result.data.email)) {
      issues.push({
        row: row.number,
        kind: "duplicate",
        messages: [
          `Email also appears on row ${candidates.get(result.data.email)?.row}.`,
        ],
      });
    } else {
      candidates.set(result.data.email, {
        row: row.number,
        contact: result.data,
      });
    }
  }
  return { candidates, issues, invalid, total: rows.length };
}

export function summarizeReview(
  { candidates, issues, invalid, total }: ReturnType<typeof prepareContacts>,
  existing: Set<string>,
): Review {
  const existingIssues: RowIssue[] = [];
  for (const [email, { row }] of candidates) {
    if (existing.has(email)) {
      existingIssues.push({
        row,
        kind: "duplicate",
        messages: ["This email is already in Contacts."],
      });
    }
  }
  const ready = candidates.size - existingIssues.length;
  return {
    total,
    invalid,
    duplicates: total - invalid - ready,
    ready,
    issues: [...issues, ...existingIssues].sort((a, b) => a.row - b.row),
  };
}
