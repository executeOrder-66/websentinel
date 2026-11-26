// Test helper: runs the extension's scanner files the way the browser does,
// against a minimal fake DOM.
//
// The scanner files are classic scripts, not ES modules (docs/phases.md,
// "Post-Phase 7 fix"), so they can't be imported. The browser loads them in
// manifest.json's content_scripts order into one shared scope (the
// extension's isolated world, shared by every entry); this helper does the
// same with node:vm, reading that order from the manifest itself so the two
// can't disagree. The entries are loaded in manifest order, which puts the
// document_start one (new-tab-observer.js) first, as the browser runs it.
// content/content.js is skipped -- it only wires scanPage() to
// chrome.runtime messaging, which Node doesn't have.
//
// No new dependency: node:vm is built in. The fake DOM is deliberately
// minimal and is NOT an HTML parser -- see parseElements() for exactly what
// it handles. The browser smoke tests in docs/phases.md remain the check
// that the scanner works against a real DOM.

import { readFileSync } from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const EXTENSION_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../extension"
);

// A stand-in for the browser's Element, for overlay-scanner.js, which reads
// tagName and getBoundingClientRect() through Element.prototype so a form's
// named controls can't shadow them. A fake element describes itself with
// __tagName, __rect and __style; one without __rect has a zero-size box and
// is skipped, which is what every link/form/iframe fake needs.
export class FakeElement {}

Object.defineProperty(FakeElement.prototype, "tagName", {
  get() {
    return this.__tagName ?? "DIV";
  }
});

// What new-tab-observer.js reads from a pressed element's path:
// getAttribute() from __attributes, and matches() for exactly its two
// selectors. Any other selector throws, so an observer change that asks
// something new fails here instead of silently matching nothing.
// (FakeHTMLFormElement keeps its attributes in a Map; other fakes in an object.)
FakeElement.prototype.getAttribute = function (name) {
  const attributes = this.__attributes;

  if (attributes instanceof Map) {
    return attributes.has(name) ? attributes.get(name) : null;
  }
  return attributes && Object.hasOwn(attributes, name) ? attributes[name] : null;
};

const LINK_TAGS = ["A", "AREA"];
const CONTROL_TAGS = ["BUTTON", "INPUT", "SELECT", "TEXTAREA", "LABEL", "SUMMARY", "OPTION"];
const readFakeTag = (element) => Object.getOwnPropertyDescriptor(FakeElement.prototype, "tagName").get.call(element);
const readFakeAttribute = (element, name) => FakeElement.prototype.getAttribute.call(element, name);
const FAKE_SELECTORS = {
  "a[href], area[href]": (element) =>
    LINK_TAGS.includes(readFakeTag(element)) && readFakeAttribute(element, "href") !== null,
  "button, input, select, textarea, label, summary, option": (element) =>
    CONTROL_TAGS.includes(readFakeTag(element)),
  "a[href]": (element) => readFakeTag(element) === "A" && readFakeAttribute(element, "href") !== null,
  // The notification request observer's pressed control.
  "button, a": (element) => ["BUTTON", "A"].includes(readFakeTag(element)),
  // Inspect Mode's panel finds its buttons by data-action.
  "[data-action]": (element) => element.dataset?.action !== undefined,
  // Inspect Mode's hidden-text walk leaves code and fields out (decision 0022).
  "script, style, noscript, template, textarea, select": (element) =>
    ["SCRIPT", "STYLE", "NOSCRIPT", "TEMPLATE", "TEXTAREA", "SELECT"].includes(readFakeTag(element)),
  // The overlay scanner's INTERACTIVE_SELECTOR, which Inspect Mode's
  // selection reuses.
  'a[href], button, input:not([type="hidden" i]), select, textarea': (element) => {
    const tag = readFakeTag(element);
    if (tag === "A") return readFakeAttribute(element, "href") !== null;
    if (tag === "INPUT") return (readFakeAttribute(element, "type") ?? "").toLowerCase() !== "hidden";
    return ["BUTTON", "SELECT", "TEXTAREA"].includes(tag);
  }
};

FakeElement.prototype.matches = function (selector) {
  if (!(selector in FAKE_SELECTORS)) {
    throw new Error(`fake element doesn't support selector ${JSON.stringify(selector)}`);
  }
  return FAKE_SELECTORS[selector](this);
};

// childElementCount, from __children.
Object.defineProperty(FakeElement.prototype, "childElementCount", {
  get() {
    return (this.__children ?? []).filter((child) => child instanceof FakeElement).length;
  }
});

FakeElement.prototype.hasAttribute = function (name) {
  return FakeElement.prototype.getAttribute.call(this, name) !== null;
};

