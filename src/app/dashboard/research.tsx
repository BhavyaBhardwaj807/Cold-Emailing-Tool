"use client";
import { useActionState } from "react";
import { saveResearch } from "./actions";
export function Research({
  company,
  row,
}: {
  company?: Record<string, string>;
  row?: Record<string, string>;
}) {
  const [notice, submit, busy] = useActionState(saveResearch, "");
  const fields: Record<string, string | undefined> = {
    company: company?.name,
    website: company?.website,
    description: company?.description,
    industry: company?.industry,
    stage: company?.stage,
    source: company?.source_url,
    name: row?.name,
    role: row?.role,
    evidence: row?.source_url,
    background: row?.background,
    linkedin: row?.linkedin_url,
    email: "",
    citation: "",
  };
  return (
    <details className="rounded-xl border bg-white p-5">
      <summary className="cursor-pointer font-semibold">
        {row
          ? "Edit company and founder"
          : company
            ? "Add another founder"
            : "Add startup and founder"}
      </summary>
      <form action={submit} className="mt-4 grid gap-3 text-sm">
        <p>
          Use HTTPS sources for the company and founder evidence. Only enter a
          published professional email with its citation. It will be marked
          unverified.
        </p>
        <input type="hidden" name="startup" value={company?.id || ""} />
        <input type="hidden" name="founder" value={row?.id || ""} />
        {Object.entries(fields).map(([k, v]) => (
          <label key={k} className="capitalize">
            {k}
            <input
              className="block w-full rounded-lg border p-2"
              name={k}
              defaultValue={v || ""}
              required={
                !["linkedin", "background", "email", "citation"].includes(k)
              }
            />
          </label>
        ))}
        <button
          disabled={busy}
          className="rounded-lg bg-teal-900 p-3 text-white"
        >
          {busy ? "Saving…" : "Save research"}
        </button>
        <p role="status">{notice}</p>
      </form>
    </details>
  );
}
