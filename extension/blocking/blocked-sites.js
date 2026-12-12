// Blocked sites (decision 0010): the hostnames the person adds, and the
// browser rules that stop them. Pure helpers, shared by the service worker,
// the warning page and the settings page; blocked-sites-store.js reads and
// writes the list, and background/service-worker.js installs the rules.
//
// From Lesson 10.15.3 ("Warning Experience"), whose design this follows
// except where decision 0010 §3 simplifies it:
//
//   - A blocked site is a hostname: it covers itself and its subdomains,
//     as the browser's requestDomains does. Not a URL. A scheme, path,
//     port, credentials or a wildcard is refused, because the rule can't
//     honour it (§4, "Declaring a Destination and the Rule That Stops It").
//   - Rules match with requestDomains, never urlFilter: a trailing dot got
//     past urlFilter and not requestDomains (Lesson 10.15.2 §6).
//   - A top-frame navigation is redirected to the warning page with the
//     whole address in the fragment (regexSubstitution "#\0"). Only that
//     way can the page learn the address: a rule doesn't tell the worker
//     it fired (Lesson 10.15.2 §4).
//   - An address with a user name or password is redirected without them,
//     by a second rule above the first, which marks the page's address
//     with "?credentials" so the page can say they were there. The browser
//     keeps the warning page's address in its history, so the first rule
//     put a password on disk (decision 0053, flag F35).
//   - "Open it once" is an allow rule for navigations WebSentinel itself
//     starts (initiatorDomains: the extension's id). The only one is the
//     warning page's own location.replace(), so the next navigation is
//     stopped again, with no timer (Lesson 10.15.3 §7). Only when the
//     setting is "warn".
//
// Decision 0010 §3 adds a block for a listed site in a frame inside
// another site. Frames that listed sites start themselves are excluded, so
// a page opened once can still frame itself. And it puts the rules above
// the per-site switch's allowAllRequests (priority 100): the switch is for
// the filter lists, and the person's own list holds where ads aren't
// blocked.

export const BLOCKED_SITES_KEY = "blockedSites";
export const BLOCKED_SITE_ACTION_KEY = "blockedSiteAction";
export const BLOCKED_SITE_ACTIONS = Object.freeze(["warn", "stop"]);
export const DEFAULT_BLOCKED_SITE_ACTION = "warn";
export const MAX_BLOCKED_SITES = 50;
export const WARNING_PAGE_PATH = "warning/warning.html";

// Dynamic rule ids reserved for these rules. The per-site switch allocates
// below the range (site-switch.js nextRuleId()).
export const BLOCKED_SITE_RULE_ID_MIN = 900000;
export const BLOCKED_SITE_RULE_ID_MAX = 900999;
export const BLOCKED_SITE_RULE_IDS = Object.freeze({ redirect: 900001, frames: 900002, openOnce: 900003, credentials: 900004 });
export const BLOCKED_SITE_PRIORITY = 200;
// Above the general redirect, so an address with a user name or password
// takes this rule. Two redirects of equal priority have no agreed order.
// Below open-once, which still wins (decision 0053 §3.1).
export const CREDENTIALS_PRIORITY = 201;
export const OPEN_ONCE_PRIORITY = 300;

// The scheme, then everything before the host up to its last "@" (a user
// name and password; a raw "/", "?" or "#" would have ended that part, and
// a second "@" in it is written "%40"), then the rest. RE2, as the
// browser's regexFilter takes it.
export const CREDENTIALS_FILTER = "^(https?://)[^/?#]*@(.*)$";
// The warning page's query when the redirect left a user name or password
// out.
export const CREDENTIALS_LEFT_OUT_PARAM = "credentials";

// The longest address the warning page accepts in its fragment.
export const MAX_BLOCKED_ADDRESS_LENGTH = 4096;

const HOSTNAME_LABEL = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/;

