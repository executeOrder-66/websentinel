// Detection rule: shortened-link (decision 0038; MVP line 6, "Shortened URL
// detection"). A link whose host is on a public list of link-shortening
// services, PeterDaveHello/url-shorteners (shortener-hosts.js, bundled and
// refreshed on the maintainer's machine, never fetched by the extension).
//
// A short address leads on to another one that only the service knows.
// Learning it means asking the service, which would tell it the link was
// seen (Lesson 11.2.1 §5, "Shortened URL Simulation"), so WebSentinel never
// does: hard boundary #2. The host on the list is the whole of the evidence,
// and the reason says so, and that the address doesn't name the page it
// leads to; never where it goes, nor that it's harmful (hard boundary #4).
// Short links are common and mostly ordinary, so it's Low (§3c).
//
// Reported when:
//   - the address is http(s), and its host is a listed domain or a
//     subdomain of one, at a dot (`www.bit.ly`, not `notbit.ly`);
//   - its path holds more than "/": a link to a service's own home page
//     isn't a short link;
//   - its host isn't the page's, a subdomain of it or its parent
//     (host-relations.js): a service's links on its own site.
// Companies' own short domains (cnn.it, amzn.to) are reported like any
// other (§3b): the list doesn't tell them apart, and neither can the host.
//
// Takes one link observation (scanner/link-scanner.js) and the scan's
// context, for the page.

import { createFinding } from "./create-finding.js";
import { getSeverityWeight } from "../risk/risk-engine.js";
import { hostsAreRelated } from "./host-relations.js";
import { SHORTENER_HOSTS } from "./shortener-hosts.js";

const FINDING_TYPE = "shortened-link";
const SEVERITY = "low";
const LISTED = new Set(SHORTENER_HOSTS);

function hostnameOf(value) {
  try {
    return new URL(value).hostname;
  } catch {
    return null;
  }
}

// The listed domain `hostname` is, or is a subdomain of; null when none.
// A lone top-level label is never looked up.
export function listedShortenerDomain(hostname, listed = LISTED) {
  const labels = String(hostname ?? "").toLowerCase().replace(/\.$/, "").split(".");
  for (let index = 0; index < labels.length - 1; index += 1) {
    const candidate = labels.slice(index).join(".");
    if (listed.has(candidate)) {
      return candidate;
    }
  }
  return null;
}

export function detectShortenedLink(link, context) {
  const url = link?.url;

  if (!url || (url.protocol !== "http:" && url.protocol !== "https:")) {
    return null;
  }
  if (typeof url.pathname !== "string" || url.pathname.length <= 1 || typeof url.hostname !== "string") {
    return null;
  }
  if (listedShortenerDomain(url.hostname) === null) {
    return null;
  }

  const page = context?.page;
  const pageHost = page ? hostnameOf(`${page.protocol}//${page.host}`) : null;
  if (pageHost && hostsAreRelated(url.hostname, pageHost)) {
    return null;
  }

  return createFinding(FINDING_TYPE, SEVERITY, getSeverityWeight(SEVERITY), [
    `The link goes to ${url.hostname}, which is on a public list of link-shortening services. Its address doesn't name the page it leads to.`
  ]);
}
