// Extension-level coordination point: relays the popup's scan request to
// the content script in the active tab, then composes the returned
// observations into Findings (detection/) and an overall risk assessment
// (risk/) before responding to the popup. This module does not contain
// scanning, detection, or scoring LOGIC itself -- each stage is delegated
// to its own module, the same way content.js delegates scanning to
// scanner.js rather than scanning inline. See CLAUDE.md's pipeline
// separation rule.
//
// Why here and not in content.js or popup.js: detection/ and risk/ are
// pure functions over plain data with no DOM dependency (that's exactly
// why their test suites run under plain Node, no browser needed) -- so
// they don't belong in content.js, whose job is specifically DOM access.
// They can't live in popup.js either: CLAUDE.md's "the popup presents; it
// does not scan, score, or detect" rule (and Lesson 10.5.2 Sec. 46, "Do
// Not Let the UI Calculate the Score") rule that out directly. That
// leaves the service worker, which was already the message-passing hub
// between popup and content script.
//
// No "tabs" permission needed here: only tab.id is read, and id is
// available from tabs.query() without host access (url/title would
// require it -- we don't use them).

import { detectSuspiciousUrlStructure } from "../detection/url-structure-rule.js";
import { detectTextDestinationMismatch } from "../detection/text-destination-mismatch-rule.js";
import { detectDownloadIndicator } from "../detection/download-indicator-rule.js";
import { detectNewTabOpenerAccess } from "../detection/new-tab-opener-rule.js";
import { aggregateFindings } from "../detection/aggregate-findings.js";
import { calculateRisk } from "../risk/risk-engine.js";

// Every detection rule that takes a single link observation. Adding a rule
// here is all it takes to get it into the pipeline -- the loop below makes
// no assumptions about which rules exist, so this file does not have to
// change shape as the remaining MVP finding types land. Rules that need a
// different observation type (forms, iframes) will need their own list; no
// such rule exists yet, and inventing the structure before there is one
// would be speculative.
const LINK_RULES = [
  detectSuspiciousUrlStructure,
  detectTextDestinationMismatch,
  detectDownloadIndicator,
  detectNewTabOpenerAccess
];

// Runs every link rule over every link observation and collects the
// Findings they produce. Per Lesson 10.5.3 Page 8's "finding returned ->
// detected; null returned -> not detected" pattern, applied across every
// link on the page rather than just one.
//
// The per-element Findings are then collapsed to one per type before they
// reach the risk engine (see aggregate-findings.js for why: a page with
// hundreds of links would otherwise pin the score at its cap and bury the
// popup in near-identical entries). The rules stay element-scoped and the
// reshaping happens in one place, rather than every rule having to know
// about page-level counting.
function collectFindings(observations) {
  const links = observations?.links ?? [];
  const findings = [];

  for (const link of links) {
    for (const rule of LINK_RULES) {
      const finding = rule(link);

      if (finding) {
        findings.push(finding);
      }
    }
  }

  return aggregateFindings(findings);
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || typeof message.type !== "string") {
    return;
  }

  if (message.type !== "scan-page") {
    return;
  }

  (async () => {
    try {
      const [tab] = await chrome.tabs.query({
        active: true,
        lastFocusedWindow: true
      });

      if (!tab?.id) {
        throw new Error("No active tab found.");
      }

      const response = await chrome.tabs.sendMessage(tab.id, {
        type: "scan-page"
      });

      if (!response?.observations) {
        // Nothing to detect or score without observations -- pass through
        // whatever the content script sent (e.g. its own error shape)
        // unchanged rather than guessing at a result.
        sendResponse(response);
        return;
      }

      const findings = collectFindings(response.observations);
      const risk = calculateRisk(findings);

      sendResponse({
        type: "scan-response",
        observations: response.observations,
        findings,
        risk
      });
    } catch (error) {
      console.error("Failed to contact content script:", error);

      sendResponse({
        type: "scan-error",
        message: "Unable to contact the page."
      });
    }
  })();

  return true; // keep the message channel open for the async response above
});