// "Example.COM." -> "example.com". null for anything that isn't a bare
// hostname of at least two labels: a URL, a path, a port, credentials, an
// IP address, a single word such as "com". The character test runs before
// the URL parser, which would accept "user@example.com" and quietly read
// it as a host (Lesson 10.15.3 §4).
export function normaliseHostname(input) {
  if (typeof input !== "string") {
    return null;
  }

  const text = input.trim().toLowerCase().replace(/\.$/, "");
  if (text === "" || text.length > 253 || text.endsWith(".")) {
    return null;
  }
  if (/[\s/\\?#@:%*[\]]/.test(text)) {
    return null;
  }

  let hostname;
  try {
    hostname = new URL(`http://${text}/`).hostname;
  } catch {
    return null;
  }

  const labels = hostname.split(".");
  if (labels.length < 2 || !labels.every((label) => HOSTNAME_LABEL.test(label))) {
    return null;
  }
  // The URL parser turns "1.2.3.4" and "127.1" into addresses.
  if (/^[0-9]+$/.test(labels.at(-1))) {
    return null;
  }
  return hostname;
}

// A stored list, rebuilt: invalid entries and duplicates dropped, cut at
// MAX_BLOCKED_SITES.
export function cleanSiteList(value) {
  if (!Array.isArray(value)) {
    return [];
  }

  const clean = [];
  for (const item of value) {
    const hostname = normaliseHostname(item);
    if (hostname !== null && !clean.includes(hostname)) {
      clean.push(hostname);
      if (clean.length === MAX_BLOCKED_SITES) break;
    }
  }
  return clean;
}

export function parseBlockedSiteAction(value) {
  return BLOCKED_SITE_ACTIONS.includes(value) ? value : DEFAULT_BLOCKED_SITE_ACTION;
}

// The most specific listed site that covers `hostname`, or null.
export function findListedSite(hostname, sites) {
  if (typeof hostname !== "string" || !Array.isArray(sites)) {
    return null;
  }

  const name = hostname.toLowerCase().replace(/\.$/, "");
  let best = null;
  for (const site of sites) {
    if (typeof site === "string" && (name === site || name.endsWith(`.${site}`)) && (best === null || site.length > best.length)) {
      best = site;
    }
  }
  return best;
}

// (list, setting) -> the dynamic rules. `warningPageUrl` is
// chrome.runtime.getURL(WARNING_PAGE_PATH), `extensionId` chrome.runtime.id.
export function buildBlockedSiteRules({ sites, action, warningPageUrl, extensionId }) {
  const listed = cleanSiteList(sites);
  if (listed.length === 0) {
    return [];
  }

  const rules = [
    {
      id: BLOCKED_SITE_RULE_IDS.redirect,
      priority: BLOCKED_SITE_PRIORITY,
      action: { type: "redirect", redirect: { regexSubstitution: `${warningPageUrl}#\\0` } },
      condition: { regexFilter: "^https?://.*", requestDomains: listed, resourceTypes: ["main_frame"] }
    },
    {
      id: BLOCKED_SITE_RULE_IDS.credentials,
      priority: CREDENTIALS_PRIORITY,
      action: { type: "redirect", redirect: { regexSubstitution: `${warningPageUrl}?${CREDENTIALS_LEFT_OUT_PARAM}#\\1\\2` } },
      condition: { regexFilter: CREDENTIALS_FILTER, requestDomains: listed, resourceTypes: ["main_frame"] }
    },
    {
      id: BLOCKED_SITE_RULE_IDS.frames,
      priority: BLOCKED_SITE_PRIORITY,
      action: { type: "block" },
      condition: { requestDomains: listed, excludedInitiatorDomains: listed, resourceTypes: ["sub_frame"] }
    }
  ];

  if (parseBlockedSiteAction(action) === "warn") {
    rules.push({
      id: BLOCKED_SITE_RULE_IDS.openOnce,
      priority: OPEN_ONCE_PRIORITY,
      action: { type: "allow" },
      condition: { requestDomains: listed, initiatorDomains: [extensionId], resourceTypes: ["main_frame"] }
    });
  }
  return rules;
}

export function isBlockedSiteRuleId(id) {
  return Number.isInteger(id) && id >= BLOCKED_SITE_RULE_ID_MIN && id <= BLOCKED_SITE_RULE_ID_MAX;
}

// A rule as text with its keys sorted, so installed and wanted rules compare.
function canonicalRule(rule) {
  const sorted = (value) => {
    if (Array.isArray(value)) return value.map(sorted);
    if (value !== null && typeof value === "object") {
      return Object.fromEntries(Object.keys(value).sort().map((key) => [key, sorted(value[key])]));
    }
    return value;
  };
  return JSON.stringify(sorted({ id: rule.id, priority: rule.priority, action: rule.action, condition: rule.condition }));
}

export function rulesDiffer(installed, wanted) {
  const text = (rules) => rules.map(canonicalRule).sort().join("\n");
  return text(installed) !== text(wanted);
}

// What the warning page should show for the address in its fragment:
// { state, site }. "warn" or "stop" for a listed site, by the setting;
// "not-listed" for any other web address; "invalid" for anything else.
export function blockedAddressState(address, { sites, action }) {
  if (typeof address !== "string" || address === "" || address.length > MAX_BLOCKED_ADDRESS_LENGTH) {
    return { state: "invalid", site: null };
  }

  let url;
  try {
    url = new URL(address);
  } catch {
    return { state: "invalid", site: null };
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return { state: "invalid", site: null };
  }

  const site = findListedSite(url.hostname, cleanSiteList(sites));
  if (site === null) {
    return { state: "not-listed", site: null };
  }
  return { state: parseBlockedSiteAction(action), site };
}

// What the warning page may show of an address: hostname, protocol and a
// non-default port, and whether it had a query, a fragment or a username
// or password. Never the path. null unless it's an http(s) address.
// `credentialsLeftOut`: the redirect took a user name or password out
// (decision 0053), so the address no longer shows them.
export function describeBlockedAddress(address, { credentialsLeftOut = false } = {}) {
  let url;
  try {
    url = new URL(address);
  } catch {
    return null;
  }
  if ((url.protocol !== "http:" && url.protocol !== "https:") || url.hostname === "") {
    return null;
  }

  return {
    hostname: url.hostname,
    protocol: url.protocol,
    port: url.port,
    hasQuery: url.search !== "",
    hasHash: url.hash !== "",
    hasCredentials: credentialsLeftOut === true || url.username !== "" || url.password !== ""
  };
}

// The address "Open it once" and "Stop blocking" open: the same, without a
// user name or password. The redirect already leaves them out; this covers
// a warning page some other page opened with them in its fragment, so the
// page's note ("opening the site won't send them") holds either way.
// null unless it's an http(s) address.
export function addressWithoutCredentials(address) {
  let url;
  try {
    url = new URL(address);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return null;
  }
  if (url.username === "" && url.password === "") {
    return address;
  }
  url.username = "";
  url.password = "";
  return url.href;
}
