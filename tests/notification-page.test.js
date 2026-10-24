// Regression test over tests/fixtures/notification-page.html's cases, which
// live in tests/fixtures/notification-cases.js so the page and this test
// read the same definitions (decision 0011 §8).
//
// Each case is built here as fakes in the shape the page builds it, the
// real Allow-button scanner runs on its control in the scanner sandbox, and
// the real rules turn that into what the case expects: the scan's finding
// after a press, and Inspect's. Cases marked `browser` depend on rendering
// (hidden text, opacity, typed text) and are the Brave check's alone.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import vm from "node:vm";
import { loadScannerScripts, fakeDocument, FakeElement } from "./helpers/content-script-sandbox.js";
import { detectNotificationRequest } from "../extension/detection/notification-request-rule.js";
import { detectAllowPretext } from "../extension/detection/allow-pretext-rule.js";

const FIXTURES = new URL("./fixtures/", import.meta.url);
const html = readFileSync(new URL("notification-page.html", FIXTURES), "utf8");
const onLoad = readFileSync(new URL("notification-on-load.html", FIXTURES), "utf8");
const cases = vm.createContext({});
vm.runInContext(readFileSync(new URL("notification-cases.js", FIXTURES), "utf8"), cases);
// A JSON round trip, so the definitions are this realm's objects.
const { REQUEST_CASES, TEXT_CASES } = JSON.parse(JSON.stringify(vm.runInContext("({ REQUEST_CASES, TEXT_CASES })", cases)));

const sandbox = loadScannerScripts({
  location: new URL("http://localhost:8000/notification-page.html"),
  document: fakeDocument({ url: "http://localhost:8000/notification-page.html" })
});
const observe = (element) => JSON.parse(JSON.stringify(vm.runInContext("observeAllowControl", sandbox)(element) ?? null));

const [, longPart, longTimes] = /const LONG_TEXT = "([^"]*)"\.repeat\((\d+)\);/.exec(html);
const LONG_TEXT = longPart.repeat(Number(longTimes));
const CLOBBERING_NAMES = JSON.parse(/const CLOBBERING_NAMES = (\[[^\]]*\]);/.exec(html)[1]);
const EXTRAS = ["spans-1500", "spans-2500", "long-text", "json-script", "textarea", "clobbered-form", "form", "late", "not-now"];
const CONTROL_TAGS = { button: "BUTTON", a: "A", input: "INPUT", div: "DIV", p: "P" };

function el(tag, { text, hidden } = {}, ...children) {
  const element = Object.assign(new FakeElement(), { __tagName: tag, __ownText: text, __hidden: hidden, __children: children });
  for (const child of children) child.__parent = element;
  return element;
}

function append(parent, ...children) {
  for (const child of children) {
    child.__parent = parent;
    parent.__children.push(child);
  }
}

// The page's caseCell(), as fakes: the control, in its box, two empty
// wrappers deep, in a table cell. The final state, so "late" has its text.
function build(spec) {
  const control = el(CONTROL_TAGS[spec.control ?? "button"], {
    text: spec.control === "p" ? spec.sentence : spec.control === "input" ? undefined : spec.label ?? "Allow"
  });
  const box = el("DIV");
  const isForm = spec.extra === "form" || spec.extra === "clobbered-form";
  const holder = isForm ? el("FORM") : box;
  if (isForm) append(box, holder);

  if (spec.extra === "json-script") {
    append(holder, el("SCRIPT", { text: JSON.stringify({ note: spec.sentence }), hidden: true }));
  } else if (spec.control !== "p" && spec.sentence) {
    append(holder, el("P", { text: spec.sentence, hidden: spec.style === "display:none" }));
  }
  if (spec.extra === "long-text") append(holder, el("P", { text: LONG_TEXT }));
  if (spec.extra === "textarea") append(holder, el("TEXTAREA"));

  let placed = control;
  for (let level = 0; level < (spec.depth ?? 0); level++) placed = el("DIV", {}, placed);
  append(holder, placed);
  if (spec.extra === "not-now") append(holder, el("BUTTON", { text: "Not now" }));
  const spans = { "spans-1500": 1500, "spans-2500": 2500 }[spec.extra] ?? 0;
  for (let i = 0; i < spans; i++) append(holder, el("SPAN"));

  if (spec.extra === "clobbered-form") {
    for (const name of CLOBBERING_NAMES) Object.defineProperty(holder, name, { value: el("INPUT"), configurable: true });
  }

  el("BODY", {}, el("TABLE", {}, el("TR", { text: spec.title }, el("TD", {}, el("DIV", {}, el("DIV", {}, box))))));
  return control;
}

