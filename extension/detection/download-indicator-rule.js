// Detection rule: download-indicator-link. The "download-indicator link"
// entry in docs/models.md's MVP finding types.
//
// Fires on one pattern: a link whose file name puts a document-, image-,
// media- or archive-style extension in front of one for a program, script,
// shortcut or disk image ("invoice.pdf.exe"). MITRE ATT&CK T1036.007
// ("Double File Extension"), as quoted in Lesson 10.13.2 §4 ("File Type"),
// describes why: some views show only the first extension, so the file
// reads as "invoice.pdf".
//
// What no longer fires on its own (decided 2026-10-05, docs/phases.md): a
// plain executable or archive name, and a `download` attribute. Lesson
// 10.13.2 §11 ("Common Mistakes") calls flagging every risky file type a
// mistake -- "A rule that fired on any program, script or disk image would
// fire on every software download" -- and each is one signal (Lesson 10.5.1
// §4, "Why One Signal Is Rarely Enough").
//
// Medium, not high. Lesson 10.13.2 §5 rates its own version medium because
// the evidence is a name, and "nothing here observes what the file does".
// That rule reads the name the browser saved the file under; this one reads
// only the link, which the server can override with Content-Disposition, so
// it has less evidence, not more.
//
// File name source, per MDN's <a> reference
// (developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/a), checked
// 2026-09-29:
//
//   - "download only works for same-origin URLs, or the blob: and data:
//     schemes." Where it takes effect, its value is the suggested file
//     name; elsewhere the browser ignores it and the URL path is used.
//   - "If the Content-Disposition header specifies a filename, it takes
//     priority over a filename specified in the download attribute." The
//     scanner can't see that header, so reasons say "suggested file name",
//     never "will be saved as".
//
// Known gaps, stated rather than glossed: a file name that only the server
// supplies (Content-Disposition on "/get?id=42"), or one in the query
// string ("/download?file=a.pdf.exe"), is invisible here. Both need
// information the page's DOM does not contain.

import { createFinding } from "./create-finding.js";
import { getSeverityWeight } from "../risk/risk-engine.js";

const FINDING_TYPE = "download-indicator-link";

// Extension -> category, from Lesson 10.13.2 §4's table. The lesson cites
// its sources for the four categories that run code or install software
// (Microsoft's Outlook blocked-attachments list, a textslashplain.com post on
// Chromium's download blocking, and Chromium's download_file_types.asciipb);
// those sources were not re-read for this file. The other categories are the
// lesson's own labels and make no claim about safety.
//
// Two of the lesson's entries are left out on purpose: "com" and "app".
// Both are also top-level domains, so a path ending in a domain name
// ("/out/mp3.com") would read as an audio file disguised as a program.
const EXTENSION_CATEGORY = new Map(
  Object.entries({
    program: ["exe", "msi", "msp", "scr", "pif", "jar", "apk", "deb", "rpm", "pkg", "crx"],
    script: ["bat", "cmd", "js", "jse", "vbs", "vbe", "wsf", "ps1", "hta", "reg", "sh", "py"],
    shortcut: ["lnk"],
    "disk-image": ["iso", "img", "dmg"],
    archive: ["zip", "rar", "7z"],
    document: ["pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "txt", "rtf", "csv"],
    image: ["jpg", "jpeg", "png", "gif", "webp", "bmp"],
    media: ["mp3", "mp4", "m4a", "wav", "ogg", "webm", "mov", "avi", "mkv"]
  }).flatMap(([category, extensions]) => extensions.map((extension) => [extension, category]))
);

// Files that run code or install software when opened.
const RISKY_CATEGORIES = new Set(["program", "script", "shortcut", "disk-image"]);

// Files whose name tells a person what to expect: data, not a program.
const PROMISE_CATEGORIES = new Set(["archive", "document", "image", "media"]);

// How each category reads inside a reason. Lesson 10.13.2 §5's phrases.
const CATEGORY_PHRASES = {
  program: "a program or installer",
  script: "a script",
  shortcut: "a shortcut",
  "disk-image": "a disk image",
  archive: "an archive",
  document: "a document",
  image: "an image",
  media: "an audio or video file"
};

// A Map, not a plain object: "x.constructor" must find nothing rather than
// Object.prototype.constructor (Lesson 10.13.2 §4).
// What kind of file an extension names, in words ("an archive"), or null
// for one the table doesn't list. Inspect Mode's panel uses it so a page
// address ending in ".php" or ".html" isn't shown as a download (decision
// 0008 §5).
export function describeFileKind(extension) {
  const category = typeof extension === "string" ? categoryOf(extension.toLowerCase()) : null;
  return category ? CATEGORY_PHRASES[category] : null;
}

function categoryOf(extension) {
  return EXTENSION_CATEGORY.get(extension) ?? null;
}

// Where the browser honours `download` at all, per MDN (see header).
function downloadAttributeTakesEffect(link) {
  if (!link.hasDownloadAttribute) {
    return false;
  }

  const protocol = link.url?.protocol;

  return (
    link.destination?.sameOrigin === true ||
    protocol === "blob:" ||
    protocol === "data:"
  );
}

// The last segment of an http(s) path, percent-decoded. A path is only a
// file-name source for http(s): a data: URL's "pathname" is its media type,
// and a blob: URL's is an opaque id.
function fileNameFromPath(url) {
  if (url?.protocol !== "http:" && url?.protocol !== "https:") {
    return null;
  }

  const lastSegment = (url.pathname ?? "").split("/").pop();

  if (!lastSegment) {
    return null;
  }

  try {
    return decodeURIComponent(lastSegment);
  } catch {
    // Malformed percent-encoding ("%E0%A4%A") is not worth a crash; the raw
    // segment still has a usable extension more often than not.
    return lastSegment;
  }
}

function extensionsOf(fileName) {
  // "invoice.pdf.exe" -> ["pdf", "exe"]; "setup" -> []. Leading dots are
  // stripped first: ".bashrc" is a hidden-file name, not a file with the
  // extension "bashrc".
  return fileName.toLowerCase().replace(/^\.+/, "").split(".").slice(1);
}

export function detectDownloadIndicator(link) {
  if (!link?.url) {
    return null;
  }

  // The suggested name is used only where the attribute takes effect -- on
  // a cross-origin link the browser ignores it, so the path is what counts.
  const fromAttribute = downloadAttributeTakesEffect(link) && link.downloadFilename;
  const fileName = fromAttribute ? link.downloadFilename : fileNameFromPath(link.url);

  if (!fileName) {
    return null;
  }

  const extensions = extensionsOf(fileName);
  const outer = extensions.at(-1);
  const inner = extensions.at(-2);
  const outerCategory = outer ? categoryOf(outer) : null;
  const innerCategory = inner ? categoryOf(inner) : null;

  if (!RISKY_CATEGORIES.has(outerCategory) || !PROMISE_CATEGORIES.has(innerCategory)) {
    return null;
  }

  const describedAs = fromAttribute ? `The suggested file name "${fileName}"` : `The file name "${fileName}"`;
  const severity = "medium";

  return createFinding(FINDING_TYPE, severity, getSeverityWeight(severity), [
    `${describedAs} ends in ".${outer}", which is ${CATEGORY_PHRASES[outerCategory]}, though the ".${inner}" before it makes it look like ${CATEGORY_PHRASES[innerCategory]}.`
  ]);
}
