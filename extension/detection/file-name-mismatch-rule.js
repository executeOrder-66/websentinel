// Detection rule: file-name-mismatch (decision 0047 §4.4, finding 1). A file
// the person chose in the file check isn't the kind of file its name
// suggests:
//
//   - its name ends like a document, image, audio/video file or archive,
//     and its first bytes are a program's or a shortcut's
//     ("invoice.pdf" that starts like a Windows program), or
//   - its name has decision 0012's double extension ("invoice.pdf.exe");
//   - or (decision 0048 §3.2) its name ends like data, and it's a ZIP
//     holding a Java app's manifest, META-INF/MANIFEST.MF: a Java app; or
//     (decision 0049 §3.2) an Android app's manifest and code.
// A kind known by the file's end, such as a DMG's trailer, reads "ends the
// way" (decision 0049 §3.2).
//
// Only extensions from the file-type table and the kinds' fixed words reach
// a reason, never the name itself. Medium, as decision 0012's download
// finding (decision 0047 §6b A): the bytes show what the file is, but
// nothing observes what it does, and the last reason says so (CLAUDE.md hard
// boundary #4). It also names the part of the file the evidence came from
// (decision 0049 §3.2a, flag F38): the first bytes, the last bytes for a
// kind known by its end, or the archive's list of files for an app. A
// double extension's evidence is the name, and its last reason is decision
// 0047's, the first bytes.

import { createFinding } from "./create-finding.js";
import { getSeverityWeight } from "../risk/risk-engine.js";
import { RISKY_CATEGORIES, PROMISE_CATEGORIES, CATEGORY_PHRASES, categoryOf, extensionsOf, withoutCopyNumber } from "./file-types.js";
import { fileKind } from "./file-kinds.js";

const FINDING_TYPE = "file-name-mismatch";
const READ_START = "the file's first bytes";
const READ_END = "the file's last bytes";
const READ_LIST = "the archive's list of files";

function readReason(parts) {
  return `WebSentinel read ${parts.join(" and ")}. It didn't run the file or check what it does.`;
}

export const FILE_READ_REASON = readReason([READ_START]);
const PACKAGE_EVIDENCE = Object.freeze({
  "java-archive": "it holds a Java app's manifest (META-INF/MANIFEST.MF)",
  "android-app": "it holds an Android app's manifest and code (AndroidManifest.xml, classes.dex)"
});

function known(extension) {
  const category = typeof extension === "string" ? categoryOf(extension) : null;
  return category ? { extension, category } : null;
}

export function detectFileNameMismatch(observation) {
  if (!observation?.readable || typeof observation.name !== "string") return null;

  const extensions = extensionsOf(withoutCopyNumber(observation.name));
  const last = known(extensions.at(-1));
  const inner = known(extensions.at(-2));
  const kind = fileKind(observation.kind);
  const evidence = [];
  const read = [];

  if (last && PROMISE_CATEGORIES.has(last.category) && kind && RISKY_CATEGORIES.has(kind.category)) {
    evidence.push(
      `Its name ends in ".${last.extension}", which is ${CATEGORY_PHRASES[last.category]}, but it ${kind.end ? "ends" : "starts"} the way ${kind.words} does.`
    );
    read.push(kind.end ? READ_END : READ_START);
  }
  const packageEvidence = Object.hasOwn(PACKAGE_EVIDENCE, observation.archive?.package ?? "") ? PACKAGE_EVIDENCE[observation.archive.package] : null;
  if (last && PROMISE_CATEGORIES.has(last.category) && packageEvidence) {
    evidence.push(`Its name ends in ".${last.extension}", which is ${CATEGORY_PHRASES[last.category]}, but ${packageEvidence}.`);
    read.push(READ_LIST);
  }
  if (last && RISKY_CATEGORIES.has(last.category) && inner && PROMISE_CATEGORIES.has(inner.category)) {
    evidence.push(
      `Its name ends in ".${last.extension}", which is ${CATEGORY_PHRASES[last.category]}, though the ".${inner.extension}" before it makes it look like ${CATEGORY_PHRASES[inner.category]}.`
    );
  }
  if (evidence.length === 0) return null;

  const severity = "medium";
  return createFinding(FINDING_TYPE, severity, getSeverityWeight(severity), [...evidence, read.length > 0 ? readReason(read) : FILE_READ_REASON]);
}
