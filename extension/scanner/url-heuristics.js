// URL heuristics. Per Lesson 10.4.3: these inspect an already-parsed URL
// object for observable structural properties that MAY warrant a closer
// look -- never a maliciousness verdict on their own. Each detector answers
// "what is observably unusual here?", not "is this dangerous?"; combining
// evidence into anything resembling a verdict is the risk engine's job
// (Phase 6), not this module's.
//
// Every detector here follows the same shape: accept a URL object, return
// either `null` (nothing to report) or a small `{ type, reason }` signal
// explaining exactly what was observed. None of them inspect the DOM,
// touch the network, or read anything beyond the URL object's own
// properties -- see CLAUDE.md's scanner/detection separation rule, which
// applies here just as much as it does to the page scanners.
//
// Thresholds (LONG_HOSTNAME_THRESHOLD, DEEP_HOSTNAME_THRESHOLD) are
// explicit heuristic design choices, not universal safe/unsafe boundaries
// -- per Lesson 10.4.3 §2 ("heuristic design choices, tunable later, not
// universal boundaries") and §8 ("Treating a threshold as a universal
// law"), they exist so a signal fires on
// genuinely unusual structure rather than on every hostname.

const LONG_HOSTNAME_THRESHOLD = 50;
const DEEP_HOSTNAME_THRESHOLD = 5;

function detectIpAddress(url) {
  const isIPv4 = /^\d{1,3}(\.\d{1,3}){3}$/.test(url.hostname);

  if (!isIPv4) {
    return null;
  }

  return {
    type: "ip-address-hostname",
    reason: `The link goes to a numeric address (${url.hostname}) instead of a named site.`
  };
}

function detectExplicitPort(url) {
  if (url.port === "") {
    return null;
  }

  return {
    type: "explicit-port",
    reason: `The address names a port (${url.port}), which ordinary site addresses usually don't.`
  };
}

function detectLongHostname(url) {
  if (url.hostname.length <= LONG_HOSTNAME_THRESHOLD) {
    return null;
  }

  return {
    type: "long-hostname",
    reason: `The site name is unusually long (${url.hostname.length} characters).`
  };
}

function detectDeepHostname(url) {
  const labelCount = url.hostname.split(".").length;

  if (labelCount <= DEEP_HOSTNAME_THRESHOLD) {
    return null;
  }

  return {
    type: "deep-hostname",
    reason: `The site name has ${labelCount} dot-separated parts.`
  };
}

function detectPunycodeHostname(url) {
  const hasPunycode = url.hostname
    .toLowerCase()
    .split(".")
    .some((label) => label.startsWith("xn--"));

  if (!hasPunycode) {
    return null;
  }

  return {
    type: "punycode-hostname",
    reason: 'The site name is spelled with a special encoding (it contains "xn--"), which can make it look like a different site.'
  };
}

function detectSpecialScheme(url) {
  if (url.protocol === "http:" || url.protocol === "https:") {
    return null;
  }

  return {
    type: "special-url-scheme",
    reason: `The link isn't an ordinary web address: it starts with "${url.protocol}".`
  };
}

// Runs every detector above and returns only the signals that fired, in a
// fixed order, so callers get a flat, explainable list rather than a
// combined score. Per Lesson 10.4.3 §5 ("Why `analyzeUrl()` Is Not a Risk
// Engine"): this deliberately stops at
// "here are the signals" -- it does not weight, sum, or otherwise turn
// signal count into a risk score. Detectors run in the order defined here
// (IP address, explicit port, long hostname, deep hostname, punycode,
// special scheme), matching the order of the lesson's analyzeUrl() (§2).
const DETECTORS = [
  detectIpAddress,
  detectExplicitPort,
  detectLongHostname,
  detectDeepHostname,
  detectPunycodeHostname,
  detectSpecialScheme
];

function analyzeUrl(url) {
  // A missing or unparseable destination (url-utils.js's toUrl() returns
  // null for those) has nothing to analyze -- report no signals rather
  // than crashing on url.hostname of null.
  if (!url) {
    return [];
  }

  return DETECTORS.map((detect) => detect(url)).filter(
    (signal) => signal !== null
  );
}
