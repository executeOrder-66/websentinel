// Tests for extension/scanner/new-tab-observer.js (decision 0004): the real
// file, loaded in manifest order in the scanner sandbox, driven through the
// listeners it registers on a fake window and a fake chrome.runtime.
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
  FakeHTMLFormElement,
  FAKE_EXTENSION_ID
} from "./helpers/content-script-sandbox.js";

const TAB_OPENED = { type: "tab-opened-from-here" };
const FROM_WORKER = { id: FAKE_EXTENSION_ID };

function element(tagName, attributes = {}, properties = {}) {
  return Object.assign(new FakeElement(), { __tagName: tagName.toUpperCase(), __attributes: attributes }, properties);
}

function form(attributes = {}) {
  return Object.assign(Object.create(FakeHTMLFormElement.prototype), {
    __tagName: "FORM",
    __attributes: new Map(Object.entries(attributes))
  });
}

// path: innermost first, as composedPath() returns it. Non-elements (the
// document, the window) are on a real path too and must be skipped.
function press(type, path, fields = {}) {
  return Object.assign(new FakeEvent(), {
    type,
    isTrusted: true,
    button: 0,
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    altKey: false,
    __path: [...path, { nodeName: "#document" }, { window: true }],
    ...fields
  });
}

// Loads the scanner files with a controllable clock, and returns helpers
// that act as the browser (press) and the worker (openTab).
function observer({ base = null } = {}) {
  const pressListeners = {};
  const messageListeners = [];
  const clock = { now: 0 };
  const sandbox = loadScannerScripts({
    location: new URL("https://site.example/"),
    performance: { now: () => clock.now },
    HTMLFormElement: FakeHTMLFormElement,
    chrome: { runtime: { id: FAKE_EXTENSION_ID, onMessage: { addListener: (listener) => messageListeners.push(listener) } } },
    window: {
      addEventListener(type, listener, options) {
        (pressListeners[type] ??= []).push({ listener, options });
      }
    },
    document: Object.assign(fakeDocument({ url: "https://site.example/" }), {
      __querySelector: (selector) => (selector === "base[target]" ? base : null)
    })
  });

  return {
    sandbox,
    pressListeners,
    messageListeners,
    clock,
    press(event) {
      for (const { listener } of pressListeners[event.type] ?? []) {
        listener(event);
      }
    },
    openTab(message = TAB_OPENED, sender = FROM_WORKER) {
      for (const listener of messageListeners) {
        listener(message, sender, () => assert.fail("the observer sends no reply"));
      }
    },
    log() {
      return evaluate(sandbox, "newTabsOpenedFromThisPage()");
    }
  };
}

const PLAIN_IMG_PRESS = {
  kind: "pointer",
  button: 0,
  modifiers: false,
  tagName: "img",
  link: null,
  control: null,
  submitTarget: null
};

test("it listens for pointerdown, click and keydown on window, in the capture phase", () => {
  const { pressListeners, messageListeners } = observer();
  // The notification request observer, loaded in the same world, listens on
  // window too (decision 0011 §3; tests/notification-request-observer.test.js).
  const { "websentinel-notification-request": requestListener, ...presses } = pressListeners;

  assert.equal(requestListener.length, 1);
  assert.deepEqual(Object.keys(presses).sort(), ["click", "keydown", "pointerdown"]);
  for (const [type, registered] of Object.entries(presses)) {
    assert.equal(registered.length, 1, type);
    assert.equal(registered[0].options?.capture, true, type);
  }
  // Its own, and the download question's (scanner/download-press-reply.js,
  // decision 0012 §4a; tests/download-watch.test.js).
  assert.equal(messageListeners.length, 2);
});

test("a tab opened after a trusted press is logged with the press's facts and age", () => {
  const page = observer();

  page.clock.now = 1000;
  page.press(press("pointerdown", [element("img")]));
  page.clock.now = 1035.4;
  page.openTab();

  assert.deepEqual(page.log(), [{ press: PLAIN_IMG_PRESS, ageMs: 35, closed: null }]);
});

