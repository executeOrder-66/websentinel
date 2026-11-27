// Detection rule: other-site-frame-over-page (decision 0037, flag F9's
// frames; MVP line 10, "Basic suspicious iframe analysis"). A frame whose
// address is on another site, that covers most of the window, that can be
// seen and take clicks, and that the browser's hit test shows lying over
// this page's own links, buttons or fields.
//
// What the overlay rule can't see (Lesson 11.2.5 §3 ("Large Hidden
// Iframes"): "`f6` is what the rule cannot see: a full-viewport frame at
// full opacity takes every click").
// From outside, WebSentinel can't tell a frame showing another site's page
// from one whose page draws nothing, so the controls show through and every
// press goes into the frame: nothing inside a frame is read. Both look the
// same here, as does a cookie or sign-in dialog from another service, the
// common case (decision 0037 §2: on 15 front pages, the one such frame was
// the site's own consent dialog). So it's Medium (§3b), and the reasons
// state the address the page gave the frame, how much of the window it
// covers and where clicks go, never what the frame shows (CLAUDE.md hard
// boundary #4).
//
// All of these, from the frame observation (scanner/iframe-scanner.js):
//   - another site: an http(s) address whose host isn't the page's, a
//     subdomain of it or its parent (host-relations.js, as the form rule
//     uses it). A frame with srcdoc shows the page's own text, whatever its
//     src says; about:blank and data: frames are the page's own too;
//   - it covers more than 70% of the window, counting only the part of its
//     box inside the window (§3a: the overlay rule's threshold, but not its
//     whole-box ratio, so a frame moved off the window covers nothing);
//   - opacity 0.1 or more: below that it's the overlay rule's (a frame never
//     "draws nothing" there), so no frame gets both. An unreadable opacity
//     counts for nothing, as there;
//   - not visibility: hidden, and not pointer-events: none;
//   - at least one link's, button's or field's centre, by the browser's hit
//     test, sends its click to the frame (§3c). A big video or map beside
//     the controls isn't reported, nor is a page that is only a frame.
//
// The box is the frame's own, so a parent that clips it (overflow, a clip
// path) isn't taken into account; the hit test still has to find the frame
// over a control. Takes one frame observation and the scan's context (the
// page and the viewport).

import { createFinding } from "./create-finding.js";
import { getSeverityWeight } from "../risk/risk-engine.js";
import { OVERLAY_THRESHOLDS } from "../analyzer/overlay-analyzer.js";
import { hostsAreRelated } from "./host-relations.js";
import { describeControls, controlTagsOnly } from "./element-words.js";

const FINDING_TYPE = "other-site-frame-over-page";
const SEVERITY = "medium";

function hostnameOf(value) {
  try {
    return new URL(value).hostname;
  } catch {
    return null;
  }
}

// The host of the frame's address when it's another site's page: http(s),
// and no srcdoc. Null otherwise.
function frameHost(frame) {
  if (frame.hasSrcdoc !== false || typeof frame.src !== "string") {
    return null;
  }
  let url;
  try {
    url = new URL(frame.src);
  } catch {
    return null;
  }
  return url.protocol === "http:" || url.protocol === "https:" ? url.hostname || null : null;
}

// The share of the window the box covers, counting only the part inside it.
// Null when the box or the window can't be read.
export function shareOfWindowCovered(rect, viewport) {
  const numbers = [rect?.left, rect?.top, rect?.width, rect?.height, viewport?.width, viewport?.height];
  if (!numbers.every(Number.isFinite) || !(viewport.width > 0 && viewport.height > 0)) {
    return null;
  }
  const width = Math.min(rect.left + rect.width, viewport.width) - Math.max(rect.left, 0);
  const height = Math.min(rect.top + rect.height, viewport.height) - Math.max(rect.top, 0);
  return width > 0 && height > 0 ? (width * height) / (viewport.width * viewport.height) : 0;
}

// The computed opacity as a number, NaN when it can't be read (a blank
// string isn't 0), as analyzer/overlay-analyzer.js reads it.
function parseOpacity(value) {
  return typeof value === "string" && value.trim() !== "" ? Number(value) : NaN;
}

export function detectOtherSiteFrameOverPage(frame, context) {
  if (frame === null || typeof frame !== "object") {
    return null;
  }

  const page = context?.page;
  const pageHost = page ? hostnameOf(`${page.protocol}//${page.host}`) : null;
  const host = frameHost(frame);

  if (!pageHost || !host || hostsAreRelated(host, pageHost)) {
    return null;
  }

  const share = shareOfWindowCovered(frame.rect, context?.viewport);
  const opacity = parseOpacity(frame.opacity);
  const controls = controlTagsOnly(Array.isArray(frame.coveredControls) ? frame.coveredControls : []);

  if (
    !(share > OVERLAY_THRESHOLDS.coversMostViewportRatio) ||
    !(opacity >= OVERLAY_THRESHOLDS.nearlyTransparentOpacity) ||
    frame.visibility === "hidden" ||
    frame.pointerEvents === "none" ||
    controls.length === 0
  ) {
    return null;
  }

  // Rounded down, so it never says more of the window than was measured.
  const reasons = [
    `A frame from ${host} covers ${Math.floor(share * 100)}% of the window.`,
    `Clicking the middle of ${describeControls(controls)} on this page would hit the frame instead.`
  ];

  return createFinding(FINDING_TYPE, SEVERITY, getSeverityWeight(SEVERITY), reasons);
}
