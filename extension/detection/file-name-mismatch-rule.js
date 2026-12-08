// Detection rule: file-name-mismatch (decision 0047 §4.4, finding 1). A file
// the person chose in the file check isn't the kind of file its name
// suggests:
//
//   - its name ends like a document, image, audio/video file or archive,
//     and its first bytes are a program's or a shortcut's
//     ("invoice.pdf" that starts like a Windows program), or
//   - its name has decision 0012's double extension ("invoice.pdf.exe");
//   - or (decision 0048 §3.2) its name ends like data, and it's a ZIP
//     holding a Java app's manifest, META-INF/MANIFEST.MF: a Java app.
//
// Only extensions from the file-type table and the kinds' fixed words reach
// a reason, never the name itself. Medium, as decision 0012's download
// finding (decision 0047 §6b A): the bytes show what the file is, but
// nothing observes what it does, and the last reason says so (CLAUDE.md hard
// boundary #4).

import { createFinding } from "./create-finding.js";
import { getSeverityWeight } from "../risk/risk-engine.js";
import { RISKY_CATEGORIES, PROMISE_CATEGORIES, CATEGORY_PHRASES, categoryOf, extensionsOf, withoutCopyNumber } from "./file-types.js";
import { fileKind } from "./file-kinds.js";

const FINDING_TYPE = "file-name-mismatch";
export const FILE_READ_REASON = "WebSentinel read the file's first bytes. It didn't run the file or check what it does.";
const JAR_EVIDENCE = "it holds a Java app's manifest (META-INF/MANIFEST.MF)";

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

  if (last && PROMISE_CATEGORIES.has(last.category) && kind && RISKY_CATEGORIES.has(kind.category)) {
    evidence.push(
      `Its name ends in ".${last.extension}", which is ${CATEGORY_PHRASES[last.category]}, but it starts the way ${kind.words} does.`
    );
  }
  if (last && PROMISE_CATEGORIES.has(last.category) && observation.archive?.package === "java-archive") {
    evidence.push(`Its name ends in ".${last.extension}", which is ${CATEGORY_PHRASES[last.category]}, but ${JAR_EVIDENCE}.`);
  }
  if (last && RISKY_CATEGORIES.has(last.category) && inner && PROMISE_CATEGORIES.has(inner.category)) {
    evidence.push(
      `Its name ends in ".${last.extension}", which is ${CATEGORY_PHRASES[last.category]}, though the ".${inner.extension}" before it makes it look like ${CATEGORY_PHRASES[inner.category]}.`
    );
  }
  if (evidence.length === 0) return null;

  const severity = "medium";
  return createFinding(FINDING_TYPE, severity, getSeverityWeight(severity), [...evidence, FILE_READ_REASON]);
}
