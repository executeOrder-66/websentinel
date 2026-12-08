// Detection rule: archive-password (decision 0047 §4.4, finding 3). An
// archive in the file check has files protected with a password (their
// entries' flag bit 0, or compression method 99), or hides the names of its
// files (central directory encryption, the local header's flag bit 13). Its
// contents then can't be looked into without the password, and Chrome's own
// help names this: "A password may also be added to avoid detection."
// (Google Chrome Help, "Google Chrome blocks some downloads").
//
// Low: a password on an archive is also an ordinary way to send private
// files. WebSentinel never asks for the password (CLAUDE.md hard boundary
// #1).

import { createFinding } from "./create-finding.js";
import { getSeverityWeight } from "../risk/risk-engine.js";

const FINDING_TYPE = "archive-password";
export const PASSWORD_REASON = "Security scanners can't look inside them without the password. WebSentinel never asks for it.";

export function detectArchivePassword(observation) {
  const archive = observation?.readable && observation.archive?.readable ? observation.archive : null;
  if (!archive) return null;

  let first;
  if (archive.namesHidden === true) {
    first = "It hides the names of the files inside it.";
  } else {
    const files = Array.isArray(archive.entries) ? archive.entries.filter((entry) => entry && !entry.folder) : [];
    const locked = files.filter((entry) => entry.encrypted === true).length;
    if (locked === 0) return null;
    first = `${locked} of its ${files.length} ${files.length === 1 ? "file" : "files"} ${locked === 1 ? "is" : "are"} protected with a password.`;
  }

  const severity = "low";
  return createFinding(FINDING_TYPE, severity, getSeverityWeight(severity), [first, PASSWORD_REASON]);
}