// querySelector(): the first descendant (by __children) that matches.
FakeElement.prototype.querySelector = function (selector) {
  for (const child of this.__children ?? []) {
    if (child instanceof FakeElement && FakeElement.prototype.matches.call(child, selector)) return child;
    const inner = child instanceof FakeElement ? FakeElement.prototype.querySelector.call(child, selector) : null;
    if (inner) return inner;
  }
  return null;
};

// closest(): this element or the nearest ancestor (by __parent) that
// matches, using the prototype's own matches().
FakeElement.prototype.closest = function (selector) {
  for (let node = this; node; node = node.__parent ?? null) {
    if (node instanceof FakeElement && FakeElement.prototype.matches.call(node, selector)) {
      return node;
    }
  }
  return null;
};

// An element the extension creates (document.createElement): a style
// object that records setProperty() calls with their priority,
// appendChild/append/replaceChildren/remove that track isConnected, a
// dataset, and attachShadow(), whose root is kept on __shadow so tests can
// read a closed root's content (the page couldn't).
export function createdElement(tagName) {
  const declarations = {};
  const element = Object.assign(new FakeElement(), {
    __tagName: tagName.toUpperCase(),
    __children: [],
    className: "",
    textContent: "",
    dataset: {},
    isConnected: false,
    style: {
      declarations,
      setProperty(name, value, priority) {
        declarations[name] = { value, priority };
      }
    },
    appendChild(child) {
      child.__parent = element;
      child.isConnected = element.isConnected;
      element.__children.push(child);
      return child;
    },
    append(...children) {
      children.forEach((child) => element.appendChild(child));
    },
    replaceChildren(...children) {
      element.__children = [];
      children.forEach((child) => element.appendChild(child));
    },
    attachShadow({ mode }) {
      if (element.__shadow) throw new Error("Shadow root cannot be created on a host which already hosts a shadow tree");
      const root = createdElement("#shadow-root");
      root.mode = mode;
      root.activeElement = null;
      root.elementFromPoint = () => null;
      element.__shadow = root;
      return root;
    },
    remove() {
      element.isConnected = false;
      const siblings = element.__parent?.__children;
      if (siblings) siblings.splice(siblings.indexOf(element), 1);
    }
  });
  // Where the browser would draw it: its declared left/top, in viewport
  // coordinates, so an absolute box is offset by the page's scroll. A real
  // getter (Object.assign would copy only its value).
  Object.defineProperty(element, "__rect", {
    configurable: true,
    get() {
      const px = (name) => Number.parseFloat(declarations[name]?.value ?? "0");
      const absolute = declarations.position?.value === "absolute";
      return {
        left: px("left") - (absolute ? FAKE_SCROLL.x : 0),
        top: px("top") - (absolute ? FAKE_SCROLL.y : 0),
        width: px("width"),
        height: px("height")
      };
    }
  });
  return element;
}


// A stand-in for the browser's Event, for composedPath(), which the
// observer calls through Event.prototype. A fake event lists its path in
// __path, innermost first.
export class FakeEvent {}

FakeEvent.prototype.composedPath = function () {
  return this.__path ?? [];
};

FakeElement.prototype.getBoundingClientRect = function () {
  return this.__rect ?? { left: 0, top: 0, width: 0, height: 0 };
};

// A stand-in for the browser's Node, for the hit-test walk in
// overlay-scanner.js, which reads contains() and parentElement through
// Node.prototype. A fake element's parent is its __parent.
export class FakeNode {}

FakeNode.prototype.contains = function (other) {
  for (let node = other; node; node = node.__parent ?? null) {
    if (node === this) {
      return true;
    }
  }
  return false;
};

Object.defineProperty(FakeNode.prototype, "parentElement", {
  get() {
    return this.__parent ?? null;
  }
});

// childNodes, which the overlay scanner's paint facts read through
// Node.prototype: a fake's __childNodes, or its __ownText as one text node
// followed by its __children. TEXT_NODE is the browser's constant.
FakeNode.TEXT_NODE = 3;
Object.defineProperty(FakeNode.prototype, "childNodes", {
  get() {
    if (this.__childNodes) return this.__childNodes;
    const text = this.__ownText ? [{ nodeType: 3, nodeValue: this.__ownText }] : [];
    return [...text, ...(this.__children ?? [])];
  }
});

// nodeType, which the Allow-button check reads through Node.prototype: a
// fake's __nodeType, else an element's 1.
Object.defineProperty(FakeNode.prototype, "nodeType", {
  get() {
    return this.__nodeType ?? 1;
  }
});

// A text node, for the Allow-button check's read budget, which counts
// Text nodes' data through CharacterData.prototype (decision 0011 §6).
export class FakeCharacterData {}

