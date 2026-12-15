// A signed read that forces a download: the file name the browser saves under
// and the content type the server recorded, never one guessed from the bytes.
export type SignedDownload = { filename: string; contentType: string };

const CONTENT_TYPE_PATTERN =
  /^[a-z0-9][a-z0-9!#$&^_.+-]*\/[a-z0-9][a-z0-9!#$&^_.+-]*$/i;

// The name keeps no path, no control character and a bounded length, so a
// stored name can neither inject a header nor point outside the download folder.
function getDownloadBaseName(filename: string) {
  const baseName = [...(filename.split(/[/\\]/).at(-1) ?? "")]
    .filter((character) => {
      const code = character.charCodeAt(0);
      return code > 0x1f && code !== 0x7f;
    })
    .join("")
    .trim()
    .slice(0, 255);
  return baseName.replace(/^\.+$/, "") || "download";
}

// RFC 6266: an ASCII `filename` for old clients and an RFC 5987 `filename*`
// carrying the exact UTF-8 name.
export function formatAttachmentContentDisposition(filename: string) {
  const baseName = getDownloadBaseName(filename);
  const asciiName = baseName.replace(/[^\x20-\x7e]|["\\%]/g, "_");
  const encodedName = encodeURIComponent(baseName).replace(
    /['()*]/g,
    (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `attachment; filename="${asciiName}"; filename*=UTF-8''${encodedName}`;
}

export function assertDownloadContentType(contentType: string) {
  if (!CONTENT_TYPE_PATTERN.test(contentType)) {
    throw new Error(`Invalid download content type: ${contentType}`);
  }
  return contentType;
}
