// The file check's reader (decision 0047 §4.2): what WebSentinel learns from
// one file the person chose or dropped. Observation only, no judgments; the
// rules in detection/ decide what's a finding (detection/file-findings.js).
//
// It reads parts of the file through Blob.slice(), so a large file isn't
// read whole: its first bytes, an archive's end and its list of files, and
// an Office package's Content Types stream. The only whole read is the
// fingerprint, for a file up to FILE_CHECK_LIMITS.fingerprintBytes, since
// "this API does not support streaming input" (MDN, SubtleCrypto.digest()).
// Nothing is sent, stored or run; the bytes are dropped once read.

import { HEAD_BYTES, kindOf, peSignatureOffset } from "./file-signatures.js";
import { ZIP_LIMITS, CONTENT_TYPES_NAME, listZip, namesHidden, readContentTypes } from "./zip-directory.js";

const MB = 1024 * 1024;

// Decision 0047 §4.5. The fingerprint's limit was measured in headed Brave
// before it was fixed (the decision's build notes).
export const FILE_CHECK_LIMITS = Object.freeze({ ...ZIP_LIMITS, fingerprintBytes: 256 * MB });

function rangeReader(file) {
  return async (start, end) => new Uint8Array(await file.slice(start, end).arrayBuffer());
}

function hex(buffer) {
  return [...new Uint8Array(buffer)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

// { sha256 } or { skipped: "too-large" | "unreadable" }.
async function fingerprintOf(file, limit) {
  if (file.size > limit) return { skipped: "too-large" };
  try {
    return { sha256: hex(await crypto.subtle.digest("SHA-256", await file.arrayBuffer())) };
  } catch {
    return { skipped: "unreadable" };
  }
}

async function archiveOf(file, head, readRange, limits) {
  if (namesHidden(head)) {
    return { readable: true, namesHidden: true, entries: [], entriesNotRead: 0, officePackage: null };
  }
  let list;
  try {
    list = await listZip(readRange, file.size, limits);
  } catch {
    return { readable: false };
  }
  if (!list.readable) return { readable: false };

  const contentTypes = list.entries.find((entry) => entry.name === CONTENT_TYPES_NAME);
  const officePackage = contentTypes ? { macroProject: await readContentTypes(readRange, file.size, contentTypes, limits) } : null;
  return {
    readable: true,
    namesHidden: false,
    entries: list.entries.map(({ name, encrypted, folder }) => ({ name, encrypted, folder })),
    entriesNotRead: list.entriesNotRead,
    officePackage
  };
}

// The observation for one File (or Blob with a name):
//   { readable: false, name, size }, when not even its start could be read;
//   { readable: true, name, size, kind, archive, fingerprint } otherwise,
// where kind is a detection/file-kinds.js id or null, archive is null for a
// file that doesn't start like a ZIP, and fingerprint is { sha256 } or
// { skipped }. See docs/models.md, "File check".
export async function readFileObservation(file, limits = FILE_CHECK_LIMITS) {
  const name = typeof file?.name === "string" ? file.name : "";
  const size = Number.isSafeInteger(file?.size) ? file.size : 0;
  const readRange = rangeReader(file);

  let head;
  let peSignature = null;
  try {
    head = await readRange(0, HEAD_BYTES);
    const offset = peSignatureOffset(head);
    if (offset !== null && offset + 4 <= size) {
      peSignature = offset + 4 <= head.length ? head.subarray(offset, offset + 4) : await readRange(offset, offset + 4);
    }
  } catch {
    return { readable: false, name, size };
  }

  const kind = kindOf(head, peSignature);
  const archive = kind === "zip" ? await archiveOf(file, head, readRange, limits) : null;
  const fingerprint = await fingerprintOf(file, limits.fingerprintBytes);
  return { readable: true, name, size, kind, archive, fingerprint };
}