Object.defineProperty(FakeCharacterData.prototype, "data", {
  get() {
    return this.__data;
  }
});

export class FakeText extends FakeCharacterData {
  constructor(data) {
    super();
    this.__nodeType = FakeNode.TEXT_NODE;
    this.__data = data;
  }
}

// What the fake browser draws, from the few CSS facts a fake declares
// (decision 0022 §2 measured each in Brave):
//   __hidden                       display: none, or the hidden attribute:
//                                  no box, for it and everything inside; so
//                                  too <script>, <style>, <noscript> and
//                                  <template>, which the browser's own
//                                  stylesheet sets to display: none
//   __style.display "contents"     no box of its own; its text is drawn
//   __style.visibility             inherited; "hidden" or "collapse" isn't drawn
//   __style.contentVisibility      "hidden": what's inside isn't drawn
//   a <details> without "open"     what's inside, apart from its <summary>,
//                                  isn't drawn
// The real rendering rules are the Brave check's.
const parentOf = (node) => node?.__parent ?? null;
const ancestorsAndSelf = (node) => {
  const list = [];
  for (let at = node; at; at = parentOf(at)) list.push(at);
  return list;
};
const readFakeAttr = (element, name) => (element instanceof FakeElement ? FakeElement.prototype.getAttribute.call(element, name) : null);
export const fakeRendering = {
  hasNoBox: (element) =>
    ancestorsAndSelf(element).some((node) => node.__hidden === true || ["SCRIPT", "STYLE", "NOSCRIPT", "TEMPLATE"].includes(node.__tagName)),
  isSkipped(element) {
    return ancestorsAndSelf(element).some((node, index) => {
      if (index > 0 && node.__style?.contentVisibility === "hidden") return true;
      if (index > 0 && node.__tagName === "DETAILS" && readFakeAttr(node, "open") === null) {
        const child = ancestorsAndSelf(element)[index - 1];
        return child.__tagName !== "SUMMARY";
      }
      return false;
    });
  },
  isInvisible(element) {
    const set = ancestorsAndSelf(element).find((node) => node.__style?.visibility !== undefined);
    return set !== undefined && set.__style.visibility !== "visible";
  }
};

// Text that innerText leaves out however it's styled (measured in Brave,
// decision 0022 §2).
const NO_RENDERED_TEXT = ["SCRIPT", "STYLE", "NOSCRIPT", "TEMPLATE", "TEXTAREA", "SELECT"];

function fakeRenderedText(element) {
  if (fakeRendering.hasNoBox(element) || fakeRendering.isSkipped(element) || NO_RENDERED_TEXT.includes(element.__tagName)) return "";
  if (element.__innerText !== undefined) return element.__innerText;
  const own = fakeRendering.isInvisible(element) ? "" : element.__ownText ?? "";
  const parts = [own, ...(element.__children ?? []).map((child) => (child instanceof FakeElement ? fakeRenderedText(child) : ""))];
  return parts.filter(Boolean).join(" ");
}

// innerText, which the Allow-button check and Inspect Mode read through
// HTMLElement.prototype (the sandbox's HTMLElement is FakeElement): a
// fake's __innerText if set, else its __ownText and its children's
// rendered text joined by spaces, leaving out what the model above says
// isn't drawn. A fake with __hidden (display:none) has none.
Object.defineProperty(FakeElement.prototype, "innerText", {
  get() {
    if (this.__hidden) return "";
    // A <textarea>'s own innerText is "", untouched or after a new value:
    // measured in Brave 1.98.62 (Chromium 156), 2026-11-26, decision 0029's
    // build notes. Its textContent stays its default text.
    if (this.__tagName === "TEXTAREA") return "";
    if (this.__innerText !== undefined) return this.__innerText;
    const own = fakeRendering.isInvisible(this) ? "" : this.__ownText ?? "";
    const parts = [own, ...(this.__children ?? []).map((child) => (child instanceof FakeElement ? fakeRenderedText(child) : ""))];
    return parts.filter(Boolean).join(" ");
  }
});

// checkVisibility(), as MDN describes it: false with no box (display: none
// or contents), when what it's in isn't drawn, and, with
// visibilityProperty, when its visibility isn't visible.
FakeElement.prototype.checkVisibility = function (options = {}) {
  if (fakeRendering.hasNoBox(this) || this.__style?.display === "contents" || fakeRendering.isSkipped(this)) return false;
  if (this.__style?.contentVisibility === "hidden") return false;
  if ((options.visibilityProperty || options.checkVisibilityCSS) && fakeRendering.isInvisible(this)) return false;
  return true;
};

// A Range, for the hidden-text walk: a text node's client rects, one box
// unless the text sits in something with no box, or in a field.
export class FakeRange {}

