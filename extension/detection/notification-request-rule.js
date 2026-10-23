// Detection rule: notification-permission-request (decision 0011 §4). The
// page called Notification.requestPermission() or pushManager.subscribe(),
// the calls that bring up the browser's "wants to show notifications"
// prompt. Takes one entry of the scan's `notificationRequests` list
// (scanner/notification-request-observer.js) and the site's permission
// from the context.
//
// Not in the course: Lesson 10.12.1 §6 measured how to see the request and
// left whether to; decision 0011 does it. Asking is always reported,
// because it's the fact the person wants before choosing in the prompt.
// The severity says how it asked:
//
//   - low, before any press, or not within the window of one, or within it
//     after a press on anything but an Allow-type control with pretext
//     wording;
//   - medium, within the window of a press on an Allow-type control with
//     pretext wording beside it: the order of Lesson 10.12.1 §4's lure,
//     wording, a press on the page's own Allow, then the real prompt. A
//     legitimate pre-prompt worded "to continue receiving updates" gets it
//     too (Lesson 10.12.2 §7). A judgment, to revisit after real sites.
//
// The reasons give the timing, never a cause (decision 0008 rule 3):
// "within 40 ms of a click", not "because you clicked". `count` is how many
// calls the entry stands for, so the popup's "· 3 requests" counts calls.

import { createFinding } from "./create-finding.js";
import { getSeverityWeight } from "../risk/risk-engine.js";
import {
  NOTIFICATION_PRESS_WINDOW_MS,
  pretextReasons,
  controlNoun,
  permissionReason,
  inSeconds
} from "./notification-words.js";
import { describeElement } from "./element-words.js";

const FINDING_TYPE = "notification-permission-request";

const isTime = (value) => Number.isFinite(value) && value >= 0;

function whatWasPressed(press, allowControl) {
  if (press.kind === "key") {
    return allowControl ? `a key press on ${describeElement(allowControl.tagName)}` : "a key press on this page";
  }
  return `a click on ${describeElement(allowControl?.tagName ?? press.control ?? press.tagName)}`;
}

export function detectNotificationRequest(entry, context) {
  if (!entry || typeof entry !== "object" || !isTime(entry.atMs)) {
    return null;
  }

  const press = entry.press && typeof entry.press === "object" ? entry.press : null;
  const ageMs = press && isTime(entry.ageMs) ? entry.ageMs : null;
  const count = Number.isInteger(entry.count) && entry.count > 0 ? entry.count : 1;
  const reasons = [];
  let severity = "low";

  if (ageMs === null) {
    reasons.push(`This page asked to show you notifications ${inSeconds(entry.atMs)} seconds after it opened.`);
    reasons.push("That was before any click or key press on it.");
  } else if (ageMs <= NOTIFICATION_PRESS_WINDOW_MS) {
    const allowControl = entry.allowControl && typeof entry.allowControl === "object" ? entry.allowControl : null;
    reasons.push(`This page asked to show you notifications within ${ageMs} ms of ${whatWasPressed(press, allowControl)}.`);

    if (allowControl) {
      const pretexts = pretextReasons(allowControl.pretextLabels);
      reasons.push(`That ${controlNoun(allowControl.tagName)} is labelled "Allow" or similar.`, ...pretexts);
      if (pretexts.length > 0) {
        severity = "medium";
      }
    }
  } else {
    const last = press.kind === "key" ? "the last key press on it" : "the last click on it";
    reasons.push(`This page asked to show you notifications ${inSeconds(ageMs)} seconds after ${last}.`);
  }

  const permission = permissionReason(context?.notificationPermission);
  if (permission) {
    reasons.push(permission);
  }

  return createFinding(FINDING_TYPE, severity, getSeverityWeight(severity), reasons, count);
}
