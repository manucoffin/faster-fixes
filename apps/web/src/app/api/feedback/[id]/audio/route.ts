/**
 * The dashboard's own route for the joined audio of a narrated Recording,
 * beside the Recording file route and for the same reasons: a session and a
 * Member of the Feedback's Organization, never a signed storage link, so the
 * voice is no URL that works without a session (ADR-0028). It answers byte
 * ranges, which Safari requires to play and seek audio; the file is small, so
 * the range is served from the whole file in memory.
 */

import { auth } from "@/server/auth";
import { domainErrorResponse } from "@/server/errors/http-response";
import { parseByteRange } from "@/server/storage/byte-range";
import { getJoinedAudioFile } from "./_services/get-joined-audio-file";

type RouteParams = { params: Promise<{ id: string }> };

// GET /api/feedback/:id/audio — the joined audio file, for a Member
export async function GET(req: Request, { params }: RouteParams) {
  const session = await auth.api.getSession({ headers: req.headers });
  if (!session) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  let file;
  try {
    file = await getJoinedAudioFile({
      feedbackId: id,
      userId: session.user.id,
    });
  } catch (error) {
    const response = domainErrorResponse(error);
    if (response) return response;
    throw error;
  }

  const size = file.bytes.byteLength;
  const headers = {
    "Content-Type": file.contentType,
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  };
  const range = parseByteRange(req.headers.get("range"), size);
  if (range === "unsatisfiable") {
    return new Response(null, {
      status: 416,
      headers: { ...headers, "Content-Range": `bytes */${size}` },
    });
  }
  const { start, end } = range ?? { start: 0, end: size - 1 };
  return new Response(new Uint8Array(file.bytes.subarray(start, end + 1)), {
    status: range ? 206 : 200,
    headers: {
      ...headers,
      "Content-Length": String(end - start + 1),
      ...(range && { "Content-Range": `bytes ${start}-${end}/${size}` }),
    },
  });
}
