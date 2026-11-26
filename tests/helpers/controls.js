// Runs one of tests/fixtures/controls-cases.js's states through the real
// scanner files, Inspect Mode's observation and panel, the press observer,
// the detection rules and the risk engine (decision 0018 §4, step 3; Lesson
// 11.2.3). Used by tests/controls-page.test.js, and by whoever regenerates
// the state rows of docs/test-cases.md.
//
// The browser lays a state out from CSS; here the state's boxes (from its
// parent's corner, as the page's CSS places them) are laid out in a 1280 by
// 720 window and handed to the real scanner as fake elements. What Node
// can't compute is how the browser answers a hit test and how much of the
// window a layer covers, so the hit test is modelled from the boxes: every
// element whose box holds the point, the highest z-index first and, among
// equals, the later one in the document. The page's own status line says
// whether the real browser answers the same.

import vm from "node:vm";
import { readFileSync } from "node:fs";
import { loadScannerScripts, evaluate, fakeDocument, FakeElement, FakeEvent, FAKE_EXTENSION_ID, panelText } from "./content-script-sandbox.js";
import { collectFindings } from "../../extension/detection/collect-findings.js";
import { describeFileKind } from "../../extension/detection/download-indicator-rule.js";
import { calculateRisk } from "../../extension/risk/risk-engine.js";

export const VIEWPORT = { innerWidth: 1280, innerHeight: 720 };
const WINDOW_BOX = { left: 0, top: 0, width: VIEWPORT.innerWidth, height: VIEWPORT.innerHeight };
export const PAGE_URL = "http://localhost:8000/controls-page.html";

const casesSource = readFileSync(new URL("../fixtures/controls-cases.js", import.meta.url), "utf8");
export const { CONTROL_CASES: CASES, CONTROL_GROUPS: GROUPS, CONTROLS_FINDING_LABELS: LABELS, PANEL } = JSON.parse(
  JSON.stringify(vm.runInNewContext(`${casesSource}\n({ CONTROL_CASES, CONTROL_GROUPS, CONTROLS_FINDING_LABELS, PANEL })`))
);

export const pageUrl = (state) => `${PAGE_URL}?case=${state.id}`;

// The state's elements as fake elements, with the lists the scanners query
// and a hit test over the boxes.
export function buildState(state) {
  const body = Object.assign(new FakeElement(), {
    __id: "body", __tagName: "BODY", __rect: { ...WINDOW_BOX }, __style: {}, __children: [], __parent: null, __order: 0, __z: 0, __text: "", textContent: ""
  });
  const everything = [body];
  const anchors = [];
  const controls = [];
  const others = [body];
  const interactive = [];
  const byId = new Map([["body", body]]);
  let order = 0;

  function add(spec, parent) {
    const tag = spec.tag.toUpperCase();
    const attributes = spec.attrs ?? {};
    const rect =
      spec.box === "viewport"
        ? { ...WINDOW_BOX }
        : { left: parent.__rect.left + spec.box.left, top: parent.__rect.top + spec.box.top, width: spec.box.width, height: spec.box.height };
    const element = Object.assign(new FakeElement(), {
      __id: spec.id,
      __tagName: tag,
      __attributes: attributes,
      __rect: rect,
      __style: { opacity: String(spec.opacity ?? 1), position: spec.box === "viewport" ? "fixed" : "absolute" },
      __children: [],
      __parent: parent,
      __ownText: spec.text ?? "",
      __order: ++order,
      __z: spec.z ?? 0
    });
    parent.__children.push(element);
    everything.push(element);
    byId.set(spec.id, element);

    for (const child of spec.children ?? []) add(child, element);
    element.__text = [spec.text ?? "", ...element.__children.map((child) => child.__text)].join("").trim();
    element.textContent = element.__text;

    if (tag === "A") {
      anchors.push(element);
      if (Object.hasOwn(attributes, "href")) interactive.push(element);
    } else if (tag === "BUTTON" || tag === "INPUT") {
      const type = attributes.type ?? (tag === "BUTTON" ? "submit" : "text");
      Object.assign(element, { tag: tag.toLowerCase(), type, name: "", form: null, autocomplete: "", disabled: false });
      // A field's value is never read (hard boundary 1): reading one fails the state.
      Object.defineProperty(element, "value", {
        get() {
          throw new Error("a field's value was read");
        }
      });
      controls.push(element);
      if (type !== "hidden") interactive.push(element);
    } else {
      others.push(element);
    }
    return element;
  }

  for (const node of state.nodes) add(node, body);

  const contains = (box, x, y) => x >= box.left && x < box.left + box.width && y >= box.top && y < box.top + box.height;
  // Every element whose box holds the point, topmost first.
  const stackAt = (x, y) =>
    everything.filter((element) => contains(element.__rect, x, y)).sort((a, b) => b.__z - a.__z || b.__order - a.__order);
  const centreOf = (element) => ({ x: element.__rect.left + element.__rect.width / 2, y: element.__rect.top + element.__rect.height / 2 });
  const pathOf = (element) => {
    const path = [];
    for (let node = element; node; node = node.__parent) path.push(node);
    return [...path, { nodeName: "#document" }, { window: true }];
  };

  return {
    body, everything, anchors, controls, others, interactive, byId, stackAt, centreOf, pathOf,
    elementFromPoint: (x, y) => stackAt(x, y)[0] ?? null,
    // The order the scanner sees the elements in: the "*" query's.
    scanOrder: [...anchors, ...controls, ...others]
  };
}

