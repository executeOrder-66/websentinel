// Runs one of tests/fixtures/forms-cases.js's states through the real scanner
// files, Inspect Mode's observation and panel, the detection rules and the
// risk engine (decision 0018 §4, step 4; Lesson 11.2.4). Used by
// tests/forms-page.test.js, and by whoever regenerates the state rows of
// docs/test-cases.md.
//
// The browser lays a state out from CSS; here the state's boxes are laid out
// from the stage's corner and handed to the real scanner as fake elements. A
// form is a FakeHTMLFormElement, so the scanner's reads through
// HTMLFormElement.prototype reach the action the attribute gives, and a field
// named "action" hides only the form's own property. What Node can't compute
// is what the browser says about an element: a control's type, owner form and
// autocomplete, what form.elements lists, a submit button's formAction, a
// container's visible text, and where a hit test lands. The first five come
// from the state's `facts`, which the page checks in the browser. The visible
// text is modelled here and checked against the facts, and the hit test is
// modelled from the boxes (the highest element holding the point, and among
// equals the later one), as the page's status line checks too.

import vm from "node:vm";
import { readFileSync } from "node:fs";
import {
  loadScannerScripts,
  evaluate,
  fakeDocument,
  FakeElement,
  FakeHTMLFormElement,
  FakeEvent,
  FAKE_EXTENSION_ID,
  panelText
} from "./content-script-sandbox.js";
import { collectFindings } from "../../extension/detection/collect-findings.js";
import { describeFileKind } from "../../extension/detection/download-indicator-rule.js";
import { calculateRisk } from "../../extension/risk/risk-engine.js";

export const VIEWPORT = { innerWidth: 1280, innerHeight: 720 };
const WINDOW_BOX = { left: 0, top: 0, width: VIEWPORT.innerWidth, height: VIEWPORT.innerHeight };
export const PAGE_URL = "http://localhost:8000/forms-page.html";

const casesSource = readFileSync(new URL("../fixtures/forms-cases.js", import.meta.url), "utf8");
export const {
  FORM_CASES: CASES,
  FORMS_GROUPS: GROUPS,
  FORMS_FINDING_LABELS: LABELS,
  FORMS_PANEL: PANEL,
  THIS_PAGE
} = JSON.parse(
  JSON.stringify(vm.runInNewContext(`${casesSource}\n({ FORM_CASES, FORMS_GROUPS, FORMS_FINDING_LABELS, FORMS_PANEL, THIS_PAGE })`))
);

export const pageUrl = (state) => `${PAGE_URL}?case=${state.id}`;

// The page's own address where a fact says "(this page)".
const resolveFact = (state, value) => (value === THIS_PAGE ? pageUrl(state) : value);

// Whitespace collapsed and trimmed, as the facts hold visible text. U+200B
// isn't whitespace to \s, so it stays, as it does in the browser.
export const collapse = (text) => text.replace(/\s+/g, " ").trim();

// The visible text a node gives, as innerText would: nothing for a hidden
// node; its text and its children's in order; a child with a box (laid out as
// a block, since the page positions it absolutely) set off by line breaks, an
// inline one not. A field holds no text.
function modelInnerText(spec) {
  if (spec.display === "none") return "";
  const parts = [spec.text ?? ""];
  for (const child of spec.children ?? []) {
    if (typeof child === "string") parts.push(child);
    else parts.push(child.box ? `\n${modelInnerText(child)}\n` : modelInnerText(child));
  }
  return parts.join("");
}

// What textContent gives: every text, hidden or not, in order, as the page
// builds it (text first, then the children).
function modelTextContent(spec) {
  const parts = [spec.text ?? ""];
  for (const child of spec.children ?? []) parts.push(typeof child === "string" ? child : modelTextContent(child));
  return parts.join("");
}

const isControlTag = (tag) => ["BUTTON", "INPUT", "SELECT", "TEXTAREA"].includes(tag);