test("only the latest press is kept", () => {
  const page = observer();

  page.press(press("pointerdown", [element("img")]));
  page.clock.now = 200;
  page.press(press("keydown", [element("p")], { button: undefined }));
  page.clock.now = 250;
  page.openTab();

  assert.deepEqual(page.log(), [{ press: { ...PLAIN_IMG_PRESS, kind: "key", button: null, tagName: "p" }, ageMs: 50, closed: null }]);
});

// Measured in Brave, 2026-10-12: with a page that opens a tab on
// mousedown, the click after a press on a link landed on <html>.
test("the click that ends a pointer press keeps the press's facts and refreshes its time", () => {
  const page = observer();
  const link = element("a", { href: "#same-tab" });

  page.press(press("pointerdown", [link]));
  page.clock.now = 100;
  page.press(press("click", [element("html")]));
  page.clock.now = 174;
  page.openTab();

  assert.deepEqual(page.log(), [
    { press: { ...PLAIN_IMG_PRESS, tagName: "a", link: { target: "" } }, ageMs: 74, closed: null }
  ]);
});

test("a click with no pointerdown before it is a press of its own", () => {
  const page = observer();

  // Only one click per pointerdown is absorbed.
  page.press(press("pointerdown", [element("img")]));
  page.press(press("click", [element("img")]));
  page.press(press("click", [element("p")]));
  page.openTab();
  // A key press in between ends the pointer press.
  page.press(press("pointerdown", [element("img")]));
  page.press(press("keydown", [element("body")], { button: undefined }));
  page.press(press("click", [element("button")]));
  page.openTab();

  const [afterTwoClicks, afterKey] = page.log();
  assert.equal(afterTwoClicks.press.tagName, "p");
  assert.deepEqual([afterKey.press.tagName, afterKey.press.control], ["button", "button"]);
});

test("a forged click doesn't end a real pointer press", () => {
  const page = observer();

  page.press(press("pointerdown", [element("img")]));
  page.press(press("click", [element("html")], { isTrusted: false }));
  page.press(press("click", [element("p")]));
  page.openTab();

  assert.equal(page.log()[0].press.tagName, "img");
});

test("a tab opened with no press yet is logged without one", () => {
  const page = observer();

  page.openTab();

  assert.deepEqual(page.log(), [{ press: null, ageMs: null, closed: null }]);
});

// MDN, Event.isTrusted: false "when the event was dispatched via
// EventTarget.dispatchEvent()". A page can forge any press it likes.
test("forged presses are ignored", () => {
  const page = observer();

  for (const type of ["pointerdown", "click", "keydown"]) {
    page.press(press(type, [element("img")], { isTrusted: false }));
  }
  page.openTab();

  assert.deepEqual(page.log(), [{ press: null, ageMs: null, closed: null }]);
});

test("the button and modifier keys are recorded", () => {
  const page = observer();
  const link = element("a", { href: "/next" });

  page.press(press("pointerdown", [link], { button: 1 }));
  page.openTab();
  for (const modifier of ["ctrlKey", "metaKey", "shiftKey", "altKey"]) {
    page.press(press("pointerdown", [link], { [modifier]: true }));
    page.openTab();
  }

  const log = page.log();
  assert.deepEqual(log.map((entry) => [entry.press.button, entry.press.modifiers]), [
    [1, false],
    [0, true],
    [0, true],
    [0, true],
    [0, true]
  ]);
});

// CLAUDE.md hard boundary #1: a press observer that read keys would see
// what's typed into a password field.
test("a key press records the focused element and modifiers, never the key", () => {
  const page = observer();
  const event = press("keydown", [element("input", { type: "password" })], { ctrlKey: true });

  for (const name of ["key", "code", "keyCode", "which", "charCode"]) {
    Object.defineProperty(event, name, {
      get() {
        throw new Error(`the observer read event.${name}`);
      }
    });
  }
  delete event.button;

  page.press(event);
  page.openTab();

  assert.deepEqual(page.log(), [
    {
      press: { kind: "key", button: null, modifiers: true, tagName: "input", link: null, control: "input", submitTarget: null },
      ageMs: 0,
      closed: null
    }
  ]);
});

