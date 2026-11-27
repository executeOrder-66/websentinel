// Tests for Inspect Mode's observation and analysis (decision 0007, Phase
// 14): inspect/element-observation.js and inspect/inspect-analysis.js in the
// content-script sandbox, and the page scan's rules run on the result.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import {
  loadScannerScripts,
  evaluate,
  fakeDocument,
  parseForms,
  FakeElement,
  FakeEvent,
  FakeHTMLFormElement,
  FAKE_EXTENSION_ID
} from "./helpers/content-script-sandbox.js";
import { collectFindings } from "../extension/detection/collect-findings.js";

const PAGE_URL = "https://site.example/account";

function element(tagName, attributes = {}, { parent = null, text = "", rect = { left: 10, top: 20, width: 120, height: 30 }, style, ...rest } = {}) {
  const el = Object.assign(new FakeElement(), {
    __tagName: tagName.toUpperCase(),
    __attributes: attributes,
    __parent: parent,
    __text: text,
    // Its own text, which the fake's innerText reads (decision 0022).
    __ownText: text,
    __rect: rect,
    __style: style,
    __children: [],
    textContent: text,
    ...rest
  });
  if (parent) parent.__children.push(el);
  return el;
}

function inspector({ anchors = [], forms = [], controls = [], interactive = [], elementFromPoint, sendMessage, globals = {} } = {}) {
  const sent = [];
  const listeners = [];
  const sandbox = loadScannerScripts({
    location: new URL(PAGE_URL),
    prefixes: ["scanner/", "inspect/", "popup/"],
    HTMLFormElement: FakeHTMLFormElement,
    chrome: {
      runtime: {
        id: FAKE_EXTENSION_ID,
        onMessage: { addListener() {} },
        sendMessage: async (message) => {
          sent.push(JSON.parse(JSON.stringify(message)));
          return sendMessage ? sendMessage(message) : { type: "inspect-result", findings: [] };
        }
      }
    },
    console: { ...console, warn() {} },
    window: {
      addEventListener: (type, listener) => listeners.push({ type, listener })
    },
    document: fakeDocument({ url: PAGE_URL, anchors, forms, controls, interactive, elementFromPoint }),
    ...globals
  });

  return {
    sandbox,
    sent,
    listeners,
    observe: (selectedTarget, rawTarget = selectedTarget) =>
      JSON.parse(JSON.stringify(vm.runInContext("observeSelection", sandbox)({ rawTarget, selectedTarget }))),
    value: (code) => evaluate(sandbox, code)
  };
}

test("a link: its profile, its sanitized destination, and the page scan's own link observation", () => {
  const link = element("a", { href: "https://192.0.2.10:8443/setup.zip?token=abc#x", download: "" }, { text: "Download" });
  const page = inspector({ anchors: [link] });
  const observation = page.observe(link);

  assert.equal(observation.profile.tagName, "a");
  assert.equal(observation.profile.text, "Download");
  assert.deepEqual(
    {
      kind: observation.destination.kind,
      relation: observation.destination.relation,
      category: observation.destination.destination.category,
      href: observation.destination.url.href,
      hasQuery: observation.destination.url.hasQuery,
      hasDownloadAttribute: observation.destination.hasDownloadAttribute,
      pathExtension: observation.destination.pathExtension
    },
    {
      kind: "link",
      relation: "self",
      category: "cross-origin",
      href: "https://192.0.2.10:8443/setup.zip",
      hasQuery: true,
      hasDownloadAttribute: true,
      pathExtension: "zip"
    }
  );
  // Exactly what the page scan records for the same link.
  assert.deepEqual(observation.links, page.value("scanLinks()"));
  assert.ok(!JSON.stringify(observation).includes("token=abc"), "the query never enters the observation");
});

test("a button inside a link: the link carries the destination", () => {
  const link = element("a", { href: "https://example.net/offer" }, { text: "Continue" });
  const button = element("button", {}, { parent: link, text: "Continue", type: "button" });
  const observation = inspector({ anchors: [link] }).observe(button);

  assert.equal(observation.profile.tagName, "button");
  assert.equal(observation.destination.relation, "ancestor");
  assert.equal(observation.destination.carrierTagName, "a");
  assert.equal(observation.destination.linkContainsInteractiveContent, true);
  assert.equal(observation.links.length, 1);
});

