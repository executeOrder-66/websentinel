// Turns one overlay observation (scanner/overlay-scanner.js) into the three
// signals Lesson 10.6.2 §2 ("The Core Overlay Signals") defines. Plain data
// in, plain data out: it never touches the DOM, which is what lets it be
// tested with plain numbers (Lesson 10.6.3 §3; Lesson 10.6.4 §6, "Testing
// Pure Logic Without a Browser").
//
// This is the repo's first analyzer/ file. docs/architecture.md keeps that
// directory "only if/when interpretation logic needs its own layer", and the
// overlay lessons give it one: signals are computed here, and whether they
// add up to a finding is decided in detection/ (Lesson 10.6.2 §5, "Signals
// Are Not Findings"). It runs in the service worker as an ES module, beside
// detection/, as every rule here does (docs/lesson-map.md).
//
// The thresholds are the lesson's starting values, named rather than inline
// (Lesson 10.6.2 §4, "Avoiding Magic Numbers"). The lesson calls each "a
// heuristic design decision, not a universal security boundary".
//
// The signals object keeps the measured values it came from (opacity,
// coverageRatio), so the finding can state them (Lesson 10.6.2 §6).

export const OVERLAY_THRESHOLDS = Object.freeze({
  // nearlyTransparent: opacity strictly below this.
  nearlyTransparentOpacity: 0.1,
  // coversMostViewport: box area / viewport area strictly above this.
  coversMostViewportRatio: 0.7
});

// The lesson's coverage ratio (Lesson 10.6.1 §4): the box's whole area over
// the viewport's. An element scrolled off-screen counts at its full size;
// whether to use only the part inside the viewport instead is an open
// question (decision 0003 §5), pinned in tests until it's settled.
function coverageRatioOf(rect, viewport) {
  const viewportArea = viewport.width * viewport.height;

  if (!(viewportArea > 0)) {
    return 0;
  }

  return (rect.width * rect.height) / viewportArea;
}

// The computed opacity as a number, or NaN when it can't be read. A blank
// string is unreadable, not 0: Number("") is 0, which would read as fully
// transparent. A browser always reports a value ("1" by default), so this
// only matters for a malformed observation.
function parseOpacity(value) {
  return typeof value === "string" && value.trim() !== "" ? Number(value) : NaN;
}

// The tags of the interactive elements whose centre the browser would send
// to this overlay instead (scanner/overlay-scanner.js `hitTests`, which
// refer to overlays by position). A hit test that couldn't run (coveredBy
// null) counts for nothing.
function interceptedControlsOf(index, hitTests) {
  if (!Number.isInteger(index) || !Array.isArray(hitTests)) {
    return [];
  }

  return hitTests
    .filter((hitTest) => Array.isArray(hitTest?.coveredBy) && hitTest.coveredBy.includes(index))
    .map((hitTest) => hitTest.tagName);
}

// Plain containers, which draw nothing of their own. An <img>, <video>,
// <canvas>, <iframe>, <svg> or form control draws its own content, so it
// never counts as drawing nothing.
const PLAIN_CONTAINERS = new Set([
  "div", "span", "a", "section", "article", "aside", "main", "header", "footer",
  "nav", "ins", "p", "ul", "ol", "li", "form", "figure", "label"
]);

// The alpha of a computed colour: "transparent" is 0, "rgba(r, g, b, a)" and
// "rgb(r g b / a)" give a, and any other form is 1. A form not recognised
// counts as drawn, so the gap falls toward not reporting.
function alphaOf(color) {
  if (color === "transparent") {
    return 0;
  }
  const match = /^rgba?\(([^)]*)\)$/.exec(String(color ?? "").trim());
  if (!match) {
    return 1;
  }
  const slash = match[1].split("/");
  const parts = slash.length === 2 ? [slash[1]] : match[1].split(",").slice(3);
  if (parts.length === 0) {
    return 1;
  }
  const value = parts[0].trim();
  const alpha = value.endsWith("%") ? Number.parseFloat(value) / 100 : Number.parseFloat(value);
  return Number.isFinite(alpha) ? alpha : 1;
}

// Decision 0003 §5a: a plain container whose paint facts show nothing
// drawn. Without paint facts (the element took no control's clicks) it's
// false.
function drawsNothingFrom(observation) {
  const paint = observation.paint;
  return (
    paint != null &&
    PLAIN_CONTAINERS.has(observation.tagName) &&
    alphaOf(paint.backgroundColor) === 0 &&
    paint.hasBackgroundImage === false &&
    paint.hasBorder === false &&
    paint.hasOutline === false &&
    paint.hasBoxShadow === false &&
    paint.hasBackdropFilter === false &&
    paint.hasPseudoContent === false &&
    paint.childElementCount === 0 &&
    paint.hasText === false
  );
}

// `index` is this observation's position in the scan's overlay list, and
// `hitTests` the scan's hit tests. Both are optional: without them,
// hitTestMismatch is false.
export function analyzeOverlaySignals(observation, viewport, { index, hitTests } = {}) {
  const opacity = parseOpacity(observation.opacity);
  const coverageRatio = coverageRatioOf(observation.rect, viewport);
  const interceptedControls = interceptedControlsOf(index, hitTests);

  return {
    opacity,
    coverageRatio,
    // An unreadable opacity is NaN, and NaN < 0.1 is false: an observation
    // that can't be read doesn't count as transparent.
    nearlyTransparent: opacity < OVERLAY_THRESHOLDS.nearlyTransparentOpacity,
    // Invisible another way: it draws nothing at all (decision 0003 §5a).
    drawsNothing: drawsNothingFrom(observation),
    acceptsPointerEvents: observation.pointerEvents !== "none",
    // Not one of the lesson's signals; added 2026-10-10 from a measurement
    // (decision 0003 §5). In Brave, a visibility: hidden layer over a
    // button let the click reach the button. Only "hidden" is excluded:
    // "collapse" wasn't measured, and a missing value (an older
    // observation) counts as visible, so the gap falls toward reporting.
    notHiddenByVisibility: observation.visibility !== "hidden",
    coversMostViewport: coverageRatio > OVERLAY_THRESHOLDS.coversMostViewportRatio,
    // Lesson 10.6.2 §3's relationship signals. The browser delivering a
    // control's click to this element at the control's centre is the
    // hit-test mismatch, and it implies the overlap (the lesson's other
    // signal), so that isn't computed separately.
    interceptedControls,
    hitTestMismatch: interceptedControls.length > 0
  };
}