FakeRange.prototype.selectNodeContents = function (node) {
  this.__node = node;
};

FakeRange.prototype.getClientRects = function () {
  const parent = parentOf(this.__node);
  if (!parent || fakeRendering.hasNoBox(parent) || ["TEXTAREA", "SELECT"].includes(parent.__tagName)) return [];
  return [{ left: 0, top: 0, width: 10, height: 10 }];
};

// NodeFilter's two constants the read budget uses.
export const FakeNodeFilter = { SHOW_ELEMENT: 0x1, SHOW_TEXT: 0x4 };

// textContent and isConnected, which Inspect Mode reads through
// Node.prototype: a fake's __text (default "") and __connected (default
// true).
Object.defineProperty(FakeNode.prototype, "textContent", {
  get() {
    return this.__text ?? "";
  }
});

Object.defineProperty(FakeNode.prototype, "isConnected", {
  get() {
    return this.__connected ?? true;
  }
});

// document.baseURI, which scanner/document-reads.js reads through
// Node.prototype: the fake document's __baseURI.
Object.defineProperty(FakeNode.prototype, "baseURI", {
  get() {
    return this.__baseURI;
  }
});

// A stand-in for the browser's Document. The scanners read document only
// through Document.prototype and Node.prototype (scanner/document-reads.js,
// and new-tab-observer.js for <base target>), as the browser's named
// properties can shadow anything on the document itself. So the fake keeps
// its answers in __ fields and answers from its prototype: a scanner that
// calls document.querySelectorAll() directly finds no such method and fails.
export class FakeDocument extends FakeNode {}

// A TreeWalker over a fake subtree, below `root`, in document order: each
// element's own text (__ownText) as one FakeText, then its children.
// Counts what the Allow-button check's read budget counts.
FakeDocument.prototype.createTreeWalker = function (root, whatToShow) {
  const nodes = [];
  const visit = (element) => {
    if (element.__ownText && whatToShow & FakeNodeFilter.SHOW_TEXT) nodes.push(Object.assign(new FakeText(element.__ownText), { __parent: element }));
    for (const child of element.__children ?? []) {
      if (child instanceof FakeElement) {
        if (whatToShow & FakeNodeFilter.SHOW_ELEMENT) nodes.push(child);
        visit(child);
      }
    }
  };
  visit(root);
  let index = -1;
  return {
    get currentNode() {
      return index < 0 ? root : nodes[index];
    },
    nextNode() {
      index += 1;
      return index < nodes.length ? nodes[index] : null;
    }
  };
};

FakeDocument.prototype.querySelectorAll = function (selector) {
  return this.__querySelectorAll(selector);
};

// Document.prototype.getElementsByTagName, as Inspect Mode's layers over
// frames read it (decision 0025): the fake's __byTag[tag], or for "iframe"
// the document's iframes (fakeDocument's `iframes`); otherwise none.
FakeDocument.prototype.getElementsByTagName = function (tag) {
  return this.__byTag?.[tag] ?? (tag === "iframe" ? this.__iframes : undefined) ?? [];
};

FakeDocument.prototype.querySelector = function (selector) {
  return this.__querySelector ? this.__querySelector(selector) : null;
};

FakeDocument.prototype.elementFromPoint = function (x, y) {
  return this.__elementFromPoint ? this.__elementFromPoint(x, y) : null;
};

// The stack under a point, top first: the fake's __elementsFromPoint, or
// the element elementFromPoint gives and its ancestors.
FakeDocument.prototype.elementsFromPoint = function (x, y) {
  if (this.__elementsFromPoint) return this.__elementsFromPoint(x, y);
  const stack = [];
  for (let node = FakeDocument.prototype.elementFromPoint.call(this, x, y); node; node = node.__parent ?? null) stack.push(node);
  return stack;
};

FakeDocument.prototype.createRange = function () {
  return new FakeRange();
};

FakeDocument.prototype.createElement = function (tagName) {
  return createdElement(tagName);
};

// The document element WebSentinel's on-page UI is appended to.
Object.defineProperty(FakeDocument.prototype, "documentElement", {
  get() {
    if (!this.__root) {
      this.__root = Object.assign(createdElement("html"), { isConnected: true });
    }
    return this.__root;
  }
});

// What inspect/press-guard.js reads when the window loses focus (decision
// 0023), through Document.prototype: whether the tab has focus (__hasFocus)
// and what holds it (__activeElement). Both default to the browser's answer
// for a page nobody has touched: no focus, nothing focused.
FakeDocument.prototype.hasFocus = function () {
  return this.__hasFocus === true;
};