test("a javascript: link has no path extension, and a plain button no destination", () => {
  const scriptLink = element("a", { href: "javascript:void(0)" });
  const plain = element("button", {}, { type: "button" });
  const page = inspector({ anchors: [scriptLink] });

  assert.equal(page.observe(scriptLink).destination.destination.category, "special-scheme");
  assert.equal(page.observe(scriptLink).destination.pathExtension, null);
  // Lesson 10.8.2 §4: without the http(s) gate, mailto's "path" would end in ".com".
  const mail = element("a", { href: "mailto:security@example.com" });
  assert.equal(inspector({ anchors: [mail] }).observe(mail).destination.pathExtension, null);
  const observation = page.observe(plain);
  assert.deepEqual([observation.destination, observation.links, observation.forms], [null, [], []]);
});

// CLAUDE.md hard boundary #1.
test("a password field's type is recorded, never its value", () => {
  const field = element("input", { type: "password" }, { type: "password" });
  Object.defineProperty(field, "value", {
    get() {
      throw new Error("Inspect Mode read a field's value");
    }
  });

  const observation = inspector().observe(field);
  assert.equal(observation.profile.inputType, "password");
  assert.deepEqual(observation.forms, []);
});

test("a submit button in a form gives the form's observation, as the page scan has it", () => {
  const html = '<form action="http://collector.example/login"><input type="password" name="p"><button type="submit">Sign in</button></form>';
  const { forms, controls } = parseForms(html, { baseURI: PAGE_URL, documentURL: PAGE_URL });
  const submit = element("button", {}, { type: "submit", form: forms[0], text: "Sign in" });
  const page = inspector({ forms, controls });

  const observation = page.observe(submit);
  assert.deepEqual(observation.forms, page.value("scanForms()"));
  assert.equal(observation.forms[0].hasPasswordField, true);
  // The button's destination is where it sends the form.
  assert.deepEqual(
    [observation.destination.kind, observation.destination.relation, observation.destination.url.href],
    ["form", "submits", "http://collector.example/login"]
  );

  // With its own formaction, that instead (the attribute, not the
  // property's page-address fallback).
  const override = element("button", { formaction: "https://other.example/send" }, {
    type: "submit",
    form: forms[0],
    formAction: "https://other.example/send"
  });
  assert.equal(page.observe(override).destination.url.href, "https://other.example/send");
  const plain = element("button", {}, { type: "submit", form: forms[0], formAction: PAGE_URL });
  assert.equal(page.observe(plain).destination.url.href, "http://collector.example/login");
});

// Lesson 10.8.1 §4: a form's named controls replace its members.
test("a form whose controls are named tagName, closest, action and isConnected is observed normally", () => {
  const html = '<form action="/save"><input name="tagName"><input name="closest"><input name="action"><input name="isConnected"></form>';
  const { forms, controls } = parseForms(html, { baseURI: PAGE_URL, documentURL: PAGE_URL });
  const form = forms[0];
  Object.assign(form, { __tagName: "FORM", __rect: { left: 0, top: 0, width: 300, height: 100 }, __text: "" });

  const observation = inspector({ forms, controls }).observe(form);
  assert.equal(observation.profile.tagName, "form");
  assert.equal(observation.destination.kind, "form");
  assert.equal(observation.destination.url.href, "https://site.example/save");
  assert.equal(observation.forms.length, 1);
});

test("a transparent overlay: its observation and the controls whose clicks it would take", () => {
  const overlay = element("div", {}, { rect: { left: 0, top: 0, width: 1280, height: 720 }, style: { opacity: "0.02" } });
  const button = element("button", {}, { rect: { left: 590, top: 340, width: 100, height: 40 }, type: "button" });
  const page = inspector({ interactive: [button], elementFromPoint: () => overlay });

  const observation = page.observe(overlay);
  assert.equal(observation.overlays.length, 1);
  assert.deepEqual(observation.hitTests, [{ tagName: "button", coveredBy: [0] }]);

  const [finding] = collectFindings(observation);
  assert.deepEqual([finding.type, finding.severity], ["possible-click-interception", "high"]);
});

// Decision 0037 §3d: a selected frame gets the page scan's frame rule, with
// its own hit tests, as an overlay does.
function frameElement({ src = "https://consent.example/dialog?id=SECRET", title = "", style = { opacity: "1" }, rect = { left: 0, top: 0, width: 1280, height: 720 } } = {}) {
  return element("iframe", src ? { src, title } : { title }, { rect, style, src: src ?? "", title, sandbox: [] });
}

