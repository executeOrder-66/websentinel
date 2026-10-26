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
import {
  RISKY_CATEGORIES,
  PROMISE_CATEGORIES,
  CATEGORY_PHRASES,
  categoryOf,
  describeFileKind,
  fileNameFromPath,
  extensionsOf
} from "./file-types.js";

const FINDING_TYPE = "download-indicator-link";

// The file-type table, its categories and phrases live in file-types.js,
// shared with the check of finished downloads (decision 0012).
// describeFileKind() is re-exported for the callers that import it here.
export { describeFileKind };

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
