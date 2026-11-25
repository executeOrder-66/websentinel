// Tests for Inspect Mode's panel (decision 0007 §5–§6, Phase 15):
// inspect/panel.js with the rest of Inspect Mode, in the content-script
// sandbox. A press is dispatched to the guard's own listeners; the worker's
// reply is the real collectFindings() result for the observation sent.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import {
  loadScannerScripts,
  evaluate,
  fakeDocument,
  renderedText,
  FakeElement,
  FakeEvent,
  FakeHTMLFormElement,
  FAKE_EXTENSION_ID
} from "./helpers/content-script-sandbox.js";
import { collectFindings } from "../extension/detection/collect-findings.js";
import { describeFileKind } from "../extension/detection/download-indicator-rule.js";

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

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

function inspectingPage({ anchors = [], interactive = [], elementFromPoint, elements = [], worker } = {}) {
  const listeners = [];
  const document = fakeDocument({ url: PAGE_URL, anchors, interactive, elementFromPoint, elements });
  const sandbox = loadScannerScripts({
    location: new URL(PAGE_URL),
    prefixes: ["scanner/", "inspect/", "popup/"],
    HTMLFormElement: FakeHTMLFormElement,
    console: { ...console, warn() {} },
    window: { addEventListener: (type, listener) => listeners.push({ type, listener }) },
    chrome: {
      runtime: {
        id: FAKE_EXTENSION_ID,
        onMessage: { addListener() {} },
        // The worker's own analysis, run on what was sent.
        sendMessage: async (message) =>
          worker
            ? worker(message)
            : {
                type: "inspect-result",
                findings: collectFindings(JSON.parse(JSON.stringify(message.observation))),
                fileKind: describeFileKind(message.observation.destination?.pathExtension)
              }
      }
    },
    document
  });

  const dispatch = (type, target, fields = {}) => {
    const event = Object.assign(new FakeEvent(), {
      type,
      isTrusted: true,
      button: 0,
      detail: 1,
      __path: [target],
      preventDefault() {},
      stopImmediatePropagation() {
        this.stopped = true;
      },
      ...fields
    });
    for (const { type: listened, listener } of listeners) {
      if (listened === type && !event.stopped) listener(event);
    }
  };

  vm.runInContext("inspectController.start()", sandbox);

  return {
    sandbox,
    document,
    dispatch,
    run: (code) => vm.runInContext(code, sandbox),
    value: (code) => evaluate(sandbox, code),
    host: () => document.documentElement.__children.find((child) => child.className === "websentinel-ui"),
    text() {
      return renderedText(this.host());
    },
    async select(target) {
      dispatch("pointerdown", target);
      await settle();
    }
  };
}

test("starting opens the panel: a closed shadow root on a host WebSentinel owns, with instructions", () => {
  const page = inspectingPage();
  const host = page.host();

  assert.ok(host, "the panel is on the page");
  assert.equal(host.__shadow.mode, "closed");
  assert.equal(page.run("(element) => isExtensionElement(element)")(host), true);
  assert.ok(Object.values(host.style.declarations).every(({ priority }) => priority === "important"));
  assert.match(page.text(), /WebSentinel Inspection/);
  assert.match(page.text(), /Click an element to inspect it\. Press Esc to stop\./);
});