test("a selected frame: its observation, with the controls its own hit tests send to it, and the frame rule's finding", () => {
  const frame = frameElement();
  const buttons = [590, 700].map((left) => element("button", {}, { rect: { left, top: 340, width: 100, height: 40 }, type: "button" }));
  const page = inspector({ interactive: buttons, elementFromPoint: () => frame });

  const observation = page.observe(frame);
  assert.deepEqual(observation.iframes, [
    {
      src: "https://consent.example/dialog",
      title: "",
      sandbox: [],
      hasSrcdoc: false,
      rect: { left: 0, top: 0, width: 1280, height: 720 },
      opacity: "1",
      visibility: "visible",
      pointerEvents: "auto",
      coveredControls: ["button", "button"]
    }
  ]);
  assert.deepEqual(observation.hitTests, [{ tagName: "button", coveredBy: [0] }, { tagName: "button", coveredBy: [0] }]);

  const findings = collectFindings(observation);
  assert.deepEqual(findings.map(({ type, severity, reasons }) => [type, severity, reasons]), [
    [
      "other-site-frame-over-page",
      "medium",
      ["A frame from consent.example covers 100% of the window.", "Clicking the middle of 2 buttons on this page would hit the frame instead."]
    ]
  ]);
});

test("a selected frame with no box covers nothing, and anything that isn't a frame has no frame observation", () => {
  const hidden = frameElement({ rect: { left: 0, top: 0, width: 0, height: 0 } });
  const button = element("button", {}, { rect: { left: 590, top: 340, width: 100, height: 40 }, type: "button" });
  const page = inspector({ interactive: [button], elementFromPoint: () => hidden });

  const observation = page.observe(hidden);
  assert.deepEqual([observation.overlays, observation.hitTests, observation.iframes[0].coveredControls], [[], [], []]);
  assert.deepEqual(collectFindings(observation), []);
  assert.deepEqual(page.observe(button).iframes, []);
});

test("text is capped at 200 characters, with a flag; a detached element isn't observed", () => {
  const long = element("button", {}, { text: `  ${"x".repeat(5000)}`, type: "button" });
  const observation = inspector().observe(long);
  assert.equal(observation.profile.text.length, 200);
  assert.equal(observation.profile.isTruncated, true);

  const gone = element("button", {}, { __connected: false });
  gone.__connected = false;
  assert.equal(inspector().observe(gone), null);
});

