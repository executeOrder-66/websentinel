// Tests for extension/scanner/notification-request-observer.js (decision
// 0011 §3, §5): the real file, loaded in manifest order in the scanner
// sandbox with new-tab-observer.js (whose press record it shares) and
// allow-control-scanner.js, driven through the listeners they register on
// a fake window.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { loadScannerScripts, evaluate, fakeDocument, FakeElement, FakeEvent } from "./helpers/content-script-sandbox.js";

const REQUEST_EVENT = "websentinel-notification-request";

function el(tag, { text } = {}, ...children) {
  const element = Object.assign(new FakeElement(), { __tagName: tag, __ownText: text, __children: children, __attributes: {} });
  for (const child of children) child.__parent = element;
  return element;
}

function press(type, path) {
  return Object.assign(new FakeEvent(), {
    type,
    isTrusted: true,
    button: 0,
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    altKey: false,
    __path: [...path, { nodeName: "#document" }, { window: true }]
  });
}

function observer({ Notification } = {}) {
  const listeners = {};
  const clock = { now: 0 };
  const sandbox = loadScannerScripts({
    location: new URL("https://site.example/"),
    performance: { now: () => clock.now },
    document: fakeDocument({ url: "https://site.example/" }),
    ...(Notification ? { Notification } : {}),
    window: {
      addEventListener(type, listener, options) {
        (listeners[type] ??= []).push({ listener, options });
      }
    }
  });
  const fire = (type, event = {}) => {
    for (const { listener } of listeners[type] ?? []) listener(event);
  };

  return {
    sandbox,
    listeners,
    clock,
    press: (event) => fire(event.type, event),
    ask: () => fire(REQUEST_EVENT, { type: REQUEST_EVENT, isTrusted: false }),
    log: () => evaluate(sandbox, "notificationRequestsOnThisPage()"),
    afterPressOn: (element) => vm.runInContext("notificationRequestAfterPressOn", sandbox)(element),
    permission: () => vm.runInContext("notificationPermissionHere()", sandbox)
  };
}

// An Allow button in a dialog with lure wording, inside a <body>.
function lureDialog() {
  const button = el("BUTTON", { text: "Allow" });
  const dialog = el("DIV", {}, el("P", { text: "Click Allow to continue" }), button);
  el("BODY", {}, dialog);
  return { button, dialog };
}

test("it listens for the hook's event on window, in the capture phase", () => {
  const { listeners } = observer();
  assert.equal(listeners[REQUEST_EVENT].length, 1);
  assert.equal(listeners[REQUEST_EVENT][0].options?.capture, true);
});

test("calls before any press share one entry, with the first time and a count", () => {
  const page = observer();

  page.clock.now = 2104.6;
  page.ask();
  page.clock.now = 2500;
  page.ask();
  page.ask();

  assert.deepEqual(page.log(), [{ atMs: 2105, count: 3, press: null, ageMs: null, allowControl: null }]);
});

test("a call after a press is logged with the press's facts and age", () => {
  const page = observer();
  const image = el("IMG");

  page.clock.now = 1000;
  page.press(press("pointerdown", [image]));
  page.clock.now = 1040.2;
  page.ask();

  assert.deepEqual(page.log(), [
    { atMs: 1040, count: 1, press: { kind: "pointer", tagName: "img", control: null }, ageMs: 40, allowControl: null }
  ]);
});

test("calls after the same press add to its count; a new press starts a new entry", () => {
  const page = observer();
  const image = el("IMG");

  page.press(press("pointerdown", [image]));
  page.ask();
  page.press(press("click", [image]));
  page.ask();
  page.ask();
  page.press(press("pointerdown", [image]));
  page.ask();

  assert.deepEqual(page.log().map((entry) => entry.count), [3, 1]);
});

test("a press on an Allow button with lure wording records the labels, read when the page asks", () => {
  const page = observer();
  const { button, dialog } = lureDialog();
  const label = el("SPAN", { text: "Allow" });

  page.clock.now = 500;
  page.press(press("pointerdown", [button]));
  page.clock.now = 530;
  page.ask();
  // The dialog goes away afterwards; the entry keeps what was there.
  dialog.__children = [];

  const [entry] = page.log();
  assert.deepEqual(entry.press, { kind: "pointer", tagName: "button", control: "button" });
  assert.deepEqual(entry.allowControl, { tagName: "button", pretextLabels: ["continue-gate"] });
  assert.equal(page.afterPressOn(button), 30);
  assert.equal(page.afterPressOn(label), null);
});

test("a press inside the button counts as a press on the button", () => {
  const page = observer();
  const icon = el("SPAN");
  const button = el("BUTTON", { text: "Allow" }, icon);
  el("BODY", {}, el("DIV", {}, el("P", { text: "Verify you are human" }), button));

  page.press(press("pointerdown", [icon, button]));
  page.ask();

  assert.deepEqual(page.log()[0].allowControl, { tagName: "button", pretextLabels: ["verification"] });
  assert.equal(page.afterPressOn(button), 0);
});

test("for Inspect, the soonest request after a press on the element is kept", () => {
  const page = observer();
  const { button } = lureDialog();

  page.clock.now = 0;
  page.press(press("pointerdown", [button]));
  page.clock.now = 12;
  page.ask();
  page.clock.now = 1000;
  page.press(press("pointerdown", [button]));
  page.clock.now = 1900;
  page.ask();

  assert.equal(page.afterPressOn(button), 12, "the soonest, not the latest");
});

test("a press on anything else records no labels", () => {
  const page = observer();
  const button = el("BUTTON", { text: "Turn on alerts" });
  el("BODY", {}, el("DIV", { text: "Click Allow to continue" }, button));

  page.press(press("pointerdown", [button]));
  page.ask();

  assert.equal(page.log()[0].allowControl, null);
  assert.equal(page.afterPressOn(button), null);
});

test("the scan gets a copy, so it can't change the log", () => {
  const page = observer();
  const { button } = lureDialog();
  page.press(press("pointerdown", [button]));
  page.ask();

  const [entry] = vm.runInContext("notificationRequestsOnThisPage()", page.sandbox);
  entry.count = 99;
  entry.allowControl.pretextLabels.push("download");

  assert.equal(page.log()[0].count, 1);
  assert.deepEqual(page.log()[0].allowControl.pretextLabels, ["continue-gate"]);
  assert.equal(Object.hasOwn(page.log()[0], "pressId"), false);
});

test("the site's permission is read from Notification, and is null without it", () => {
  // Notification is a function (a class) in the browser.
  for (const permission of ["granted", "denied", "default"]) {
    const Notification = Object.assign(function () {}, { permission });
    assert.equal(observer({ Notification }).permission(), permission);
  }
  assert.equal(observer().permission(), null);
  assert.equal(observer({ Notification: { permission: "granted" } }).permission(), null, "not the real API");
});
