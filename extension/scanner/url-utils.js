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
// That includes `href`. url.href carries all of it -- Lesson 10.4.1 §3:
// "Any stored field built from `url.href` as-is quietly collects everything
// this section says not to." So the stored href comes from
// sanitizedHref(), which clears credentials, query and fragment on a copy,
// the same approach as the lesson's describeUrl() (§6). Until 2026-10-01
// this file stored url.href unchanged while this comment claimed otherwise
// (docs/phases.md).
//
// The path is kept: the download rule needs a file name's extension. For
// non-http(s) schemes the "path" is the whole payload -- a javascript:
// URL's code, a data: URL's content -- and that is kept too, as the
// lesson's version also does. Recorded as an open question in
// docs/phases.md rather than decided here.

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

// The URL with credentials, query string and fragment removed, for storing.
// Works on a copy, so the URL object callers hold (destination-classifier.js
// needs its `.origin`) is untouched. Clearing these on schemes that have
// no host or query (mailto:, javascript:, data:, blob:) is a harmless
// no-op or strips just the query/fragment; it doesn't throw.
function sanitizedHref(url) {
  const copy = new URL(url.href);
  copy.username = "";
  copy.password = "";
  copy.search = "";
  copy.hash = "";
  return copy.href;
}

function parseUrl(value, baseUrl) {
  const url = toUrl(value, baseUrl);

  if (!url) {
    return null;
  }

  return {
    href: sanitizedHref(url),
    protocol: url.protocol,
    hostname: url.hostname,
    port: url.port,
    pathname: url.pathname,
    hasQuery: url.search !== "",
    hasHash: url.hash !== "",
    hasUrlCredentials: url.username !== "" || url.password !== ""
  };
}
