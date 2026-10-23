// Notification request observation (decision 0011 §3). Hears
// notification-request-hook.js's event each time the page calls
// Notification.requestPermission() or pushManager.subscribe(), and logs
// when, with the last press before it. scanPage() reads the log. It decides
// nothing: how soon after a press counts, and what's worth a finding, is
// detection/notification-request-rule.js's job.
//
// Listens as the new-tab observer does (decision 0004; Lesson 10.14.2 §3):
// in the capture phase on window, registered at document_start before any
// page script can add a listener of its own. The event can't be trusted
// (isTrusted is false for any dispatched event, the hook's included), so a
// page can fake one; that only logs a request from that page.
//
// Each entry: when (ms since the page started loading, performance.now()),
// how many calls it stands for, the last press before it with its age
// (new-tab-observer.js's facts, never a key or text), and, when the pressed
// control is labelled like Allow, the Allow-button check's labels for it
// (allow-control-scanner.js), read now, because a lure dialog is often gone
// a moment later. Bounded by presses, not by a cap (decision 0011 §3): calls
// with no press before them share one entry, and calls after the same press
// share that press's entry, so a page calling in a loop adds to a count.
// Trusted presses bound the number of entries.
//
// For Inspect Mode, it remembers which elements were pressed just before a
// request, and how soon after (a WeakMap, so it holds no element alive).
// And it reads the site's notification permission when asked (decision
// 0011 §5): the person's own setting in their browser, not page content.
//
// The log lives in this document's memory only, like the new-tab log.
// Defines three names, below; everything else is inside the function.
// Classic script, not an ES module -- see link-scanner.js. Uses
// new-tab-observer.js and allow-control-scanner.js, loaded before it at
// document_start.

const [notificationRequestsOnThisPage, notificationRequestAfterPressOn, notificationPermissionHere] = (() => {
  // Shared with notification-request-hook.js.
  const REQUEST_EVENT = "websentinel-notification-request";
  // The press's own element, or the nearest button or link around it.
  const CONTROL_SELECTOR = "button, a";

  const log = [];
  let unpressed = null;
  let lastEntry = null;
  const askedAfterPress = new WeakMap();

  function controlOf(element) {
    return element ? Element.prototype.closest.call(element, CONTROL_SELECTOR) : null;
  }

  function onRequest() {
    try {
      const at = performance.now();
      const press = lastPressOnThisPage();

      if (!press) {
        if (unpressed) {
          unpressed.count += 1;
        } else {
          unpressed = { atMs: Math.round(at), count: 1, press: null, ageMs: null, allowControl: null };
          log.push(unpressed);
        }
        return;
      }

      if (lastEntry?.pressId === press.id) {
        lastEntry.count += 1;
        return;
      }

      const ageMs = Math.round(at - press.at);
      const control = controlOf(press.element);
      const allowControl = control ? observeAllowControl(control) : null;

      if (allowControl) {
        const earlier = askedAfterPress.get(control);
        askedAfterPress.set(control, earlier === undefined ? ageMs : Math.min(earlier, ageMs));
      }

      lastEntry = {
        pressId: press.id,
        atMs: Math.round(at),
        count: 1,
        press: { kind: press.facts.kind, tagName: press.facts.tagName, control: press.facts.control },
        ageMs,
        allowControl
      };
      log.push(lastEntry);
    } catch {
      // Never let the observer break the page's own call. The request is
      // missed rather than half-recorded.
    }
  }

  window.addEventListener(REQUEST_EVENT, onRequest, { capture: true });

  // A copy without the press id, so a scan can't change the log.
  function notificationRequestsOnThisPage() {
    return log.map(({ atMs, count, press, ageMs, allowControl }) => ({
      atMs,
      count,
      press: press && { ...press },
      ageMs,
      allowControl: allowControl && { ...allowControl, pretextLabels: [...allowControl.pretextLabels] }
    }));
  }

  // How soon the page asked after a press on this element, in ms, or null.
  function notificationRequestAfterPressOn(element) {
    return askedAfterPress.get(element) ?? null;
  }

  // "granted", "denied" or "default", or null where there's no Notification.
  function notificationPermissionHere() {
    try {
      return typeof Notification === "function" ? Notification.permission : null;
    } catch {
      return null;
    }
  }

  return [notificationRequestsOnThisPage, notificationRequestAfterPressOn, notificationPermissionHere];
})();
