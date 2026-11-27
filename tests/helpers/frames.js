// Runs one of tests/fixtures/frames-cases.js's states through the real scanner
// files, Inspect Mode's observation and panel, the press observer and the
// press reply, the download watch's reading of a finished download, the
// detection rules and the risk engine (decision 0018 §4, step 5; Lesson
// 11.2.5). Used by tests/frames-page.test.js, and by whoever regenerates the
// state rows of docs/test-cases.md.
//
// The browser lays a state out from CSS; here the state's boxes (from the
// stage's corner, which is the window's, or the window's for a fixed one) are
// laid out in a 1280 by 720 window and handed to the real scanner as fake
// elements. What Node can't compute is how the browser answers a hit test, and
// what it says about a frame, so those are the state's `facts`, given to the
// fakes; the page's own status line checks the same facts in the browser. The
// hit test is modelled from the boxes: every element whose box holds the point
// and that a hit test can reach (not display: none, not visibility: hidden, not
// pointer-events: none), the highest z-index first and, among equals, the later
// one in the document.
//
// A press at a point where the hit test answers a frame goes into the frame's
// page: no listener of this document sees it (events in a frame's document don't
// reach the embedding one), so Inspect Mode, the press guard and the press
// observer, which run in the top document only (the manifest has no
// all_frames), get nothing. That is modelled here as not delivering the press.
// While Inspect Mode is on, WebSentinel lays a clear layer over each frame
// (decision 0025), above the page's elements: a press where a layer that takes
// clicks lies goes to the layer, in this document.

import vm from "node:vm";
import { readFileSync } from "node:fs";
import { loadScannerScripts, evaluate, fakeDocument, FakeElement, FakeEvent, FAKE_EXTENSION_ID, panelText } from "./content-script-sandbox.js";
import { collectFindings } from "../../extension/detection/collect-findings.js";
import { describeFileKind } from "../../extension/detection/download-indicator-rule.js";
import { detectDownloadTypeMismatch } from "../../extension/detection/download-type-mismatch-rule.js";
import { calculateRisk } from "../../extension/risk/risk-engine.js";
import { observeDownload, pressFromReply, choosePlacement } from "../../extension/downloads/download-watch.js";

export const VIEWPORT = { innerWidth: 1280, innerHeight: 720 };
const WINDOW_BOX = { left: 0, top: 0, width: VIEWPORT.innerWidth, height: VIEWPORT.innerHeight };
export const PAGE_URL = "http://localhost:8000/frames-page.html";

const casesSource = readFileSync(new URL("../fixtures/frames-cases.js", import.meta.url), "utf8");
export const { FRAMES_CASES: CASES, FRAMES_GROUPS: GROUPS, FRAMES_FINDING_LABELS: LABELS, PANEL } = JSON.parse(
  JSON.stringify(vm.runInNewContext(`${casesSource}\n({ FRAMES_CASES, FRAMES_GROUPS, FRAMES_FINDING_LABELS, PANEL })`))
);

export const pageUrl = (state) => `${PAGE_URL}?case=${state.id}`;

