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
//
// "The current page" is location.href, as in that lesson's scanLinks(), not
// document.baseURI. The base URL decides where a relative href points; it
// says nothing about which page the user is on. A page can set
// <base href="https://other.example/"> (Lesson 10.11.1 §5, "Relative
// Actions and the Base URL"), and comparing against the base would then
// call every link into other.example same-origin. Until 2026-10-04 this
// scanner compared against the base (docs/phases.md).
//
// Per Lesson 10.4.3: `signals` lists structural URL heuristic hits (e.g.
// IP-address hostname, explicit port, special scheme) from url-heuristics.js.
// Like destination, these are explainable observations a later detection
// rule may combine -- never a suspicious/malicious flag by themselves. An
// empty array means no heuristic fired, not "confirmed safe."

// `hasDownloadAttribute` / `downloadFilename` record the <a download>
// attribute exactly as authored: whether it is present, and its value if it
// has a non-empty one (null otherwise). Whether the attribute actually takes
// effect -- MDN: "download only works for same-origin URLs, or the blob: and
// data: schemes" -- is interpretation, so it is left to detection/, which
// already has `destination` to decide it with. The value is page-authored
// markup, not user data, and never leaves the extension (CLAUDE.md hard
// boundaries #1-#3).

// `target` is the raw attribute value (null if absent). `rel` is the
// attribute split into lowercase tokens ([] if absent) -- rel keywords are
// matched case-insensitively and are whitespace-separated, so this is
// normalisation, not judgement. Whether a combination of the two means the
// opened page can reach back to this one is detection's call.
//
// `effectiveTarget` is the target the browser uses (decision 0028): HTML's
// "get an element's target" (WHATWG, "The base element", read 2026-11-26).
// The link's own target attribute if it has one, even an empty one; else
// the target of the first <base> element that has one; else null, meaning
// the link opens in this tab. A value holding an ASCII tab or newline and a
// "<" becomes "_blank", as the standard says.
//
// `targetsFrame` says whether that target is the name of a frame on this
// page (an <iframe> or <frame> with that name attribute, compared exactly).
// A link or form aimed there loads in the frame, with no new window and no
// access back: measured in Brave for a form (decision 0032 §2). Only this
// page's own frames are seen, by their name attribute; a name a frame's own
// script sets, or a tab another page named, isn't.

// Depends on url-utils.js (parseUrl, toUrl), destination-classifier.js
// (classifyDestination), and url-heuristics.js (analyzeUrl). These are
// classic scripts, not ES modules -- Chrome's content_scripts manifest key
// has no module option -- so manifest.json's "js" array loads them in
// dependency order into one shared isolated-world scope.

const TAB_OR_NEWLINE = /[\t\n\r]/;

// The first <base> element's target, or null when no <base> has one.
function pageBaseTarget() {
  const [base] = queryDocument("base[target]");
  return base ? base.getAttribute("target") : null;
}

// HTML's "get an element's target" from an element's own target (null when
// it has none) and the page's <base target>. Shared with form-scanner.js.
function effectiveTargetFrom(ownTarget, baseTarget) {
  let target = ownTarget;
  if (target === null) {
    target = baseTarget;
  }
  if (target !== null && TAB_OR_NEWLINE.test(target) && target.includes("<")) {
    target = "_blank";
  }
  return target;
}

function effectiveTargetOf(link, baseTarget) {
  return effectiveTargetFrom(link.getAttribute("target"), baseTarget);
}

// The names of this page's frames, from their name attribute. Shared with
// form-scanner.js.
function pageFrameNames() {
  return new Set(
    queryDocument("iframe[name], frame[name]").map((frame) => Element.prototype.getAttribute.call(frame, "name"))
  );
}

function namesFrame(target, frameNames) {
  return typeof target === "string" && target !== "" && frameNames.has(target);
}

// One link's observation. scanLinks() runs it on every link, and Inspect
// Mode on a selected one (decision 0007 §4), so the two can't disagree.
function observeLink(link, currentUrl, baseTarget = pageBaseTarget(), frameNames = pageFrameNames()) {
  const href = link.getAttribute("href");
  const destinationUrl = toUrl(href, documentBaseURI());

  const downloadValue = link.getAttribute("download");

  return {
    text: link.textContent.trim(),
    url: parseUrl(href, documentBaseURI()),
    destination: classifyDestination(currentUrl, destinationUrl),
    signals: analyzeUrl(destinationUrl),
    hasDownloadAttribute: link.hasAttribute("download"),
    downloadFilename: downloadValue ? downloadValue : null,
    target: link.getAttribute("target"),
    effectiveTarget: effectiveTargetOf(link, baseTarget),
    targetsFrame: namesFrame(effectiveTargetOf(link, baseTarget), frameNames),
    rel: (link.getAttribute("rel") ?? "")
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean)
  };
}

function scanLinks() {
  const currentUrl = toUrl(location.href);
  const baseTarget = pageBaseTarget();
  const frameNames = pageFrameNames();
  return queryDocument("a").map((link) => observeLink(link, currentUrl, baseTarget, frameNames));
}