Object.defineProperty(FakeDocument.prototype, "activeElement", {
  get() {
    return this.__activeElement ?? null;
  }
});

// HTMLElement.prototype.blur (the sandbox's HTMLElement is FakeElement):
// counts its calls in __blurCalls.
FakeElement.prototype.blur = function () {
  this.__blurCalls = (this.__blurCalls ?? 0) + 1;
};

// Tests may describe a document as a plain object ({ baseURI,
// querySelectorAll, ... }); this turns one into a FakeDocument with the same
// answers, and leaves no methods on the document itself.
export function asFakeDocument(document) {
  if (document === undefined || document instanceof FakeDocument) {
    return document;
  }

  return Object.assign(Object.create(FakeDocument.prototype), {
    URL: document.URL,
    __baseURI: document.baseURI,
    __querySelectorAll: document.querySelectorAll?.bind(document),
    __querySelector: document.__querySelector ?? document.querySelector?.bind(document),
    __elementFromPoint: document.elementFromPoint?.bind(document),
    __elementsFromPoint: document.elementsFromPoint?.bind(document),
    __iframes: document.__iframes
  });
}

// Computed style, as far as overlay-scanner.js reads it. Defaults are the
// browser's initial values: opacity 1, pointer-events auto, visibility
// visible.
// The paint properties default to drawing nothing: a transparent
// background and no image, border, outline, shadow or backdrop filter. A
// pseudo-element's content is the fake's __pseudo[which], or "none".
export function fakeGetComputedStyle(element, pseudo) {
  if (pseudo) {
    return { content: element.__pseudo?.[pseudo] ?? "none" };
  }
  const style = element.__style ?? {};
  const border = {};
  for (const side of ["Top", "Right", "Bottom", "Left"]) {
    border[`border${side}Style`] = style.borderStyle ?? "none";
    border[`border${side}Width`] = style.borderWidth ?? "0px";
  }
  return {
    opacity: style.opacity ?? "1",
    display: style.display ?? "block",
    pointerEvents: style.pointerEvents ?? "auto",
    visibility: style.visibility ?? "visible",
    position: style.position ?? "static",
    backgroundColor: style.backgroundColor ?? "rgba(0, 0, 0, 0)",
    backgroundImage: style.backgroundImage ?? "none",
    outlineStyle: style.outlineStyle ?? "none",
    outlineWidth: style.outlineWidth ?? "0px",
    boxShadow: style.boxShadow ?? "none",
    backdropFilter: style.backdropFilter ?? "none",
    ...border
  };
}

export const FAKE_VIEWPORT = { innerWidth: 1280, innerHeight: 720 };

// The fake page's scroll position (window.scrollX/scrollY). Tests that
// scroll set it and put it back.
export const FAKE_SCROLL = { x: 0, y: 0 };

// What new-tab-observer.js needs to load: a chrome.runtime to register its
// message listener with, and a window to register its press listeners on.
// Tests that drive the observer pass their own chrome and window; the
// window's viewport size is kept unless a test passes its own.
export const FAKE_EXTENSION_ID = "abcdefghijklmnopabcdefghijklmnop";

function inertChrome() {
  return { runtime: { id: FAKE_EXTENSION_ID, onMessage: { addListener() {} } } };
}

// `prefixes` chooses which of the manifest's content-script files load:
// the scanners by default, and Inspect Mode's files when a test asks.
export function loadScannerScripts({ window: windowGlobals, prefixes = ["scanner/"], ...globals } = {}) {
  // Inspect Mode's panel connects from the browser's side panel (decision
  // 0026): the content script's onConnect listeners are kept here for
  // connectPanel(), and getURL gives the extension's own addresses.
  const panelConnects = [];
  const chrome = globals.chrome ?? inertChrome();
  chrome.runtime ??= {};
  chrome.runtime.onConnect ??= { addListener: (listener) => panelConnects.push(listener) };
  chrome.runtime.getURL ??= (file) => `chrome-extension://${FAKE_EXTENSION_ID}/${file}`;
  const context = vm.createContext({
    console,
    URL,
    performance,
    Element: FakeElement,
    HTMLElement: FakeElement,
    Node: FakeNode,
    Document: FakeDocument,
    CharacterData: FakeCharacterData,
    Range: FakeRange,
    NodeFilter: FakeNodeFilter,
    Event: FakeEvent,
    getComputedStyle: fakeGetComputedStyle,
    chrome: inertChrome(),
    // The browser's own, so a timer the scripts set runs as it would (the
    // press guard's checks, decision 0023). A test can pass its own.
    setTimeout,
    ...globals,
    chrome,
    __panelConnects: panelConnects,
    document: asFakeDocument(globals.document),
    window: {
      ...FAKE_VIEWPORT,
      get scrollX() {
        return FAKE_SCROLL.x;
      },
      get scrollY() {
        return FAKE_SCROLL.y;
      },
      addEventListener() {},
      ...windowGlobals
    }
  });
  const manifest = JSON.parse(
    readFileSync(path.join(EXTENSION_ROOT, "manifest.json"), "utf8")
  );

  // The page-world entry (decision 0011 §3) runs in the page's own world in
  // the browser, not in this one; tests/notification-request-hook.test.js
  // loads it on its own.
  const isolated = manifest.content_scripts.filter((entry) => entry.world !== "MAIN");

  for (const file of isolated.flatMap((entry) => entry.js)) {
    if (!prefixes.some((prefix) => file.startsWith(prefix))) {
      continue;
    }

    vm.runInContext(readFileSync(path.join(EXTENSION_ROOT, file), "utf8"), context, {
      filename: file
    });
  }

  return context;
}

