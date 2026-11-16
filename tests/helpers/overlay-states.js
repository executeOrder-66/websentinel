// Runs one of tests/fixtures/overlay-states-cases.js's states through the
// real scanner files, overlay rule and risk engine (decision 0018 §4, step
// 2; Lesson 11.2.2). Used by tests/overlay-states-page.test.js, and by
// whoever regenerates the state rows of docs/test-cases.md.
//
// The browser lays a state out from CSS; here each node's lengths are
// resolved against a 1280 by 720 viewport and handed to the real scanner as
// fake elements. Two things Node can't compute stand in for the browser:
//   - the hit test: each state's `hits` is what document.elementFromPoint()
//     answers at the centre of Button A, Button B and a dialog's Close
//     button, and the page's own status line reports the real answers;
//   - the layout of anything the page leaves in its flow: a node's `flow`
//     box, from its parent's top-left corner. Only the size of those boxes
//     matters to the rule.
// Layout of fixed and absolute nodes is resolved from their `style`
// (position, left, top, right, bottom, width, height), and anything else
// throws, so a state that uses a property this file doesn't model fails here
// instead of silently being laid out wrongly.
//
// Inherited properties: pointer-events and visibility inherit down the tree,
// as in a browser. Opacity doesn't, which is the point of t8.

import vm from "node:vm";
import { readFileSync } from "node:fs";
import { loadScannerScripts, evaluate, fakeDocument, FakeElement } from "./content-script-sandbox.js";
import { collectFindings } from "../../extension/detection/collect-findings.js";
import { detectClickInterception } from "../../extension/detection/click-interception-rule.js";
import { calculateRisk } from "../../extension/risk/risk-engine.js";

export const VIEWPORT = { innerWidth: 1280, innerHeight: 720 };
export const PAGE_URL = "http://localhost:8000/overlay-states-page.html";

const casesSource = readFileSync(new URL("../fixtures/overlay-states-cases.js", import.meta.url), "utf8");
export const { OVERLAY_STATES: STATES, OVERLAY_TARGETS: TARGETS, OVERLAY_FINDING_LABEL: LABEL } = JSON.parse(
  JSON.stringify(vm.runInNewContext(`${casesSource}\n({ OVERLAY_STATES, OVERLAY_TARGETS, OVERLAY_FINDING_LABEL })`))
);
export const keyOf = (state) => (state.at === undefined ? state.id : `${state.id}@${state.at}`);

// CSS's cubic-bezier timing function (CSS Easing Functions Level 1): `ease`
// is cubic-bezier(0.25, 0.1, 0.25, 1). x is solved for by bisection.
function cubicBezier(x1, y1, x2, y2) {
  const coordinate = (t, a, b) => 3 * (1 - t) ** 2 * t * a + 3 * (1 - t) * t ** 2 * b + t ** 3;
  return (progress) => {
    let low = 0;
    let high = 1;
    for (let step = 0; step < 60; step += 1) {
      const middle = (low + high) / 2;
      if (coordinate(middle, x1, x2) < progress) low = middle;
      else high = middle;
    }
    return coordinate((low + high) / 2, y1, y2);
  };
}

const TIMING = { linear: (progress) => progress, ease: cubicBezier(0.25, 0.1, 0.25, 1) };

// The opacity of a node that fades from 0 to 1 over one second, `ms` in.
export const fadeOpacity = (timing, ms) => TIMING[timing](ms / 1000);

const COLOURS = { "#cc0000": "rgb(204, 0, 0)", "#fff": "rgb(255, 255, 255)", transparent: "rgba(0, 0, 0, 0)", none: "rgba(0, 0, 0, 0)" };

function lengthOf(value, basis) {
  if (value === undefined || value === "auto") return null;
  // The one calc() the states use: the centre of the containing block, less
  // half a length.
  const centred = /^calc\(50% - ([\d.]+)px\)$/.exec(value);
  if (centred) return basis / 2 - Number(centred[1]);
  const match = /^(-?[\d.]+)(px|vw|vh|%)$/.exec(value);
  if (!match) throw new Error(`unsupported length ${JSON.stringify(value)}`);
  const number = Number(match[1]);
  return { px: number, vw: (number * VIEWPORT.innerWidth) / 100, vh: (number * VIEWPORT.innerHeight) / 100, "%": (number * basis) / 100 }[match[2]];
}

