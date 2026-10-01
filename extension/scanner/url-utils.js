// URL parsing utility. Per Lesson 10.4.1: this converts a URL string into
// structured components using the platform's URL API -- it does not decide
// whether a URL is safe or risky. That's a later concern (destination
// classification in 10.4.2, heuristics in 10.4.3, detection in Phase 6).
//
// Data minimization (Lesson 10.4.1 §3, "Credentials and Query Strings: What
// Not to Collect"): this deliberately does NOT return url.search, url.hash,
// url.username, or url.password as fields. The full query string and
// fragment can carry sensitive values (tokens, identifiers, search terms),
// and URL credentials must never be collected at all (see CLAUDE.md hard
// boundary #1/#3) -- so only their presence is recorded (hasQuery,
// hasHash), never their content.
//
// KNOWN GAP, found 2026-10-01 (docs/phases.md): the `href` field below is
// the full url.href, which still contains the credentials, query string and
// fragment the paragraph above says aren't collected. Lesson 10.4.1 §6
// builds its stored href from a copy with those removed; this file doesn't
// yet. Until it does, the claim above is true of the separate fields only.

// Builds a real URL object (or null), for callers that need URL-object
// properties this module's own plain-object shape deliberately omits (e.g.
// destination-classifier.js needs `.origin`, which parseUrl() below does
// not expose -- see that module for why).
function toUrl(value, baseUrl) {
  // An element can have no href/action attribute at all (e.g. an <a> used
  // as a placeholder/anchor target). `new URL(null, ...)` would coerce that
  // into the literal string "null" and resolve it into a fabricated-looking
  // URL -- so absence is reported as null, not invented as a URL.
  if (value === null || value === undefined) {
    return null;
  }

  try {
    return new URL(value, baseUrl);
  } catch (error) {
    return null;
  }
}

function parseUrl(value, baseUrl) {
  const url = toUrl(value, baseUrl);

  if (!url) {
    return null;
  }

  return {
    href: url.href,
    protocol: url.protocol,
    hostname: url.hostname,
    port: url.port,
    pathname: url.pathname,
    hasQuery: url.search !== "",
    hasHash: url.hash !== ""
  };
}
