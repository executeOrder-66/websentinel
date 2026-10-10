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

export function analyzeOverlaySignals(observation, viewport) {
  const opacity = parseOpacity(observation.opacity);
  const coverageRatio = coverageRatioOf(observation.rect, viewport);

  return {
    opacity,
    coverageRatio,
    // An unreadable opacity is NaN, and NaN < 0.1 is false: an observation
    // that can't be read doesn't count as transparent.
    nearlyTransparent: opacity < OVERLAY_THRESHOLDS.nearlyTransparentOpacity,
    acceptsPointerEvents: observation.pointerEvents !== "none",
    // Not one of the lesson's signals; added 2026-10-10 from a measurement
    // (decision 0003 §5). In Brave, a visibility: hidden layer over a
    // button let the click reach the button. Only "hidden" is excluded:
    // "collapse" wasn't measured, and a missing value (an older
    // observation) counts as visible, so the gap falls toward reporting.
    notHiddenByVisibility: observation.visibility !== "hidden",
    coversMostViewport: coverageRatio > OVERLAY_THRESHOLDS.coversMostViewportRatio
  };
}
