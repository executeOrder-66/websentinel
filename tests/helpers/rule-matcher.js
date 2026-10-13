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

// "|" is an anchor only "at either end of the pattern"; anywhere else it's
// an ordinary character, as in EasyList's /addyn|*|adtech;.
function escapeRegex(text) {
  return text.replace(/[.+?${}()[\]\\/|]/g, "\\$&");
}

export function urlFilterRegex(urlFilter, caseSensitive = false) {
  let pattern = urlFilter;
  let prefix = "";
  let suffix = "";

  if (pattern.startsWith("||")) {
    prefix = "^[a-z][a-z0-9+.-]*://(?:[^/?#]*\\.)?";
    pattern = pattern.slice(2);
  } else if (pattern.startsWith("|")) {
    prefix = "^";
    pattern = pattern.slice(1);
  }
  if (pattern.endsWith("|")) {
    suffix = "$";
    pattern = pattern.slice(0, -1);
  }

  const body = [...pattern]
    .map((char) => (char === "*" ? ".*" : char === "^" ? "(?:[^A-Za-z0-9_.%-]|$)" : escapeRegex(char)))
    .join("");

  return new RegExp(prefix + body + suffix, caseSensitive ? "" : "i");
}

function domainMatches(host, domains) {
  return domains.some((domain) => host === domain || host.endsWith(`.${domain}`));
}

// request: { url, type, initiator (a hostname), thirdParty }
export function ruleApplies(rule, request) {
  const condition = rule.condition;
  const host = new URL(request.url).hostname;

  if (condition.urlFilter && !urlFilterRegex(condition.urlFilter, condition.isUrlFilterCaseSensitive).test(request.url)) {
    return false;
  }
  if (condition.regexFilter) {
    throw new Error("regexFilter isn't modelled");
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
