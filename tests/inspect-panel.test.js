// Tests for Inspect Mode's panel (decision 0007 §5–§6, Phase 15), in the
// browser's side panel since decision 0026: inspect/panel-link.js with the
// rest of Inspect Mode, in the content-script sandbox, and the view it
// sends a connected panel, drawn by the panel page's own renderer
// (inspect/side-panel-view.js). A press is dispatched to the guard's own
// listeners; the worker's reply is the real collectFindings() result for
// the observation sent. The panel page's own script is tested in
// tests/side-panel-page.test.js.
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
  connectPanel,
  renderPanelView,
  PANEL_PAGE_URL,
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
  // Every message to the worker, as sent (decision 0011 §7 is checked on it).
  const toWorker = [];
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
        sendMessage: async (message) => {
          toWorker.push(JSON.parse(JSON.stringify(message)));
          if (message.type !== "inspect-element") return undefined;
          return worker
            ? worker(message)
            : {
                type: "inspect-result",
                findings: collectFindings(JSON.parse(JSON.stringify(message.observation))),
                fileKind: describeFileKind(message.observation.destination?.pathExtension)
              };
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
    listeners,
    toWorker,
    run: (code) => vm.runInContext(code, sandbox),
    value: (code) => evaluate(sandbox, code),
    // A panel connecting now, as the side panel page does when it opens.
    connect: (options) => connectPanel(sandbox, options),
    // What a panel connecting now is sent, drawn as the panel draws it.
    body() {
      const port = connectPanel(sandbox);
      return renderPanelView(port.lastView);
    },
    text() {
      return renderedText(this.body());
    },
    async select(target) {
      dispatch("pointerdown", target);
      await settle();
    }
  };
}

// Nodes of a drawn panel, found by a test of their own.
const findNodes = (root, matches) => {
  const found = [];
  const walk = (node) => {
    if (matches(node)) found.push(node);
    (node.__children ?? []).forEach(walk);
  };
  walk(root);
  return found;
};
const inPage = (page) => page.document.documentElement.__children.filter((child) => child.className === "websentinel-ui");

test("starting puts no panel in the page; a panel that connects is sent the opening instructions", () => {
  const page = inspectingPage();
  assert.deepEqual(inPage(page), [], "nothing of the panel is in the page");

  const port = page.connect();
  assert.deepEqual(port.posted, [{ type: "view", view: null }]);
  assert.match(renderedText(renderPanelView(port.lastView)), /^Click an element to inspect it\. Press Esc to stop\./);
});

test("the opening instructions say a click on a frame inspects the frame (decision 0025 §4), and the page narrows (decision 0026 §4c)", () => {
  const page = inspectingPage();

  assert.equal(
    page.text(),
    "Click an element to inspect it. Press Esc to stop. A click on a frame (a page shown within this page) inspects the frame, not the page inside it. While this panel is open, the page is narrower, so its layout may change."
  );
});