test("the opening instructions say a click on a frame inspects the frame (decision 0025 §4)", () => {
  const page = inspectingPage();

  assert.match(page.text(), /Press Esc to stop\. A click on a frame \(a page shown within this page\) inspects the frame, not the page inside it\./);
  assert.doesNotMatch(page.text(), /aren't stopped/);
});

test("a transparent overlay is reported with the popup's label, its severity and reasons", async () => {
  const overlay = element("div", {}, { rect: { left: 0, top: 0, width: 1280, height: 720 }, style: { opacity: "0.02" } });
  const button = element("button", {}, { rect: { left: 590, top: 340, width: 100, height: 40 }, type: "button" });
  const page = inspectingPage({ interactive: [button], elementFromPoint: () => overlay });

  await page.select(overlay);
  const text = page.text();

  assert.match(text, /Invisible layer may catch your clicks/);
  assert.match(text, /\nSeverity: High\n/);
  const badge = page.host().__shadow.__children[1].__children[1].__children[1].__children[1].__children[0].__children[0];
  assert.equal(badge.className, "severity-badge severity-high");
  assert.match(text, /would hit this layer instead/);
  assert.match(text, /Clicking this doesn't lead anywhere WebSentinel can tell\./);
  assert.match(text, /See-through \(opacity\)\n0\.02 \(1 = solid, 0 = invisible\)/);
  assert.match(text, /Receives clicks\nyes/);
  assert.doesNotMatch(text, /\/100|score/i, "no risk score");
});

// Lesson 10.9.2 §5: a javascript: or data: "path" is the payload.
test("a javascript: link shows only its scheme, never the script", async () => {
  const link = element("a", { href: "javascript:alert(document.cookie)" }, { text: "Open" });
  const page = inspectingPage({ anchors: [link] });

  await page.select(link);
  const text = page.text();
  assert.match(text, /Not an ordinary web address/);
  assert.match(text, /\njavascript:\n/);
  assert.doesNotMatch(text, /alert|cookie/);
});

test("an http link shows host and path, says the query was left out, and never shows it", async () => {
  const link = element("a", { href: "https://user:pw@files.example.net:8443/a.zip?token=abc#frag", download: "" }, { text: "Get it" });
  const page = inspectingPage({ anchors: [link] });

  await page.select(link);
  const text = page.text();
  assert.match(text, /files\.example\.net:8443\/a\.zip/);
  assert.match(text, /The part after "\?" or "#" isn't shown: it can hold personal details\./);
  assert.match(text, /username or password, which WebSentinel doesn't show/);
  assert.match(text, /The link is marked as a download\.\nThe file ends in "\.zip" \(an archive\)\./);
  // The query's, fragment's and credentials' values, not the words naming them.
  assert.doesNotMatch(text, /token=|abc|#frag|\bfrag\b|user:pw|\bpw\b/);
});

test("with no findings, the panel says what that doesn't mean", async () => {
  const button = element("button", {}, { type: "button", text: "Save" });
  const page = inspectingPage();

  await page.select(button);
  assert.match(page.text(), /WebSentinel didn't find anything it checks for on this element\. That doesn't mean it's safe\./);
  assert.match(page.text(), /<button>/);
});

// CLAUDE.md hard boundary #4.
test("no verdict words anywhere in the panel", async () => {
  const link = element("a", { href: "https://evil.example/login" }, { text: "paypal.com" });
  const page = inspectingPage({ anchors: [link] });

  await page.select(link);
  assert.match(page.text(), /Link text names a different site/);
  assert.doesNotMatch(page.text(), /\b(malicious|dangerous|unsafe|scam|attack)\b/i);
});

test("a failed analysis, and an element that left the page, say so", async () => {
  const failing = inspectingPage({ worker: () => ({ type: "inspect-error" }) });
  await failing.select(element("button", {}, { type: "button" }));
  assert.match(failing.text(), /couldn't analyse this element\. That's a bug in WebSentinel/);

  const gone = inspectingPage();
  await gone.select(element("button", {}, { type: "button", __connected: false }));
  assert.match(gone.text(), /left the page before it could be inspected/);
});

test("the Stop button, pressed or reached by keyboard, ends Inspect Mode and removes the panel", async () => {
  for (const fields of [{ detail: 1, clientX: 300, clientY: 20 }, { detail: 0 }]) {
    const page = inspectingPage();
    const host = page.host();
    const stop = host.__shadow.__children[1].__children[0].__children[1];
    assert.equal(stop.dataset.action, "stop");
    // A pointer click finds the button under the pointer; a keyboard click
    // (detail 0) has no position and acts on the focused element.
    if (fields.detail === 0) {
      host.__shadow.elementFromPoint = () => null;
      host.__shadow.activeElement = stop;
    } else {
      host.__shadow.elementFromPoint = () => stop;
      host.__shadow.activeElement = null;
    }

    page.dispatch("click", host, fields);

    assert.equal(page.run("inspectController.active"), false, JSON.stringify(fields));
    assert.equal(page.host(), undefined);
  }
});

test("a click elsewhere on the panel does nothing", () => {
  const page = inspectingPage();
  const host = page.host();
  host.__shadow.elementFromPoint = () => host.__shadow.__children[1];

  page.dispatch("click", host, { clientX: 100, clientY: 400 });
  assert.equal(page.run("inspectController.active"), true);
});

test("a panel the page removed is put back at the next result", async () => {
  const page = inspectingPage();
  page.host().remove();
  assert.equal(page.host(), undefined);

  await page.select(element("button", {}, { type: "button" }));
  assert.ok(page.host());
});

test("Esc removes the panel along with the highlights", () => {
  const page = inspectingPage();
  page.dispatch("keydown", element("body"), { key: "Escape" });
  assert.equal(page.host(), undefined);
  assert.equal(page.document.documentElement.__children.length, 0);
});

// Lesson 10.9.3 §3: WebSentinel's own UI isn't part of the page.
test("a page scan leaves WebSentinel's own elements out", () => {
  const pageDiv = element("div");
  const own = element("div");
  const page = inspectingPage({ elements: [pageDiv, own] });

  const before = page.value("scanPage().elementCount");
  page.run("(element) => markExtensionElement(element)")(own);
  assert.equal(page.value("scanPage().elementCount"), before - 1);
});

// Decision 0008: each finding carries its context line, and a page address
// ending in .php or .html gets no download note.
test("a finding shows its context line, and a .php page address no download note", async () => {
  const link = element("a", { href: "https://evil.example/login.php" }, { text: "paypal.com" });
  const page = inspectingPage({ anchors: [link] });

  await page.select(link);
  const text = page.text();
  assert.match(text, /Link text names a different site\nLinks that show one site and go to another can be used to trick people into trusting the wrong page\./);
  assert.doesNotMatch(text, /\.php"|The file ends in/);
});

// Decision 0007's 2026-10-18 amendment: under mangafreak's covering layer,
// the panel lists what's beneath, and a layer can be picked.
function coveredCard() {
  const body = element("body");
  const card = element("div", {}, { parent: body });
  const link = element("a", { href: "https://site.example/manga/revenge" }, { parent: card, text: "Revenge Of The Iron Blooded Sword Hound, chapter 185" });
  const cover = element("img", {}, { parent: link });
  const layer = element("div", {}, { parent: body, rect: { left: 0, top: 0, width: 1280, height: 720 } });
  return { body, card, link, cover, layer, stack: [layer, cover, link, card, body] };
}

const layerButtons = (page) => {
  const found = [];
  const walk = (node) => {
    if (node.dataset?.action === "layer") found.push(node);
    (node.__children ?? []).forEach(walk);
  };
  walk(page.host().__shadow);
  return found;
};

test("a press on a covering layer lists the layers under that spot, top first, one per layer", async () => {
  const { layer, stack } = coveredCard();
  const page = inspectingPage();
  page.document.__elementsFromPoint = () => stack;

  page.dispatch("pointerdown", layer, { clientX: 300, clientY: 200 });
  await new Promise((resolve) => setTimeout(resolve, 0));

  assert.match(page.text(), /Under this spot\nMore than one thing lies under this spot\. A click here lands on the first\. Pick one to inspect it:/);
  assert.deepEqual(
    layerButtons(page).map((button) => button.textContent),
    ["<div>", "<a> Revenge Of The Iron Blooded Sword Hound,"],
    "the cover image is described by its link, and the card and body, as ancestors, aren't layers"
  );
  assert.equal(layerButtons(page)[0].className, "layer current");
});

test("picking a layer inspects it, and keeps the list to move back", async () => {
  const { layer, link, stack } = coveredCard();
  const page = inspectingPage({ anchors: [link] });
  page.document.__elementsFromPoint = () => stack;
  page.dispatch("pointerdown", layer, { clientX: 300, clientY: 200 });
  await new Promise((resolve) => setTimeout(resolve, 0));

  const host = page.host();
  host.__shadow.elementFromPoint = () => layerButtons(page)[1];
  page.dispatch("click", host, { clientX: 1100, clientY: 300 });
  await new Promise((resolve) => setTimeout(resolve, 0));

  assert.equal(page.run("inspectController.selection.selectedTarget") === link, true);
  assert.equal(page.run("inspectController.selection.layerIndex"), 1);
  assert.match(page.text(), /This same site\nsite\.example\/manga\/revenge/);
  assert.deepEqual(layerButtons(page).map((button) => button.className), ["layer", "layer current"]);
});

test("an ordinary press, with nothing on top, lists no layers", async () => {
  const body = element("body");
  const link = element("a", { href: "/x" }, { parent: body, text: "Next" });
  const label = element("span", {}, { parent: link, text: "Next" });
  const page = inspectingPage({ anchors: [link] });
  page.document.__elementsFromPoint = () => [label, link, body];

  page.dispatch("pointerdown", label, { clientX: 20, clientY: 20 });
  await new Promise((resolve) => setTimeout(resolve, 0));

  assert.doesNotMatch(page.text(), /Under this spot/);
  assert.deepEqual(layerButtons(page), []);
});

test("WebSentinel's own elements are never listed as layers", async () => {
  const { layer, stack } = coveredCard();
  const page = inspectingPage();
  const own = page.run("markExtensionElement(document.createElement('div'))");
  page.document.__elementsFromPoint = () => [own, ...stack];

  page.dispatch("pointerdown", layer, { clientX: 300, clientY: 200 });
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(layerButtons(page).length, 2);
});

// Decision 0019: the page's own text in the panel. Each hidden character is
// built from its code point, so this file holds none raw.
const fromCode = (code) => String.fromCodePoint(code);
const REASON_NOTE = "Characters outside plain ASCII are written as their Unicode code point, so hidden and lookalike characters show.";
const ELEMENT_NOTE = "Characters that don't show, or that change the direction of text, are written as their Unicode code point.";
const count = (text, part) => text.split(part).length - 1;

test("a reason's file name and the element's text are shown with codes, each with its note", async () => {
  const link = element(
    "a",
    { href: "https://site.example/files/report", download: `report${fromCode(0x202e)}cod.pdf.exe` },
    { text: `Get the ${fromCode(0x43e)}ffer${fromCode(0x200b)} now` }
  );
  const page = inspectingPage({ anchors: [link] });

  await page.select(link);
  const text = page.text();
  assert.match(text, /Download with a misleading file name/);
  assert.ok(text.includes('The suggested file name "report[U+202E]cod.pdf.exe" ends in ".exe"'), "the reason reads forwards");
  assert.ok(text.includes(`Get the ${fromCode(0x43e)}ffer[U+200B] now`), "the element's Cyrillic letter stays; the zero-width space is a code");
  assert.equal(count(text, REASON_NOTE), 1);
  assert.equal(count(text, ELEMENT_NOTE), 1);
  assert.ok(!text.includes(fromCode(0x202e)) && !text.includes(fromCode(0x200b)));
});

test("plain text and reasons show neither note", async () => {
  const link = element("a", { href: "https://evil.example/login" }, { text: "paypal.com" });
  const page = inspectingPage({ anchors: [link] });

  await page.select(link);
  const text = page.text();
  assert.match(text, /Link text names a different site/);
  assert.equal(count(text, REASON_NOTE), 0);
  assert.equal(count(text, ELEMENT_NOTE), 0);
});

test("a layer's text is shown with codes, with the note once under the list", async () => {
  const body = element("body");
  const link = element("a", { href: "https://site.example/chapter" }, { parent: body, text: `Chapter${fromCode(0x202e)} 185` });
  const layer = element("div", {}, { parent: body, rect: { left: 0, top: 0, width: 1280, height: 720 } });
  const page = inspectingPage();
  page.document.__elementsFromPoint = () => [layer, link, body];

  page.dispatch("pointerdown", layer, { clientX: 300, clientY: 200 });
  await settle();
  assert.deepEqual(
    layerButtons(page).map((button) => button.textContent),
    ["<div>", "<a> Chapter[U+202E] 185"]
  );
  assert.equal(count(page.text(), ELEMENT_NOTE), 1, "the layer has no text of its own, so only the list has the note");
});
