// Detection rule: possible-click-interception (decision 0003; Lesson 10.6.3
// §4, "The Detection Rule"). An element that is nearly transparent, is set
// to receive clicks, and is about as large as the visible page: the shape
// of a layer that could take a click the user meant for something beneath
// it.
//
// All three signals are required (overlay-analyzer.js), and the element
// must not be visibility: hidden, which Brave showed lets clicks through
// (decision 0003 §5, settled 2026-10-10). Any one of the three is
// ordinary: modals, cookie banners, menus, tooltips and drag layers are
// large, fixed or click-catching all the time (Lesson 10.6.1 §7, "Legitimate
// Overlays Are the Common Case"; Lesson 10.5.1 §4, "Why One Signal Is Rarely
// Enough"). Medium, as in the lesson. The hit-test step that can raise it
// to high comes next (decision 0003 §2).
//
// The reasons state the measured values (Lesson 10.6.2 §6) and describe
// layout, never intent: "An overlay is an observable condition, not proof of
// malicious intent" (Lesson 10.6.1 §1; CLAUDE.md hard boundary #4). The
// coverage reason says "area", not "covers": the lesson's ratio is the box's
// whole area over the viewport's, so a box that is off-screen or larger than
// the window still counts at its full size (decision 0003 §5).
//
// Takes one overlay observation and the scan's context, which carries the
// viewport size (scanner.js).

import { createFinding } from "./create-finding.js";
import { getSeverityWeight } from "../risk/risk-engine.js";
import { analyzeOverlaySignals } from "../analyzer/overlay-analyzer.js";

const FINDING_TYPE = "possible-click-interception";

function isViewport(viewport) {
  return Number.isFinite(viewport?.width) && Number.isFinite(viewport?.height);
}

function describeOpacity(opacity) {
  return opacity === 0
    ? "Its opacity is 0, so it can't be seen."
    : `Its opacity is ${opacity}, so it is nearly invisible.`;
}

export function detectClickInterception(overlay, context) {
  const viewport = context?.viewport;

  if (!overlay?.rect || !isViewport(viewport)) {
    return null;
  }

  const signals = analyzeOverlaySignals(overlay, viewport);

  if (
    !(signals.nearlyTransparent && signals.acceptsPointerEvents && signals.coversMostViewport) ||
    !signals.notHiddenByVisibility
  ) {
    return null;
  }

  const severity = "medium";

  return createFinding(FINDING_TYPE, severity, getSeverityWeight(severity), [
    // No article before the tag: "a" and "img" would need "an", "div" "a".
    `An element of type "${overlay.tagName}" has ${Math.round(signals.coverageRatio * 100)}% of the visible page's area.`,
    describeOpacity(signals.opacity),
    `It is set to receive clicks: its pointer-events value is "${overlay.pointerEvents}".`
  ]);
}