// The state's elements as fake elements, with the lists the scanners query and
// a hit test over the boxes. `afterClick` adds the nodes a press makes the
// page add.
export function buildState(state, { afterClick = false } = {}) {
  const body = Object.assign(new FakeElement(), {
    __id: "body", __tagName: "BODY", __rect: { ...WINDOW_BOX }, __style: {}, __children: [], __parent: null, __order: 0, __z: 0, __text: "", textContent: ""
  });
  const everything = [body];
  const anchors = [];
  const controls = [];
  const iframes = [];
  const others = [body];
  const interactive = [];
  const byId = new Map([["body", body]]);
  const frameFacts = new Map(state.facts.frames.map((fact) => [fact.id, fact]));
  let order = 0;

  function add(spec, parent) {
    const tag = spec.tag.toUpperCase();
    const attributes = spec.attrs ?? {};
    const hidden = spec.display === "none";
    // A band spans the window's width between two shares of its height (o3, o4).
    const rect = spec.box === "viewport"
      ? spec.band
        ? { left: 0, top: spec.band.top * WINDOW_BOX.height, width: WINDOW_BOX.width, height: (spec.band.bottom - spec.band.top) * WINDOW_BOX.height }
        : { ...WINDOW_BOX }
      : spec.fixed
        ? { ...spec.box }
        : { left: parent.__rect.left + spec.box.left, top: parent.__rect.top + spec.box.top, width: spec.box.width, height: spec.box.height };
    const element = Object.assign(new FakeElement(), {
      __id: spec.id,
      __tagName: tag,
      __attributes: attributes,
      // A display: none element has no box: the scan skips it, as for a zero-size one.
      ...(hidden ? {} : { __rect: rect }),
      __hidden: hidden,
      __style: {
        opacity: String(spec.opacity ?? 1),
        pointerEvents: spec.pointerEvents ?? "auto",
        visibility: spec.visibility ?? "visible",
        display: spec.display ?? "block",
        position: spec.box === "viewport" || spec.fixed ? "fixed" : "absolute"
      },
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
    } else if (tag === "IFRAME") {
      // What the browser says about a frame: its src property resolved, its
      // sandbox tokens and its title.
      const fact = frameFacts.get(spec.id);
      Object.assign(element, {
        src: fact ? fact.src : attributes.src ? new URL(attributes.src, PAGE_URL).href : "",
        title: attributes.title ?? "",
        sandbox: fact ? fact.sandbox : []
      });
      iframes.push(element);
    } else {
      others.push(element);
    }
    return element;
  }

  for (const node of state.nodes) {
    if (!node.afterClick || afterClick) add(node, body);
  }

  const contains = (rect, x, y) => rect && x >= rect.left && x < rect.left + rect.width && y >= rect.top && y < rect.top + rect.height;
  const reachable = (element) => !element.__hidden && element.__style?.visibility !== "hidden" && element.__style?.pointerEvents !== "none";
  // Every element a hit test can reach at the point, topmost first.
  const stackAt = (x, y) =>
    everything.filter((element) => reachable(element) && contains(element.__rect, x, y)).sort((a, b) => b.__z - a.__z || b.__order - a.__order);
  const centreOf = (element) => ({ x: element.__rect.left + element.__rect.width / 2, y: element.__rect.top + element.__rect.height / 2 });
  const pathOf = (element) => {
    const path = [];
    for (let node = element; node; node = node.__parent) path.push(node);
    return [...path, { nodeName: "#document" }, { window: true }];
  };

  return {
    body, everything, anchors, controls, iframes, others, interactive, byId, stackAt, centreOf, pathOf,
    elementFromPoint: (x, y) => stackAt(x, y)[0] ?? null
  };
}

function documentOf(state, built) {
  return fakeDocument({
    url: pageUrl(state),
    anchors: built.anchors,
    controls: built.controls,
    iframes: built.iframes,
    elements: built.others,
    interactive: built.interactive,
    elementFromPoint: built.elementFromPoint,
    elementsFromPoint: built.stackAt
  });
}

// The element the browser's hit test answers at the middle of an aim, by the model.
export function hitAtAim(state, aimId) {
  const built = buildState(state);
  const { x, y } = built.centreOf(built.byId.get(aimId));
  return built.elementFromPoint(x, y)?.__id ?? null;
}

// Where a press at the aim goes: "frame" when the hit test answers a frame
// (the press goes into the frame's page), else "document".
export function deliveredTo(state, aimId) {
  const built = buildState(state);
  const { x, y } = built.centreOf(built.byId.get(aimId));
  return built.elementFromPoint(x, y)?.__tagName === "IFRAME" ? "frame" : "document";
}

// The page scan: what the popup is given, with Inspect Mode off.
export function scanState(state, { afterClick = false, downloads = [] } = {}) {
  const built = buildState(state, { afterClick });
  const sandbox = loadScannerScripts({ location: new URL(pageUrl(state)), window: VIEWPORT, document: documentOf(state, built) });
  const scan = evaluate(sandbox, "scanPage()");
  const findings = collectFindings({ ...scan, downloads });
  return { scan, findings, risk: calculateRisk(findings) };
}

// Inspect Mode, with a press on `targetId`'s element: the real controller,
// observation, selection, worker-side rules (collectFindings, and the file kind
// the worker adds) and panel. The press goes to every listener in the order they
// registered, and stops where the press guard stops it, as in a browser.
// With `{ hitTest: true }` the press goes where the browser's hit test sends
// it at the middle of `targetId`'s element: to a WebSentinel layer that takes
// clicks if one lies there, else to the page's element on top; if that is a
// frame, the press goes into the frame's page and `delivered` is "frame".
export async function inspectPress(state, targetId, { hitTest = false } = {}) {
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

  const aimed = built.byId.get(targetId);
  const { x, y } = aimed.__rect ? built.centreOf(aimed) : { x: 0, y: 0 };
  let path = built.pathOf(aimed);
  if (hitTest) {
    const root = sandbox.document.documentElement;
    const holds = (rect, px, py) => px >= rect.left && px < rect.left + rect.width && py >= rect.top && py < rect.top + rect.height;
    const layer = root.__children.find(
      (child) => child.className === "websentinel-frame-shield" && child.style.declarations["pointer-events"]?.value !== "none" && holds(child.__rect, x, y)
    );
    const top = built.elementFromPoint(x, y);
    if (!layer && top?.__tagName === "IFRAME") {
      return { delivered: "frame" };
    }
    path = layer ? [layer, root, { nodeName: "#document" }, { window: true }] : built.pathOf(top);
  }
  const event = Object.assign(new FakeEvent(), {
    type: "pointerdown",
    isTrusted: true,
    button: 0,
    clientX: x,
    clientY: y,
    __path: path,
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
    delivered: "document",
    result,
    sent: sent.join("\n"),
    // The panel, in the browser's side panel (decision 0026): what the page
    // sends a panel that connects now, drawn by the panel's own renderer.
    panel: panelText(sandbox),
    selectedId: selection.selectedTarget.__id,
    layers: Array.from(selection.layers, (layer) => `<${layer.tagName}>${layer.text ? ` ${layer.text}` : ""}`),
    pressWasRecorded: evaluate(sandbox, "lastPressOnThisPage() !== null")
  };
}

// The press observer and the press reply, loaded as the manifest loads them,
// with a clock the test sets. A press is a pointerdown then a click, trusted,
// on the element at the aim; `ask()` is the worker's question to this tab, and
// `tabOpened()` its message that a tab was opened from here.
function observerPage(state, aimId) {
  const built = buildState(state);
  const clock = { t: 1000 };
  const listeners = {};
  const messageListeners = [];
  const sandbox = loadScannerScripts({
    location: new URL(pageUrl(state)),
    performance: { now: () => clock.t, timeOrigin: 5000 },
    chrome: { runtime: { id: FAKE_EXTENSION_ID, onMessage: { addListener: (listener) => messageListeners.push(listener) } } },
    window: { ...VIEWPORT, addEventListener: (type, listener) => (listeners[type] ??= []).push(listener) },
    document: documentOf(state, built)
  });

  const target = built.byId.get(aimId);
  const press = (type) =>
    Object.assign(new FakeEvent(), { type, isTrusted: true, button: 0, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, __path: built.pathOf(target) });

  return {
    clock,
    press() {
      for (const type of ["pointerdown", "click"]) {
        for (const listener of listeners[type] ?? []) listener(press(type));
      }
    },
    ask() {
      let reply;
      for (const listener of messageListeners) listener({ type: "download-press-query" }, { id: FAKE_EXTENSION_ID }, (answer) => (reply = answer));
      return reply;
    },
    tabOpened() {
      for (const listener of messageListeners) listener({ type: "tab-opened-from-here" }, { id: FAKE_EXTENSION_ID }, () => {});
    },
    newTabFindings: () => collectFindings({ newTabs: evaluate(sandbox, "newTabsOpenedFromThisPage()") })
  };
}

// A press on the aim, then a tab opened from the page `ms` later: the findings
// a scan gives.
export function tabOpenedAfterPress(state, aimId, ms) {
  const page = observerPage(state, aimId);
  page.press();
  page.clock.t += ms;
  page.tabOpened();
  return page.newTabFindings();
}

// A download that finished: what the worker reads from the browser's record
// of it, which tab (if any) had a press in the 5 seconds before it started, and
// what the check says in the popup's Downloads section and in the page's scan.
export function downloadState(state) {
  const { url, filename, press } = state.download;

  // The browser's record holds a full path; only the last segment is read.
  const observation = observeDownload({ url, filename: `/home/lab/Downloads/${filename}` });

  let placement = null;
  if (press) {
    const page = observerPage(state, state.inspect[0].aim);
    page.press();
    page.clock.t += press.ageMs;
    const reply = page.ask();
    placement = choosePlacement([{ tabId: 1, press: pressFromReply(reply) }, { tabId: 2, press: null }]);
  } else {
    placement = choosePlacement([{ tabId: 1, press: null }]);
  }

  const popup = detectDownloadTypeMismatch(observation);
  const placed = placement ? [{ ...observation, press: placement.press }] : [];
  const { scan, findings, risk } = scanState(state, { afterClick: true, downloads: placed });
  return JSON.parse(JSON.stringify({ observation, placement, popup, scan, findings, risk }));
}
