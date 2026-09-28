// Detection rule: download-indicator-link. The "download-indicator link"
// entry in docs/models.md's MVP finding types.
//
// Fires when a link appears download-related -- CLAUDE.md's own example of
// calibrated wording -- on three kinds of evidence:
//
//   1. A `download` attribute that actually takes effect.
//   2. A file name ending in an executable/installer/script type, or an
//      archive/disk-image type.
//   3. A file name that puts a document-style extension in front of an
//      executable one ("invoice.pdf.exe").
//
// Behaviour of the `download` attribute is taken from MDN's <a> reference
// (developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/a), checked
// 2026-09-29, not from memory:
//
//   - "download only works for same-origin URLs, or the blob: and data:
//     schemes." On a cross-origin link the browser ignores it, so there it
//     is not evidence of anything and this rule does not count it.
//   - "If the Content-Disposition header specifies a filename, it takes
//     priority over a filename specified in the download attribute." The
//     server can therefore rename the file, and the scanner can't see the
//     header. Reasons say "suggested file name", never "will be saved as".
//
// Known gaps, stated rather than glossed: a download served from a path
// with no file extension ("/get?id=42") and named only by Content-Disposition
// is invisible to this rule, as is one whose file name sits in the query
// string ("/download?file=setup.exe"). Both need information the page's DOM
// does not contain.

import { createFinding } from "./create-finding.js";
import { getSeverityWeight } from "../risk/risk-engine.js";

const FINDING_TYPE = "download-indicator-link";

// Executable, installer, and script types: files the OS will run, or offer
// to run, when opened. ".com" is deliberately absent. It is a real DOS
// executable type, but path segments ending in a domain name
// ("/redirect/example.com") are far more common on the web today, and
// flagging those would be pure noise.
const EXECUTABLE_EXTENSIONS = new Set([
  "exe", "msi", "msix", "appx", "dmg", "pkg", "apk", "scr", "bat", "cmd",
  "ps1", "vbs", "vbe", "wsf", "hta", "lnk", "jar", "deb", "rpm", "appimage"
]);

const ARCHIVE_EXTENSIONS = new Set([
  "zip", "rar", "7z", "tar", "gz", "tgz", "bz2", "xz", "iso"
]);

// The inner half of a masquerading double extension: types a user expects to
// open and read, not run. Only these count, so "backup.tar.gz" and
// "app.min.js" are not treated as disguises.
const DOCUMENT_EXTENSIONS = new Set([
  "pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "txt", "rtf", "csv",
  "jpg", "jpeg", "png", "gif", "mp3", "mp4", "mov"
]);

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
// file-name source for http(s): a data: URL's "pathname" is its payload,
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

function isMoreSevere(candidate, current) {
  return getSeverityWeight(candidate) > getSeverityWeight(current);
}

export function detectDownloadIndicator(link) {
  if (!link?.url) {
    return null;
  }

  const reasons = [];
  let severity = null;

  const raise = (level) => {
    if (severity === null || isMoreSevere(level, severity)) {
      severity = level;
    }
  };

  const attributeActive = downloadAttributeTakesEffect(link);

  if (attributeActive) {
    reasons.push(
      link.downloadFilename
        ? `The link has a download attribute suggesting the file name "${link.downloadFilename}".`
        : "The link has a download attribute, so the browser treats its destination as a file to save."
    );
    raise("low");
  }

  // The suggested name is used only where the attribute takes effect -- on
  // a cross-origin link the browser ignores it, so the path is what counts.
  const fromAttribute = attributeActive && link.downloadFilename;
  const fileName = fromAttribute ? link.downloadFilename : fileNameFromPath(link.url);
  const describedAs = fromAttribute
    ? `The suggested file name "${fileName}"`
    : `The destination file name "${fileName}"`;

  const extensions = fileName ? extensionsOf(fileName) : [];
  const finalExtension = extensions.at(-1);
  const innerExtension = extensions.at(-2);

  if (EXECUTABLE_EXTENSIONS.has(finalExtension)) {
    reasons.push(`${describedAs} ends in ".${finalExtension}", an executable, installer, or script file type.`);
    raise("medium");

    // Medium, not high, for a plain executable: running a downloaded
    // installer is how most legitimate software is distributed too. The
    // disguised form below has no comparably common innocent use, which is
    // what earns it high.
    if (DOCUMENT_EXTENSIONS.has(innerExtension)) {
      reasons.push(
        `${describedAs} puts a document-style extension (".${innerExtension}") before an executable one (".${finalExtension}").`
      );
      raise("high");
    }
  } else if (ARCHIVE_EXTENSIONS.has(finalExtension)) {
    reasons.push(`${describedAs} ends in ".${finalExtension}", an archive or disk-image file type.`);
    raise("low");
  }

  if (severity === null) {
    return null;
  }

  return createFinding(FINDING_TYPE, severity, getSeverityWeight(severity), reasons);
}
