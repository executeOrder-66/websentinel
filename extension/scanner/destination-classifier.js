// Destination classification. Per Lesson 10.4.2: this organizes the
// relationship between a reference URL (the current page) and a destination
// URL into neutral, observable categories -- it does not decide that a
// destination is safe or malicious. A cross-origin destination is common and
// legitimate; a same-origin destination is not proof of safety either. See
// CLAUDE.md's scanner/detection separation rule -- classification, like
// scanning, stops at "what is this," not "should I worry about this."
//
// Deliberately independent of the DOM: this takes URL objects in and returns
// a plain classification object out, so it stays reusable for links, forms,
// or any other destination-producing element the scanner grows to cover.
//
// Categories, in the order checked:
//   "invalid"        -- destinationUrl couldn't be parsed (see url-utils.js)
//   "special-scheme"  -- not http(s), e.g. mailto:, tel:, javascript:
//   "same-origin"     -- scheme + hostname + port all match the current page
//   "cross-origin"    -- an http(s) destination whose origin differs
//
// Origin (scheme+hostname+port) is the comparison unit, not hostname alone
// -- https://example.com and https://example.com:8443 are different origins
// despite sharing a hostname, and http://example.com vs. https://example.com
// differ by scheme. Same-origin is also not the same claim as "same site":
// https://example.com and https://sub.example.com are cross-origin here,
// deliberately, per Lesson 10.4.2 §2 ("Origin Is the Comparison Unit":
// "Don't redefine 'same-origin' to mean 'same registrable domain'") -- this
// project does not invent a registrable-domain concept the browser's own
// origin model doesn't have.

function classifyDestination(currentUrl, destinationUrl) {
  if (!destinationUrl) {
    return {
      category: "invalid",
      isHttp: false,
      sameOrigin: false
    };
  }

  const isHttp =
    destinationUrl.protocol === "http:" || destinationUrl.protocol === "https:";

  if (!isHttp) {
    return {
      category: "special-scheme",
      isHttp: false,
      sameOrigin: false
    };
  }

  const sameOrigin = currentUrl.origin === destinationUrl.origin;

  return {
    category: sameOrigin ? "same-origin" : "cross-origin",
    isHttp: true,
    sameOrigin
  };
}
