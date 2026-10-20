// Pop-up blocking's matcher (decision 0009 §4). Pure helpers;
// background/service-worker.js watches the tabs and closes them.
//
// The lists' $popup rules name the address a page-opened tab goes to.
// Chrome has no pop-up resource type, so they can't be declarativeNetRequest
// rules. tools/filter-lists/convert.js writes them to blocking/popup-rules.json
// in declarativeNetRequest's condition shapes, and this file matches them
// as Chrome's reference describes those conditions (read 2026-10-19):
//
//   urlFilter: "*" "Matches any number of characters"; "|" at either end
//   "specifies the beginning/end of the url"; "||" at the start "specifies
//   the start of a (sub-)domain of the URL"; "^" "matches anything except
//   a letter, a digit, or one of the following: _, -, ., or %", and also
//   "the end of the URL". Case-insensitive unless isUrlFilterCaseSensitive.
//   requestDomains / initiatorDomains: "Sub-domains of the listed domains
//   are also matched." initiatorDomains "matches against the request
//   initiator", here the page that opened the tab.
//   regexFilter: the lists' own regular expressions, in JavaScript's
//   dialect, which is what they were written in.
//
// An exception (an allow condition) from any list beats a block, as in the
// lists and in Chrome's "allow > block".
//
// Third party: Chrome compares sites, and WebSentinel has no Public Suffix
// List. Two hosts count as the same party when their last two labels
// match; an IP address is compared whole. That errs toward "same party",
// so toward leaving a tab open: example.co.uk and other.co.uk count as one
// party. An address with no host (about:blank, data:, javascript:) is
// neither first nor third party, so a domainType condition never matches
// it.

export const POPUP_RULES_FILE = "blocking/popup-rules.json";

// "|" is an anchor only "at either end of the pattern"; anywhere else it's
// an ordinary character.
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

export function domainMatches(host, domains) {
  return typeof host === "string" && host !== "" && domains.some((domain) => host === domain || host.endsWith(`.${domain}`));
}

const IPV4 = /^\d{1,3}(?:\.\d{1,3}){3}$/;

// The part of a host that decides its party: its last two labels, or the
// whole of an IP address (URL's hostname gives IPv6 in brackets).
export function partyOf(host) {
  if (IPV4.test(host) || host.startsWith("[")) {
    return host;
  }
  return host.split(".").slice(-2).join(".");
}

// true, false, or null when either has no host.
export function isThirdParty(host, openerHost) {
  if (!host || !openerHost) {
    return null;
  }
  return partyOf(host) !== partyOf(openerHost);
}

// A host and each domain above it: "a.b.example" -> a.b.example,
// b.example, example.
function hostAndParents(host) {
  const labels = host.split(".");
  return labels.map((_, index) => labels.slice(index).join("."));
}

// One condition -> a test of { url, host, openerHost }.
function compileCondition(condition) {
  const tests = [];
  const caseSensitive = condition.isUrlFilterCaseSensitive === true;

  if (typeof condition.urlFilter === "string") {
    const regex = urlFilterRegex(condition.urlFilter, caseSensitive);
    tests.push(({ url }) => regex.test(url));
  }
  if (typeof condition.regexFilter === "string") {
    const regex = new RegExp(condition.regexFilter, caseSensitive ? "" : "i");
    tests.push(({ url }) => regex.test(url));
  }
  if (Array.isArray(condition.requestDomains)) {
    const domains = new Set(condition.requestDomains);
    tests.push(({ host }) => host !== "" && hostAndParents(host).some((name) => domains.has(name)));
  }
  if (Array.isArray(condition.initiatorDomains)) {
    tests.push(({ openerHost }) => domainMatches(openerHost, condition.initiatorDomains));
  }
  if (Array.isArray(condition.excludedInitiatorDomains)) {
    tests.push(({ openerHost }) => !domainMatches(openerHost, condition.excludedInitiatorDomains));
  }
  if (condition.domainType === "thirdParty") {
    tests.push(({ host, openerHost }) => isThirdParty(host, openerHost) === true);
  }
  if (condition.domainType === "firstParty") {
    tests.push(({ host, openerHost }) => isThirdParty(host, openerHost) === false);
  }

  return (request) => tests.every((test) => test(request));
}

// popup-rules.json -> { block: [{ list, test }], allow: [test] }.
export function compilePopupRules(data) {
  const compiled = { block: [], allow: [] };

  for (const [list, { block = [], allow = [] }] of Object.entries(data ?? {})) {
    for (const condition of block) compiled.block.push({ list, test: compileCondition(condition) });
    for (const condition of allow) compiled.allow.push(compileCondition(condition));
  }
  return compiled;
}

function requestFor(url, openerUrl) {
  try {
    const target = new URL(url);
    const opener = new URL(openerUrl);
    // One trailing dot is dropped from the hosts, as Chrome's requestDomains
    // does (Lesson 10.15.2 §6 measured "evil.localhost." matched). urlFilter
    // still sees the address as written, as Chrome's does.
    return { url: target.href, host: target.hostname.replace(/\.$/, ""), openerHost: opener.hostname.replace(/\.$/, "") };
  } catch {
    return null;
  }
}

// The id of the list whose $popup rules name `url` as opened from
// `openerUrl`, or null.
export function popupListFor(compiled, url, openerUrl) {
  const request = requestFor(url, openerUrl);
  if (!request) {
    return null;
  }

  const blocking = compiled.block.find(({ test }) => test(request));
  if (!blocking || compiled.allow.some((test) => test(request))) {
    return null;
  }
  return blocking.list;
}

// How many tabs were closed since a page started, by list: closures is
// [{ at, list }], at in milliseconds since the epoch.
export function countClosures(closures, startedAt) {
  const byList = {};
  let total = 0;

  for (const closure of Array.isArray(closures) ? closures : []) {
    if (Number.isFinite(closure?.at) && closure.at >= startedAt && typeof closure.list === "string") {
      byList[closure.list] = (byList[closure.list] ?? 0) + 1;
      total += 1;
    }
  }
  return { total, byList };
}
