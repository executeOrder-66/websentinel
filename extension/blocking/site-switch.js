// The per-site off switch for filter-list blocking (decision 0005 §2): the
// one-step undo Lesson 10.15.1 §5 ("Protection Mode") requires before
// anything may block. Pure helpers; background/service-worker.js does the
// messaging and the declarativeNetRequest calls.
//
// Switching blocking off for a site adds one dynamic rule, and switching it
// back on removes it. The rule is the only record of the choice: no list of
// sites is kept anywhere else. Chrome keeps dynamic rules across restarts
// and updates.
//
// The rule is allowAllRequests for the site's top-level pages. Chrome:
// "Allow all requests within a frame hierarchy, including the frame request
// itself", and at the same priority "allow or allowAllRequests > block";
// this one sits above the list rules' priority 1 regardless. Only
// main_frame: the decision named sub_frame too, but that would also switch
// blocking off inside every other site that embeds this one in a frame,
// which "off for this site" doesn't mean. requestDomains also matches the
// site's subdomains. Chrome applies it when a page loads, so a page that is
// already open needs reloading.

import { BLOCKED_SITE_RULE_ID_MIN } from "./blocked-sites.js";

export const SITE_ALLOW_PRIORITY = 100;

// A hostname as location.hostname gives it: lowercase ASCII labels
// (punycode for international names). An IPv6 literal or anything else
// isn't accepted.
export function isSiteHost(value) {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length <= 253 &&
    value
      .split(".")
      .every(
        (label) => label.length > 0 && label.length <= 63 && /^[a-z0-9-]+$/.test(label) && !label.startsWith("-") && !label.endsWith("-")
      )
  );
}

export function siteAllowRule(id, host) {
  return {
    id,
    priority: SITE_ALLOW_PRIORITY,
    action: { type: "allowAllRequests" },
    condition: { requestDomains: [host], resourceTypes: ["main_frame"] }
  };
}

// The switch's rule for this host among the dynamic rules, or null.
export function findSiteAllowRule(rules, host) {
  return (
    rules.find(
      (rule) =>
        rule?.action?.type === "allowAllRequests" &&
        rule.condition?.requestDomains?.length === 1 &&
        rule.condition.requestDomains[0] === host
    ) ?? null
  );
}

// Dynamic rule ids must be unique; the next one after the highest in use,
// below the range blocked sites reserve (decision 0010 §3), so a switch
// rule never takes one of their ids.
export function nextRuleId(rules) {
  return (
    rules.reduce((highest, rule) => (rule.id < BLOCKED_SITE_RULE_ID_MIN ? Math.max(highest, rule.id) : highest), 0) + 1
  );
}
