// Tests for Inspect Mode's selection stage (decision 0007, Phase 13):
// inspect/press-guard.js, inspect/highlight.js, inspect/selection.js,
// inspect/inspect-controller.js and scanner/extension-ui.js, loaded in
// manifest order in the content-script sandbox. A fake window dispatches
// events to its listeners in registration order and honours
// stopImmediatePropagation(), so a "page" listener added after load stands
// in for the page's own handlers.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  loadScannerScripts,
  evaluate,
  fakeDocument,
  FakeElement,
  FakeEvent,
  FAKE_EXTENSION_ID,
  FAKE_SCROLL
} from "./helpers/content-script-sandbox.js";
import vm from "node:vm";

const PRESS_EVENTS = ["pointerdown", "pointerup", "mousedown", "mouseup", "click", "auxclick", "dblclick", "contextmenu"];

function element(tagName, attributes = {}, parent = null, rect = { left: 10, top: 20, width: 100, height: 30 }) {
  return Object.assign(new FakeElement(), {
    __tagName: tagName.toUpperCase(),
    __attributes: attributes,
    __parent: parent,
    __rect: rect,
    textContent: "",
    getAttribute(name) {
      return Object.hasOwn(attributes, name) ? attributes[name] : null;
    },
    hasAttribute(name) {
      return Object.hasOwn(attributes, name);
    }
  });
}

function page() {
  const listeners = [];
  const messageListeners = [];
  // setTimeout's callbacks wait here until the test runs them (decision
  // 0023: focus is given back one task after the window's blur).
  const timers = [];
  const document = fakeDocument({ url: "https://site.example/" });
  const sandbox = loadScannerScripts({
    location: new URL("https://site.example/"),
    prefixes: ["scanner/", "inspect/", "popup/"],
    window: {
      addEventListener(type, listener, options) {
        listeners.push({ type, listener, capture: options?.capture === true });
      }
    },
    chrome: { runtime: { id: FAKE_EXTENSION_ID, onMessage: { addListener: (listener) => messageListeners.push(listener) } } },
    setTimeout: (callback, delay) => timers.push({ callback, delay }),
    document
  });
  const pageHeard = [];

  return {
    sandbox,
    document,
    listeners,
    pageHeard,
    timers,
    runTimers() {
      for (const { callback } of timers.splice(0)) callback();
    },
    // A page handler, registered after WebSentinel's, as any page's is.
    addPageListener(type) {
      listeners.push({ type, listener: (event) => pageHeard.push(event.type), capture: false });
    },
    dispatch(type, path, fields = {}) {
      const event = Object.assign(new FakeEvent(), {
        type,
        isTrusted: true,
        button: 0,
        __path: path,
        defaultPrevented: false,
        stopped: false,
        preventDefault() {
          this.defaultPrevented = true;
        },
        stopImmediatePropagation() {
          this.stopped = true;
        },
        ...fields
      });
      for (const { type: listenedType, listener } of listeners) {
        if (listenedType === type && !event.stopped) listener(event);
      }
      return event;
    },
    // The worker's "a tab was opened from this tab" message to the observer.
    tabOpened() {
      for (const listener of messageListeners) listener({ type: "tab-opened-from-here" }, { id: FAKE_EXTENSION_ID }, () => {});
    },
    run: (code) => vm.runInContext(code, sandbox),
    value: (code) => evaluate(sandbox, code)
  };
}

const highlightBoxes = (p) => p.document.documentElement.__children.filter((child) => child.className === "websentinel-inspect-highlight");
const panelHosts = (p) => p.document.documentElement.__children.filter((child) => child.className === "websentinel-ui");

test("the guard listens on window, in the capture phase, before anything else", () => {
  const p = page();
  const first = p.listeners.slice(0, PRESS_EVENTS.length + 2);

  assert.deepEqual(first.map(({ type }) => type), [...PRESS_EVENTS, "mouseover", "keydown"]);
  assert.ok(first.every(({ capture }) => capture));
  // The new-tab observer's press listeners come after the guard's.
  assert.ok(p.listeners.slice(first.length).some(({ type }) => type === "pointerdown"));
});

test("while Inspect Mode is off, nothing is cancelled and the page hears every press", () => {
  const p = page();
  const link = element("a", { href: "/next" });
  for (const type of PRESS_EVENTS) p.addPageListener(type);

  for (const type of PRESS_EVENTS) {
    const event = p.dispatch(type, [link]);
    assert.equal(event.defaultPrevented, false, type);
  }
  assert.deepEqual(p.pageHeard, PRESS_EVENTS);
});

