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
// `src`, by contrast, is stored as the browser returns it, query string
// included -- the known gap recorded in url-utils.js.

function scanIframes() {
  const iframes = Array.from(document.querySelectorAll("iframe"));

  return iframes.map((iframe) => ({
    src: iframe.src,
    title: iframe.title,
    sandbox: Array.from(iframe.sandbox),
    hasSrcdoc: iframe.hasAttribute("srcdoc")
  }));
}
