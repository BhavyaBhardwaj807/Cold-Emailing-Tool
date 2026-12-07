import { z } from "zod";
import {
  MAX_FILE_BYTES,
  PREVIEW_ROWS,
  type ImportResult,
  type Preview,
} from "@/modules/imports/contract";
import { parseSpreadsheet, SpreadsheetError } from "@/modules/imports/parsing";
import { findExistingEmails, saveImport } from "@/modules/imports/repository";
import { prepareContacts, summarizeReview } from "@/modules/imports/review";
import { parseMapping, suggestMapping } from "@/modules/imports/validation";

export const runtime = "nodejs";

const maxBodyBytes = MAX_FILE_BYTES + 32 * 1024;
const actionSchema = z.enum(["preview", "validate", "import"]);

function failure(error: string, status = 400) {
  return Response.json({ error }, { status });
}

async function readUpload(request: Request) {
  let received = 0;
  let tooLarge = Number(request.headers.get("content-length")) > maxBodyBytes;
  if (tooLarge) return null;
  const body = request.body?.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        received += chunk.byteLength;
        if (received > maxBodyBytes) {
          tooLarge = true;
          controller.error(new Error("Upload limit exceeded"));
        } else {
          controller.enqueue(chunk);
        }
      },
    }),
  );
  try {
    return await new Response(body, { headers: request.headers }).formData();
  } catch {
    if (tooLarge) return null;
    throw new SpreadsheetError(
      "Upload a spreadsheet using the file picker or drop area.",
    );
  }
}

import { requireProfileUser } from "@/lib/supabase/profile-session";
export async function POST(request: Request) {
  const userId = await requireProfileUser().catch(() => null);
  if (!userId) return failure("Sign in to import contacts.", 401);
  if (request.headers.get("sec-fetch-site") === "cross-site") {
    return failure("Open the import page to upload a file.", 403);
  }
  try {
    const form = await readUpload(request);
    if (!form) return failure("Choose a file that is 4 MB or smaller.", 413);
    const action = actionSchema.safeParse(form.get("action"));
    const file = form.get("file");
    if (!action.success || !(file instanceof File)) {
      return failure("Choose a spreadsheet and try again.");
    }

    const { headers, rows, sheetName } = await parseSpreadsheet(file);
    if (action.data === "preview") {
      const preview: Preview = {
        headers: headers.map((header) => header.slice(0, 200)),
        rows: rows.slice(0, PREVIEW_ROWS).map(({ number, cells }) => ({
          number,
          cells: cells.map((value) =>
            value.length > 200 ? `${value.slice(0, 200)}…` : value,
          ),
        })),
        total: rows.length,
        mapping: suggestMapping(headers),
        sheetName,
      };
      return Response.json(preview);
    }

    let submittedMapping: unknown;
    try {
      submittedMapping = JSON.parse(String(form.get("mapping")));
    } catch {
      return failure("Select a column for Name and Email and try again.");
    }
    const mapping = parseMapping(submittedMapping, headers.length);
    if (!mapping)
      return failure(
        "Select distinct columns for Name and Email and any optional fields.",
      );

    const prepared = prepareContacts(rows, mapping);
    if (action.data === "validate") {
      const existing = await findExistingEmails(userId, [
        ...prepared.candidates.keys(),
      ]);
      return Response.json(summarizeReview(prepared, existing));
    }

    const contacts = [...prepared.candidates.values()].map(
      ({ contact }) => contact,
    );
    if (!contacts.length)
      return failure("There are no valid contacts to import.");
    const imported = await saveImport(userId, file.name, rows.length, contacts);
    const result: ImportResult = {
      total: rows.length,
      invalid: prepared.invalid,
      duplicates: rows.length - prepared.invalid - imported,
      imported,
    };
    return Response.json(result);
  } catch (error) {
    if (error instanceof SpreadsheetError) return failure(error.message, 422);
    return failure(
      "Could not complete the request. Check the Supabase configuration and import migration, then try again.",
      502,
    );
  }
}
