import "server-only";
import { dirname, join } from "node:path";
import { ProfileError } from "./http";
import { MAX_RESUME_CHARS } from "./schema";

// Resolve assets from the installed package at runtime so bundlers preserve the path.
const requireFromApp = process
  .getBuiltinModule("node:module")!
  .createRequire(join(process.cwd(), "package.json"));

export async function extractPdfText(bytes: Uint8Array) {
  const header = new TextDecoder().decode(bytes.subarray(0, 1024));
  if (!/%PDF-\d\.\d/.test(header)) {
    throw new ProfileError("Choose a valid PDF resume.", 422);
  }

  const { getDocument, PasswordException } =
    await import("pdfjs-dist/legacy/build/pdf.mjs");
  const assets = dirname(requireFromApp.resolve("pdfjs-dist/package.json"));
  const task = getDocument({
    data: bytes,
    cMapUrl: `${assets}/cmaps/`,
    standardFontDataUrl: `${assets}/standard_fonts/`,
    useSystemFonts: false,
    useWasm: false,
  });

  try {
    const document = await task.promise;
    if (document.numPages > 20) {
      throw new ProfileError("Choose a resume with 20 pages or fewer.", 422);
    }

    const pages: string[] = [];
    let length = 0;
    for (let index = 1; index <= document.numPages; index++) {
      const page = await document.getPage(index);
      const { items } = await page.getTextContent();
      const text = items
        .map((item) =>
          "str" in item ? item.str + (item.hasEOL ? "\n" : "") : "",
        )
        .join("")
        .replace(/\u0000/g, "")
        .trim();
      page.cleanup();
      length += text.length + (pages.length ? 2 : 0);
      if (length > MAX_RESUME_CHARS) {
        throw new ProfileError(
          "This resume has too much text. Upload a shorter PDF.",
          422,
        );
      }
      pages.push(text);
    }

    const text = pages.join("\n\n").trim();
    if (!/[\p{L}\p{N}]/u.test(text)) {
      throw new ProfileError(
        "This PDF has no extractable text. Export a text-based PDF or run OCR on the scan and try again.",
        422,
      );
    }
    return text;
  } catch (error) {
    if (error instanceof ProfileError) throw error;
    if (error instanceof PasswordException) {
      throw new ProfileError(
        "This PDF is password-protected. Upload an unlocked copy.",
        422,
      );
    }
    throw new ProfileError(
      "Could not read this PDF. Export it again and retry.",
      422,
    );
  } finally {
    await task.destroy();
  }
}
