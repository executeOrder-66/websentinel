// Regression test over tests/fixtures/inspect-page.html's cases, which live
// in tests/fixtures/inspect-cases.js so the page and this test read the same
// definitions (decision 0007 §9).
//
// The browser builds each case's DOM from its `nodes`; here the same nodes
// become fake elements, the case's selected element is pressed while
// Inspect Mode is on, and the real observation, the page scan's rules
// (collectFindings) and the panel run on it. What the browser really does
// with the press is what the Brave check, and the page's own counters, show.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import {
  loadScannerScripts,
  fakeDocument,
  renderedText,
  FakeElement,
  FakeEvent,
  FakeHTMLFormElement,
  FAKE_EXTENSION_ID
} from "./helpers/content-script-sandbox.js";
import { collectFindings } from "../extension/detection/collect-findings.js";

const PAGE_URL = "http://localhost:8000/inspect-page.html";
const html = readFileSync(new URL("./fixtures/inspect-page.html", import.meta.url), "utf8");
const casesContext = vm.createContext({});
vm.runInContext(readFileSync(new URL("./fixtures/inspect-cases.js", import.meta.url), "utf8"), casesContext);
const { INSPECT_CASES, OVERLAY_CASE, INSPECT_FINDING_LABELS } = JSON.parse(
  JSON.stringify(vm.runInContext("({ INSPECT_CASES, OVERLAY_CASE, INSPECT_FINDING_LABELS })", casesContext))
);
const presentationContext = vm.createContext({});
vm.runInContext(readFileSync(new URL("../extension/popup/presentation.js", import.meta.url), "utf8"), presentationContext);
const POPUP_LABELS = JSON.parse(JSON.stringify(vm.runInContext("FINDING_TYPE_LABELS", presentationContext)));

const VIEWPORT = { width: 1280, height: 720 };

// One case's nodes as fake elements: links, forms with their controls
// (named controls shadowing the form's members, as in a browser), and every
// field's value a getter that throws. `alongside` adds other cases' nodes to
// the page, unselected: the overlay case covers all of them, as it does on
// the page with ?overlay.
function buildCase(testCase, alongside = []) {
  const all = { anchors: [], forms: [], controls: [], interactive: [] };

  function build(spec, parent, form) {
    const tag = spec.tag.toUpperCase();
    const attributes = spec.attrs ?? {};
    let el;

    if (tag === "FORM") {
      el = Object.create(FakeHTMLFormElement.prototype);
      Object.assign(el, { __attributes: new Map(Object.entries(attributes)), __controls: [], __baseURI: PAGE_URL, __documentURL: PAGE_URL });
      all.forms.push(el);
    } else {
      el = new FakeElement();
      el.__attributes = attributes;
    }

    const isOverlay = attributes.class === "catch-all";
    // The CSS facts the fake browser draws from (decision 0022): a style
    // attribute's display, visibility and content-visibility, and the hidden
    // attribute. The page gives the browser the same attributes.
    const css = Object.fromEntries(
      (attributes.style ?? "").split(";").map((rule) => rule.split(":").map((part) => part.trim())).filter(([name]) => name)
    );
    const style = isOverlay ? { opacity: "0.02" } : {};
    if (css.visibility) style.visibility = css.visibility;
    if (css.display === "contents") style.display = "contents";
    if (css["content-visibility"]) style.contentVisibility = css["content-visibility"];
    Object.assign(el, {
      __tagName: tag,
      __parent: parent,
      __children: [],
      __rect: isOverlay ? { left: 0, top: 0, width: VIEWPORT.width, height: VIEWPORT.height } : { left: 40, top: 100, width: 200, height: 30 },
      __style: Object.keys(style).length ? style : undefined,
      __hidden: css.display === "none" || Object.hasOwn(attributes, "hidden"),
      // Its own text, which the fake's innerText and text walker read.
      __ownText: spec.text ?? ""
    });
    parent?.__children.push(el);

    if (tag === "A") {
      all.anchors.push(el);
      all.interactive.push(el);
    }
    if (tag === "INPUT" || tag === "BUTTON") {
      const type = attributes.type ?? (tag === "BUTTON" ? "submit" : "text");
      Object.assign(el, { tag: tag.toLowerCase(), type, name: attributes.name ?? "", form, autocomplete: "", disabled: false, textContent: "" });
      Object.defineProperty(el, "value", {
        get() {
          throw new Error("a field's value was read");
        }
      });
      all.controls.push(el);
      if (type !== "hidden") all.interactive.push(el);
      if (form) {
        form.__controls.push(el);
        if (el.name) Object.defineProperty(form, el.name, { value: el, configurable: true });
      }
    }

    for (const child of spec.children ?? []) build(child, el, tag === "FORM" ? el : form);
    el.__text = [spec.text ?? "", ...el.__children.map((child) => child.__text)].join("").trim();
    if (tag !== "FORM") el.textContent = el.__text;
    return el;
  }

  for (const other of alongside) other.nodes.forEach((spec) => build(spec, null, null));
  const roots = testCase.nodes.map((spec) => build(spec, null, null));
  let selected = roots[0];
  for (const index of testCase.select) selected = selected.__children[index];
  return { ...all, selected, overlay: roots[0].__attributes?.class === "catch-all" ? roots[0] : null };
}

