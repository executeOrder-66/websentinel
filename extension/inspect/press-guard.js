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
// A press inside a frame never reaches these listeners (no all_frames), and
// it gives the frame's page focus, so every key goes there, Esc included
// (decision 0023, flag F26). So while Inspect Mode is on, when the window
// itself loses focus and what took it is one of this page's frames, focus is
// given back to the page, one task later: blur() called inside the blur
// event changed nothing (measured in Brave 156, 2026-11-25). Nothing is done
// when the tab itself lost focus, to another window, DevTools or the popup.
// What's read is whether the tab has focus and the focused element's tag
// name, through the prototypes, as scanner/document-reads.js reads document.
//
// A frame can also hold focus before Inspect Mode starts, from a press made
// with it off (decision 0023 §3a). The window's blur came before, so the
// same check runs once Inspect Mode starts. The popup has the keyboard
// then, and by the HTML Standard blur() does nothing while the tab lacks
// focus, so the check waits for the tab: every 100 ms, at most 50 times.
//
// Classic script, in the document_start entry, before the new-tab
// observer, so presses made to inspect never reach the observer either.

const inspectPressGuard = (() => {
  const PRESS_EVENTS = ["pointerdown", "pointerup", "mousedown", "mouseup", "click", "auxclick", "dblclick", "contextmenu"];

  // The elements that can hold another page (decision 0023 §3).
  const FRAME_TAGS = new Set(["IFRAME", "FRAME", "OBJECT", "EMBED"]);
  const hasFocus = Document.prototype.hasFocus;
  const readActiveElement = Object.getOwnPropertyDescriptor(Document.prototype, "activeElement").get;
  const readTag = Object.getOwnPropertyDescriptor(Element.prototype, "tagName").get;
  const blurElement = HTMLElement.prototype.blur;
  // Decision 0023 §3a: the popup closes once the page has answered, so 5
  // seconds is room to spare. Neither number was measured.
  const START_CHECK_EVERY_MS = 100;
  const START_CHECK_REPEATS = 50;

  // { isOwnUi(element), onSelect(element, point), onHover(element, point), onOwnUiClick(event), onEscape() }
  let handlers = null;
  // Counts starts, so a check left from an earlier start stops.
  let starts = 0;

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
      handlers.onHover(element, { x: event.clientX, y: event.clientY });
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

  // The frame element that holds the page's focus, or null.
  function frameHoldingFocus() {
    const active = readActiveElement.call(document);
    return active !== null && FRAME_TAGS.has(readTag.call(active)) ? active : null;
  }

  // Run one task after the window lost focus, so the move has finished.
  function takeFocusBack() {
    if (handlers === null || hasFocus.call(document) !== true) {
      return;
    }

    const frame = frameHoldingFocus();
    if (frame !== null) {
      blurElement.call(frame);
    }
  }

  // Decision 0023 §3a: one task after Inspect Mode starts, and again while
  // the tab lacks focus and a frame holds the page's.
  function checkAfterStart(start, repeatsLeft) {
    if (handlers === null || start !== starts) {
      return;
    }

    if (hasFocus.call(document) === true) {
      takeFocusBack();
    } else if (repeatsLeft > 0 && frameHoldingFocus() !== null) {
      setTimeout(() => checkAfterStart(start, repeatsLeft - 1), START_CHECK_EVERY_MS);
    }
  }

  function onWindowBlur(event) {
    if (handlers === null || !event.isTrusted || event.target !== window) {
      return;
    }

    setTimeout(takeFocusBack, 0);
  }

  for (const type of PRESS_EVENTS) {
    window.addEventListener(type, onPress, { capture: true });
  }
  window.addEventListener("mouseover", onHover, { capture: true });
  window.addEventListener("keydown", onKey, { capture: true });
  window.addEventListener("blur", onWindowBlur, { capture: true });

  return {
    enable(nextHandlers) {
      handlers = nextHandlers;
      starts += 1;
      const start = starts;
      setTimeout(() => checkAfterStart(start, START_CHECK_REPEATS), 0);
    },
    disable() {
      handlers = null;
    },
    get active() {
      return handlers !== null;
    }
  };
})();
