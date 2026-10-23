// Test helper: whether a declarativeNetRequest rule would apply to a
// request, by Chrome's documented matching (declarativeNetRequest
// reference, read 2026-10-13). Enough to check the blocking fixture's
// expectations against the committed rulesets. It's a model of the
// browser, not the browser: the Brave smoke test is what checks Chrome.
//
//   urlFilter: "||" anchors at the start of a (sub)domain, "|" at the
//   start or end of the URL, "*" matches anything, and "^" matches
//   "anything except a letter, a digit, or one of the following: _, -, .,
//   or %" (or, as in filter lists, the end of the URL). Case-insensitive
//   unless isUrlFilterCaseSensitive.
//   requestDomains / initiatorDomains: "Sub-domains of the listed domains
//   are also matched."
//   With neither resourceTypes nor excludedResourceTypes, "all resource
//   types except main_frame".

// The urlFilter and domain matching are the extension's own
// (blocking/popup-rules.js), which pop-up blocking uses for real; its
// tests pin them to Chrome's documented meaning.
import { urlFilterRegex, domainMatches } from "../../extension/blocking/popup-rules.js";

export { urlFilterRegex };

// request: { url, type, initiator (a hostname), thirdParty }
export function ruleApplies(rule, request) {
  const condition = rule.condition;
  // requestDomains matches a hostname with one trailing dot (Lesson 10.15.2
  // §6, measured); urlFilter sees the address as written.
  const host = new URL(request.url).hostname.replace(/\.$/, "");

  if (condition.urlFilter && !urlFilterRegex(condition.urlFilter, condition.isUrlFilterCaseSensitive).test(request.url)) {
    return false;
  }
  if (condition.regexFilter && !new RegExp(condition.regexFilter, condition.isUrlFilterCaseSensitive ? "" : "i").test(request.url)) {
    return false;
  }
  if (condition.requestDomains && !domainMatches(host, condition.requestDomains)) {
    return false;
  }
  if (condition.initiatorDomains && !domainMatches(request.initiator, condition.initiatorDomains)) {
    return false;
  }
  if (condition.excludedInitiatorDomains && domainMatches(request.initiator, condition.excludedInitiatorDomains)) {
    return false;
  }
  if (condition.domainType === "thirdParty" && !request.thirdParty) {
    return false;
  }
  if (condition.domainType === "firstParty" && request.thirdParty) {
    return false;
  }
  if (condition.resourceTypes) {
    return condition.resourceTypes.includes(request.type);
  }
  if (condition.excludedResourceTypes) {
    return !condition.excludedResourceTypes.includes(request.type);
  }
  return request.type !== "main_frame";
}