test("a transparent overlay is reported with the popup's label, its severity and reasons", async () => {
  const overlay = element("div", {}, { rect: { left: 0, top: 0, width: 1280, height: 720 }, style: { opacity: "0.02" } });
  const button = element("button", {}, { rect: { left: 590, top: 340, width: 100, height: 40 }, type: "button" });
  const page = inspectingPage({ interactive: [button], elementFromPoint: () => overlay });

  await page.select(overlay);
  const text = page.text();

  assert.match(text, /Invisible layer may catch your clicks/);
  assert.match(text, /\nSeverity: High\n/);
  const [badge] = findNodes(page.body(), (node) => String(node.className).startsWith("severity-badge"));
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

// Decision 0030 (F31): the panel draws only the scheme of an address that
// isn't http(s), so the view carries only that. A javascript: link's path
// is its script, a mailto: link's is the address, and an ftp: one has a
// host as well.
test("a non-web address is sent to the panel as its scheme alone", async () => {
  const cases = [
    ["javascript:void('MARKERSCRIPT')", "javascript:", ["MARKERSCRIPT"]],
    ["mailto:someone@mail.example?subject=MARKERMAIL", "mailto:", ["someone@mail.example", "MARKERMAIL"]],
    ["ftp://files.example/MARKERFTP/list.txt", "ftp:", ["files.example", "MARKERFTP"]]
  ];
  for (const [href, scheme, hidden] of cases) {
    const link = element("a", { href }, { text: "A link" });
    const page = inspectingPage({ anchors: [link] });
    const port = page.connect();

    await page.select(link);
    assert.deepEqual(port.lastView.destination.url, { protocol: scheme }, href);
    const sent = JSON.stringify(port.posted);
    for (const text of hidden) assert.ok(!sent.includes(text), `${text} isn't sent to the panel`);
    assert.match(page.text(), new RegExp(`Not an ordinary web address\n${scheme}\n`), href);
  }

  const web = element("a", { href: "https://site.example/manga/revenge" }, { text: "A link" });
  const page = inspectingPage({ anchors: [web] });
  const port = page.connect();
  await page.select(web);
  assert.equal(port.lastView.destination.url.hostname, "site.example");
  assert.equal(port.lastView.destination.url.pathname, "/manga/revenge");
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

test("the panel's stop ends Inspect Mode: the panel is told, and the worker is asked to close it", async () => {
  const page = inspectingPage();
  const port = page.connect();

  port.send({ type: "stop" });
  await settle();
  assert.equal(page.run("inspectController.active"), false);
  assert.deepEqual(port.posted.at(-1), { type: "view", view: { status: "stopped" } });
  assert.deepEqual(page.toWorker, [{ type: "inspect-stopped" }]);
  assert.equal(page.document.documentElement.__children.length, 0, "nothing is left in the page");
});

test("a port from anything but WebSentinel's panel page is ignored", () => {
  const otherPath = PANEL_PAGE_URL.replace("inspect/side-panel.html", "popup/popup.html");
  const others = [
    { name: "something-else" },
    { sender: { id: "ponmlkjihgfedcbaponmlkjihgfedcba", url: PANEL_PAGE_URL } },
    { sender: { id: FAKE_EXTENSION_ID, url: otherPath } },
    { sender: { id: FAKE_EXTENSION_ID, url: "https://site.example/inspect/side-panel.html" } },
    { sender: { id: FAKE_EXTENSION_ID } }
  ];
  for (const options of others) {
    const page = inspectingPage();
    const port = page.connect(options);
    assert.deepEqual(port.posted, [], JSON.stringify(options));
    port.send({ type: "stop" });
    port.close();
    assert.equal(page.run("inspectController.active"), true, JSON.stringify(options));
  }
});

test("a connected panel is sent each result as it comes, and a new panel replaces the old", async () => {
  const page = inspectingPage();
  const first = page.connect();

  await page.select(element("button", {}, { type: "button", text: "Save" }));
  assert.deepEqual(first.posted.map(({ view }) => view?.status ?? null), [null, "analysing", "done"]);

  const second = page.connect();
  assert.equal(first.disconnected, true, "the old port is closed");
  assert.equal(second.lastView.status, "done", "the new panel gets the result shown now");
  first.close();
  assert.equal(page.run("inspectController.active"), true, "the old port closing doesn't stop Inspect Mode");
});

// Decision 0026 §4b.
test("the panel's port closing, as when the person closes the panel, stops Inspect Mode", () => {
  const page = inspectingPage();
  const port = page.connect();

  port.close();
  assert.equal(page.run("inspectController.active"), false);
});

// Decision 0026 §2: a page left for the back/forward cache loses its port.
test("leaving the page stops Inspect Mode", () => {
  const page = inspectingPage();
  const port = page.connect();
  const pagehide = page.listeners.filter(({ type }) => type === "pagehide");
  assert.equal(pagehide.length, 1);

  pagehide[0].listener({ type: "pagehide", persisted: true });
  assert.equal(page.run("inspectController.active"), false);
  assert.deepEqual(port.posted.at(-1), { type: "view", view: { status: "stopped" } });
});

test("Esc stops Inspect Mode, tells the panel, and leaves nothing in the page", async () => {
  const page = inspectingPage();
  const port = page.connect();
  page.dispatch("keydown", element("body"), { key: "Escape" });
  await settle();

  assert.equal(page.run("inspectController.active"), false);
  assert.deepEqual(port.posted.at(-1), { type: "view", view: { status: "stopped" } });
  assert.deepEqual(page.toWorker, [{ type: "inspect-stopped" }]);
  assert.equal(page.document.documentElement.__children.length, 0);
});

// Decision 0026 §3, and decision 0011 §7: the panel is sent what it draws,
// field by field, over its port, and the worker isn't sent the element's
// own text. (A link's text is a rule input, for "Link text names a
// different site", and reaches the worker in the link observations, as it
// always has; a button's isn't.)
test("the panel is sent only what it draws, and the worker isn't sent the element's own text", async () => {
  const link = element(
    "a",
    { href: "https://user:MARKERUSER@files.example.net/a.zip?token=MARKERQUERY#MARKERHASH" },
    { text: "Get MARKERTEXT now" }
  );
  const page = inspectingPage({ anchors: [link] });
  const port = page.connect();

  await page.select(link);
  const view = port.lastView;
  // No field outside what the panel draws. (A field the fake page leaves
  // undefined, such as zIndex here, isn't carried at all.)
  const within = (object, allowed) => Object.keys(object).filter((key) => !allowed.includes(key));
  assert.deepEqual(within(view, ["destination", "element", "fileKind", "findings", "layers", "status"]), []);
  assert.deepEqual(within(view.element, [
    "hiddenText", "hiddenTextLimitReached", "inputType", "isHiddenTextTruncated", "isTruncated", "opacity",
    "pointerEvents", "position", "rect", "tagName", "text", "visibility", "zIndex"
  ]), []);
  assert.deepEqual(within(view.destination, [
    "destination", "hasDownloadAttribute", "linkContainsInteractiveContent", "pathExtension", "relation", "url"
  ]), []);
  assert.deepEqual(within(view.destination.url, ["hasHash", "hasQuery", "hasUrlCredentials", "hostname", "pathname", "port", "protocol"]), []);
  assert.equal(view.element.text, "Get MARKERTEXT now");
  assert.equal(view.destination.url.hostname, "files.example.net");
  const sentToPanel = JSON.stringify(port.posted);
  assert.ok(sentToPanel.includes("MARKERTEXT"), "the panel shows the element's text");
  for (const marker of ["MARKERUSER", "MARKERQUERY", "MARKERHASH"]) {
    assert.ok(!sentToPanel.includes(marker), `${marker} isn't sent to the panel`);
  }
  assert.deepEqual([...new Set(page.toWorker.map(({ type }) => type))], ["inspect-element"], "results don't travel as runtime messages");

  const other = inspectingPage();
  await other.select(element("button", {}, { type: "button", text: "Save MARKERBUTTON" }));
  assert.ok(JSON.stringify(other.connect().posted).includes("MARKERBUTTON"), "the panel shows the button's text");
  assert.ok(!JSON.stringify(other.toWorker).includes("MARKERBUTTON"), "the worker isn't sent it");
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

const layerButtons = (page) => findNodes(page.body(), (node) => node.dataset?.action === "layer");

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

  assert.equal(layerButtons(page)[1].dataset.index, "1");
  page.connect().send({ type: "layer", index: 1 });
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
