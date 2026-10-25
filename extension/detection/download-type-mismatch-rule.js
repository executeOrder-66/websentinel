// Detection rule: download-type-mismatch (decision 0012; Lesson 10.13.2
// §5, "Expected vs Observed Behavior"). A finished download arrived as a
// program, script, shortcut or disk image where something suggested
// otherwise:
//
//   - its address ended like a document, image, audio/video file or
//     archive (a link to "…/video.mp4" that delivers "player.exe"), or
//   - its saved name has a double extension ("report.pdf.exe").
//
// A risky file alone isn't a finding: a link to "/download?id=7" that
// delivers "setup.exe" promised nothing (Lesson 10.13.2 §5, the T26 case,
// and §11: flagging every risky type "would fire on every software
// download").
//
// Takes one download observation (downloads/download-watch.js): three
// lowercase extensions, each one the file-type table lists or null, and,
// when the download was placed on a page (decision 0012 §4a), the press
// before it. Only table extensions reach a reason, so nothing a page or a
// server chose can.
//
// Medium, as the lesson rates it: the evidence is a mismatch between a name
// and a type, and nothing observes what the file does. The last reason says
// so (CLAUDE.md hard boundary #4). The press reason gives timing, never a
// cause (decision 0008 rule 3).

import { createFinding } from "./create-finding.js";
import { getSeverityWeight } from "../risk/risk-engine.js";
import { describeElement } from "./element-words.js";
import { RISKY_CATEGORIES, PROMISE_CATEGORIES, CATEGORY_PHRASES, categoryOf } from "./file-types.js";

const FINDING_TYPE = "download-type-mismatch";

// A press this recent places a download on a page (decision 0012 §4a;
// Lesson 10.13.2 §3's window, a judgment it measured against).
export const DOWNLOAD_PRESS_WINDOW_MS = 5000;

const NOT_CHECKED_REASON = "WebSentinel didn't open the file or check what it does.";

// An extension the table lists, with its category, or null.
function known(extension) {
  const category = typeof extension === "string" ? categoryOf(extension) : null;
  return category ? { extension, category } : null;
}

function pressReason(press) {
  if (!press || typeof press !== "object") return null;
  const { ageMs, kind, tagName } = press;
  if (!Number.isInteger(ageMs) || ageMs < 0 || ageMs > DOWNLOAD_PRESS_WINDOW_MS) return null;

  return kind === "key"
    ? `It started within ${ageMs} ms of a key press on this page.`
    : `It started within ${ageMs} ms of a click on ${describeElement(tagName)} on this page.`;
}

export function detectDownloadTypeMismatch(observation) {
  if (!observation || typeof observation !== "object") {
    return null;
  }

  const file = known(observation.fileExtension);
  if (!file || !RISKY_CATEGORIES.has(file.category)) {
    return null;
  }

  const fileWords = `ends in ".${file.extension}", which is ${CATEGORY_PHRASES[file.category]}`;
  const evidence = [];

  const address = known(observation.addressExtension);
  if (address && PROMISE_CATEGORIES.has(address.category)) {
    evidence.push(
      `The download's address ends in ".${address.extension}", which is ${CATEGORY_PHRASES[address.category]}, but the file that arrived ${fileWords}.`
    );
  }

  const inner = known(observation.innerExtension);
  if (inner && PROMISE_CATEGORIES.has(inner.category)) {
    evidence.push(
      `The file that arrived ${fileWords}, though the ".${inner.extension}" before it makes it look like ${CATEGORY_PHRASES[inner.category]}.`
    );
  }

  if (evidence.length === 0) {
    return null;
  }

  const placed = pressReason(observation.press);
  const severity = "medium";
  return createFinding(FINDING_TYPE, severity, getSeverityWeight(severity), [
    ...(placed ? [placed] : []),
    ...evidence,
    NOT_CHECKED_REASON
  ]);
}