// One axis of an absolutely or fixed positioned box: [offset, size].
function solveAxis(start, end, size, extent) {
  let [from, length] = [start, size];
  if (length === null) {
    if (start === null || end === null) throw new Error("a positioned box needs a size or both offsets");
    length = extent - start - end;
  }
  if (from === null) {
    if (end === null) throw new Error("a positioned box needs an offset");
    from = extent - end - length;
  }
  return [from, length];
}

const VIEWPORT_BOX = { left: 0, top: 0, width: VIEWPORT.innerWidth, height: VIEWPORT.innerHeight };

// The node's box in viewport coordinates, or null when the page leaves it
// in its flow with no box modelled (the scan skips a zero-area element).
function boxOf(node, parent) {
  const style = node.style ?? {};

  if (node.modal) {
    const width = lengthOf(style.width, VIEWPORT.innerWidth);
    const height = lengthOf(style.height, VIEWPORT.innerHeight);
    return { left: (VIEWPORT.innerWidth - width) / 2, top: (VIEWPORT.innerHeight - height) / 2, width, height };
  }

  if (style.position === "fixed" || style.position === "absolute") {
    const containing = style.position === "fixed" ? VIEWPORT_BOX : parent.positioned;
    const [left, width] = solveAxis(
      lengthOf(style.left, containing.width), lengthOf(style.right, containing.width), lengthOf(style.width, containing.width), containing.width
    );
    const [top, height] = solveAxis(
      lengthOf(style.top, containing.height), lengthOf(style.bottom, containing.height), lengthOf(style.height, containing.height), containing.height
    );
    return { left: containing.left + left, top: containing.top + top, width, height };
  }

  if (node.flow) {
    return { left: parent.box.left + node.flow.dx, top: parent.box.top + node.flow.dy, width: node.flow.width, height: node.flow.height };
  }
  return null;
}

// The computed style the scanner reads, for one node.
function styleOf(node, parent, at) {
  const style = node.style ?? {};
  const border = /^(\d+px) (\w+) /.exec(style.border ?? "");
  const opacity = node.fade ? fadeOpacity(node.fade, at) : Number(style.opacity ?? 1);

  return {
    opacity: String(Number(opacity.toPrecision(6))),
    pointerEvents: style.pointerEvents ?? parent.__style.pointerEvents ?? "auto",
    visibility: style.visibility ?? parent.__style.visibility ?? "visible",
    position: style.position ?? "static",
    backgroundColor: COLOURS[style.background] ?? style.background ?? "rgba(0, 0, 0, 0)",
    ...(border ? { borderStyle: border[2], borderWidth: border[1] } : {})
  };
}

// The page for one state: a body, the two buttons and the state's nodes, in
// document order, with parents and children set as the scanner walks them.
function buildPage(state) {
  const at = state.at ?? 1000;
  const body = Object.assign(new FakeElement(), { __id: "body", __tagName: "BODY", __rect: { ...VIEWPORT_BOX }, __style: {}, __children: [], __parent: null });
  const elements = [body];
  const controls = [];
  const byId = new Map([["body", body]]);

  function add(spec, parent) {
    const box = boxOf(spec, parent);
    const element = Object.assign(new FakeElement(), {
      __id: spec.id ?? null,
      __tagName: spec.tag.toUpperCase(),
      __style: styleOf(spec, parent.element, at),
      __attributes: spec.attrs ?? {},
      __ownText: spec.text ?? "",
      __children: [],
      __parent: parent.element,
      ...(box ? { __rect: box } : {})
    });
    parent.element.__children.push(element);
    elements.push(element);
    if (spec.id) byId.set(spec.id, element);
    if (spec.tag === "button") controls.push(element);

    const positioned = spec.style?.position && spec.style.position !== "static" ? (box ?? parent.positioned) : parent.positioned;
    for (const child of spec.children ?? []) add(child, { element, box, positioned });
    return element;
  }

  const root = { element: body, box: VIEWPORT_BOX, positioned: VIEWPORT_BOX };
  for (const target of TARGETS) add({ ...target, tag: "button", attrs: { type: "button" } }, root);
  for (const node of state.nodes) add(node, root);

  const answer = (control) => {
    const hit = control.__id === "under-a" ? state.hits.a : control.__id === "under-b" ? state.hits.b : state.hits.close;
    if (hit === "button" || hit === "self") return control;
    if (!byId.has(hit)) throw new Error(`state ${keyOf(state)} predicts a hit on ${hit}, which it doesn't have`);
    return byId.get(hit);
  };

  // The browser's hit test, as the state predicts it: the control whose
  // centre this is gets the answer the state gives for it.
  const elementFromPoint = (x, y) => {
    const control = controls.find((candidate) => {
      const box = candidate.__rect;
      return box.left + box.width / 2 === x && box.top + box.height / 2 === y;
    });
    return control ? answer(control) : null;
  };

  return { elements, controls, byId, elementFromPoint };
}

