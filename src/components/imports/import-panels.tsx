import { useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import {
  contactFields,
  FILE_ACCEPT,
  type ContactField,
  type Mapping,
  type Preview,
  type RowIssue,
} from "@/modules/imports/contract";

export const primaryButton =
  "inline-flex min-h-10 items-center justify-center rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition hover:bg-teal-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-50";

export const secondaryButton =
  "inline-flex min-h-10 items-center justify-center rounded-lg border border-border bg-white px-4 py-2 text-sm font-semibold transition hover:bg-neutral-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-50";

export function Panel({ children }: { children: ReactNode }) {
  return (
    <section className="min-w-0 rounded-2xl border border-border bg-white p-5 shadow-sm sm:p-7">
      {children}
    </section>
  );
}

export function UploadPanel({
  busy,
  onFile,
}: {
  busy: boolean;
  onFile: (files: FileList) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  return (
    <Panel>
      <h2 className="text-lg font-semibold">Upload a spreadsheet</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Include a header row and columns for names and email addresses.
      </p>
      <div
        className={cn(
          "mt-5 grid justify-items-center rounded-xl border-2 border-dashed px-4 py-12 text-center transition",
          dragging
            ? "border-teal-600 bg-teal-100"
            : "border-teal-900/20 bg-teal-50/40",
        )}
        onDragOver={(event) => {
          event.preventDefault();
          if (!busy) setDragging(true);
        }}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null))
            setDragging(false);
        }}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          if (!busy) onFile(event.dataTransfer.files);
        }}
      >
        <div
          className="mb-4 grid size-12 place-items-center rounded-xl bg-teal-100 text-primary"
          aria-hidden="true"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="size-6"
          >
            <path d="M12 16V4m-4 4 4-4 4 4M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4" />
          </svg>
        </div>
        <p className="font-medium">Drag and drop your file here</p>
        <p className="mt-1 text-sm text-muted-foreground">
          CSV, XLSX or XLS up to 4 MB
        </p>
        <input
          ref={input}
          type="file"
          className="hidden"
          aria-label="Contact spreadsheet"
          accept={FILE_ACCEPT}
          disabled={busy}
          onChange={(event) => {
            if (event.target.files?.length) onFile(event.target.files);
            event.target.value = "";
          }}
        />
        <button
          className={cn(primaryButton, "mt-5")}
          type="button"
          disabled={busy}
          onClick={() => input.current?.click()}
        >
          {busy ? "Reading file…" : "Choose file"}
        </button>
      </div>
      <p className="mt-4 text-sm text-muted-foreground">
        Up to 10,000 data rows and 100 columns. For Excel, use the first
        worksheet.
      </p>
    </Panel>
  );
}

function columnLabel(header: string, index: number) {
  let letters = "";
  for (
    let column = index + 1;
    column > 0;
    column = Math.floor((column - 1) / 26)
  ) {
    letters = String.fromCharCode(65 + ((column - 1) % 26)) + letters;
  }
  return header ? `${header} (${letters})` : `Column ${letters}`;
}