test("the nearest link on the path is recorded with its effective target", () => {
  const blank = observer();
  blank.press(press("pointerdown", [element("span"), element("a", { href: "/x", target: "_blank" })]));
  blank.openTab();
  assert.deepEqual(blank.log()[0].press.link, { target: "_blank" });
  assert.equal(blank.log()[0].press.tagName, "span");

  // No target of its own: the first <base target> applies.
  const based = observer({ base: element("base", { target: "_blank" }) });
  based.press(press("pointerdown", [element("a", { href: "/x" })]));
  based.openTab();
  assert.deepEqual(based.log()[0].press.link, { target: "_blank" });

  const plain = observer();
  plain.press(press("pointerdown", [element("area", { href: "/x" })]));
  plain.openTab();
  assert.deepEqual(plain.log()[0].press.link, { target: "" });

  // An empty target, present, wins over <base>.
  const empty = observer({ base: element("base", { target: "_blank" }) });
  empty.press(press("pointerdown", [element("a", { href: "/x", target: "" })]));
  empty.openTab();
  assert.deepEqual(empty.log()[0].press.link, { target: "" });

  // An <a> without href isn't a link.
  const bare = observer();
  bare.press(press("pointerdown", [element("a")]));
  bare.openTab();
  assert.equal(bare.log()[0].press.link, null);
});

test("a submit control records where its submission goes", () => {
  const cases = [
    [element("button", {}, { type: "submit", form: form({ target: "_blank" }) }), "_blank"],
    [element("button", { formtarget: "_self" }, { type: "submit", form: form({ target: "_blank" }) }), "_self"],
    [element("input", {}, { type: "image", form: form() }), ""],
    [element("button", {}, { type: "button", form: form({ target: "_blank" }) }), null],
    [element("button", {}, { type: "submit", form: null }), null]
  ];

  for (const [control, expected] of cases) {
    const page = observer();
    page.press(press("click", [control]));
    page.openTab();
    assert.equal(page.log()[0].press.submitTarget, expected, JSON.stringify(control));
    assert.equal(page.log()[0].press.control, control.__tagName.toLowerCase());
  }

  // With no target of its own or on the form, the base target; but an
  // empty one, present, wins over <base> (HTML, "get an element's target").
  const based = observer({ base: element("base", { target: "_blank" }) });
  based.press(press("click", [element("button", {}, { type: "submit", form: form() })]));
  based.openTab();
  based.press(press("click", [element("button", {}, { type: "submit", form: form({ target: "" }) })]));
  based.openTab();
  based.press(press("click", [element("button", { formtarget: "" }, { type: "submit", form: form({ target: "_blank" }) })]));
  based.openTab();
  assert.deepEqual(based.log().map((entry) => entry.press.submitTarget), ["_blank", "", ""]);
});

// Lesson 10.11.1 §6: a form's named controls replace its members, and a
// press inside a form puts the form on the path.
test("a clobbered form on the path doesn't break the press record", () => {
  const page = observer();
  const clobbered = form({ target: "_blank" });
  for (const name of ["tagName", "getAttribute", "matches", "target"]) {
    Object.defineProperty(clobbered, name, { value: element("input", { name }) });
  }
  const submit = element("button", {}, { type: "submit", form: clobbered });

  page.press(press("pointerdown", [element("p"), clobbered]));
  page.openTab();
  page.press(press("pointerdown", [submit, clobbered]));
  page.openTab();
  page.press(press("pointerdown", [clobbered]));
  page.openTab();

  const [onText, onSubmit, onForm] = page.log();
  assert.deepEqual(onText, { press: { ...PLAIN_IMG_PRESS, tagName: "p" }, ageMs: 0, closed: null });
  assert.equal(onSubmit.press.submitTarget, "_blank");
  assert.equal(onForm.press?.tagName, "form");
});

