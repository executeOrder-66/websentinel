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

import { HEAD_BYTES, ISO_IDENTIFIER_OFFSET, ISO_IDENTIFIER_LENGTH, kindOf, peSignatureOffset } from "./file-signatures.js";
import {
  ZIP_LIMITS,
  CONTENT_TYPES_NAME,
  listZip,
  namesHidden,
  readContentTypesText,
  macroProjectIn,
  officeKindIn,
  readStoredMimetype
} from "./zip-directory.js";

const MB = 1024 * 1024;
const TAIL_BYTES = 512;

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

// A package's kind, from the archive's list or its stored type (decision
// 0048 §3.2, §3.4; decision 0049 §3.2), in this order:
//   - an Android app: the list holds AndroidManifest.xml and classes.dex
//     (Android's APK Analyzer page: "APKs are files that follow the ZIP
//     file format", the manifest "normally a binary file within the APK",
//     and classes.dex among its files). Before a Java app, since a signed
//     APK holds a Java manifest too;
//   - a Java app: the list holds META-INF/MANIFEST.MF (Oracle's JAR File
//     Specification: "The manifest file that is used to define package
//     related data");
//   - Office: the Content Types stream names a main part's type;
//   - OpenDocument or EPUB: the first entry, "mimetype", stored, holds the
//     package's media type.
// Null for none.
export const JAR_MANIFEST_NAME = "META-INF/MANIFEST.MF";
export const ANDROID_NAMES = Object.freeze(["AndroidManifest.xml", "classes.dex"]);
const STORED_TYPES = Object.freeze({
  "application/vnd.oasis.opendocument.text": "odf-text",
  "application/vnd.oasis.opendocument.spreadsheet": "odf-spreadsheet",
  "application/vnd.oasis.opendocument.presentation": "odf-presentation",
  "application/epub+zip": "epub"
});

async function packageOf(entries, officeKind, readRange, size) {
  const holds = (name) => entries.some((entry) => entry.name === name && !entry.folder);
  if (ANDROID_NAMES.every(holds)) return "android-app";
  if (holds(JAR_MANIFEST_NAME)) return "java-archive";
  if (officeKind !== null) return officeKind;
  const stored = entries.length > 0 ? await readStoredMimetype(readRange, size, entries[0]) : null;
  return stored !== null && Object.hasOwn(STORED_TYPES, stored) ? STORED_TYPES[stored] : null;
}

// An archive's description from its list: its entries, the Office macro
// project and package. `hiddenAfter` is how many bytes come before it: 0
// for a file that starts as a ZIP (decision 0049 §3.1).
async function describeList(list, readRange, size, limits, hiddenAfter) {
  const file = { size };
  const contentTypesEntry = list.entries.find((entry) => entry.name === CONTENT_TYPES_NAME);
  const contentTypes = contentTypesEntry ? await readContentTypesText(readRange, file.size, contentTypesEntry, limits) : null;
  const officePackage = contentTypesEntry ? { macroProject: macroProjectIn(contentTypes) } : null;
  return {
    readable: true,
    namesHidden: false,
    hiddenAfter,
    entries: list.entries.map(({ name, encrypted, folder }) => ({ name, encrypted, folder })),
    entriesNotRead: list.entriesNotRead,
    officePackage,
    package: await packageOf(list.entries, officeKindIn(contentTypes), readRange, file.size)
  };
}

// A file that starts as a ZIP.
async function archiveOf(file, head, readRange, limits) {
  if (namesHidden(head)) {
    return { readable: true, namesHidden: true, hiddenAfter: 0, entries: [], entriesNotRead: 0, officePackage: null, package: null };
  }
  let list;
  try {
    list = await listZip(readRange, file.size, limits);
  } catch {
    return { readable: false };
  }
  if (!list.readable) return { readable: false };
  return describeList(list, readRange, file.size, limits, 0);
}

// A ZIP after other data, in a file that doesn't start as one (decision
// 0049 §3.1), or null.
async function hiddenArchiveOf(file, readRange, limits) {
  let list;
  try {
    list = await listZip(readRange, file.size, limits);
  } catch {
    return null;
  }
  if (!list.readable || !(list.prefix > 0)) return null;
  return describeList(list, readRange, file.size, limits, list.prefix);
}

// The observation for one File (or Blob with a name):
//   { readable: false, name, size }, when not even its start could be read;
//   { readable: true, name, size, kind, archive, fingerprint } otherwise,
// where kind is a detection/file-kinds.js id or null, archive is null for a
// file that doesn't start like a ZIP, archive.package a package kind or
// null, and fingerprint is { sha256 } or { skipped }. See docs/models.md,
// "File check".
export async function readFileObservation(file, limits = FILE_CHECK_LIMITS) {
  const name = typeof file?.name === "string" ? file.name : "";
  const size = Number.isSafeInteger(file?.size) ? file.size : 0;
  const readRange = rangeReader(file);

  let head;
  let peSignature = null;
  let isoIdentifier = null;
  let tail = null;
  try {
    head = await readRange(0, HEAD_BYTES);
    const offset = peSignatureOffset(head);
    if (offset !== null && offset + 4 <= size) {
      peSignature = offset + 4 <= head.length ? head.subarray(offset, offset + 4) : await readRange(offset, offset + 4);
    }
    // ISO 9660's identifier, 5 bytes at 32,769 (decision 0048 §3.2).
    if (size >= ISO_IDENTIFIER_OFFSET + ISO_IDENTIFIER_LENGTH) {
      isoIdentifier = await readRange(ISO_IDENTIFIER_OFFSET, ISO_IDENTIFIER_OFFSET + ISO_IDENTIFIER_LENGTH);
    }
    // The last 512 bytes, where DMG's and VHD's markers are (decision 0049
    // §3.2).
    tail = await readRange(Math.max(0, size - TAIL_BYTES), size);
  } catch {
    return { readable: false, name, size };
  }

  let kind = kindOf(head, peSignature, isoIdentifier, tail);
  let archive = null;
  if (kind === "zip" || kind === "zip-empty") {
    archive = await archiveOf(file, head, readRange, limits);
  } else {
    archive = await hiddenArchiveOf(file, readRange, limits);
    // The file's own data is what comes before the archive: its kind is
    // read from those bytes when the whole start matched nothing, as a
    // short text with a ZIP after it would.
    if (archive !== null && kind === null) kind = kindOf(head.subarray(0, Math.min(archive.hiddenAfter, head.length)));
  }
  const fingerprint = await fingerprintOf(file, limits.fingerprintBytes);
  return { readable: true, name, size, kind, archive, fingerprint };
}
