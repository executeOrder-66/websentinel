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
// Enough"). Medium, as in the lesson.
//
// High when the browser's own hit test confirms it: at the centre of at
// least one link, button or form field, a click would go to this element
// instead (Lesson 10.6.3 §8, the stretch exercise; decision 0003 §2, step
// 2). Without that, a transparent layer underneath the content, or one
// scrolled out of view, matches the three signals but intercepts nothing
// at scan time; the 2026-10-10 smoke test showed both. Those stay medium.
//
// The reasons state the measured values (Lesson 10.6.2 §6) and describe
// layout, never intent: "An overlay is an observable condition, not proof of
// malicious intent" (Lesson 10.6.1 §1; CLAUDE.md hard boundary #4). The
// coverage reason says "area", not "covers": the lesson's ratio is the box's
// whole area over the viewport's, so a box that is off-screen or larger than
// the window still counts at its full size (decision 0003 §5).
//
// Takes one overlay observation, the scan's context (the viewport size and
// the hit tests, from scanner.js), and the observation's position in the
// overlay list, which the hit tests refer to.

import { createFinding } from "./create-finding.js";
import { getSeverityWeight } from "../risk/risk-engine.js";
import { analyzeOverlaySignals } from "../analyzer/overlay-analyzer.js";
import { describeElement } from "./element-words.js";

const FINDING_TYPE = "possible-click-interception";

function isViewport(viewport) {
  return Number.isFinite(viewport?.width) && Number.isFinite(viewport?.height);
}

const CONTROL_KINDS = [
  ["link", "links", (tag) => tag === "a"],
  ["button", "buttons", (tag) => tag === "button"],
  ["form field", "form fields", (tag) => tag === "input" || tag === "select" || tag === "textarea"]
];

// ["a", "a", "button"] -> "2 links and 1 button".
function describeControls(tags) {
  const parts = CONTROL_KINDS.map(([singular, plural, matches]) => {
    const count = tags.filter(matches).length;
    return count === 0 ? null : `${count} ${count === 1 ? singular : plural}`;
  }).filter(Boolean);

  return parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`;
}

function describeOpacity(opacity) {
  return opacity === 0 ? "It's fully see-through (opacity 0)." : `It's almost fully see-through (opacity ${opacity}).`;
}

export function detectClickInterception(overlay, context, index) {
  const viewport = context?.viewport;

  if (!overlay?.rect || !isViewport(viewport)) {
    return null;
  }

  const signals = analyzeOverlaySignals(overlay, viewport, { index, hitTests: context.hitTests });

  // Only tags the hit tests name as links, buttons or form fields are
  // counted; the scanner's selector allows nothing else.
  const intercepted = signals.interceptedControls.filter((tag) =>
    CONTROL_KINDS.some(([, , matches]) => matches(tag))
  );

  // Invisible by opacity, or (decision 0003 §5a) by drawing nothing at all,
  // and the latter only when the hit test confirms it takes a control's
  // clicks: an empty full-window container is otherwise ordinary.
  const invisible = signals.nearlyTransparent || (signals.drawsNothing && intercepted.length > 0);

  if (!(invisible && signals.acceptsPointerEvents && signals.coversMostViewport) || !signals.notHiddenByVisibility) {
    return null;
  }

  const reasons = [
    // "As large as", not "covers": the area may lie partly off screen.
    `An element (${describeElement(overlay.tagName)}) is as large as ${Math.round(signals.coverageRatio * 100)}% of the visible page.`,
    signals.nearlyTransparent
      ? describeOpacity(signals.opacity)
      : "It draws nothing you can see: its background is transparent, and it has no image, border, text or other content.",
    "It's set to receive clicks."
  ];

  if (intercepted.length > 0) {
    reasons.push(
      `Clicking the middle of ${describeControls(intercepted)} on this page would hit this layer instead.`
    );
  }

  const severity = intercepted.length > 0 ? "high" : "medium";

  return createFinding(FINDING_TYPE, severity, getSeverityWeight(severity), reasons);
}
