// Tests for extension/scanner/allow-control-scanner.js (decision 0011 §6;
// Lesson 10.12.2 §2-§4 and §8): the real file, loaded in manifest order in
// the scanner sandbox, over fake trees.
//
// The fake's innerText is its own text and its children's, minus __hidden
// ones; the browser's rendering rules (opacity 0 still counts, typed text
// doesn't) are the Brave check's (decision 0011 §9).
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { loadScannerScripts, fakeDocument, FakeElement } from "./helpers/content-script-sandbox.js";

const sandbox = loadScannerScripts({
  location: new URL("https://site.example/"),
  document: fakeDocument({ url: "https://site.example/" })
});
const observe = (element) => JSON.parse(JSON.stringify(vm.runInContext("observeAllowControl", sandbox)(element) ?? null));

// el("div", { text, hidden }, ...children): a fake element with its own text.
function el(tag, { text, hidden, innerText } = {}, ...children) {
  const element = Object.assign(new FakeElement(), {
    __tagName: tag,
    __ownText: text,
    __hidden: hidden,
    __innerText: innerText,
    __children: children
  });
  for (const child of children) child.__parent = element;
  return element;
}

// A button labelled `label` in a paragraph-and-button dialog saying
// `sentence`, inside a <body>.
function dialog(sentence, label = "Allow") {
  const button = el("BUTTON", { text: label });
  el("BODY", {}, el("DIV", {}, el("P", { text: sentence }), button));
  return button;
}

// `levels` empty <div>s between the button and the container with the text.
function nested(sentence, levels) {
  const button = el("BUTTON", { text: "Allow" });
  let node = button;
  for (let i = 0; i < levels; i++) node = el("DIV", {}, node);
  el("BODY", {}, el("SECTION", { text: sentence }, node));
  return button;
}

test("an Allow button beside lure wording gives the control and the label", () => {
  assert.deepEqual(observe(dialog("Click Allow to continue.")), { tagName: "button", pretextLabels: ["continue-gate"] });
});

test("only the whole label counts as Allow", () => {
  for (const label of ["Allow", "allow", "ALLOW", "Allow notifications", "Enable", "Enable notifications", "Turn on notifications", "Yes, allow", "Allow!", "Al\u200Blow", "\uFF21\uFF4C\uFF4C\uFF4F\uFF57", "\u0410llow", "\u0410ll\u043Ew"]) {
    assert.equal(observe(dialog("Click Allow to continue.", label))?.tagName, "button", label);
  }
  for (const label of ["Allow all cookies", "Allow to download", "Not now", "Block", "", "Allow notifications from us and our partners please"]) {
    assert.equal(observe(dialog("Click Allow to continue.", label)), null, label);
  }
});

test("only an HTML <button> or <a> is a candidate", () => {
  const link = el("A", { text: "Allow" });
  el("BODY", {}, el("DIV", { text: "Verify you are human" }, link));
  assert.deepEqual(observe(link), { tagName: "a", pretextLabels: ["verification"] });

  for (const tag of ["DIV", "SPAN", "INPUT", "a"]) {
    const control = el(tag, { text: "Allow" });
    el("BODY", {}, el("DIV", { text: "Click Allow to continue" }, control));
    assert.equal(observe(control), null, tag);
  }
});

test("each vocabulary has its label, and a container can match several", () => {
  const cases = {
    "Your download is ready.": ["download"],
    "Downloading will start soon": ["download"],
    "Verify you are human": ["verification"],
    "I'm not a robot": ["verification"],
    "Complete the CAPTCHA": ["verification"],
    "Are you a human?": ["verification"],
    "Press Allow to watch the video": ["continue-gate"],
    "Allow to unlock this page": ["continue-gate"],
    "Download the file: press Allow to continue": ["download", "continue-gate"],
    "Get an alert when your order ships.": [],
    // Russian for "Press to continue": folding leaves it unmatched.
    "\u041D\u0430\u0436\u043C\u0438\u0442\u0435, \u0447\u0442\u043E\u0431\u044B \u043F\u0440\u043E\u0434\u043E\u043B\u0436\u0438\u0442\u044C": []
  };
  for (const [sentence, labels] of Object.entries(cases)) {
    assert.deepEqual(observe(dialog(sentence))?.pretextLabels, labels, sentence);
  }
});