// Evaluates `expression` in the sandbox and returns the result as plain
// data from this realm. Objects created inside a vm context have that
// context's Object.prototype, which assert.deepStrictEqual treats as a
// mismatch; a JSON round trip removes that. It is also a fair model of the
// real path: scan results reach the service worker and popup through
// extension messaging, which only carries serializable data.
export function evaluate(context, expression) {
  return JSON.parse(JSON.stringify(vm.runInContext(expression, context)));
}

const ENTITIES = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"' };

function decodeEntities(text) {
  return text.replace(/&(amp|lt|gt|quot);/g, (entity) => ENTITIES[entity]);
}

// Fake elements for every <tagName>...</tagName> in `html`, exposing only
// what the scanners read: getAttribute, hasAttribute, textContent.
//
// Handles: double-quoted or valueless attributes, attribute names in any
// case, text content with nested inline tags stripped, and the four
// entities above. Does NOT handle: single-quoted or unquoted attribute
// values, nested elements of the same tag, or comments. Fixture HTML that
// needs those is a sign the fixture has outgrown this helper, not that the
// helper should grow into a parser.
export function parseElements(html, tagName) {
  const pattern = new RegExp(`<${tagName}\\b([^>]*)>([\\s\\S]*?)</${tagName}>`, "gi");

  return [...html.matchAll(pattern)].map(([, rawAttributes, inner]) => {
    const attributes = new Map();

    for (const [, name, value] of rawAttributes.matchAll(/([\w-]+)(?:="([^"]*)")?/g)) {
      attributes.set(name.toLowerCase(), decodeEntities(value ?? ""));
    }

    return {
      getAttribute: (name) => (attributes.has(name) ? attributes.get(name) : null),
      hasAttribute: (name) => attributes.has(name),
      textContent: decodeEntities(inner.replace(/<[^>]*>/g, ""))
    };
  });
}

// A stand-in for the browser's HTMLFormElement, passed into the sandbox as
// the `HTMLFormElement` global so form-scanner.js's prototype-getter reads
// hit these getters. They model the behaviour form-scanner.js depends on;
// they are an assumption about the browser, which is why the smoke test
// exercises the same cases in Brave:
//
//   action   -- the attribute resolved against the base URL, or the
//               document URL when missing or empty
//   method   -- lowercased; anything but get/post/dialog becomes "get"
//               (MDN <form>: those are the only allowed values, get default)
//   target   -- the raw attribute, "" when missing
//   elements -- the form's controls
//
// It extends FakeElement because a real form is an Element: the new-tab
// observer walks a press's path and must meet the form there, clobbered
// members and all.
export class FakeHTMLFormElement extends FakeElement {}

Object.defineProperties(FakeHTMLFormElement.prototype, {
  action: {
    get() {
      const action = this.__attributes.get("action");
      return action ? new URL(action, this.__baseURI).href : this.__documentURL;
    }
  },
  method: {
    get() {
      const method = (this.__attributes.get("method") ?? "").toLowerCase();
      return ["get", "post", "dialog"].includes(method) ? method : "get";
    }
  },
  target: {
    get() {
      return this.__attributes.get("target") ?? "";
    }
  },
  elements: {
    get() {
      return this.__controls;
    }
  }
});

function parseAttributes(raw) {
  const attributes = new Map();

  for (const [, name, value] of raw.matchAll(/([\w-]+)(?:="([^"]*)")?/g)) {
    attributes.set(name.toLowerCase(), decodeEntities(value ?? ""));
  }

  return attributes;
}

// The browser's normalised `type` for each control tag. For <button>, MDN:
// submit "is the default ... if the attribute is an empty or invalid value".
function controlType(tag, rawType) {
  const type = (rawType ?? "").toLowerCase();

  switch (tag) {
    case "button":
      return ["submit", "reset", "button"].includes(type) ? type : "submit";
    case "input":
      return type || "text";
    case "select":
      return "select-one";
    default:
      return "textarea";
  }
}

