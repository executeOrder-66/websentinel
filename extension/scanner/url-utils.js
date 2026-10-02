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
// The path is kept: the download rule needs a file name's extension. Two
// schemes are different, because their "path" is a payload rather than a
// location (decided 2026-10-03, docs/phases.md):
//
// - data: URLs keep only their media type ("text/plain;base64"). The
//   content is never needed -- the download rule reads a data: link's
//   suggested file name, not its bytes.
// - javascript: URLs keep their code, capped at MAX_SCRIPT_URL_CODE_LENGTH,
//   because detection needs it to tell a do-nothing placeholder
//   (javascript:void(0)) from code that runs. The code is taken from the
//   whole href, not url.pathname: the URL parser files anything after a
//   "?" or "#" under search and hash even here, so pathname alone would
//   cut javascript:void(0)?0:alert(1) down to a harmless-looking "void(0)".
//   `pathTruncated` records that the cap cut the code, so detection never
//   mistakes the first 100 characters of a long script for a placeholder.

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

const MAX_SCRIPT_URL_CODE_LENGTH = 100;

// Everything after "javascript:" -- including what the parser calls search
// and hash, which for a script URL are part of the code.
function scriptUrlCode(url) {
  return url.href.slice(url.protocol.length);
}

function storedPath(url) {
  if (url.protocol === "javascript:") {
    return scriptUrlCode(url).slice(0, MAX_SCRIPT_URL_CODE_LENGTH);
  }

  if (url.protocol === "data:") {
    return url.pathname.split(",")[0];
  }

  return url.pathname;
}

// The URL with credentials, query string and fragment removed, for storing.
// Works on a copy, so the URL object callers hold (destination-classifier.js
// needs its `.origin`) is untouched. Clearing these on schemes that have
// no host or query (mailto:, javascript:, data:, blob:) is a harmless
// no-op or strips just the query/fragment; it doesn't throw.
function sanitizedHref(url) {
  if (url.protocol === "javascript:" || url.protocol === "data:") {
    return `${url.protocol}${storedPath(url)}`;
  }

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
    pathname: storedPath(url),
    pathTruncated:
      url.protocol === "javascript:" &&
      scriptUrlCode(url).length > MAX_SCRIPT_URL_CODE_LENGTH,
    hasQuery: url.search !== "",
    hasHash: url.hash !== "",
    hasUrlCredentials: url.username !== "" || url.password !== ""
  };
}
