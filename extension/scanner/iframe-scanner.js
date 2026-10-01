// Iframe observation. Per docs/models.md's Observation contract and
// CLAUDE.md's scanner/detection separation rule: this collects structural
// facts about <iframe> elements in the current document and does not judge
// them. An iframe existing -- even a cross-origin or sandboxed one -- is not
// automatically suspicious; that interpretation belongs to detection/
// (Phase 6).
//
// Scope boundary (Lesson 10.3.4 §3, "`scanner/iframeScanner.js`"): this
// scanner observes the
// iframe ELEMENT in the current document. It does not recursively scan the
// embedded document -- that's a separate browsing context, often
// cross-origin, and out of scope for this pass.
//
// Privacy: `srcdoc` can contain an entire embedded document, so its full
// content is never collected -- only whether the attribute is present
// (hasSrcdoc), per Lesson 10.3.4 §4 ("Privacy: Structure, Not Secrets").
//
// `src` is stored through sanitizedHref() (url-utils.js), without
// credentials, query string or fragment: Lesson 10.4.1 §7 notes an embedded
// frame's `src` is "a common home for tokens", like a form's action. An
// iframe with no `src` (srcdoc-only, or not yet set) records null.
//
// Depends on url-utils.js (toUrl, sanitizedHref), loaded earlier by
// manifest.json's content_scripts "js" array. Classic script, not an ES
// module -- see link-scanner.js.

function describeIframeSource(iframe) {
  const url = toUrl(iframe.src || null);
  return url ? sanitizedHref(url) : null;
}

function scanIframes() {
  const iframes = Array.from(document.querySelectorAll("iframe"));

  return iframes.map((iframe) => ({
    src: describeIframeSource(iframe),
    title: iframe.title,
    sandbox: Array.from(iframe.sandbox),
    hasSrcdoc: iframe.hasAttribute("srcdoc")
  }));
}
