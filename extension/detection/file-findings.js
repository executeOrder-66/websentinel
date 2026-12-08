// The file check's rules, run in order on one file's observation (decision
// 0047 §4.4). Pure: the observation comes from file-check/file-reader.js,
// and the findings go to file-check/file-check.js, which presents them.
// They belong to no page, so no risk score adds them up.

import { detectFileNameMismatch } from "./file-name-mismatch-rule.js";
import { detectHiddenArchive } from "./hidden-archive-rule.js";
import { detectArchiveNameMismatch } from "./archive-name-mismatch-rule.js";
import { detectArchivePassword } from "./archive-password-rule.js";
import { detectOfficeMacros } from "./office-macros-rule.js";

const FILE_RULES = [detectFileNameMismatch, detectHiddenArchive, detectArchiveNameMismatch, detectArchivePassword, detectOfficeMacros];

export function collectFileFindings(observation) {
  return FILE_RULES.map((rule) => rule(observation)).filter((finding) => finding !== null);
}