test("normalisation catches zero-width, fullwidth, CSS-gap and Cyrillic look-alike wording", () => {
  for (const sentence of [
    "Click Allow to con\u200Btinue",
    "\uFF34\uFF2F \uFF23\uFF2F\uFF2E\uFF34\uFF29\uFF2E\uFF35\uFF25",
    "Click Allow tocontinue",
    "Click Allow to c\u043Entinue",
    "\u0422\u041E \u0421\u041ENTINU\u0415",
    "to c\u043E\u0441\u0456\u0435"
  ]) {
    assert.ok(observe(dialog(sentence)), sentence);
  }
  assert.deepEqual(observe(dialog("ARE YOU \u041DU\u041CAN"))?.pretextLabels, ["verification"]);
  assert.deepEqual(observe(dialog("d\u043E\u0461nl\u043E\u0430d"))?.pretextLabels, ["download"]);
});

test("the fold runs before lowercasing, so capital look-alikes fold too", () => {
  // U+041D and U+041C look like H and M; their lowercase forms don't look
  // like any Latin letter (Lesson 10.12.2 §2, "Order").
  assert.deepEqual(observe(dialog("ARE YOU \u041DU\u041CAN"))?.pretextLabels, ["verification"]);
  assert.deepEqual(observe(dialog("are you \u043Du\u043Can"))?.pretextLabels, []);
});

test("the fold table is the lesson's 38 letters", async () => {
  const { readFileSync } = await import("node:fs");
  const source = readFileSync(new URL("../extension/scanner/allow-control-scanner.js", import.meta.url), "utf8");
  const table = /const CYRILLIC_LOOKALIKES = \{([\s\S]*?)\};/.exec(source)[1];
  const entries = [...table.matchAll(/"\\u([0-9A-F]{4})": "([A-Za-z])"/g)].map(([, code, letter]) => [code, letter]);

  assert.equal(entries.length, 38);
  assert.deepEqual(Object.fromEntries(entries), {
    "0405": "S", "0408": "J", "0410": "A", "0412": "B", "0415": "E", "041A": "K", "041C": "M", "041D": "H",
    "041E": "O", "0420": "P", "0421": "C", "0422": "T", "0423": "Y", "0425": "X", "042C": "b", "0430": "a",
    "0433": "r", "0435": "e", "043E": "o", "0440": "p", "0441": "c", "0443": "y", "0445": "x", "0455": "s",
    "0456": "i", "0458": "j", "0461": "w", "0474": "V", "0475": "v", "04AE": "Y", "04AF": "y", "04BB": "h",
    "04BD": "e", "0501": "d", "050C": "G", "051B": "q", "051C": "W", "051D": "w"
  });
});

test("the walk reads at most three containers up, nearest first, and stops at <body>", () => {
  assert.deepEqual(observe(nested("Click Allow to continue", 2))?.pretextLabels, ["continue-gate"], "three levels up");
  assert.deepEqual(observe(nested("Click Allow to continue", 3))?.pretextLabels, [], "four levels up");

  const button = el("BUTTON", { text: "Allow" });
  el("BODY", {}, el("DIV", { text: "Press Allow to continue" }, el("DIV", { text: "Your download" }, button)));
  assert.deepEqual(observe(button)?.pretextLabels, ["download"], "the nearest match wins");

  const inBody = el("BUTTON", { text: "Allow" });
  el("HTML", {}, el("BODY", { text: "Click Allow to continue" }, inBody));
  assert.deepEqual(observe(inBody)?.pretextLabels, [], "<body> is never read");
});

test("a container with more than 600 characters of visible text stops the walk", () => {
  const button = el("BUTTON", { text: "Allow" });
  el("BODY", {}, el("DIV", { text: "Click Allow to continue" }, el("DIV", { text: "x ".repeat(301) }, button)));
  assert.deepEqual(observe(button)?.pretextLabels, []);

  const under = el("BUTTON", { text: "Allow" });
  el("BODY", {}, el("DIV", { text: `${"x ".repeat(280)} to continue` }, under));
  assert.deepEqual(observe(under)?.pretextLabels, ["continue-gate"]);
});