// Fake <form> elements and their controls from `html`.
//
// Forms: named controls are set as own properties on their form,
// reproducing the shadowing MDN describes (form.action returning an
// <input name="action">). `elements` omits <input type="image">, as MDN
// says the real collection does.
//
// Controls: every <input>/<button>/<select>/<textarea> in the document,
// each with its `form` owner -- the form named by its form="..." attribute
// if it has one, otherwise the form it sits inside. formAction/formMethod
// model the reflected attributes (formAction resolves against the base URL,
// falling back to the document URL when empty). Every control's `value`
// throws: nothing in the scanner may read what a user typed (CLAUDE.md
// hard boundary #1), and a test that trips this fails loudly.
//
// These getters are assumptions about the browser. The browser smoke tests
// are what check them.
export function parseForms(html, { baseURI, documentURL }) {
  const forms = [];
  const spans = [];

  for (const match of html.matchAll(/<form\b([^>]*)>[\s\S]*?<\/form>/gi)) {
    const form = Object.create(FakeHTMLFormElement.prototype);

    Object.assign(form, {
      __attributes: parseAttributes(match[1]),
      __controls: [],
      __baseURI: baseURI,
      __documentURL: documentURL
    });

    const attributes = form.__attributes;
    form.hasAttribute = (name) => attributes.has(name);

    forms.push(form);
    spans.push([match.index, match.index + match[0].length]);
  }

  const controls = [...html.matchAll(/<(input|button|select|textarea)\b([^>]*)>/gi)].map((match) => {
    const tag = match[1].toLowerCase();
    const attributes = parseAttributes(match[2]);
    const ownerIndex = spans.findIndex(([start, end]) => match.index > start && match.index < end);
    const owner = attributes.has("form")
      ? forms.find((form) => form.__attributes.get("id") === attributes.get("form")) ?? null
      : forms[ownerIndex] ?? null;

    return {
      tag,
      name: attributes.get("name") ?? "",
      type: controlType(tag, attributes.get("type")),
      form: owner,
      // What button-scanner.js reads. Button labels aren't modelled; the
      // control regex only sees the opening tag.
      textContent: "",
      disabled: attributes.has("disabled"),
      // The autocomplete property: lowercased with whitespace collapsed, as
      // Lesson 10.11.2 §2 measured in Chromium. The browser also returns ""
      // for a value that breaks the grammar ("home cc-number"); that part
      // isn't modelled.
      autocomplete: (attributes.get("autocomplete") ?? "").trim().toLowerCase().split(/\s+/).join(" "),
      hasAttribute: (name) => attributes.has(name),
      getAttribute: (name) => (attributes.has(name) ? attributes.get(name) : null),
      get formAction() {
        const value = attributes.get("formaction");
        return value ? new URL(value, baseURI).href : documentURL;
      },
      get formMethod() {
        const value = (attributes.get("formmethod") ?? "").toLowerCase();
        return ["get", "post", "dialog"].includes(value) ? value : "get";
      },
      get value() {
        throw new Error("form-scanner read a form control's value");
      }
    };
  });

  for (const form of forms) {
    form.__controls = controls.filter(
      (control) => control.form === form && !(control.tag === "input" && control.type === "image")
    );

    for (const control of form.__controls) {
      if (control.name) {
        Object.defineProperty(form, control.name, { value: control, configurable: true });
      }
    }
  }

  return { forms, controls };
}

// Fake <iframe> elements: `src` is the attribute resolved against the base
// URL, or "" when absent (what the browser's src property returns); `sandbox`
// is the token list as an array.
export function parseIframes(html, { baseURI }) {
  return [...html.matchAll(/<iframe\b([^>]*)>/gi)].map(([, raw]) => {
    const attributes = parseAttributes(raw);
    const src = attributes.get("src");

    return {
      src: src ? new URL(src, baseURI).href : "",
      title: attributes.get("title") ?? "",
      sandbox: (attributes.get("sandbox") ?? "").split(/\s+/).filter(Boolean),
      // Read through Element.prototype by the scanners' frame names.
      __attributes: attributes,
      hasAttribute: (name) => attributes.has(name)
    };
  });
}