// The analysis step: what the panel will be told, in order. A press is
// dispatched to the guard's own listeners, as the browser would.
function press(page, target) {
  const event = Object.assign(new FakeEvent(), {
    type: "pointerdown",
    isTrusted: true,
    button: 0,
    __path: [target],
    preventDefault() {},
    stopImmediatePropagation() {}
  });
  for (const { type, listener } of page.listeners) {
    if (type === "pointerdown") {
      listener(event);
      break; // the guard is first, and stops the event
    }
  }
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

function analysisPage(options) {
  const page = inspector(options);
  vm.runInContext("globalThis.results = []; inspectAnalysis.onResult((r) => results.push(r)); inspectController.start()", page.sandbox);
  return page;
}

test("a selection is observed, sent to the worker, and its findings published", async () => {
  const link = element("a", { href: "https://192.0.2.10/x" }, { text: "x" });
  const finding = { type: "suspicious-url-structure", severity: "high", score: 40, reasons: ["r"], count: 1 };
  const page = analysisPage({ anchors: [link], sendMessage: () => ({ type: "inspect-result", findings: [finding] }) });

  press(page, link);
  await settle();

  const results = page.value("results");
  assert.deepEqual(results.map((r) => r.status), ["analysing", "done"]);
  assert.deepEqual(results[1].findings, [finding]);
  assert.equal(page.sent.length, 1);
  assert.equal(page.sent[0].type, "inspect-element");
  assert.equal(results[1].observation.profile.tagName, "a", "the panel keeps the profile");
});

// Decision 0011 §7: the worker gets the rules' inputs, not the profile and
// its text.
test("only what the rules read goes to the worker; the element's text stays in the page", async () => {
  const button = element("button", {}, { text: "MARKER-TEXT on the button" });
  const page = analysisPage({ controls: [button] });

  press(page, button);
  await settle();

  assert.deepEqual(Object.keys(page.sent[0].observation).sort(), [
    "allowControls", "destination", "element", "forms", "hitTests", "iframes", "links", "notificationPermission", "overlays", "page", "viewport"
  ]);
  assert.deepEqual(page.sent[0].observation.iframes, []);
  // Two labels for the activity record (decision 0013 §4), never the text.
  assert.deepEqual(page.sent[0].observation.element, { tagName: "button", destinationCategory: null });
  assert.doesNotMatch(JSON.stringify(page.sent), /MARKER-TEXT/);
  assert.match(page.value("results")[1].observation.profile.text, /MARKER-TEXT/);
});

test("of a selected frame, only the frame rule's inputs go to the worker: not its title or sandbox", async () => {
  const frame = frameElement({ title: "MARKER-TITLE" });
  frame.sandbox = ["allow-scripts"];
  const button = element("button", {}, { rect: { left: 590, top: 340, width: 100, height: 40 }, type: "button" });
  const page = analysisPage({ interactive: [button], elementFromPoint: () => frame });

  press(page, frame);
  await settle();

  const [sentFrame] = page.sent[0].observation.iframes;
  assert.deepEqual(Object.keys(sentFrame).sort(), ["coveredControls", "hasSrcdoc", "opacity", "pointerEvents", "rect", "src", "visibility"]);
  assert.deepEqual(sentFrame.coveredControls, ["button"]);
  assert.doesNotMatch(JSON.stringify(page.sent), /MARKER-TITLE|allow-scripts|SECRET/);
  assert.equal(page.value("results")[1].observation.iframes[0].title, "MARKER-TITLE", "the page keeps it");
});

test("of the destination, only its path extension goes to the worker", async () => {
  const link = element("a", { href: "https://files.example/report.pdf?token=abc" }, { text: "Report" });
  const page = analysisPage({ anchors: [link] });

  press(page, link);
  await settle();

  assert.deepEqual(page.sent[0].observation.destination, { pathExtension: "pdf" });
});

test("an unusable reply, or a worker that fails, is reported as failed", async () => {
  for (const sendMessage of [() => undefined, () => ({ type: "inspect-error" }), () => ({ type: "inspect-result", findings: "x" }), () => { throw new Error("gone"); }]) {
    const link = element("a", { href: "/x" });
    const page = analysisPage({ anchors: [link], sendMessage });
    press(page, link);
    await settle();
    assert.deepEqual(page.value("results").map((r) => r.status), ["analysing", "failed"]);
  }
});

test("a reply that arrives after another selection, or after stopping, is dropped", async () => {
  const first = element("a", { href: "/first" });
  const second = element("a", { href: "/second" });
  const replies = [];
  const page = analysisPage({
    anchors: [first, second],
    sendMessage: () => new Promise((resolve) => replies.push(resolve))
  });

  press(page, first);
  press(page, second);
  replies[1]({ type: "inspect-result", findings: [] });
  replies[0]({ type: "inspect-result", findings: [{ type: "stale", severity: "low", score: 10, reasons: [], count: 1 }] });
  await settle();

  const done = page.value("results").filter((r) => r.status === "done");
  assert.equal(done.length, 1);
  assert.deepEqual(done[0].findings, []);

  press(page, first);
  vm.runInContext("inspectController.stop()", page.sandbox);
  replies[2]({ type: "inspect-result", findings: [] });
  await settle();
  assert.equal(page.value("results").filter((r) => r.status === "done").length, 1);
  assert.equal(page.value("inspectAnalysis.last"), null);
});

test("an element that can't be observed is reported, not thrown", async () => {
  const broken = element("a", { href: "/x" });
  Object.defineProperty(broken, "textContent", {
    get() {
      throw new Error("boom");
    }
  });
  const page = analysisPage({ anchors: [broken] });

  press(page, broken);
  await settle();
  assert.deepEqual(page.value("results"), [{ status: "failed", observation: null }]);
});

// Decision 0011 §6: the one observation only Inspect makes. An Allow-type
// control gives its pretext labels and the site's permission; anything else
// gives neither, and no page text.
test("an Allow button beside lure wording gives allowControls, and the Allow-button rule's finding", () => {
  const dialog = element("div", {}, { __ownText: "MARKER Click Allow to continue" });
  const button = element("button", {}, { parent: dialog, text: "Allow", __ownText: "Allow" });
  const page = inspector({ controls: [button] });
  const observation = page.observe(button);

  assert.deepEqual(observation.allowControls, [{ tagName: "button", pretextLabels: ["continue-gate"], requestAfterPressMs: null }]);
  assert.equal(observation.notificationPermission, null, "no Notification in the sandbox");
  assert.doesNotMatch(JSON.stringify(observation.allowControls), /MARKER/);
  assert.deepEqual(
    collectFindings(observation).map(({ type, severity }) => ({ type, severity })),
    [{ type: "notification-allow-pretext", severity: "low" }]
  );
});

test("anything that isn't an Allow-type control gives no allowControls, and the permission isn't read", () => {
  const Notification = Object.assign(function () {}, { permission: "granted" });
  const dialog = element("div", {}, { __ownText: "Click Allow to continue" });
  const button = element("button", {}, { parent: dialog, text: "Not now", __ownText: "Not now" });
  const observation = inspector({ controls: [button], globals: { Notification } }).observe(button);

  assert.deepEqual(observation.allowControls, []);
  assert.equal(observation.notificationPermission, null);

  const allow = element("button", {}, { parent: dialog, text: "Allow", __ownText: "Allow" });
  assert.equal(inspector({ controls: [allow], globals: { Notification } }).observe(allow).notificationPermission, "granted");
});
