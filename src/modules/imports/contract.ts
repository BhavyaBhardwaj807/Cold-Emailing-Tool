export const MAX_FILE_BYTES = 4 * 1024 * 1024;
export const MAX_ROWS = 10_000;
export const MAX_COLUMNS = 100;
export const PREVIEW_ROWS = 15;
export const FILE_ACCEPT = ".csv,.xlsx,.xls";

export const contactFields = {
  name: "Name",
  email: "Email",
  company: "Company",
  role: "Job title / Role",
  linkedin: "LinkedIn URL",
  website: "Website",
} as const;

export type ContactField = keyof typeof contactFields;
export type Mapping = Partial<Record<ContactField, number>>;
export type SpreadsheetRow = { number: number; cells: string[] };
export type Preview = {
  headers: string[];
  rows: SpreadsheetRow[];
  total: number;
  mapping: Mapping;
  sheetName?: string;
};
export type RowIssue = {
  row: number;
  kind: "invalid" | "duplicate";
  messages: string[];
};
export type Review = {
  total: number;
  invalid: number;
  duplicates: number;
  ready: number;
  issues: RowIssue[];
};
export type ImportResult = {
  total: number;
  invalid: number;
  duplicates: number;
  imported: number;
};

export function fileExtension(name: string) {
  return name.split(".").at(-1)?.toLowerCase() ?? "";
}

export function fileProblem(file: Pick<File, "name" | "size">) {
  if (!/\.(csv|xlsx|xls)$/i.test(file.name)) {
    return "Choose a CSV, XLSX, or XLS file.";
  }
  if (file.size === 0) return "This file is empty.";
  if (file.size > MAX_FILE_BYTES)
    return "Choose a file that is 4 MB or smaller.";
  return null;
}