// The state's elements as fake elements, with the lists the scanners query
// and a hit test over the boxes.
export function buildState(state) {
  const documentURL = pageUrl(state);
  const body = Object.assign(new FakeElement(), {
    __id: "body", __tagName: "BODY", __rect: { ...WINDOW_BOX }, __style: {}, __children: [], __parent: null, __order: 0, __z: 0,
    __text: "", textContent: "", __innerText: ""
  });
  const stageSpec = { id: "stage", tag: "div", box: WINDOW_BOX, children: state.nodes };
  const everything = [body];
  const anchors = [];
  const iframes = [];
  const forms = [];
  const controls = [];
  const others = [body];
  const interactive = [];
  const byId = new Map([["body", body]]);
  const specs = new Map();
  let order = 0;

  const controlFacts = new Map((state.facts.controls ?? []).map((fact) => [fact.id, fact]));

  function add(spec, parent) {
    const tag = spec.tag.toUpperCase();
    const attributes = spec.attrs ?? {};
    const rect = spec.box && spec.display !== "none"
      ? { left: parent.__rect.left + spec.box.left, top: parent.__rect.top + spec.box.top, width: spec.box.width, height: spec.box.height }
      : { left: 0, top: 0, width: 0, height: 0 };
    const common = {
      __id: spec.id,
      __tagName: tag,
      __rect: rect,
      __style: { opacity: "1", position: spec.box ? "absolute" : "static" },
      __children: [],
      __parent: parent,
      // The element's own text, for the Allow check's read budget.
      __ownText: [spec.text ?? "", ...(spec.children ?? []).filter((child) => typeof child === "string")].join(""),
      __hidden: spec.display === "none",
      __innerText: modelInnerText(spec),
      __text: modelTextContent(spec),
      textContent: modelTextContent(spec),
      __order: ++order,
      __z: 0
    };

    let element;
    if (tag === "FORM") {
      element = Object.assign(Object.create(FakeHTMLFormElement.prototype), common, {
        __attributes: new Map(Object.entries(attributes)),
        __controls: [],
        __baseURI: documentURL,
        __documentURL: documentURL
      });
      forms.push(element);
    } else {
      element = Object.assign(new FakeElement(), common, { __attributes: attributes });
    }
    parent.__children.push(element);
    everything.push(element);
    byId.set(spec.id, element);
    specs.set(spec.id, spec);

    if (tag === "A") {
      anchors.push(element);
      if (Object.hasOwn(attributes, "href")) interactive.push(element);
    } else if (isControlTag(tag)) {
      // Page C's states list no control facts: their buttons belong to no
      // form, and their type is the markup's. Pages A and B list every control.
      const fact = controlFacts.get(spec.id) ?? (state.facts.controls ? null : { id: spec.id, type: attributes.type, form: null, listed: false });
      if (!fact) throw new Error(`${state.id}: control ${spec.id} has no facts`);
      controlFacts.set(spec.id, fact);
      Object.assign(element, {
        tag: tag.toLowerCase(),
        type: fact.type,
        name: attributes.name ?? "",
        disabled: Object.hasOwn(attributes, "disabled"),
        autocomplete: fact.autocomplete ?? "",
        form: null
      });
      Object.defineProperty(element, "formAction", { get: () => resolveFact(state, fact.formAction ?? THIS_PAGE) });
      Object.defineProperty(element, "formMethod", { get: () => (attributes.formmethod ?? "get").toLowerCase() });
      // A field's value is never read (hard boundary 1): reading one fails the state.
      Object.defineProperty(element, "value", {
        get() {
          throw new Error("a field's value was read");
        }
      });
      controls.push(element);
      if (fact.type !== "hidden") interactive.push(element);
    } else if (tag === "IFRAME") {
      // A frame the state's form can name (decision 0032): what the frame
      // scanner reads, and its name attribute.
      Object.assign(element, { src: attributes.src ?? "", sandbox: [] });
      iframes.push(element);
      others.push(element);
    } else if (tag !== "FORM") {
      others.push(element);
    }

    for (const child of spec.children ?? []) {
      if (typeof child !== "string") add(child, element);
    }
    return element;
  }

  const stage = add(stageSpec, body);

  // Owners and form.elements, from the facts, in document order. A form's
  // listed controls with a name become its own properties, hiding the
  // prototype's, as the browser's named properties do.
  for (const element of controls) {
    const fact = controlFacts.get(element.__id);
    if (fact.form === null) continue;
    const owner = byId.get(fact.form);
    element.form = owner;
    if (fact.listed) {
      owner.__controls.push(element);
      if (element.name) Object.defineProperty(owner, element.name, { value: element, configurable: true });
    }
  }

  const contains = (rect, x, y) => x >= rect.left && x < rect.left + rect.width && y >= rect.top && y < rect.top + rect.height;
  // Every element whose box holds the point, topmost first.
  const stackAt = (x, y) =>
    everything.filter((element) => contains(element.__rect, x, y)).sort((a, b) => b.__z - a.__z || b.__order - a.__order);
  const pointOf = (aim) => {
    const rect = byId.get(aim.aim).__rect;
    return aim.at ? { x: rect.left + aim.at[0], y: rect.top + aim.at[1] } : { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  };
  const pathOf = (element) => {
    const path = [];
    for (let node = element; node; node = node.__parent) path.push(node);
    return [...path, { nodeName: "#document" }, { window: true }];
  };

  return {
    body, stage, everything, anchors, iframes, forms, controls, others, interactive, byId, specs, stackAt, pointOf, pathOf,
    elementFromPoint: (x, y) => stackAt(x, y)[0] ?? null
  };
}

function documentOf(state, built) {
  return fakeDocument({
    url: pageUrl(state),
    anchors: built.anchors,
    forms: built.forms,
    controls: built.controls,
    iframes: built.iframes,
    elements: built.others,
    interactive: built.interactive,
    elementFromPoint: built.elementFromPoint,
    elementsFromPoint: built.stackAt
  });
}

// The site's notification permission, as the browser reports it on a page
// that never asked (decision 0011 §5).
function FakeNotification() {}
FakeNotification.permission = "default";

// The facts as the fake elements hold them, in the facts' own shape, for the
// test to compare with the state's `facts`.
export function modelFacts(state) {
  const built = buildState(state);
  const actionGetter = Object.getOwnPropertyDescriptor(FakeHTMLFormElement.prototype, "action").get;
  const page = pageUrl(state);
  const asFact = (value) => (value === page ? THIS_PAGE : value);
  const result = {};

  if (state.facts.forms) {
    result.forms = state.facts.forms.map(({ id }) => {
      const form = built.byId.get(id);
      const fact = state.facts.forms.find((entry) => entry.id === id);
      const modelled = { id, action: asFact(actionGetter.call(form)), clobbered: form.action instanceof FakeElement };
      // Decision 0032: the form's target and rel, as form.target and
      // form.relList give them.
      if ("target" in fact) modelled.target = form.__attributes.get("target") ?? "";
      if ("rel" in fact) modelled.rel = (form.__attributes.get("rel") ?? "").split(/\s+/).filter(Boolean);
      return modelled;
    });
  }
  if (state.facts.controls) {
    result.controls = state.facts.controls.map((fact) => {
      const element = built.byId.get(fact.id);
      const modelled = { id: fact.id, type: element.type, form: element.form ? element.form.__id : null, listed: element.form ? element.form.__controls.includes(element) : false };
      if ("autocomplete" in fact) modelled.autocomplete = element.autocomplete;
      if ("formAction" in fact) modelled.formAction = asFact(element.formAction);
      if ("formTarget" in fact) modelled.formTarget = element.getAttribute("formtarget") ?? "";
      return { ...fact, ...modelled };
    });
  }
  if (state.facts.allow) {
    result.allow = state.facts.allow.map(({ id }) => {
      const element = built.byId.get(id);
      const walk = [];
      for (let node = element.__parent; node && walk.length < 3 && node.__tagName !== "BODY"; node = node.__parent) {
        walk.push(collapse(node.__innerText));
      }
      return { id, label: collapse(element.__innerText), walk };
    });
  }
  return result;
}

// The element a press at the aim reaches, by the model.
export function hitAt(state, aim) {
  const built = buildState(state);
  const { x, y } = built.pointOf(aim);
  return built.elementFromPoint(x, y)?.__id ?? null;
}

// The page scan: what the popup is given, with Inspect Mode off.
export function scanState(state) {
  const built = buildState(state);
  const sandbox = loadScannerScripts({
    location: new URL(pageUrl(state)),
    window: VIEWPORT,
    HTMLFormElement: FakeHTMLFormElement,
    Notification: FakeNotification,
    document: documentOf(state, built)
  });
  const scan = evaluate(sandbox, "scanPage()");
  const findings = collectFindings(scan);
  return { scan, findings, risk: calculateRisk(findings) };
}

// Inspect Mode, pressed at one aim: the real controller, observation,
// selection, worker-side rules (collectFindings, and the file kind the worker
// adds) and panel. The press, and the click that follows it, go to every
// listener in the order they registered, and stop where the press guard stops
// them, as in a browser.
export async function inspectState(state, aim) {
  const built = buildState(state);
  const listeners = [];
  const sent = [];
  const sandbox = loadScannerScripts({
    location: new URL(pageUrl(state)),
    prefixes: ["scanner/", "inspect/", "popup/"],
    console: { ...console, warn() {} },
    HTMLFormElement: FakeHTMLFormElement,
    Notification: FakeNotification,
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

  const { x, y } = built.pointOf(aim);
  const hit = built.elementFromPoint(x, y);
  const press = (type) =>
    Object.assign(new FakeEvent(), {
      type,
      isTrusted: true,
      button: 0,
      clientX: x,
      clientY: y,
      __path: built.pathOf(hit),
      preventDefault() {
        this.__prevented = true;
      },
      stopImmediatePropagation() {
        this.__stopped = true;
      }
    });
  const dispatch = (event) => {
    for (const { type, listener } of listeners) {
      if (event.__stopped) break;
      if (type === event.type) listener(event);
    }
    return event;
  };

  dispatch(press("pointerdown"));
  await new Promise((resolve) => setTimeout(resolve, 0));
  // The click that would submit a form, or follow a link.
  const click = dispatch(press("click"));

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
    clickCancelled: click.__prevented === true && click.__stopped === true,
    pressWasRecorded: evaluate(sandbox, "lastPressOnThisPage() !== null")
  };
}