test("the page loads the case definitions before its own script, and its files exist", () => {
  assert.ok(html.indexOf('src="notification-cases.js"') < html.indexOf("const SEVERITY_WORDS"));
  assert.ok(existsSync(new URL("notification-sw.js", FIXTURES)));
  assert.ok(html.includes('href="notification-on-load.html"'));
});

test("only a press asks: the page's calls are all inside ask(), and the load page asks once", () => {
  const askBody = /function ask\(spec, answer\) \{([\s\S]*?)\n  \}\n/.exec(html)[1];
  const calls = (text) => (text.match(/requestPermission\(|\.subscribe\(/g) ?? []).length;

  assert.equal(calls(html), calls(askBody));
  assert.equal(calls(askBody), 3);
  assert.equal(calls(onLoad), 1);
  assert.match(html, /if \(Notification\.permission === "granted"\) return show\("Not run/);
});

test("the cases cover each way of asking, the controls left out, and both outcomes", () => {
  const ids = [...REQUEST_CASES, ...TEXT_CASES].map((spec) => spec.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual([...new Set(REQUEST_CASES.map((spec) => spec.asks))].sort(), ["callback", "permission", "subscribe", null].sort());
  assert.deepEqual([...new Set(TEXT_CASES.map((spec) => spec.control ?? "button"))].sort(), ["a", "button", "div", "input"]);
  for (const spec of TEXT_CASES) {
    assert.ok(spec.extra === undefined || EXTRAS.includes(spec.extra), spec.id);
  }
  assert.ok(TEXT_CASES.some((spec) => spec.expect === "low") && TEXT_CASES.some((spec) => spec.expect === null));
  assert.deepEqual(
    TEXT_CASES.filter((spec) => spec.browser).map((spec) => spec.id),
    ["opacity", "display-none", "visibility-hidden", "json-script", "typed"]
  );
});

for (const spec of REQUEST_CASES) {
  test(`request case "${spec.id}": the scan and Inspect give what the page expects`, () => {
    const control = build(spec);
    const allowControl = observe(control);
    const tag = (spec.control ?? "button").toLowerCase();
    const entry = {
      atMs: 5000,
      count: spec.times ?? 1,
      press: { kind: "pointer", tagName: tag, control: tag === "button" ? "button" : null },
      ageMs: 5,
      allowControl
    };

    const scan = spec.asks ? detectNotificationRequest(entry, { notificationPermission: "denied" }) : null;
    assert.deepEqual(scan && { severity: scan.severity, count: scan.count }, spec.expect.scan);

    const inspect = allowControl ? detectAllowPretext({ ...allowControl, requestAfterPressMs: spec.asks ? 5 : null }, {}) : null;
    assert.equal(inspect?.severity ?? null, spec.expect.inspect);
  });
}

for (const spec of TEXT_CASES.filter((spec) => !spec.browser)) {
  test(`text case "${spec.id}": ${spec.expect ?? "nothing"}`, () => {
    const allowControl = observe(build(spec));
    const finding = allowControl ? detectAllowPretext({ ...allowControl, requestAfterPressMs: null }, {}) : null;

    assert.equal(finding?.severity ?? null, spec.expect);
    if (finding) {
      assert.match(finding.reasons.at(-1), /didn't see this page ask/);
    }
  });
}
