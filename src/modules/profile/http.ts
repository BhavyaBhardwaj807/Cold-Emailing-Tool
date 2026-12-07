export function profileResponse(data: unknown, status = 200) {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

export function profileError(message: string, status: number) {
  return profileResponse({ error: message }, status);
}

export class ProfileError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export function handleProfileError(error: unknown) {
  if (error instanceof ProfileError) {
    return profileError(error.message, error.status);
  }
  return profileError(
    "Could not complete the profile request. Try again.",
    502,
  );
}

export function checkRequest(request: Request, contentType: string) {
  if (request.headers.get("sec-fetch-site") === "cross-site") {
    throw new ProfileError("Open the profile page and try again.", 403);
  }
  if (
    request.headers.get("content-type")?.split(";")[0].trim() !== contentType
  ) {
    throw new ProfileError("The request format is unsupported.", 415);
  }
}

export async function readBody(request: Request, limit: number) {
  if (Number(request.headers.get("content-length")) > limit) {
    throw new ProfileError("The upload exceeds the allowed size.", 413);
  }
  if (!request.body) throw new ProfileError("The request is empty.", 400);

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > limit) {
        await reader.cancel();
        throw new ProfileError("The upload exceeds the allowed size.", 413);
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

export async function readJson(request: Request, limit: number) {
  const bytes = await readBody(request, limit);
  try {
    return JSON.parse(new TextDecoder().decode(bytes)) as unknown;
  } catch {
    throw new ProfileError("The submitted data is invalid.", 400);
  }
}