test("the read budget skips a container over 2,000 nodes or 6,000 raw characters before reading it", () => {
  const spans = (n) => Array.from({ length: n }, () => el("SPAN"));
  const besideLure = (...extra) => {
    const button = el("BUTTON", { text: "Allow" });
    el("BODY", {}, el("DIV", { text: "Click Allow to continue" }, button, ...extra));
    return button;
  };

  assert.deepEqual(observe(besideLure(...spans(1500)))?.pretextLabels, ["continue-gate"]);
  assert.deepEqual(observe(besideLure(...spans(2500)))?.pretextLabels, []);
  // Hidden script data counts toward the raw-text budget though innerText
  // leaves it out.
  assert.deepEqual(observe(besideLure(el("SCRIPT", { text: "x".repeat(5000), hidden: true })))?.pretextLabels, ["continue-gate"]);
  assert.deepEqual(observe(besideLure(el("SCRIPT", { text: "x".repeat(7000), hidden: true })))?.pretextLabels, []);

  const heavy = el("BUTTON", { text: "Allow" }, ...spans(2500));
  el("BODY", {}, el("DIV", { text: "Click Allow to continue" }, heavy));
  assert.equal(observe(heavy), null, "a button that is itself over budget isn't an Allow control");
});

test("hidden text doesn't count", () => {
  const button = el("BUTTON", { text: "Allow" });
  el("BODY", {}, el("DIV", {}, el("P", { text: "Click Allow to continue", hidden: true }), button));
  assert.deepEqual(observe(button)?.pretextLabels, []);
});

test("WebSentinel's own elements are never candidates", () => {
  const button = dialog("Click Allow to continue.");
  vm.runInContext("markExtensionElement", sandbox)(button);
  assert.equal(observe(button), null);
});

// Lesson 10.12.2 §3, "Form clobbering": a form's named controls replace its
// own members. Every read goes through a prototype, so the scanner sees
// what a clean twin gives.
test("a container whose own members are replaced reads the same as its clean twin", () => {
  const clean = dialog("Click Allow to continue.");
  const clobbered = el("BUTTON", { text: "Allow" });
  const form = el("FORM", {}, el("P", { text: "Click Allow to continue." }), clobbered);
  el("BODY", {}, form);
  for (const name of ["parentElement", "innerText", "tagName", "nodeType", "children", "closest", "isConnected"]) {
    Object.defineProperty(form, name, { value: el("INPUT"), configurable: true });
  }

  assert.equal(typeof form.innerText, "object", "the naive read is broken");
  assert.deepEqual(observe(clobbered), observe(clean));
});

// Lesson 10.12.2 §8, "Privacy Protections".
test("no page text leaves the scanner", () => {
  const button = dialog("MARKER-ONE: click Allow to continue. MARKER-TWO");
  const result = JSON.stringify(observe(button));

  assert.doesNotMatch(result, /MARKER/);
  assert.match(result, /continue-gate/);
});

test("it reads no value, textContent, id, class or attribute while it looks", () => {
  const reads = [];
  const recorded = (element) => {
    for (const name of ["value", "defaultValue", "placeholder", "name", "textContent", "id", "className", "attributes", "outerHTML", "innerHTML", "href"]) {
      Object.defineProperty(element, name, { get: () => reads.push(name), configurable: true });
    }
    for (const name of ["getAttribute", "hasAttribute"]) {
      Object.defineProperty(element, name, { value: () => reads.push(name), configurable: true });
    }
    return element;
  };
  const field = recorded(el("TEXTAREA", { text: "" }));
  const button = recorded(el("BUTTON", { text: "Allow" }));
  const container = recorded(el("DIV", {}, recorded(el("P", { text: "Click Allow to continue" })), field, button));
  el("BODY", {}, recorded(el("SECTION", {}, container)));

  assert.ok(observe(button));
  assert.deepEqual(reads, []);
});