function documentOf(state, built) {
  return fakeDocument({
    url: pageUrl(state),
    anchors: built.anchors,
    controls: built.controls,
    elements: built.others,
    interactive: built.interactive,
    elementFromPoint: built.elementFromPoint,
    elementsFromPoint: built.stackAt
  });
}

// The element a press at the aim's centre reaches, by the model.
export function hitAtAim(state) {
  if (!state.aim) return null;
  const built = buildState(state);
  const { x, y } = built.centreOf(built.byId.get(state.aim));
  return built.elementFromPoint(x, y)?.__id ?? null;
}

// The page scan: what the popup is given, with Inspect Mode off.
export function scanState(state) {
  const built = buildState(state);
  const sandbox = loadScannerScripts({ location: new URL(pageUrl(state)), window: VIEWPORT, document: documentOf(state, built) });
  const scan = evaluate(sandbox, "scanPage()");
  const findings = collectFindings(scan);
  return { scan, findings, risk: calculateRisk(findings) };
}

// Inspect Mode, pressed at the aim: the real controller, observation,
// selection, worker-side rules (collectFindings, and the file kind the
// worker adds) and panel. The press goes to every listener in the order they
// registered, and stops where the press guard stops it, as in a browser.
export async function inspectState(state) {
  const built = buildState(state);
  const listeners = [];
  const sent = [];
  const sandbox = loadScannerScripts({
    location: new URL(pageUrl(state)),
    prefixes: ["scanner/", "inspect/", "popup/"],
    console: { ...console, warn() {} },
    window: { ...VIEWPORT, addEventListener: (type, listener) => listeners.push({ type, listener }) },
    chrome: {
      runtime: {
        id: FAKE_EXTENSION_ID,
        onMessage: { addListener() {} },
        sendMessage: async (message) => {
          sent.push(JSON.stringify(message));
          const observation = JSON.parse(JSON.stringify(message.observation));
          return {
            type: "inspect-result",
            findings: collectFindings(observation),
            fileKind: describeFileKind(observation.destination?.pathExtension)
          };
        }
      }
    },
    document: documentOf(state, built)
  });

  vm.runInContext("inspectController.start()", sandbox);

  const { x, y } = built.centreOf(built.byId.get(state.aim));
  const hit = built.elementFromPoint(x, y);
  const event = Object.assign(new FakeEvent(), {
    type: "pointerdown",
    isTrusted: true,
    button: 0,
    clientX: x,
    clientY: y,
    __path: built.pathOf(hit),
    preventDefault() {},
    stopImmediatePropagation() {
      this.__stopped = true;
    }
  });
  for (const { type, listener } of listeners) {
    if (event.__stopped) break;
    if (type === "pointerdown") listener(event);
  }
  await new Promise((resolve) => setTimeout(resolve, 0));

  const result = JSON.parse(JSON.stringify(vm.runInContext("inspectAnalysis.last", sandbox)));
  const selection = vm.runInContext("inspectController.selection", sandbox);
  return {
    result,
    sent: sent.join("\n"),
    // The panel, in the browser's side panel (decision 0026): what the page
    // sends a panel that connects now, drawn by the panel's own renderer.
    panel: panelText(sandbox),
    selectedId: selection.selectedTarget.__id,
    // Copied out of the sandbox's realm, so deepStrictEqual sees a plain array.
    layers: Array.from(selection.layers, (layer) => `<${layer.tagName}>${layer.text ? ` ${layer.text}` : ""}`),
    pressWasRecorded: evaluate(sandbox, "lastPressOnThisPage() !== null")
  };
}

// A click with Inspect Mode off, on the element the browser hit, and, when
// the click opens a tab, the worker's message that it did. Returns what the
// page scan then says about tabs the page opened.
export function clickState(state, { opensTab }) {
  const built = buildState(state);
  const listeners = {};
  const messageListeners = [];
  const sandbox = loadScannerScripts({
    location: new URL(pageUrl(state)),
    // A fixed clock: the press and the tab are logged in the same instant.
    performance: { now: () => 1000 },
    chrome: { runtime: { id: FAKE_EXTENSION_ID, onMessage: { addListener: (listener) => messageListeners.push(listener) } } },
    window: { ...VIEWPORT, addEventListener: (type, listener) => (listeners[type] ??= []).push(listener) },
    document: documentOf(state, built)
  });

  const { x, y } = built.centreOf(built.byId.get(state.aim));
  const path = built.pathOf(built.elementFromPoint(x, y));
  const press = (type) =>
    Object.assign(new FakeEvent(), { type, isTrusted: true, button: 0, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, __path: path });

  for (const type of ["pointerdown", "click"]) {
    for (const listener of listeners[type] ?? []) listener(press(type));
  }
  if (opensTab) {
    for (const listener of messageListeners) listener({ type: "tab-opened-from-here" }, { id: FAKE_EXTENSION_ID }, () => {});
  }
  return collectFindings({ newTabs: evaluate(sandbox, "newTabsOpenedFromThisPage()") });
}
