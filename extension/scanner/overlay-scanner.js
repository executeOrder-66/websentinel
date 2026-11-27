// Overlay observation, for the click-interception rule (decision 0003;
// Lessons 10.6.1-10.6.4). For every element with a non-zero box it records
// what the rule needs and nothing else: the tag name, the computed opacity
// and pointer-events, and the box from getBoundingClientRect(). It decides
// nothing: "nearly transparent" and "covers most of the viewport" are
// signals, and computing them here would collapse the scanner/analyzer
// boundary (Lesson 10.6.2 §6, "Building a signal directly in the scanner").
//
// Scope, from Lesson 10.6.3 §2 ("The Overlay Scanner"):
//
//   - Only opacity, pointer-events, visibility and geometry. Not position,
//     z-index or display, which the rule doesn't use. Visibility was added
//     2026-10-10 (decision 0003 §5): the lesson leaves it out, but in Brave a
//     full-viewport layer with visibility: hidden let a click through to
//     the button underneath (docs/phases.md), so without it the rule
//     reports layers that can't catch anything.
//   - Zero-area elements are skipped: they can't cover anything.
//   - Computed style, never element.style, which holds only inline
//     declarations.
//   - Every other element is kept, however many there are. A cap ahead of
//     detection lets a page hide the entry that matters (decision 0003 §5,
//     after the 2026-10-09 submitter-cap test).
//
// Reads go through Element.prototype, as form-scanner.js does for forms. A
// <form> exposes its named controls as properties, so one containing
// <input name="getBoundingClientRect"> would make element.getBoundingClientRect()
// throw, ending a page-wide scan and hiding any overlay on the page (Lesson
// 10.6.3 §2, "Why two reads go through helpers"). getComputedStyle() is a
// function of window that takes the element, so it needs no helper.
//
// Classic script, not an ES module -- see link-scanner.js. The rect values
// are viewport-relative, as getBoundingClientRect() returns them.

const readTagName = Object.getOwnPropertyDescriptor(Element.prototype, "tagName").get;
const readBoundingBox = Element.prototype.getBoundingClientRect;
const nodeContains = Node.prototype.contains;
const readParentElement = Object.getOwnPropertyDescriptor(Node.prototype, "parentElement").get;
const readChildElementCount = Object.getOwnPropertyDescriptor(Element.prototype, "childElementCount").get;
const readChildNodes = Object.getOwnPropertyDescriptor(Node.prototype, "childNodes").get;

// The interactive elements whose centres are hit-tested (Lesson 10.6.2 §3:
// "a button, link, or form control"; 10.6.3 §8 names <a>, <button>,
// <input>). Selects and textareas are form controls too. Links without an
// href and hidden inputs aren't interactive.
const INTERACTIVE_SELECTOR = 'a[href], button, input:not([type="hidden" i]), select, textarea';

// Hit tests (decision 0003 §2, step 2; Lesson 10.6.3 §8, the stretch
// exercise). For each interactive element whose centre is inside the
// viewport, ask the browser which element a click there would go to
// (document.elementFromPoint(), Lesson 10.6.1 §6) and record which of the
// recorded overlay elements that is, as positions in `overlays`. That's
// the browser's own answer, an observation, not a judgment. WebSentinel's
// own panel is looked past (pageElementAt() below).
//
// The lesson runs this pass only for elements "whose core signals already
// look suspicious", but here that decision belongs to the analyzer in the
// service worker, so every control is tested instead. That's a few hundred
// calls on a large page.
//
// `coveredBy` lists the hit element and its ancestors that are recorded
// overlays, stopping at the first one that also contains the control: a
// shared ancestor like <body> isn't covering anything. [] means the click
// goes to the control itself or something inside it. A centre outside the
// viewport isn't tested, since elementFromPoint() can't answer there.
//
// Only the control's tag and those positions are kept: no text, no address.
// Node.prototype reads, like the Element.prototype ones above, keep a form
// with controls named "contains" or "parentElement" from breaking the walk
// (Lesson 10.11.1 §6 lists both among the members a named control
// replaces).
function coveringOverlayIndices(hit, control, indexOf) {
  if (nodeContains.call(control, hit)) {
    return [];
  }

  const indices = [];

  for (let element = hit; element !== null; element = readParentElement.call(element)) {
    if (nodeContains.call(element, control)) {
      break;
    }

    if (indexOf.has(element)) {
      indices.push(indexOf.get(element));
    }
  }

  return indices;
}

// The element a click at (x, y) would go to on the page itself (decision
// 0020). While Inspect Mode is on, WebSentinel's panel lies over part of the
// page, and elementFromPoint() answers with the panel's host there. The
// panel isn't the page (scanner/extension-ui.js), so the answer is the first
// element under the point that isn't WebSentinel's own: what the browser
// would hit with the panel gone. elementsFromPoint() lists only elements
// that could be hit, the topmost first, and is asked only when the first
// answer is WebSentinel's own, so a scan with no panel makes no extra call.
// Null when nothing else is there, as when the browser can't answer.
function pageElementAt(x, y) {
  const hit = documentElementAt(x, y);

  if (hit === null || !isExtensionElement(hit)) {
    return hit;
  }

  return documentElementsAt(x, y).find((element) => !isExtensionElement(element)) ?? null;
}

