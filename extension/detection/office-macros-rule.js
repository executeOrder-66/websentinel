// Detection rule: office-macros (decision 0047 §4.4, finding 4). An Office
// package in the file check declares a VBA Project part: its Content Types
// stream names application/vnd.ms-office.vbaProject, the part's content
// type in [MS-OFFMACRO2] §2.1.1.2, §2.2.1.3 and §2.3.1.2. The reader found
// that by reading the stream (decision 0047 §6d A), not by a part's name,
// which the specification doesn't fix.
//
// Low: macros are code, and ordinary in some workplaces. WebSentinel neither
// reads nor runs them.

import { createFinding } from "./create-finding.js";
import { getSeverityWeight } from "../risk/risk-engine.js";

const FINDING_TYPE = "office-macros";
export const MACRO_REASONS = Object.freeze([
  "It holds a macro project (application/vnd.ms-office.vbaProject): code that can run inside the document.",
  "WebSentinel didn't read or run the macros."
]);

export function detectOfficeMacros(observation) {
  if (!observation?.readable || observation.archive?.officePackage?.macroProject !== true) return null;
  const severity = "low";
  return createFinding(FINDING_TYPE, severity, getSeverityWeight(severity), [...MACRO_REASONS]);
}