// The Pirate Bay case (docs/phases.md, 2026-10-12): a page listener for
// mousedown opens a tab. While inspecting, it must never run.
test("while inspecting, every press is cancelled before the page or the new-tab observer hears it", () => {
  const p = page();
  const text = element("p");
  for (const type of PRESS_EVENTS) p.addPageListener(type);
  p.run("inspectController.start()");

  for (const type of PRESS_EVENTS) {
    const event = p.dispatch(type, [text]);
    assert.equal(event.defaultPrevented, true, type);
    assert.equal(event.stopped, true, type);
  }
  assert.deepEqual(p.pageHeard, []);
  // Had a tab opened now, the observer would have no press to pair it with.
  p.tabOpened();
  assert.deepEqual(p.value("newTabsOpenedFromThisPage()"), [{ press: null, ageMs: null, closed: null }]);
});

test("a press selects the nearest interactive ancestor, and keeps what was pressed", () => {
  const p = page();
  const link = element("a", { href: "/download" }, null, { left: 5, top: 6, width: 200, height: 40 });
  const span = element("span", {}, link);
  p.run("inspectController.start()");

  p.dispatch("pointerdown", [span, link]);

  assert.equal(p.run("inspectController.selection.rawTarget") === span, true);
  assert.equal(p.run("inspectController.selection.selectedTarget") === link, true);
  const [box] = highlightBoxes(p);
  assert.equal(box.style.declarations.border.value, "3px solid #2f6feb");
  assert.equal(box.style.declarations.width.value, "200px");
});

test("a press on something with no interactive ancestor selects it as it is", () => {
  const p = page();
  const wrapper = element("div");
  const span = element("span", {}, wrapper);
  p.run("inspectController.start()");

  p.dispatch("pointerdown", [span, wrapper]);
  assert.equal(p.run("inspectController.selection.selectedTarget") === span, true);

  // A hidden input isn't interactive; an <a> without href isn't either.
  const hidden = element("input", { type: "hidden" });
  p.dispatch("pointerdown", [hidden]);
  assert.equal(p.run("inspectController.selection.selectedTarget") === hidden, true);
});

test("only the main button selects; other presses are still cancelled", () => {
  const p = page();
  const button = element("button");
  p.run("inspectController.start()");

  const right = p.dispatch("pointerdown", [button], { button: 2 });
  assert.equal(right.defaultPrevented, true);
  assert.equal(p.run("inspectController.selection"), null);
});

// Lesson 10.7.3 §6: a form's controls can replace its closest().
test("a clobbered form is selected normally", () => {
  const p = page();
  const form = element("form");
  form.closest = element("input", { name: "closest" });
  const text = element("span", {}, form);
  p.run("inspectController.start()");

  assert.doesNotThrow(() => p.dispatch("pointerdown", [text, form]));
  assert.equal(p.run("inspectController.selection.selectedTarget") === text, true);

  // And pressing on the form itself.
  assert.doesNotThrow(() => p.dispatch("pointerdown", [form]));
  assert.equal(p.run("inspectController.selection.selectedTarget") === form, true);
});

test("untrusted events are left alone, even while inspecting", () => {
  const p = page();
  p.addPageListener("click");
  p.run("inspectController.start()");

  const forged = p.dispatch("click", [element("a", { href: "/x" })], { isTrusted: false });
  assert.equal(forged.defaultPrevented, false);
  assert.deepEqual(p.pageHeard, ["click"]);
  assert.equal(p.run("inspectController.selection"), null);
});

test("hover draws the dashed highlight and reads nothing else", () => {
  const p = page();
  const button = element("button", {}, null, { left: 50, top: 60, width: 80, height: 20 });
  p.run("inspectController.start()");

  p.dispatch("mouseover", [button]);
  const [box] = highlightBoxes(p);
  assert.equal(box.style.declarations.border.value, "2px dashed #2f6feb");
  assert.deepEqual([box.style.declarations.left.value, box.style.declarations.top.value], ["50px", "60px"]);
  assert.equal(p.run("inspectController.selection"), null);
});