function scanHitTests(indexOf) {
  const hitTests = [];

  for (const control of queryDocument(INTERACTIVE_SELECTOR)) {
    const box = readBoundingBox.call(control);
    const x = box.left + box.width / 2;
    const y = box.top + box.height / 2;

    if (!(box.width > 0 && box.height > 0) || x < 0 || y < 0 || x >= window.innerWidth || y >= window.innerHeight) {
      continue;
    }

    const hit = pageElementAt(x, y);

    hitTests.push({
      tagName: readTagName.call(control).toLowerCase(),
      coveredBy: hit ? coveringOverlayIndices(hit, control, indexOf) : null
    });
  }

  return hitTests;
}

// One element's overlay observation, or null for a zero-area element,
// which can't cover anything. scanOverlays() runs it on every element, and
// Inspect Mode on a selected one (decision 0007 §4).
function observeOverlay(element) {
  const box = readBoundingBox.call(element);

  if (!(box.width > 0 && box.height > 0)) {
    return null;
  }

  const styles = getComputedStyle(element);

  return {
    tagName: readTagName.call(element).toLowerCase(),
    opacity: styles.opacity,
    pointerEvents: styles.pointerEvents,
    visibility: styles.visibility,
    rect: { left: box.left, top: box.top, width: box.width, height: box.height }
  };
}

// What an element draws (decision 0003 §5a), for the overlay rule's
// "draws nothing" signal. Facts only: its background colour as computed,
// and whether it has a background image, border, outline, box shadow,
// backdrop filter, ::before or ::after content, child elements, or text of
// its own. Read for the few elements the hit tests show taking a control's
// clicks (withPaint below), not for every element: that keeps the scan
// small, and the two pseudo-element reads cheap.
function observePaint(element) {
  const styles = getComputedStyle(element);
  const drawnSide = (side) =>
    !["none", "hidden"].includes(styles[`border${side}Style`]) && Number.parseFloat(styles[`border${side}Width`]) > 0;
  const pseudoContent = (which) => !["none", "normal", ""].includes(getComputedStyle(element, which).content);
  const ownText = Array.from(readChildNodes.call(element)).some(
    (node) => node.nodeType === Node.TEXT_NODE && node.nodeValue.trim() !== ""
  );

  return {
    backgroundColor: styles.backgroundColor,
    hasBackgroundImage: styles.backgroundImage !== "none",
    hasBorder: ["Top", "Right", "Bottom", "Left"].some(drawnSide),
    hasOutline: styles.outlineStyle !== "none" && Number.parseFloat(styles.outlineWidth) > 0,
    hasBoxShadow: styles.boxShadow !== "none",
    hasBackdropFilter: (styles.backdropFilter ?? "none") !== "none",
    hasPseudoContent: pseudoContent("::before") || pseudoContent("::after"),
    childElementCount: readChildElementCount.call(element),
    hasText: ownText
  };
}

// Adds `paint` to each overlay observation a hit test names: the elements
// the browser would send a link's, button's or field's click to.
// `elements[i]` is overlay i's element.
function withPaint(overlays, elements, hitTests) {
  const intercepting = new Set(hitTests.flatMap((hitTest) => hitTest.coveredBy ?? []));

  for (const index of intercepting) {
    overlays[index].paint = observePaint(elements[index]);
  }
  return overlays;
}

// The tags of the controls whose hit test names overlay `index`: the click
// at their centre would go to that element, or into it. [] for an element
// that isn't an overlay (no box).
function controlsCoveredBy(index, hitTests) {
  if (!Number.isInteger(index)) {
    return [];
  }
  return hitTests.filter((hitTest) => Array.isArray(hitTest.coveredBy) && hitTest.coveredBy.includes(index)).map((hitTest) => hitTest.tagName);
}

// Returns both lists: `overlays`, one observation per element with a box,
// and `hitTests`, which refer to overlays by position. `controlsCovering`
// gives an element's covered controls from those hit tests, for the frame
// list (decision 0037); it holds the page's elements, so it's never sent.
function scanOverlays(elements) {
  const overlays = [];
  const observed = [];
  const indexOf = new Map();

  for (const element of elements) {
    const observation = observeOverlay(element);

    if (observation === null) {
      continue;
    }

    indexOf.set(element, overlays.length);
    overlays.push(observation);
    observed.push(element);
  }

  const hitTests = scanHitTests(indexOf);
  return {
    overlays: withPaint(overlays, observed, hitTests),
    hitTests,
    controlsCovering: (element) => controlsCoveredBy(indexOf.get(element), hitTests)
  };
}

// The page's hit tests with one element as overlay 0: which controls'
// clicks it would take (Inspect Mode, decision 0007 §4).
function hitTestsAgainst(element) {
  return scanHitTests(new Map([[element, 0]]));
}