test("a press that can't be read is forgotten, and the page's event goes on", () => {
  const page = observer();

  page.press(press("pointerdown", [element("img")]));
  const unreadable = press("pointerdown", []);
  unreadable.__path = null;
  Object.defineProperty(unreadable, "__path", {
    get() {
      throw new Error("unreadable");
    }
  });

  assert.doesNotThrow(() => page.press(unreadable));
  page.openTab();

  assert.deepEqual(page.log(), [{ press: null, ageMs: null, closed: null }]);
});

test("only this extension's tab-opened message is logged", () => {
  const page = observer();

  page.press(press("pointerdown", [element("img")]));
  page.openTab(TAB_OPENED, { id: "someotherextension" });
  page.openTab(TAB_OPENED, {});
  // Called directly: openTab() would replace an undefined sender with its default.
  page.messageListeners[0](TAB_OPENED, undefined, () => {});
  page.openTab({ type: "scan-page" });
  page.openTab(null);

  assert.deepEqual(page.log(), []);
});

// Decision 0003 §5: a cap ahead of detection lets a page hide the entry
// that matters.
test("every tab is logged, with no cap", () => {
  const page = observer();

  page.press(press("pointerdown", [element("img")]));
  for (let i = 0; i < 60; i += 1) {
    page.openTab();
  }

  assert.equal(page.log().length, 60);
});

test("a scan gets a copy of the log, not the log itself", () => {
  const page = observer();

  page.press(press("pointerdown", [element("img")]));
  page.openTab({ type: "tab-opened-from-here", tab: 12 });
  page.openTab({ type: "opened-tab-closed", tab: 12, list: "easylist" });
  evaluate(
    page.sandbox,
    "(() => { const log = newTabsOpenedFromThisPage(); log[0].press.tagName = 'x'; log[0].closed.list = 'x'; log.push({}); return 0; })()"
  );

  assert.deepEqual(page.log(), [{ press: PLAIN_IMG_PRESS, ageMs: 0, closed: { list: "easylist" } }]);
});

test("scanPage() includes the log as newTabs", () => {
  const page = observer();

  page.press(press("pointerdown", [element("img")]));
  page.openTab();

  assert.deepEqual(evaluate(page.sandbox, "scanPage().newTabs"), [{ press: PLAIN_IMG_PRESS, ageMs: 0, closed: null }]);
});

// Pop-up blocking (decision 0009 §5): the worker names the tab it opened
// and, if it closed it as a pop-up, says so with the list. The tab's id
// pairs the two and is never reported.
test("a tab the worker closed as a pop-up is marked closed, with its list", () => {
  const page = observer();

  page.press(press("pointerdown", [element("img")]));
  page.openTab({ type: "tab-opened-from-here", tab: 12 });
  page.openTab({ type: "tab-opened-from-here", tab: 13 });
  page.openTab({ type: "opened-tab-closed", tab: 13, list: "easylist" });

  assert.deepEqual(page.log(), [
    { press: PLAIN_IMG_PRESS, ageMs: 0, closed: null },
    { press: PLAIN_IMG_PRESS, ageMs: 0, closed: { list: "easylist" } }
  ]);
});

test("a closed message from elsewhere, for an unknown tab, or malformed changes nothing", () => {
  const page = observer();

  page.openTab({ type: "tab-opened-from-here", tab: 12 });
  page.openTab({ type: "opened-tab-closed", tab: 12, list: "easylist" }, { id: "anotherextension" });
  page.openTab({ type: "opened-tab-closed", tab: 99, list: "easylist" });
  page.openTab({ type: "opened-tab-closed", tab: "12", list: "easylist" });
  page.openTab({ type: "opened-tab-closed", tab: 12 });
  page.openTab({ type: "opened-tab-closed", tab: 12, list: { title: "x" } });

  assert.deepEqual(page.log(), [{ press: null, ageMs: null, closed: null }]);
});
