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
// Where the frame is on the screen, and where clicks go (decision 0037): its
// box from getBoundingClientRect(), viewport-relative; its computed opacity,
// visibility and pointer-events; and `coveredControls`, the tags of the
// links, buttons and fields whose centre the browser's hit test sends to the
// frame, from the overlay scanner's own hit tests (scanOverlays()'s
// controlsCovering). A hidden frame has a box of nothing. These are facts
// about the element in this document, the same ones the overlay scanner
// records for every element; nothing inside the frame is read.
//
// Depends on url-utils.js (toUrl, sanitizedHref), loaded earlier by
// manifest.json's content_scripts "js" array. Classic script, not an ES
// module -- see link-scanner.js.

// Read through Element.prototype, as the overlay scanner does. An <iframe>
// has no named children, but a test's fake frame is a plain object.
const readFrameBox = Element.prototype.getBoundingClientRect;

function describeIframeSource(iframe) {
  const url = toUrl(iframe.src || null);
  return url ? sanitizedHref(url) : null;
}

// One frame's observation. `coveredControls` comes from the hit tests: the
// page scan's for every frame, Inspect Mode's own for a selected one.
function observeIframe(iframe, coveredControls = []) {
  const box = readFrameBox.call(iframe);
  const styles = getComputedStyle(iframe);

  return {
    src: describeIframeSource(iframe),
    title: iframe.title,
    sandbox: Array.from(iframe.sandbox),
    hasSrcdoc: iframe.hasAttribute("srcdoc"),
    rect: { left: box.left, top: box.top, width: box.width, height: box.height },
    opacity: styles.opacity,
    visibility: styles.visibility,
    pointerEvents: styles.pointerEvents,
    coveredControls
  };
}

// `controlsCovering(frame)` gives the frame's covered controls; without it,
// none (a scan with no hit tests).
function scanIframes(controlsCovering = () => []) {
  const iframes = queryDocument("iframe");

  return iframes.map((iframe) => observeIframe(iframe, controlsCovering(iframe)));
}