async function inspect(testCase) {
  const built = buildCase(testCase, testCase === OVERLAY_CASE ? INSPECT_CASES : []);
  const listeners = [];
  const sent = [];
  const document = fakeDocument({
    url: PAGE_URL,
    anchors: built.anchors,
    forms: built.forms,
    controls: built.controls,
    interactive: built.interactive,
    elementFromPoint: (x, y) => built.overlay ?? built.interactive.find((el) => x >= el.__rect.left && y >= el.__rect.top) ?? null
  });
  const sandbox = loadScannerScripts({
    location: new URL(PAGE_URL),
    prefixes: ["scanner/", "inspect/", "popup/"],
    HTMLFormElement: FakeHTMLFormElement,
    console: { ...console, warn() {} },
    window: { innerWidth: VIEWPORT.width, innerHeight: VIEWPORT.height, addEventListener: (type, listener) => listeners.push({ type, listener }) },
    chrome: {
      runtime: {
        id: FAKE_EXTENSION_ID,
        onMessage: { addListener() {} },
        sendMessage: async (message) => {
          sent.push(JSON.stringify(message));
          return { type: "inspect-result", findings: collectFindings(JSON.parse(JSON.stringify(message.observation))) };
        }
      }
    },
    document
  });

  vm.runInContext("inspectController.start()", sandbox);
  const event = Object.assign(new FakeEvent(), {
    type: "pointerdown",
    isTrusted: true,
    button: 0,
    __path: [built.selected],
    preventDefault() {},
    stopImmediatePropagation() {}
  });
  listeners.find(({ type }) => type === "pointerdown").listener(event);
  await new Promise((resolve) => setTimeout(resolve, 0));

  const result = JSON.parse(JSON.stringify(vm.runInContext("inspectAnalysis.last", sandbox)));
  const host = document.documentElement.__children.find((child) => child.className === "websentinel-ui");
  return { result, sent: sent.join("\n"), panel: renderedText(host) };
}

test("the page loads the case definitions before its own script", () => {
  assert.ok(html.indexOf('src="inspect-cases.js"') < html.indexOf("const counts ="));
});

test("the page's finding labels are the popup's", () => {
  for (const [type, label] of Object.entries(INSPECT_FINDING_LABELS)) {
    assert.equal(label, POPUP_LABELS[type], type);
  }
});

// Decision 0022 §2: one case per row of the measured table.
test("the hidden-text cases cover decision 0022's table", () => {
  const ids = INSPECT_CASES.filter((c) => "hidden" in c.expect).map((c) => c.id);
  assert.deepEqual(ids, [
    "text-blocks", "hidden-display-none", "hidden-visibility", "hidden-attribute", "content-visibility", "closed-details",
    "nested-hidden", "display-contents", "drawn-unseen", "script-and-style", "textarea-default", "long-hidden", "many-pieces"
  ]);
});

test("the cases cover the decision's list, with more that should find nothing than not", () => {
  const ids = INSPECT_CASES.map((c) => c.id);
  for (const id of ["plain-button", "ip-link", "button-in-link", "script-link", "opener-link", "password-form", "clobbered-form", "page-wide", "stop-propagation-link"]) {
    assert.ok(ids.includes(id), id);
  }
  assert.ok(INSPECT_CASES.filter((c) => c.expect.findings.length === 0).length >= 4);
});

for (const testCase of [...INSPECT_CASES, OVERLAY_CASE]) {
  test(`case "${testCase.id}": ${testCase.expect.findings.join(", ") || "no findings"}`, async () => {
    const { result, sent, panel } = await inspect(testCase);

    assert.equal(result.status, "done");
    assert.deepEqual(result.findings.map((finding) => finding.type).sort(), [...testCase.expect.findings].sort());
    if (testCase.expect.severity) {
      assert.equal(result.findings[0].severity, testCase.expect.severity);
    }
    assert.equal(result.observation.destination?.destination.category ?? null, testCase.expect.destination);
    if (testCase.expect.relation) {
      assert.equal(result.observation.destination.relation, testCase.expect.relation);
    }

    for (const label of testCase.expect.findings.map((type) => INSPECT_FINDING_LABELS[type])) {
      assert.ok(panel.includes(label), `panel shows "${label}"`);
    }
    for (const text of testCase.mustNotShow ?? []) {
      assert.ok(!sent.includes(text), `"${text}" sent to the worker`);
      assert.ok(!panel.includes(text), `"${text}" shown in the panel`);
    }
    for (const text of testCase.mustNotShowInPanel ?? []) {
      assert.ok(!panel.includes(text), `"${text}" shown in the panel`);
    }
    for (const text of testCase.expect.shows ?? []) {
      assert.ok(panel.includes(text), `panel shows "${text}"`);
    }
    // Decision 0022: the element's visible text, and the text it holds
    // that the browser doesn't draw, kept apart.
    const profile = result.observation.profile;
    if ("text" in testCase.expect) {
      assert.equal(profile.text, testCase.expect.text);
    }
    if ("hidden" in testCase.expect) {
      assert.equal(profile.hiddenText, testCase.expect.hidden);
      assert.equal(profile.isHiddenTextTruncated, testCase.expect.hiddenCut === true);
      assert.equal(profile.hiddenTextLimitReached, testCase.expect.limit === true);
    }
    // Decision 0019: no case's panel holds a raw direction override,
    // zero-width space or lookalike letter.
    assert.doesNotMatch(panel, /[\u202E\u200B\u0430]/u);
  });
}
