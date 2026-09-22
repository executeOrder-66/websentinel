// Link observation. Per docs/models.md's Observation contract and CLAUDE.md's
// scanner/detection separation: this collects facts about <a> elements and
// does not judge them. No risk score, no "external"/"suspicious" flags here --
// that interpretation belongs to detection/ (Phase 6).
//
// Per Lesson 10.4.1: the destination is now a structured URL observation
// (parsed via url-utils.js) rather than a raw href string, so later scanner
// and detection code can inspect protocol/hostname/pathname without
// re-parsing strings. The raw attribute is resolved against document.baseURI
// (not just read via link.href) so relative hrefs and any effect of a page's
// own <base> element are handled the same explicit way. A link with an
// unparseable href (e.g. "javascript:...") yields url: null rather than
// crashing the scan -- see url-utils.js.

import { parseUrl } from "./url-utils.js";

export function scanLinks() {
  const links = Array.from(document.querySelectorAll("a"));

  return links.map((link) => ({
    text: link.textContent.trim(),
    url: parseUrl(link.getAttribute("href"), document.baseURI)
  }));
}