export function PreviewPanel({
  preview,
  fileName,
}: {
  preview: Preview;
  fileName: string;
}) {
  return (
    <Panel>
      <h2 className="text-lg font-semibold">Spreadsheet preview</h2>
      <p className="mt-1 break-all text-sm text-muted-foreground">
        {fileName}
        {preview.sheetName && ` · ${preview.sheetName}`}
      </p>
      <p className="mt-4 text-sm font-medium">
        Showing {preview.rows.length.toLocaleString()} of{" "}
        {preview.total.toLocaleString()} rows
      </p>
      <div
        className="mt-2 max-h-96 overflow-auto rounded-lg border border-border focus-visible:outline-2 focus-visible:outline-primary"
        tabIndex={0}
        role="region"
        aria-label="Spreadsheet rows"
      >
        <table className="w-full border-collapse text-left text-sm">
          <thead className="sticky top-0 bg-neutral-100 text-xs text-neutral-700">
            <tr>
              <th scope="col" className="px-3 py-2">
                Row
              </th>
              {preview.headers.map((header, index) => (
                <th
                  key={index}
                  scope="col"
                  className="min-w-28 px-3 py-2 wrap-anywhere"
                >
                  {columnLabel(header, index)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {preview.rows.map(({ number, cells }) => (
              <tr key={number} className="border-t border-border align-top">
                <th
                  scope="row"
                  className="px-3 py-2 font-normal text-muted-foreground"
                >
                  {number}
                </th>
                {preview.headers.map((_, index) => (
                  <td key={index} className="max-w-72 px-3 py-2 wrap-anywhere">
                    {cells[index] || "—"}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

export function MappingPanel({
  headers,
  mapping,
  disabled,
  onChange,
  children,
}: {
  headers: string[];
  mapping: Mapping;
  disabled: boolean;
  onChange: (field: ContactField, index?: number) => void;
  children: ReactNode;
}) {
  return (
    <Panel>
      <h2 className="text-lg font-semibold">Map contact fields</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Confirm the suggested columns or choose your own.
      </p>
      <div className="my-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {(Object.entries(contactFields) as [ContactField, string][]).map(
          ([field, label]) => {
            const required = field === "name" || field === "email";
            return (
              <div
                key={field}
                className="grid min-w-0 gap-1.5 text-sm font-medium"
              >
                <label htmlFor={`import-column-${field}`}>
                  {label}
                  {required && (
                    <span
                      aria-hidden="true"
                      className="ml-2 text-xs font-normal text-muted-foreground"
                    >
                      Required
                    </span>
                  )}
                </label>
                <select
                  id={`import-column-${field}`}
                  className="h-10 w-full min-w-0 rounded-lg border border-border bg-white px-2 text-sm focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-50"
                  value={mapping[field] ?? ""}
                  required={required}
                  disabled={disabled}
                  onChange={(event) =>
                    onChange(
                      field,
                      event.target.value === ""
                        ? undefined
                        : Number(event.target.value),
                    )
                  }
                >
                  <option value="">
                    {required ? "Select a column" : "Skip this field"}
                  </option>
                  {headers.map((header, index) => (
                    <option
                      key={index}
                      value={index}
                      disabled={Object.entries(mapping).some(
                        ([key, value]) => key !== field && value === index,
                      )}
                    >
                      {columnLabel(header, index)}
                    </option>
                  ))}
                </select>
              </div>
            );
          },
        )}
      </div>
      <p className="mb-5 text-sm text-muted-foreground">
        Website columns are available for mapping and preview only.
      </p>
      {children}
    </Panel>
  );
}

export function Counts({ items }: { items: [string, number][] }) {
  return (
    <dl className="my-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
      {items.map(([label, count]) => (
        <div
          key={label}
          className="rounded-xl border border-border bg-neutral-50 px-4 py-3"
        >
          <dt className="text-xs font-medium text-muted-foreground sm:text-sm">
            {label}
          </dt>
          <dd className="mt-1 text-2xl font-semibold tracking-tight tabular-nums">
            {count.toLocaleString()}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function IssueList({ issues }: { issues: RowIssue[] }) {
  const [page, setPage] = useState(0);
  const pageSize = 15;
  if (!issues.length)
    return (
      <p className="mb-5 text-sm text-primary">All rows passed validation.</p>
    );
  const start = page * pageSize;
  return (
    <div className="mb-5 overflow-hidden rounded-lg border border-border">
      <table className="w-full border-collapse text-left text-sm">
        <thead className="bg-neutral-100 text-xs text-neutral-700">
          <tr>
            <th scope="col" className="p-3">
              Row
            </th>
            <th scope="col" className="p-3">
              Status
            </th>
            <th scope="col" className="p-3">
              Details
            </th>
          </tr>
        </thead>
        <tbody>
          {issues
            .slice(start, start + pageSize)
            .map(({ row, kind, messages }) => (
              <tr key={row} className="border-t border-border align-top">
                <th scope="row" className="p-3 font-medium">
                  {row}
                </th>
                <td
                  className={cn(
                    "p-3 font-medium",
                    kind === "invalid" ? "text-red-800" : "text-amber-800",
                  )}
                >
                  {kind === "invalid" ? "Invalid" : "Duplicate"}
                </td>
                <td className="p-3 text-muted-foreground">
                  {messages.join(" ")}
                </td>
              </tr>
            ))}
        </tbody>
      </table>
      {issues.length > pageSize && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border p-3">
          <p className="text-sm text-muted-foreground" aria-live="polite">
            Issues {start + 1}–{Math.min(start + pageSize, issues.length)} of{" "}
            {issues.length}
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              className={secondaryButton}
              disabled={page === 0}
              onClick={() => setPage(page - 1)}
            >
              Previous
            </button>
            <button
              type="button"
              className={secondaryButton}
              disabled={start + pageSize >= issues.length}
              onClick={() => setPage(page + 1)}
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
