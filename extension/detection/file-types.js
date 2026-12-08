// What kind of file a name or an address names, from its extension. Shared
// by the page scan's link rule (download-indicator-rule.js) and the check
// of finished downloads (download-type-mismatch-rule.js, decision 0012), so
// the two can't disagree about a file.
//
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
//
// A Map, not a plain object: "x.constructor" must find nothing rather than
// Object.prototype.constructor (Lesson 10.13.2 §4).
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
export const RISKY_CATEGORIES = new Set(["program", "script", "shortcut", "disk-image"]);

// Files whose name tells a person what to expect: data, not a program.
export const PROMISE_CATEGORIES = new Set(["archive", "document", "image", "media"]);

// How each category reads inside a reason. Lesson 10.13.2 §5's phrases.
export const CATEGORY_PHRASES = {
  program: "a program or installer",
  script: "a script",
  shortcut: "a shortcut",
  "disk-image": "a disk image",
  archive: "an archive",
  document: "a document",
  image: "an image",
  media: "an audio or video file"
};

// The category of a lowercase extension, or null for one the table doesn't
// list.
export function categoryOf(extension) {
  return EXTENSION_CATEGORY.get(extension) ?? null;
}

// What kind of file an extension names, in words ("an archive"), or null
// for one the table doesn't list. Inspect Mode's panel uses it so a page
// address ending in ".php" or ".html" isn't shown as a download (decision
// 0008 §5).
export function describeFileKind(extension) {
  const category = typeof extension === "string" ? categoryOf(extension.toLowerCase()) : null;
  return category ? CATEGORY_PHRASES[category] : null;
}

// The last segment of an http(s) path, percent-decoded. A path is only a
// file-name source for http(s): a data: URL's "pathname" is its media type,
// and a blob: URL's is an opaque id.
export function fileNameFromPath(url) {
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

// Chrome saves a second copy of "a.pdf.exe" as "a.pdf (1).exe" (Lesson
// 10.13.2 §4, measured on Linux), so " (n)" before the last extension goes.
// Shared by the download check (downloads/download-watch.js) and the file
// check (decision 0047), which reads the name of a file the person chose.
export function withoutCopyNumber(name) {
  return name.replace(/ \(\d+\)(?=\.[^.]*$)/, "");
}

// "invoice.pdf.exe" -> ["pdf", "exe"]; "setup" -> []. Leading dots are
// stripped first: ".bashrc" is a hidden-file name, not a file with the
// extension "bashrc".
export function extensionsOf(fileName) {
  return fileName.toLowerCase().replace(/^\.+/, "").split(".").slice(1);
}