test("WebSentinel's own UI is never highlighted or selected, and its clicks go to the controller", () => {
  const p = page();
  const own = p.run("markExtensionElement(document.createElement('div'))");
  const inside = element("button", {}, own);
  p.run("globalThis.ownClicks = []; inspectController.on('onOwnUiClick', (event) => ownClicks.push(event.type))");
  p.run("inspectController.start()");

  p.dispatch("mouseover", [inside]);
  const down = p.dispatch("pointerdown", [inside]);
  const click = p.dispatch("click", [inside]);

  assert.deepEqual(highlightBoxes(p), []);
  assert.equal(p.run("inspectController.selection"), null);
  assert.deepEqual([down.stopped, click.stopped], [true, true]);
  assert.deepEqual(p.value("ownClicks"), ["click"]);
});

// The class is only a name. A page that gives its own overlay WebSentinel's
// class mustn't hide it from Inspect Mode or the scans.
test("an element with WebSentinel's class but not made by WebSentinel is the page's", () => {
  const p = page();
  const forged = element("div", { class: "websentinel-ui" });
  forged.className = "websentinel-ui";

  assert.equal(p.run("(element) => isExtensionElement(element)")(forged), false);
  p.run("inspectController.start()");
  p.dispatch("pointerdown", [forged]);
  assert.equal(p.run("inspectController.selection.selectedTarget") === forged, true);
});

test("Esc stops Inspect Mode: the highlights go and presses reach the page again", () => {
  const p = page();
  const link = element("a", { href: "/x" });
  p.addPageListener("click");
  p.run("inspectController.start()");
  p.dispatch("mouseover", [link]);
  p.dispatch("pointerdown", [link]);

  const other = p.dispatch("keydown", [link], { key: "a" });
  assert.equal(other.defaultPrevented, false, "only Esc is handled");
  const esc = p.dispatch("keydown", [link], { key: "Escape" });

  assert.equal(esc.defaultPrevented, true);
  assert.equal(p.run("inspectController.active"), false);
  assert.deepEqual(highlightBoxes(p), []);
  p.dispatch("click", [link]);
  assert.deepEqual(p.pageHeard, ["click"]);
});

test("toggle starts and stops, and reports the state", () => {
  const p = page();
  assert.equal(p.run("inspectController.toggle()"), true);
  assert.equal(p.run("inspectController.toggle()"), false);
  assert.equal(p.run("inspectPressGuard.active"), false);
});

test("the highlight's styles are inline and !important, and it's WebSentinel's own", () => {
  const p = page();
  p.run("inspectController.start()");
  p.dispatch("mouseover", [element("div")]);

  const [box] = highlightBoxes(p);
  assert.ok(Object.values(box.style.declarations).every(({ priority }) => priority === "important"));
  assert.equal(box.style.declarations["pointer-events"].value, "none");
  assert.equal(p.run("(element) => isExtensionElement(element)")(box), true);
});

// Found in Brave, 2026-10-18: the boxes stayed put while the page scrolled.
// Here the page's own scroll position doesn't change: the elements move
// inside a scroll area, which only a redraw can follow.
test("the highlights follow their elements when a scroll area scrolls, or the window resizes", () => {
  const p = page();
  const link = element("a", { href: "/x" }, null, { left: 10, top: 300, width: 80, height: 20 });
  const button = element("button", {}, null, { left: 10, top: 500, width: 60, height: 20 });
  p.run("inspectController.start()");
  p.dispatch("pointerdown", [link]);
  p.dispatch("mouseover", [button]);

  const scrollListeners = p.listeners.filter(({ type }) => type === "scroll");
  assert.equal(scrollListeners.length, 1);
  assert.equal(scrollListeners[0].capture, true, "captures scrolls inside the page's own scroll areas too");

  // The page scrolls 200px: each element's box moves up by as much.
  link.__rect = { ...link.__rect, top: 100 };
  button.__rect = { ...button.__rect, top: 300 };
  p.dispatch("scroll", []);

  const tops = highlightBoxes(p).map((box) => [box.style.declarations.border.value, box.style.declarations.top.value]);
  assert.deepEqual(tops.sort(), [
    ["2px dashed #2f6feb", "300px"],
    ["3px solid #2f6feb", "100px"]
  ]);

  button.__rect = { ...button.__rect, width: 90 };
  p.dispatch("resize", []);
  const hoverBox = highlightBoxes(p).find((box) => box.style.declarations.border.value.includes("dashed"));
  assert.equal(hoverBox.style.declarations.width.value, "90px");
});

