import { parse } from "csv-parse/sync";
import { read, utils } from "xlsx";
import { fromBufferPromise } from "yauzl";
import {
  fileExtension,
  fileProblem,
  MAX_COLUMNS,
  MAX_ROWS,
  type SpreadsheetRow,
} from "./contract";

export class SpreadsheetError extends Error {}

type Spreadsheet = {
  headers: string[];
  rows: SpreadsheetRow[];
  sheetName?: string;
};

function csvRows(bytes: Buffer): SpreadsheetRow[] {
  const encoding =
    bytes[0] === 0xff && bytes[1] === 0xfe
      ? "utf-16le"
      : bytes[0] === 0xfe && bytes[1] === 0xff
        ? "utf-16be"
        : "utf-8";
  const contents = new TextDecoder(encoding, { fatal: true }).decode(bytes);
  if (contents.includes("\0")) throw new Error("Unexpected binary data");

  const options = { skip_empty_lines: true, max_record_size: 128_000 };
  const delimiter = [",", ";", "\t"]
    .map((delimiter) => {
      try {
        const [header] = parse(contents, { ...options, delimiter, to: 1 });
        return { delimiter, count: header?.length ?? 0 };
      } catch {
        return { delimiter, count: 0 };
      }
    })
    .sort((a, b) => b.count - a.count)[0].delimiter;

  let records: { record: string[]; raw: string }[];
  try {
    // The array overload does not describe the wrapper from the raw option.
    records = parse(contents, {
      ...options,
      delimiter,
      raw: true,
      relax_column_count_less: true,
      to: MAX_ROWS + 2,
    }) as unknown as typeof records;
  } catch (error) {
    if (
      error instanceof Error &&
      "lines" in error &&
      typeof error.lines === "number"
    ) {
      throw new SpreadsheetError(
        `The CSV could not be read near line ${error.lines}. Check the quotes and column count.`,
      );
    }
    throw error;
  }
  let line = 1;
  return records.map(({ record, raw }) => {
    // Raw records include any preceding blank lines skipped by the CSV parser.
    const leadingBreaks = raw.match(/^(?:\r\n|\r|\n)+/)?.[0] ?? "";
    const number = line + (leadingBreaks.match(/\r\n|\r|\n/g)?.length ?? 0);
    line += raw.match(/\r\n|\r|\n/g)?.length ?? 0;
    return { number, cells: record };
  });
}

async function verifyXlsx(bytes: Buffer) {
  const archive = await fromBufferPromise(bytes, {
    lazyEntries: true,
    validateEntrySizes: true,
  });
  const entries = new Set<string>();
  let expandedBytes = 0;
  try {
    if (archive.entryCount > 1_000)
      throw new SpreadsheetError("This workbook contains too many files.");
    for await (const entry of archive.eachEntry()) {
      expandedBytes += entry.uncompressedSize;
      if (expandedBytes > 32 * 1024 * 1024) {
        throw new SpreadsheetError(
          "This workbook expands beyond 32 MB. Remove unused sheets or split the file.",
        );
      }
      if (entries.has(entry.fileName))
        throw new Error("Repeated archive entry");
      entries.add(entry.fileName);
      // Consume each entry so yauzl verifies its declared uncompressed size.
      for await (const chunk of await archive.openReadStreamPromise(entry)) {
        void chunk;
      }
    }
    if (
      !entries.has("[Content_Types].xml") ||
      !entries.has("xl/workbook.xml")
    ) {
      throw new Error("Missing XLSX workbook");
    }
  } finally {
    archive.close();
  }
}

async function excelRows(bytes: Buffer, extension: string) {
  if (extension === "xlsx") {
    await verifyXlsx(bytes);
  } else {
    const compoundFile =
      bytes.subarray(0, 8).toString("hex") === "d0cf11e0a1b11ae1";
    const biffFile = bytes[0] === 0x09 && [0, 2, 4, 8].includes(bytes[1]);
    if (!compoundFile && !biffFile) throw new Error("Invalid XLS signature");
  }
  const workbook = read(bytes, {
    type: "buffer",
    sheets: 0,
    sheetRows: MAX_ROWS + 2,
    cellFormula: false,
    cellHTML: false,
  });
  const sheetName = workbook.SheetNames[0];
  const sheet = workbook.Sheets[sheetName];
  const reference = sheet?.["!ref"];
  if (!reference) return { sheetName, rows: [] };
  const range = utils.decode_range(reference);
  const fullRange = utils.decode_range(sheet["!fullref"] ?? reference);
  checkDimensions(fullRange.e.r + 1, fullRange.e.c + 1);
  const records = utils.sheet_to_json<string[]>(sheet, {
    header: 1,
    raw: false,
    defval: "",
    blankrows: true,
    range: { s: { c: 0, r: range.s.r }, e: range.e },
  });
  return {
    sheetName,
    rows: records.map((cells, index) => ({
      number: range.s.r + index + 1,
      cells,
    })),
  };
}

function checkDimensions(rowCount: number, columnCount: number) {
  if (rowCount > MAX_ROWS + 1) {
    throw new SpreadsheetError("Use up to 10,000 data rows per file.");
  }
  if (columnCount > MAX_COLUMNS) {
    throw new SpreadsheetError("Use up to 100 columns per file.");
  }
}

export async function parseSpreadsheet(file: File): Promise<Spreadsheet> {
  const problem = fileProblem(file);
  if (problem) throw new SpreadsheetError(problem);
  try {
    const bytes = Buffer.from(await file.arrayBuffer());
    const extension = fileExtension(file.name);
    const { rows, sheetName } =
      extension === "csv"
        ? { rows: csvRows(bytes), sheetName: undefined }
        : await excelRows(bytes, extension);
    checkDimensions(rows.length, 0);
    const [header, ...data] = rows.filter(({ cells }) =>
      cells.some((value) => value.trim()),
    );
    if (!header || !data.length) {
      throw new SpreadsheetError(
        "Add a header row and at least one contact to the file.",
      );
    }
    const headers = header.cells.map((value) => value.trim());
    checkDimensions(data.length + 1, headers.length);
    if (!headers.some(Boolean))
      throw new SpreadsheetError("Add column names to the first row.");
    return { headers, rows: data, sheetName };
  } catch (error) {
    if (error instanceof SpreadsheetError) throw error;
    throw new SpreadsheetError(
      "This file could not be read. Check the format and save a new copy before trying again.",
    );
  }
}
