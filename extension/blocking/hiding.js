// Element hiding (decision 0006): which stylesheets are registered, which
// sites they skip, and which site-specific selectors apply to a page. Pure
// helpers; background/service-worker.js does the chrome.scripting calls.
//
// Generic rules are two registered stylesheets, split by whether a
// selector is indexed by a class or id (decision 0006 §1), so their cost
// can be measured apart. They skip the sites switched off in the popup and
// the sites with list exceptions (§2). Site-specific rules are inserted per
// page. The switch's DNR rules stay the one record of which sites are off:
// the skip list is rebuilt from them, never stored.

export const GENERIC_HIDING_STYLESHEETS = [
  { id: "hiding-generic-indexed", css: ["blocking/hiding/generic-indexed.css"] },
  { id: "hiding-generic-unindexed", css: ["blocking/hiding/generic-unindexed.css"] }
];

export const SITE_SELECTORS_FILE = "blocking/hiding/sites.json";
export const EXCEPTION_SITES_FILE = "blocking/hiding/exception-sites.json";

const IP_ADDRESS = /^\d{1,3}(\.\d{1,3}){3}$/;

// The match patterns for a site and its subdomains. Chrome's match-pattern
// page says "*." matches subdomains but not whether it also matches the
// host itself, so both are listed. A wildcard can't go before an IP
// address, which gets the exact pattern only.
export function sitePatterns(host) {
  return IP_ADDRESS.test(host) ? [`*://${host}/*`] : [`*://${host}/*`, `*://*.${host}/*`];
}

// The hosts switched off in the popup: one allowAllRequests dynamic rule
// each (blocking/site-switch.js).
export function switchedOffHosts(dynamicRules) {
  return dynamicRules
    .filter((rule) => rule?.action?.type === "allowAllRequests" && rule.condition?.requestDomains?.length === 1)
    .map((rule) => rule.condition.requestDomains[0]);
}

// Whether a page's host is under a switched-off site. The switch's DNR rule
// covers the site's subdomains too ("Sub-domains of the listed domains are
// also matched"), so hiding follows the same reach.
export function isHostSwitchedOff(dynamicRules, host) {
  return switchedOffHosts(dynamicRules).some((site) => host === site || host.endsWith(`.${site}`));
}

// The registrations for the generic stylesheets, skipping `skippedSites`.
// Top frame only, at document_start (decision 0006 §2).
export function genericHidingScripts(skippedSites) {
  const excludeMatches = [...new Set(skippedSites)].sort().flatMap(sitePatterns);

  return GENERIC_HIDING_STYLESHEETS.map(({ id, css }) => ({
    id,
    css,
    matches: ["<all_urls>"],
    excludeMatches,
    runAt: "document_start",
    allFrames: false,
    persistAcrossSessions: true
  }));
}

// A page's site-specific selectors: those listed for its host and for each
// parent domain, as a rule for example.com applies on www.example.com in
// the lists.
export function siteSelectors(sites, host) {
  const labels = host.split(".");
  const selectors = new Set();

  for (let i = 0; i < labels.length - 1; i += 1) {
    const site = labels.slice(i).join(".");
    if (Object.hasOwn(sites, site)) {
      sites[site].forEach((selector) => selectors.add(selector));
    }
  }
  return [...selectors];
}

// One rule per selector, so an invalid one costs only itself.
export function hidingCss(selectors) {
  return selectors.map((selector) => `${selector} { display: none !important; }`).join("\n");
}
