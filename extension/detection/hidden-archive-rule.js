// Detection rule: hidden-archive (decision 0049 §3.1). A file in the file
// check starts as data (an image, a document, audio or video, a web page or
// an archive) and holds a ZIP archive after that data, which the reader
// found from the archive's own end record. MITRE ATT&CK T1027.009 lists
// embedding payloads in other files "to conceal malicious content from
// defenses"; the reasons say only where the archive is.
//
// A program that holds an archive gets no finding: a program's own data
// can be anything. Low: the archive's list is read, its files aren't. The
// archive rules (misleading names, passwords, macros) run on it too.

import { createFinding } from "./create-finding.js";
import { getSeverityWeight } from "../risk/risk-engine.js";
import { PROMISE_CATEGORIES } from "./file-types.js";
import { fileKind } from "./file-kinds.js";
import { ARCHIVE_READ_REASON } from "./archive-name-mismatch-rule.js";

const FINDING_TYPE = "hidden-archive";

export function detectHiddenArchive(observation) {
  const archive = observation?.readable && observation.archive?.readable ? observation.archive : null;
  if (!archive || !Number.isSafeInteger(archive.hiddenAfter) || archive.hiddenAfter <= 0) return null;
  const kind = fileKind(observation.kind);
  if (!kind || !PROMISE_CATEGORIES.has(kind.category)) return null;

  const bytes = archive.hiddenAfter.toLocaleString("en-US");
  const severity = "low";
  return createFinding(FINDING_TYPE, severity, getSeverityWeight(severity), [
    `It starts the way ${kind.words} does, and holds a ZIP archive after its first ${bytes} ${archive.hiddenAfter === 1 ? "byte" : "bytes"}.`,
    ARCHIVE_READ_REASON
  ]);
}
