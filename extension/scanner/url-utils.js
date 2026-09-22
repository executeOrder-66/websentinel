// URL parsing utility. Per Lesson 10.4.1: this converts a URL string into
// structured components using the platform's URL API -- it does not decide
// whether a URL is safe or risky. That's a later concern (destination
// classification in 10.4.2, heuristics in 10.4.3, detection in Phase 6).
//
// Data minimization (Lesson 10.4.1 Sec. 13, 26-27): this deliberately does
// NOT return url.search, url.hash, url.username, or url.password. The full
// query string and fragment can carry sensitive values (tokens, identifiers,
// search terms), and URL credentials must never be collected at all (see
// CLAUDE.md hard boundary #1/#3) -- so only their presence is recorded
// (hasQuery, hasHash), never their content.

export function parseUrl(value, baseUrl) {
  // An element can have no href attribute at all (e.g. an <a> used as a
  // placeholder/anchor target). `new URL(null, ...)` would coerce that into
  // the literal string "null" and resolve it into a fabricated-looking URL
  // -- so absence is reported as null, not invented as a URL.
  if (value === null || value === undefined) {
    return null;
  }

  try {
    const url = new URL(value, baseUrl);

    return {
      href: url.href,
      protocol: url.protocol,
      hostname: url.hostname,
      port: url.port,
      pathname: url.pathname,
      hasQuery: url.search !== "",
      hasHash: url.hash !== ""
    };
  } catch (error) {
    return null;
  }
}