test("a highlighted element that leaves the page takes its box with it", () => {
  const p = page();
  const link = element("a", { href: "/x" });
  p.run("inspectController.start()");
  p.dispatch("pointerdown", [link]);
  assert.equal(highlightBoxes(p).length, 1);

  link.__connected = false;
  p.dispatch("scroll", []);
  assert.equal(highlightBoxes(p).length, 0);
});

// Found in Brave, 2026-10-18: redrawing after the scroll event left the
// boxes a frame behind. On the page they need no redraw at all: their
// document coordinates stay the same, and the browser scrolls them with
// the content.
const declared = (box) => ["position", "left", "top"].map((name) => box.style.declarations[name].value);

test("a box sits on the page in document coordinates, so a page scroll moves it with the content", () => {
  const p = page();
  const link = element("a", { href: "/x" }, null, { left: 10, top: 300, width: 80, height: 20 });
  try {
    FAKE_SCROLL.y = 1000;
    p.run("inspectController.start()");
    p.dispatch("pointerdown", [link]);
    const [box] = highlightBoxes(p);
    assert.deepEqual(declared(box), ["absolute", "10px", "1300px"]);

    // The page scrolls 200px further: the element is 200px higher in the
    // viewport, and the box's document position is still right.
    FAKE_SCROLL.y = 1200;
    link.__rect = { ...link.__rect, top: 100 };
    p.dispatch("scroll", []);
    assert.deepEqual(declared(box), ["absolute", "10px", "1300px"]);
    assert.deepEqual([box.__rect.left, box.__rect.top], [10, 100], "drawn exactly over the element");
  } finally {
    FAKE_SCROLL.y = 0;
  }
});

test("an element in a fixed-position ancestor gets a fixed box, which stays with it as the page scrolls", () => {
  const p = page();
  const header = element("div", {}, null, { left: 0, top: 0, width: 1280, height: 60 });
  header.__style = { position: "fixed" };
  const link = element("a", { href: "/x" }, header, { left: 20, top: 10, width: 80, height: 20 });
  try {
    FAKE_SCROLL.y = 500;
    p.run("inspectController.start()");
    p.dispatch("pointerdown", [link]);
    assert.deepEqual(declared(highlightBoxes(p)[0]), ["fixed", "20px", "10px"]);
  } finally {
    FAKE_SCROLL.y = 0;
  }
});

// A page can position or transform its <html>, which moves where an
// absolute box ends up. The box is measured after placing and corrected.
test("a box is corrected when the page shifts where absolute boxes land", () => {
  const p = page();
  const link = element("a", { href: "/x" }, null, { left: 50, top: 80, width: 80, height: 20 });
  p.run("inspectController.start()");
  const root = p.document.documentElement;
  const original = root.appendChild.bind(root);
  root.appendChild = (child) => {
    // Every child of this <html> lands 7px right and 30px down.
    const declarations = child.style.declarations;
    Object.defineProperty(child, "__rect", {
      get: () => ({
        left: Number.parseFloat(declarations.left.value) + 7,
        top: Number.parseFloat(declarations.top.value) + 30,
        width: 0,
        height: 0
      })
    });
    return original(child);
  };

  p.dispatch("pointerdown", [link]);
  const [box] = highlightBoxes(p);
  assert.deepEqual(declared(box), ["absolute", "43px", "50px"]);
  assert.deepEqual([box.__rect.left, box.__rect.top], [50, 80]);
});

// --- Decision 0023 (F26): Esc after a press inside a frame -------------------
// A press inside a frame gives the frame's page focus, and Esc goes there.
// While Inspect Mode is on, when the window itself loses focus to one of its
// own frames, the guard gives focus back to the page, one task later, through
// HTMLElement.prototype.blur. These fakes only say what the browser would:
// whether the tab has focus (__hasFocus) and what holds it (__activeElement).

// The window's own blur: its target is the window.
const windowBlur = (p, fields = {}) => p.dispatch("blur", [], { target: p.run("window"), ...fields });
const focusIn = (p, active, hasFocus = true) => Object.assign(p.document, { __activeElement: active, __hasFocus: hasFocus });
// Starts Inspect Mode and runs its start check (decision 0023 §3a) with
// nothing focused, so a test of the window's blur sees only that blur's timer.
const startInspecting = (p) => {
  p.run("inspectController.start()");
  p.runTimers();
};

