// Link observation. Per docs/models.md's Observation contract and CLAUDE.md's
// scanner/detection separation: this collects facts about <a> elements and
// does not judge them. No risk score, no "external"/"suspicious" flags here --
// that interpretation belongs to detection/ (Phase 6).
//
// Per Lesson 10.4.1: `url` is a structured URL observation (parsed via
// url-utils.js) rather than a raw href string, so later scanner and
// detection code can inspect protocol/hostname/pathname without re-parsing
// strings. The raw attribute is resolved against document.baseURI (not just
// read via link.href) so relative hrefs and any effect of a page's own
// <base> element are handled the same explicit way. A link with a missing
// or unparseable href yields url: null rather than crashing the scan or
// inventing a URL -- see url-utils.js.
//
// Per Lesson 10.4.2: `destination` classifies the link's relationship to
// the current page (same-origin/cross-origin/special-scheme/invalid) using
// destination-classifier.js. This is still classification, not detection --
// "cross-origin" is a fact, not a warning. See that module for why.

import { parseUrl, toUrl } from "./url-utils.js";
import { classifyDestination } from "./destination-classifier.js";

export function scanLinks() {
  const links = Array.from(document.querySelectorAll("a"));
  const currentUrl = toUrl(document.baseURI);

  return links.map((link) => {
    const href = link.getAttribute("href");

    return {
      text: link.textContent.trim(),
      url: parseUrl(href, document.baseURI),
      destination: classifyDestination(currentUrl, toUrl(href, document.baseURI))
    };
  });
}
