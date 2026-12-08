// Detection rule: archive-name-mismatch (decision 0047 §4.4, finding 2). An
// archive in the file check holds a file named with decision 0012's double
// extension: a program, script, shortcut or disk image whose name makes it
// look like a document, image, audio/video file or archive
// ("invoice.pdf.exe"). Only the names in the archive's list are read;
// nothing in it is unpacked.
//
// A program or script alone in an archive isn't a finding: software
// archives hold them (decision 0047 §6c A, after decision 0012 §1). The page
// counts them instead.
//
// An entry's name is the archive's own text, quoted in the reason. The page
// shows reasons through presentation.js's showReason(), which writes every
// character outside printable ASCII as its code (decision 0019), so a
// direction override shows as "[U+202E]". A name longer than
// MAX_NAME_LENGTH is cut in the middle, keeping its end, where its
// extensions are. Medium, as finding 1.

import { createFinding } from "./create-finding.js";
import { getSeverityWeight } from "../risk/risk-engine.js";
import { RISKY_CATEGORIES, PROMISE_CATEGORIES, CATEGORY_PHRASES, categoryOf, extensionsOf } from "./file-types.js";

const FINDING_TYPE = "archive-name-mismatch";
export const MAX_ENTRY_REASONS = 10;
export const MAX_NAME_LENGTH = 300;
export const ARCHIVE_READ_REASON = "WebSentinel read the archive's list of files. It didn't unpack or run any of them.";

// The text after the last "/" or "\": the file's own name, without folders.
function lastSegment(path) {
  return path.slice(Math.max(path.lastIndexOf("/"), path.lastIndexOf("\\")) + 1);
}

// Its first 148 and last 149 characters, with "..." between, as page text
// is cut (models/page-text.js, decision 0041). Counted in code points, so a
// character outside the BMP isn't split.
export function shortenName(name) {
  const characters = [...name];
  if (characters.length <= MAX_NAME_LENGTH) return name;
  const keptStart = 148;
  const keptEnd = MAX_NAME_LENGTH - keptStart - 3;
  return `${characters.slice(0, keptStart).join("")}...${characters.slice(-keptEnd).join("")}`;
}

// The two extensions, when the entry's name makes a risky file look like
// something else; else null.
export function misleadingExtensions(name) {
  const extensions = extensionsOf(lastSegment(name));
  const last = extensions.at(-1);
  const inner = extensions.at(-2);
  const lastCategory = typeof last === "string" ? categoryOf(last) : null;
  const innerCategory = typeof inner === "string" ? categoryOf(inner) : null;
  return RISKY_CATEGORIES.has(lastCategory) && PROMISE_CATEGORIES.has(innerCategory)
    ? { last, lastCategory, inner, innerCategory }
    : null;
}

export function detectArchiveNameMismatch(observation) {
  const entries = observation?.readable && observation.archive?.readable ? observation.archive.entries : null;
  if (!Array.isArray(entries)) return null;

  const matched = entries.flatMap((entry) => {
    if (entry?.folder || typeof entry?.name !== "string") return [];
    const found = misleadingExtensions(entry.name);
    return found ? [{ name: entry.name, ...found }] : [];
  });
  if (matched.length === 0) return null;

  const reasons = matched
    .slice(0, MAX_ENTRY_REASONS)
    .map(
      ({ name, last, lastCategory, inner, innerCategory }) =>
        `It holds "${shortenName(name)}": ".${last}" is ${CATEGORY_PHRASES[lastCategory]}, though the ".${inner}" before it makes it look like ${CATEGORY_PHRASES[innerCategory]}.`
    );
  const more = matched.length - reasons.length;
  if (more > 0) reasons.push(`And ${more} more like ${more === 1 ? "this" : "these"}.`);

  const severity = "medium";
  return createFinding(FINDING_TYPE, severity, getSeverityWeight(severity), [...reasons, ARCHIVE_READ_REASON], matched.length);
}