test("the guard listens for the window losing focus, in the capture phase, after its Esc listener", () => {
  const p = page();
  const next = p.listeners[PRESS_EVENTS.length + 2];

  assert.equal(next.type, "blur");
  assert.equal(next.capture, true);
});

test("after a press inside a frame, the frame is given up one task later, through the prototype", () => {
  const p = page();
  const frame = element("iframe");
  // A replaced blur on the element itself is never what's called.
  frame.blur = () => {
    frame.ownBlurCalled = true;
  };
  startInspecting(p);
  focusIn(p, frame);

  windowBlur(p);
  assert.equal(frame.__blurCalls, undefined, "not inside the blur event");
  assert.deepEqual(p.timers.map(({ delay }) => delay), [0]);

  p.runTimers();
  assert.equal(frame.__blurCalls, 1);
  assert.equal(frame.ownBlurCalled, undefined);
});

test("every element that can hold another page is given up: iframe, frame, object, embed", () => {
  for (const tag of ["iframe", "frame", "object", "embed"]) {
    const p = page();
    const holder = element(tag);
    startInspecting(p);
    focusIn(p, holder);

    windowBlur(p);
    p.runTimers();
    assert.equal(holder.__blurCalls, 1, tag);
  }
});

test("outside Inspect Mode, the window losing focus does nothing", () => {
  const p = page();
  const frame = element("iframe");
  focusIn(p, frame);

  windowBlur(p);
  assert.deepEqual(p.timers, []);
  assert.equal(frame.__blurCalls, undefined);
});

test("when Inspect Mode stopped before the check ran, focus stays in the frame", () => {
  const p = page();
  const frame = element("iframe");
  startInspecting(p);
  focusIn(p, frame);

  windowBlur(p);
  p.run("inspectController.stop()");
  p.runTimers();
  assert.equal(frame.__blurCalls, undefined);
});

test("when the tab itself lost focus (another window, DevTools, the popup), nothing is taken back", () => {
  const p = page();
  const frame = element("iframe");
  startInspecting(p);
  focusIn(p, frame, false);

  windowBlur(p);
  p.runTimers();
  assert.equal(frame.__blurCalls, undefined);
});

test("focus on anything but a frame is left where it is", () => {
  for (const active of [element("body"), element("a", { href: "/x" }), element("input"), null]) {
    const p = page();
    startInspecting(p);
    focusIn(p, active);

    windowBlur(p);
    p.runTimers();
    assert.equal(active?.__blurCalls, undefined, active?.__tagName ?? "null");
  }
});

test("a blur event the page dispatched itself schedules nothing", () => {
  const p = page();
  const frame = element("iframe");
  startInspecting(p);
  focusIn(p, frame);

  windowBlur(p, { isTrusted: false });
  p.runTimers();
  assert.equal(frame.__blurCalls, undefined);
});

test("an element's own blur, seen on its way through the window, schedules nothing", () => {
  const p = page();
  const frame = element("iframe");
  startInspecting(p);
  focusIn(p, frame);

  p.dispatch("blur", [], { target: element("input") });
  p.runTimers();
  assert.equal(frame.__blurCalls, undefined);
});

test("with focus given back, Esc stops Inspect Mode", () => {
  const p = page();
  const frame = element("iframe");
  startInspecting(p);
  focusIn(p, frame);
  windowBlur(p);
  p.runTimers();
  focusIn(p, null);

  const esc = p.dispatch("keydown", [element("body")], { key: "Escape" });
  assert.equal(esc.defaultPrevented, true);
  assert.equal(p.run("inspectController.active"), false);
});

// Decision 0023 §3a: Inspect Mode started while a frame already holds focus
// (pressed with Inspect Mode off). The popup has the keyboard as it starts,
// so the start check waits for the tab: every 100 ms, at most 50 times.

// Runs every pending timer, one round at a time, and says how many rounds ran.
const runAllRounds = (p, limit = 60) => {
  let rounds = 0;
  while (p.timers.length > 0 && rounds < limit) {
    rounds += 1;
    p.runTimers();
  }
  return rounds;
};

