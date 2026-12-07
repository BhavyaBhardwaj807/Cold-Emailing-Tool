"use client";
import Link from "next/link";

import { useState } from "react";
import { cn } from "@/lib/utils";
import {
  fileProblem,
  type ContactField,
  type ImportResult,
  type Mapping,
  type Preview,
  type Review,
} from "@/modules/imports/contract";
import {
  Counts,
  IssueList,
  MappingPanel,
  Panel,
  PreviewPanel,
  UploadPanel,
  primaryButton,
  secondaryButton,
} from "./import-panels";

const steps = ["Upload", "Preview & map", "Validate", "Results"];
const progress = {
  preview: "Uploading and reading spreadsheet…",
  validate: "Validating rows and checking existing contacts…",
  import: "Saving contacts…",
};

async function submit<T>(
  action: keyof typeof progress,
  file: File,
  mapping?: Mapping,
): Promise<T> {
  const body = new FormData();
  body.set("file", file);
  body.set("action", action);
  if (mapping) body.set("mapping", JSON.stringify(mapping));
  const response = await fetch("/api/imports", { method: "POST", body });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) {
    throw new Error(
      data?.error ?? "The request could not be completed. Try again.",
    );
  }
  return data;
}

export function ImportWizard() {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [mapping, setMapping] = useState<Mapping>({});
  const [review, setReview] = useState<Review | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [busy, setBusy] = useState<keyof typeof progress | null>(null);
  const [error, setError] = useState("");
  const stage = result ? 3 : review ? 2 : preview ? 1 : 0;

  async function run(
    action: keyof typeof progress,
    operation: () => Promise<void>,
  ) {
    if (busy) return;
    setBusy(action);
    setError("");
    try {
      await operation();
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "The request could not be completed. Try again.",
      );
    } finally {
      setBusy(null);
    }
  }

  function chooseFile(files: FileList) {
    if (files.length !== 1) {
      setError("Choose one spreadsheet at a time.");
      return;
    }
    const selected = files[0];
    const problem = fileProblem(selected);
    if (problem) {
      setError(problem);
      return;
    }
    void run("preview", async () => {
      const data = await submit<Preview>("preview", selected);
      setMapping(data.mapping);
      setFile(selected);
      setPreview(data);
    });
  }

  function changeMapping(field: ContactField, index?: number) {
    setMapping((current) => ({ ...current, [field]: index }));
    setError("");
  }

  function reset() {
    setFile(null);
    setPreview(null);
    setMapping({});
    setReview(null);
    setResult(null);
    setError("");
  }

  return (
    <div className="grid gap-4">
      <ol
        aria-label="Import progress"
        className="grid grid-cols-2 gap-2 sm:grid-cols-4"
      >
        {steps.map((label, index) => (
          <li
            key={label}
            aria-current={index === stage ? "step" : undefined}
            className={cn(
              "flex min-h-10 items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium sm:text-sm",
              index === stage
                ? "border-teal-800/25 bg-teal-50 text-primary"
                : "border-border bg-white text-muted-foreground",
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                "grid size-5 shrink-0 place-items-center rounded-full text-[11px]",
                index <= stage ? "bg-primary text-white" : "bg-neutral-100",
              )}
            >
              {index < stage ? "✓" : index + 1}
            </span>
            {label}
          </li>
        ))}
      </ol>

      <div
        role="status"
        className={
          busy
            ? "flex items-center gap-2 rounded-lg bg-teal-50 px-4 py-3 text-sm text-primary"
            : "sr-only"
        }
      >
        {busy && (
          <>
            <span
              className="size-4 animate-spin rounded-full border-2 border-current border-r-transparent motion-reduce:animate-none"
              aria-hidden="true"
            />
            {progress[busy]}
          </>
        )}
      </div>
      {error && (
        <p
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900"
        >
          {error}
        </p>
      )}

      {!preview && <UploadPanel busy={Boolean(busy)} onFile={chooseFile} />}

      {file && preview && stage === 1 && (
        <>
          <PreviewPanel preview={preview} fileName={file.name} />
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void run("validate", async () =>
                setReview(await submit<Review>("validate", file, mapping)),
              );
            }}
          >
            <MappingPanel
              headers={preview.headers}
              mapping={mapping}
              disabled={Boolean(busy)}
              onChange={changeMapping}
            >
              <div className="flex flex-wrap gap-2">
                <button
                  type="submit"
                  className={primaryButton}
                  disabled={
                    Boolean(busy) ||
                    mapping.name === undefined ||
                    mapping.email === undefined
                  }
                >
                  Validate contacts
                </button>
                <button
                  type="button"
                  className={secondaryButton}
                  disabled={Boolean(busy)}
                  onClick={reset}
                >
                  Choose another file
                </button>
              </div>
            </MappingPanel>
          </form>
        </>
      )}

      {file && review && stage === 2 && (
        <Panel>
          <h2 className="text-lg font-semibold">Review validation</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {review.ready
              ? "New, valid contacts are ready to import. Duplicate and invalid rows will be skipped."
              : "There are no new, valid contacts to import. Review the issues below or choose another file."}
          </p>
          <Counts
            items={[
              ["Total rows", review.total],
              ["New & ready", review.ready],
              ["Duplicates", review.duplicates],
              ["Invalid", review.invalid],
            ]}
          />
          <IssueList issues={review.issues} />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={primaryButton}
              disabled={Boolean(busy) || !review.ready}
              onClick={() =>
                void run("import", async () =>
                  setResult(
                    await submit<ImportResult>("import", file, mapping),
                  ),
                )
              }
            >
              Import {review.ready.toLocaleString()}{" "}
              {review.ready === 1 ? "contact" : "contacts"}
            </button>
            <button
              type="button"
              className={secondaryButton}
              disabled={Boolean(busy)}
              onClick={() => {
                setReview(null);
                setError("");
              }}
            >
              Edit mapping
            </button>
            <button
              type="button"
              className={secondaryButton}
              disabled={Boolean(busy)}
              onClick={reset}
            >
              Choose another file
            </button>
          </div>
        </Panel>
      )}

      {result && (
        <Panel>
          <div role="status">
            <h2 className="text-lg font-semibold text-primary">
              Import complete
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {result.imported
                ? "Your new contacts were saved."
                : "The contacts eligible for import were already saved."}
            </p>
          </div>
          <Counts
            items={[
              ["Total rows", result.total],
              ["Successfully imported", result.imported],
              ["Duplicates skipped", result.duplicates],
              ["Invalid rows skipped", result.invalid],
            ]}
          />
          <Link className="btn mr-3" href="/dashboard?view=Personal">
            View My Personal Database →
          </Link>
          <button type="button" className={secondaryButton} onClick={reset}>
            Import another file
          </button>
        </Panel>
      )}
    </div>
  );
}