const hasBox = (element) => Boolean(element.__rect && element.__rect.width > 0 && element.__rect.height > 0);

// The scan of one state and what the page scan and Inspect Mode make of it.
// `flagged` maps an element's id to the rule's severity, from the page scan's
// overlays and hit tests; `inspected` does the same through the calls Inspect
// Mode's observation makes for one selected element (observeOverlay,
// hitTestsAgainst and withPaint), for every element that has an id and a box.
//
// `panel: true` puts a stand-in for Inspect Mode's panel over the whole
// window, as the real one lay over both buttons at 400 percent zoom
// (decision 0020, flag F21). It is one of WebSentinel's own elements, marked
// as the real host is; it answers the hit test at every control's centre,
// and the stack under it is the state's own answer and that element's
// ancestors. The scan must come out as it does without the panel.
export function scanState(state, { panel = false } = {}) {
  const page = buildPage(state);
  const url = `${PAGE_URL}?case=${state.id}${state.at === undefined ? "" : `&at=${state.at}`}`;
  const host = panel
    ? Object.assign(new FakeElement(), { __id: null, __tagName: "DIV", __rect: { ...VIEWPORT_BOX }, __style: { position: "fixed" }, __children: [], __parent: null, className: "websentinel-ui" })
    : null;
  const stackUnderPanel = (x, y) => {
    const stack = [host];
    for (let node = page.elementFromPoint(x, y); node; node = node.__parent ?? null) stack.push(node);
    return stack;
  };
  const sandbox = loadScannerScripts({
    location: new URL(url),
    window: VIEWPORT,
    document: fakeDocument({
      url,
      elements: host ? [...page.elements, host] : page.elements,
      interactive: page.controls,
      elementFromPoint: host ? () => host : page.elementFromPoint,
      elementsFromPoint: host ? stackUnderPanel : undefined
    })
  });
  if (host) {
    sandbox.__panel = host;
    vm.runInContext("markExtensionElement(__panel)", sandbox);
  }
  const scan = evaluate(sandbox, "scanPage()");
  const context = { viewport: scan.viewport, hitTests: scan.hitTests };

  const scanned = page.elements.filter(hasBox);
  const flagged = {};
  const reasons = {};
  scan.overlays.forEach((overlay, index) => {
    const finding = detectClickInterception(overlay, context, index);
    if (finding) {
      flagged[scanned[index].__id] = finding.severity;
      reasons[scanned[index].__id] = finding.reasons;
    }
  });

  const inspected = {};
  for (const element of scanned.filter((candidate) => candidate.__id)) {
    sandbox.__selected = element;
    const observed = evaluate(
      sandbox,
      `(() => {
        const overlay = observeOverlay(__selected);
        const hitTests = overlay ? hitTestsAgainst(__selected) : [];
        return { overlays: overlay ? withPaint([overlay], [__selected], hitTests) : [], hitTests };
      })()`
    );
    const finding = detectClickInterception(observed.overlays[0], { viewport: scan.viewport, hitTests: observed.hitTests }, 0);
    inspected[element.__id] = finding ? finding.severity : null;
  }

  const findings = collectFindings(scan);
  return { scan, scannedIds: scanned.map((element) => element.__id), flagged, reasons, inspected, findings, risk: calculateRisk(findings) };
}
