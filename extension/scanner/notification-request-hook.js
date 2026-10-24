// Notification request hook (decision 0011 §3). The one WebSentinel script
// that runs in the page's own JavaScript world ("world": "MAIN" in
// manifest.json), because an isolated-world wrapper never sees the page's
// call: Lesson 10.12.1 §6 measured 0 calls there and 1 here.
//
// It wraps the two calls that can bring up the browser's notification
// prompt: Notification.requestPermission() (MDN) and
// PushManager.prototype.subscribe(), which "request[s] permission to use
// 'push'" (the W3C Push API draft). Each wrapper dispatches one event on
// window, carrying nothing, then calls the original with the same `this`
// and arguments and returns what it returns, or throws what it throws. The
// isolated world's request observer (notification-request-observer.js)
// hears the event and records when it came; this file records nothing and
// reads nothing from the page. It doesn't wrap the Notification
// constructor, whose title and body are page text (Lesson 10.12.1 §6).
//
// It runs at document_start, "before any other DOM is constructed or any
// other script is run" (Chrome's content-scripts guide), so the references
// below are taken before the page can replace anything. What it costs
// (decision 0011 §3): the page can see it, through toString(), and can
// dispatch the event itself, which only makes WebSentinel report that page
// asking; and a page that calls a fresh copy from a frame, or subscribes
// from its own service worker, isn't seen.
//
// No name is left in the page's scope: everything is inside the function.

(() => {
  // Shared with notification-request-observer.js.
  const REQUEST_EVENT = "websentinel-notification-request";

  const dispatch = EventTarget.prototype.dispatchEvent;
  const EventConstructor = Event;
  const apply = Reflect.apply;
  const describe = Object.getOwnPropertyDescriptor;
  const define = Object.defineProperty;
  const target = window;

  function signal() {
    try {
      apply(dispatch, target, [new EventConstructor(REQUEST_EVENT)]);
    } catch {
      // Never let the signal change the page's call.
    }
  }

  function wrap(owner, name) {
    const descriptor = owner ? describe(owner, name) : undefined;
    const original = descriptor?.value;
    if (typeof original !== "function") return;

    // A method, so it keeps the original's name and isn't a constructor.
    const wrapped = {
      [name](...args) {
        signal();
        return apply(original, this, args);
      }
    }[name];
    define(wrapped, "length", { value: original.length });
    define(owner, name, { ...descriptor, value: wrapped });
  }

  wrap(typeof Notification === "function" ? Notification : null, "requestPermission");
  wrap(typeof PushManager === "function" ? PushManager.prototype : null, "subscribe");
})();