test("when Inspect Mode starts with a frame holding focus, the frame is given up one task later", () => {
  const p = page();
  const frame = element("iframe");
  frame.blur = () => {
    frame.ownBlurCalled = true;
  };
  focusIn(p, frame);

  p.run("inspectController.start()");
  assert.equal(frame.__blurCalls, undefined, "not at once");
  assert.deepEqual(p.timers.map(({ delay }) => delay), [0]);

  p.runTimers();
  assert.equal(frame.__blurCalls, 1);
  assert.equal(frame.ownBlurCalled, undefined);
  assert.deepEqual(p.timers, [], "nothing more to check");
});

test("started from the popup, the check waits for the tab to have focus, every 100 ms", () => {
  const p = page();
  const frame = element("iframe");
  focusIn(p, frame, false);

  p.run("inspectController.start()");
  p.runTimers();
  assert.equal(frame.__blurCalls, undefined, "not while the popup has focus");
  assert.deepEqual(p.timers.map(({ delay }) => delay), [100]);

  p.runTimers();
  assert.equal(frame.__blurCalls, undefined);
  assert.deepEqual(p.timers.map(({ delay }) => delay), [100]);

  focusIn(p, frame, true);
  p.runTimers();
  assert.equal(frame.__blurCalls, 1);
  assert.deepEqual(p.timers, []);
});

test("every element that can hold another page is given up when Inspect Mode starts", () => {
  for (const tag of ["iframe", "frame", "object", "embed"]) {
    const p = page();
    const holder = element(tag);
    focusIn(p, holder, false);

    p.run("inspectController.start()");
    p.runTimers();
    focusIn(p, holder, true);
    p.runTimers();
    assert.equal(holder.__blurCalls, 1, tag);
  }
});

test("without focus, the check runs 51 times in all (5 seconds after the first), then stops", () => {
  const p = page();
  const frame = element("iframe");
  focusIn(p, frame, false);

  p.run("inspectController.start()");
  assert.equal(runAllRounds(p), 51);
  assert.deepEqual(p.timers, []);
  assert.equal(frame.__blurCalls, undefined);
});

test("the checks stop when Inspect Mode stops", () => {
  const p = page();
  const frame = element("iframe");
  focusIn(p, frame, false);
  p.run("inspectController.start()");
  p.runTimers();

  p.run("inspectController.stop()");
  p.runTimers();
  assert.deepEqual(p.timers, [], "no check after Inspect Mode stopped");
  assert.equal(frame.__blurCalls, undefined);
});

test("the checks stop when focus is no longer on a frame", () => {
  const p = page();
  const frame = element("iframe");
  const body = element("body");
  focusIn(p, frame, false);
  p.run("inspectController.start()");
  p.runTimers();

  focusIn(p, body, false);
  p.runTimers();
  assert.deepEqual(p.timers, []);
  assert.equal(frame.__blurCalls, undefined);
  assert.equal(body.__blurCalls, undefined);
});

test("a check left from an earlier start stops when Inspect Mode starts again", () => {
  const p = page();
  const frame = element("iframe");
  focusIn(p, frame, false);
  p.run("inspectController.start()");
  p.runTimers();

  p.run("inspectController.stop()");
  p.run("inspectController.start()");
  assert.deepEqual(p.timers.map(({ delay }) => delay), [100, 0]);
  p.runTimers();
  assert.deepEqual(p.timers.map(({ delay }) => delay), [100], "only the new start's check goes on");
});

test("when Inspect Mode starts with anything but a frame focused, nothing is given up and nothing repeats", () => {
  for (const hasFocus of [true, false]) {
    for (const active of [element("body"), element("a", { href: "/x" }), element("input"), null]) {
      const p = page();
      focusIn(p, active, hasFocus);

      p.run("inspectController.start()");
      p.runTimers();
      assert.deepEqual(p.timers, [], `${active?.__tagName ?? "null"}, hasFocus ${hasFocus}`);
      assert.equal(active?.__blurCalls, undefined);
    }
  }
});

test("once the frame held at start is given up, Esc stops Inspect Mode", () => {
  const p = page();
  const frame = element("iframe");
  focusIn(p, frame, false);
  p.run("inspectController.start()");
  p.runTimers();
  focusIn(p, frame, true);
  p.runTimers();
  focusIn(p, null);

  const esc = p.dispatch("keydown", [element("body")], { key: "Escape" });
  assert.equal(esc.defaultPrevented, true);
  assert.equal(p.run("inspectController.active"), false);
});
