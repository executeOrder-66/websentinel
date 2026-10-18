// Inspect Mode's press guard (decision 0007 §3). While the person is
// inspecting, no press reaches the page: "Inspect the element without
// activating the element" (Lesson 10.7.3 §2).
//
// Lesson 10.7.3 listens for `click` on `document` and calls
// preventDefault(). By then the page's own pointerdown, mousedown and
// target-phase click handlers have already run, so on thepiratebay.org,
// whose document mousedown handler opens a pop-under (docs/phases.md,
// 2026-10-12), selecting anything would open the tab. And a click handler
// that stops propagation would keep the document listener from ever
// seeing the click.
//
// So this file registers on `window`, in the capture phase, at
// document_start, first in its manifest entry. That makes it the first
// listener any press reaches: Lesson 10.14.2 §3 measured a document_start
// listener on window running before the page's own. Outside Inspect Mode
// it does nothing. Inside, every trusted press is cancelled with
// preventDefault() and stopImmediatePropagation(), which Lessons 10.7.3 §3
// and 10.9.1 §5 advise against, but only while the person has asked to
// inspect.
//
// Presses on WebSentinel's own UI are cancelled too, so the page's
// listeners never see them either. The controller handles them itself
// (onOwnUiClick): the panel's shadow root is closed, so its buttons can't
// get the event any other way after it's stopped here.
//
// Hover isn't stopped: mouseover can't give a page the user activation
// window.open() needs. Esc stops Inspect Mode. To recognise it, event.key
// is compared with "Escape" while Inspect Mode is on, and is never kept or
// sent. Untrusted events, which a page dispatches itself, are left alone:
// they aren't the person's presses.
//
// Classic script, in the document_start entry, before the new-tab
// observer, so presses made to inspect never reach the observer either.

const inspectPressGuard = (() => {
  const PRESS_EVENTS = ["pointerdown", "pointerup", "mousedown", "mouseup", "click", "auxclick", "dblclick", "contextmenu"];

  // { isOwnUi(element), onSelect(element, point), onHover(element), onOwnUiClick(event), onEscape() }
  let handlers = null;

  // The element the event started at. composedPath() rather than target,
  // so a press inside a page's open shadow root names what was pressed. A
  // closed root, like the panel's, ends the path at its host.
  function startElement(event) {
    return Event.prototype.composedPath.call(event).find((node) => node instanceof Element) ?? null;
  }

  function onPress(event) {
    if (handlers === null || !event.isTrusted) {
      return;
    }

    event.preventDefault();
    event.stopImmediatePropagation();

    const element = startElement(event);
    if (element === null) {
      return;
    }

    if (handlers.isOwnUi(element)) {
      if (event.type === "click") {
        handlers.onOwnUiClick(event);
      }
      return;
    }

    // Selection on pointerdown, the first event of a press, so it doesn't
    // depend on later events still firing once this one is cancelled.
    if (event.type === "pointerdown" && event.button === 0) {
      handlers.onSelect(element, { x: event.clientX, y: event.clientY });
    }
  }

  function onHover(event) {
    if (handlers === null || !event.isTrusted) {
      return;
    }

    const element = startElement(event);
    if (element !== null && !handlers.isOwnUi(element)) {
      handlers.onHover(element);
    }
  }

  function onKey(event) {
    if (handlers === null || !event.isTrusted || event.key !== "Escape") {
      return;
    }

    event.preventDefault();
    event.stopImmediatePropagation();
    handlers.onEscape();
  }

  for (const type of PRESS_EVENTS) {
    window.addEventListener(type, onPress, { capture: true });
  }
  window.addEventListener("mouseover", onHover, { capture: true });
  window.addEventListener("keydown", onKey, { capture: true });

  return {
    enable(nextHandlers) {
      handlers = nextHandlers;
    },
    disable() {
      handlers = null;
    },
    get active() {
      return handlers !== null;
    }
  };
})();
