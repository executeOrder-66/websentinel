// Runs every detection rule over the scan's observations and returns the
// page's Findings, aggregated to one per type.
//
// Lives in detection/ rather than in service-worker.js so it can be
// imported directly: service-worker.js registers chrome.runtime listeners
// when it loads, so Node tests can't import it, and the pipeline test used
// to keep a hand-maintained copy of this loop instead. A copy that drifts
// from the real thing tests nothing, so there is now one implementation,
// used by both.
//
// Per Lesson 10.5.3 §4 ("When a Rule Doesn't Match: `null`"): a rule
// returns a finding or null, and the caller keeps only the findings --
// applied here across every link and form on the page rather than one. The per-element Findings are then collapsed to one per
// type before they reach the risk engine (see aggregate-findings.js for
// why: a page with hundreds of links would otherwise pin the score at its
// cap and bury the popup in near-identical entries).

import { detectSuspiciousUrlStructure } from "./url-structure-rule.js";
import { detectTextDestinationMismatch } from "./text-destination-mismatch-rule.js";
import { detectDownloadIndicator } from "./download-indicator-rule.js";
import { detectNewTabOpenerAccess } from "./new-tab-opener-rule.js";
import { detectShortenedLink } from "./shortened-link-rule.js";
import { detectUnencryptedFormSubmission } from "./unencrypted-form-rule.js";
import { detectSensitiveFormOtherHost } from "./sensitive-form-other-host-rule.js";
import { detectFormNewTabOpenerAccess } from "./form-new-tab-opener-rule.js";
import { detectClickInterception } from "./click-interception-rule.js";
import { detectOtherSiteFrameOverPage } from "./frame-over-page-rule.js";
import { detectNewTabAfterPress } from "./new-tab-after-press-rule.js";
import { detectNotificationRequest } from "./notification-request-rule.js";
import { detectAllowPretext } from "./allow-pretext-rule.js";
import { detectDownloadTypeMismatch } from "./download-type-mismatch-rule.js";
import { aggregateFindings } from "./aggregate-findings.js";

// Every detection rule that takes a single link observation. Adding a rule
// to the right list is all it takes to get it into the pipeline.
export const LINK_RULES = [
  detectSuspiciousUrlStructure,
  detectTextDestinationMismatch,
  detectDownloadIndicator,
  detectNewTabOpenerAccess,
  detectShortenedLink
];

// Every detection rule that takes a single form observation. Form rules
// also receive the page the form came from, because some questions --
// "does this post somewhere other than here?" -- are about the relationship
// between the two. Link rules get it too; the shortened-link rule
// (decision 0038) is the first to read it, to leave a service's own links
// on its own site unreported.
export const FORM_RULES = [
  detectUnencryptedFormSubmission,
  detectSensitiveFormOtherHost,
  detectFormNewTabOpenerAccess
];

// Every detection rule that takes a single overlay observation
// (scanner/overlay-scanner.js). They receive the viewport size and the hit
// tests through the context, and the observation's position, which the hit
// tests refer to, as a third argument.
export const OVERLAY_RULES = [detectClickInterception];

// Every detection rule that takes one frame observation
// (scanner/iframe-scanner.js): an <iframe>'s address, box, three styles and
// the controls the hit tests send to it (decision 0037). The page and the
// viewport come through the context.
export const FRAME_RULES = [detectOtherSiteFrameOverPage];

// Every detection rule that takes one entry of the new-tab log
// (scanner/new-tab-observer.js): a tab opened from this page, with the last
// press before it.
export const NEW_TAB_RULES = [detectNewTabAfterPress];

// Every detection rule that takes one entry of the notification request
// log (scanner/notification-request-observer.js): calls that can bring up
// the browser's notification prompt, with the last press before them
// (decision 0011 §4). The site's permission comes through the context.
export const NOTIFICATION_REQUEST_RULES = [detectNotificationRequest];

// Every detection rule that takes one Allow-type control
// (scanner/allow-control-scanner.js). Only Inspect Mode observes one, so
// only Inspect Mode runs these (decision 0011 §6).
export const ALLOW_CONTROL_RULES = [detectAllowPretext];

// Every detection rule that takes one finished download placed on this
// page (downloads/download-watch.js, decision 0012 §4a). The worker adds
// them to the scan's observations; the page never sends any.
export const DOWNLOAD_RULES = [detectDownloadTypeMismatch];

function runRules(rules, observations, context, findings) {
  for (const [index, observation] of observations.entries()) {
    for (const rule of rules) {
      const finding = rule(observation, context, index);

      if (finding) {
        findings.push(finding);
      }
    }
  }
}

export function collectFindings(observations) {
  const context = {
    page: observations?.page ?? null,
    viewport: observations?.viewport ?? null,
    hitTests: observations?.hitTests ?? [],
    notificationPermission: observations?.notificationPermission ?? null
  };
  const findings = [];

  runRules(LINK_RULES, observations?.links ?? [], context, findings);
  runRules(FORM_RULES, observations?.forms ?? [], context, findings);
  runRules(OVERLAY_RULES, observations?.overlays ?? [], context, findings);
  runRules(FRAME_RULES, observations?.iframes ?? [], context, findings);
  runRules(NEW_TAB_RULES, observations?.newTabs ?? [], context, findings);
  runRules(NOTIFICATION_REQUEST_RULES, observations?.notificationRequests ?? [], context, findings);
  runRules(ALLOW_CONTROL_RULES, observations?.allowControls ?? [], context, findings);
  runRules(DOWNLOAD_RULES, observations?.downloads ?? [], context, findings);

  return aggregateFindings(findings);
}