// A fake `document` answering exactly the selectors the scanners use. An
// unknown selector throws instead of returning [], so a scanner change that
// queries something new fails here rather than silently seeing nothing.
//
// `baseURI` defaults to the page URL. Pass a different one to model a page
// with a <base href> element; parseForms() and parseIframes() must be given
// the same base so the fake elements resolve against it too.
// `elements` adds other elements to the page, seen only by the "*" query
// (scanPage()'s element count and the overlay scanner). `interactive` is
// what the overlay scanner's hit-test query returns, and `elementFromPoint`
// stands in for the browser's hit test; by default nothing is hit-tested.
// `elementsFromPoint` stands in for the whole stack under a point, top
// first; without it the stack is the hit element and its ancestors.
export function fakeDocument({
  url,
  baseURI = url,
  // <base> elements with a target attribute, for the link scanner's
  // effective target (decision 0028).
  bases = [],
  anchors = [],
  forms = [],
  controls = [],
  iframes = [],
  elements = [],
  interactive = [],
  elementFromPoint = () => null,
  elementsFromPoint
}) {
  const submitControls = controls.filter(
    (control) =>
      control.tag === "button" ||
      (control.tag === "input" && (control.type === "submit" || control.type === "image"))
  );

  const bySelector = {
    // scanPage() only takes the length, for its element count.
    "*": [...anchors, ...forms, ...controls, ...iframes, ...elements],
    a: anchors,
    "base[target]": bases,
    form: forms,
    iframe: iframes,
    // The frames a link's or form's target can name (decision 0032).
    "iframe[name], frame[name]": iframes.filter((frame) => FakeElement.prototype.getAttribute.call(frame, "name") !== null),
    button: controls.filter((control) => control.tag === "button"),
    'button, input[type="submit" i], input[type="image" i]': submitControls,
    'a[href], button, input:not([type="hidden" i]), select, textarea': interactive
  };

  return asFakeDocument({
    baseURI,
    URL: url,
    elementFromPoint,
    elementsFromPoint,
    __iframes: iframes,
    querySelectorAll(selector) {
      if (!(selector in bySelector)) {
        throw new Error(`fake document doesn't support selector ${JSON.stringify(selector)}`);
      }
      return bySelector[selector];
    }
  });
}

// Inspect Mode's panel page connecting to the page (decision 0026): a fake
// port, given to the content script's onConnect listeners as the browser
// would. What the page posts is kept, as plain data, in `posted`; `send()`
// delivers a message from the panel, and `close()` closes the port from
// the panel's side. A sender other than the panel page can be passed.
export const PANEL_PORT_NAME = "websentinel-inspect-panel";
export const PANEL_PAGE_URL = `chrome-extension://${FAKE_EXTENSION_ID}/inspect/side-panel.html?tab=1`;

export function connectPanel(context, { name = PANEL_PORT_NAME, sender = { id: FAKE_EXTENSION_ID, url: PANEL_PAGE_URL } } = {}) {
  const messageListeners = [];
  const disconnectListeners = [];
  const port = {
    name,
    sender,
    posted: [],
    disconnected: false,
    postMessage(message) {
      port.posted.push(JSON.parse(JSON.stringify(message)));
    },
    onMessage: { addListener: (listener) => messageListeners.push(listener) },
    onDisconnect: { addListener: (listener) => disconnectListeners.push(listener) },
    disconnect() {
      port.disconnected = true;
    },
    send(message) {
      for (const listener of messageListeners) listener(message);
    },
    close() {
      for (const listener of disconnectListeners) listener();
    },
    get lastView() {
      return port.posted.at(-1)?.view;
    }
  };
  for (const listener of context.__panelConnects ?? []) listener(port);
  return port;
}

// The panel page's renderer (inspect/side-panel-view.js, with
// popup/presentation.js) drawing a view into a created <main>, as
// side-panel.html does.
export function renderPanelView(view) {
  const context = vm.createContext({ console, document: { createElement: (tag) => createdElement(tag) } });
  for (const file of ["popup/presentation.js", "inspect/side-panel-view.js"]) {
    vm.runInContext(readFileSync(path.join(EXTENSION_ROOT, file), "utf8"), context, { filename: file });
  }
  const body = createdElement("main");
  context.__body = body;
  context.__view = view === undefined ? null : JSON.parse(JSON.stringify(view));
  vm.runInContext("inspectView.render(__body, __view)", context);
  return body;
}

// What the panel shows now: a panel connects, and the page's first answer
// is drawn. Empty when the page sent nothing.
export function panelText(context) {
  const port = connectPanel(context);
  return port.posted.length === 0 ? "" : renderedText(renderPanelView(port.lastView));
}

// All the text inside a created element, its shadow root included, as the
// person would read it: each node's textContent in order.
export function renderedText(element) {
  const parts = [];
  const walk = (node) => {
    if (node.textContent) parts.push(node.textContent);
    if (node.__shadow) walk(node.__shadow);
    for (const child of node.__children ?? []) walk(child);
  };
  walk(element);
  return parts.join("\n");
}
