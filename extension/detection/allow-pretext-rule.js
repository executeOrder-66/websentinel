// Detection rule: notification-allow-pretext (decision 0011 §6; Lesson
// 10.12.2 §5, "The Rule: Pairs Only"). Inspect Mode selected a control
// labelled like an Allow button, and wording from a fixed vocabulary sits
// near it: "to continue", "verify you're human", "download". Takes one
// entry of Inspect's `allowControls` (scanner/allow-control-scanner.js,
// through inspect/element-observation.js) and the site's permission from
// the context.
//
// A pair, never a phrase: an Allow-type control with no pretext label, or
// pretext text with no Allow-type control (the scanner returns nothing
// then), is not a finding. Either half alone is ordinary (Lesson 10.12.1
// §3).
//
// Low, as the lesson has it: four fixtures written to look benign still
// fire, a cookie banner among them (Lesson 10.12.2 §7). Medium when the
// request observer saw the page ask within the press window after this
// control was pressed, the lesson's missing non-text signal (Lesson
// 10.12.1 §5: "A useful rule needs a second observation that is not
// text"). Without one, the last reason says so, so the finding can't be
// read as "this page asks for notifications" (Lesson 10.12.2 §5, "What the
// finding says, and does not").
//
// Inspect Mode only: the page scan has no `allowControls` (decision 0011
// §6).

import { createFinding } from "./create-finding.js";
import { getSeverityWeight } from "../risk/risk-engine.js";
import {
  NOTIFICATION_PRESS_WINDOW_MS,
  pretextReasons,
  permissionReason,
  inSeconds
} from "./notification-words.js";
import { describeElement } from "./element-words.js";

const FINDING_TYPE = "notification-allow-pretext";

export function detectAllowPretext(observation, context) {
  if (!observation || typeof observation !== "object") {
    return null;
  }

  const pretexts = pretextReasons(observation.pretextLabels);
  if (pretexts.length === 0) {
    return null;
  }

  const askedMs = Number.isFinite(observation.requestAfterPressMs) && observation.requestAfterPressMs >= 0
    ? observation.requestAfterPressMs
    : null;
  const followed = askedMs !== null && askedMs <= NOTIFICATION_PRESS_WINDOW_MS;
  const severity = followed ? "medium" : "low";
  const reasons = [
    `It's ${describeElement(observation.tagName)} labelled "Allow" or similar, such as "Turn on notifications".`,
    ...pretexts
  ];

  if (askedMs !== null) {
    reasons.push(
      followed
        ? `When it was pressed earlier, this page asked to show you notifications within ${askedMs} ms.`
        : `When it was pressed earlier, this page asked to show you notifications ${inSeconds(askedMs)} seconds later.`
    );
  }

  const permission = permissionReason(context?.notificationPermission);
  if (permission) {
    reasons.push(permission);
  }

  if (askedMs === null) {
    reasons.push("WebSentinel didn't see this page ask to show notifications after it was pressed.");
  }

  return createFinding(FINDING_TYPE, severity, getSeverityWeight(severity), reasons);
}
