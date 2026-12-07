import { useRef, useState, type DragEvent } from "react";
import { MAX_PDF_BYTES, type ProfileDraft } from "@/modules/profile/schema";
import { secondaryButton } from "./profile-editor";

export type Processing =
  { stage: "upload"; percent: number | null } | { stage: "extract" };

export function parseResume(
  file: File,
  onProgress: (progress: Processing) => void,
) {
  return new Promise<{
    status: number;
    data: ProfileDraft & { error?: string };
  }>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/profile/parse");
    xhr.setRequestHeader("Content-Type", "application/pdf");
    xhr.responseType = "json";
    xhr.timeout = 120_000;
    xhr.upload.onprogress = (event) => {
      onProgress({
        stage: "upload",
        percent: event.lengthComputable
          ? Math.round((event.loaded / event.total) * 100)
          : null,
      });
    };
    xhr.upload.onload = () => onProgress({ stage: "extract" });
    xhr.onload = () => {
      if (xhr.response) resolve({ status: xhr.status, data: xhr.response });
      else reject(new Error("Could not process this resume. Try again."));
    };
    xhr.onerror = () =>
      reject(new Error("The upload was interrupted. Try again."));
    xhr.ontimeout = () => reject(new Error("Processing timed out. Try again."));
    xhr.send(file);
  });
}

export function ResumeUpload({
  onFile,
  processing,
  fileName,
  disabled,
}: {
  onFile: (file: File) => void;
  processing: Processing | null;
  fileName: string;
  disabled: boolean;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  function drop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files[0];
    if (file && !disabled) onFile(file);
  }

  return (
    <section className="rounded-2xl border border-border bg-white p-5 sm:p-6">
      <h2 className="text-lg font-semibold tracking-tight">
        Upload or replace your resume
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        We send the PDF’s extracted text to AICredits to draft your profile.
      </p>
      <div
        className={`mt-4 grid justify-items-center gap-2 rounded-xl border border-dashed px-4 py-7 text-center ${dragging ? "border-primary bg-teal-50" : "border-border bg-background"}`}
        onDragOver={(event) => {
          event.preventDefault();
          event.dataTransfer.dropEffect = disabled ? "none" : "copy";
          if (!disabled) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={drop}
      >
        <input
          ref={fileInput}
          type="file"
          accept=".pdf,application/pdf"
          aria-label="Resume PDF"
          disabled={disabled}
          hidden
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (file) onFile(file);
          }}
        />
        {processing ? (
          <>
            <span className="max-w-full truncate text-sm font-semibold">
              {fileName}
            </span>
            {processing.stage === "upload" ? (
              <>
                <p role="status" className="text-sm text-muted-foreground">
                  Uploading PDF
                  {processing.percent !== null && ` · ${processing.percent}%`}
                </p>
                <progress
                  className="w-full max-w-56 accent-primary"
                  aria-label="Upload progress"
                  max={100}
                  value={processing.percent ?? undefined}
                />
              </>
            ) : (
              <p
                role="status"
                className="flex items-center gap-2 text-sm text-primary"
              >
                <span
                  aria-hidden
                  className="h-4 w-4 rounded-full border-2 border-primary/25 border-t-primary motion-safe:animate-spin"
                />
                Extracting text and processing with AI…
              </p>
            )}
          </>
        ) : (
          <>
            <p className="text-sm font-semibold">Drag and drop your PDF here</p>
            <p className="text-sm text-muted-foreground">
              PDF up to {MAX_PDF_BYTES / 1024 / 1024} MB
            </p>
            <button
              type="button"
              className={`${secondaryButton} mt-1`}
              disabled={disabled}
              onClick={() => fileInput.current?.click()}
            >
              Choose PDF
            </button>
          </>
        )}
      </div>
    </section>
  );
}
