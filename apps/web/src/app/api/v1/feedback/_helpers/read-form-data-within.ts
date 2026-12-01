type ReadFormDataResult =
  | { ok: true; formData: FormData }
  | { ok: false; reason: "too-large" | "malformed" };

/**
 * Reads a multipart body, giving up as soon as it passes `maxBytes`, so an
 * oversized upload is refused without being buffered whole.
 */
export async function readFormDataWithin(
  request: Request,
  maxBytes: number,
): Promise<ReadFormDataResult> {
  const declaredLength = Number(request.headers.get("content-length"));
  if (declaredLength > maxBytes) return { ok: false, reason: "too-large" };
  if (!request.body) return { ok: false, reason: "malformed" };

  const reader = request.body.getReader();
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    received += value.byteLength;
    // The declared length can be absent or false: the bytes read are what count.
    if (received > maxBytes) {
      await reader.cancel();
      return { ok: false, reason: "too-large" };
    }
    chunks.push(value);
  }

  try {
    const formData = await new Response(new Blob(chunks), {
      headers: { "content-type": request.headers.get("content-type") ?? "" },
    }).formData();
    return { ok: true, formData };
  } catch {
    return { ok: false, reason: "malformed" };
  }
}
