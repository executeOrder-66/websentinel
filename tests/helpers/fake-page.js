// Test helper: a minimal DOM for WebSentinel's own extension pages that load
// as ES modules (warning/, settings/, popup/blocked-sites-line.js). A page
// module is imported after installing these fakes as globals, with a
// distinct query string so each test gets a fresh copy of the page.
// It models only what those pages use. It isn't a browser: the Brave check
// is what tests the real pages.

export class FakeElement {
  constructor(tagName, page) {
    this.tagName = tagName.toUpperCase();
    this.page = page;
    this.children = [];
    this.textContent = "";
    this.hidden = false;
    this.disabled = false;
    this.checked = false;
    this.value = "";
    this.attributes = {};
    this.listeners = {};
    // Inline styles, which presentation.js's severity badge sets.
    this.style = { values: {}, setProperty: (name, value) => (this.style.values[name] = value) };
    // What the dashboard uses (decision 0013).
    this.dataset = {};
    this.classList = {
      add: (name) => {
        this.className = [this.className, name].filter(Boolean).join(" ");
      }
    };
  }

  appendChild(node) {
    this.append(node);
    return node;
  }

  removeAttribute(name) {
    delete this.attributes[name];
  }

  contains(node) {
    return node === this || this.descendants().includes(node);
  }

  append(...nodes) {
    for (const node of nodes) {
      this.children.push(typeof node === "string" ? Object.assign(new FakeElement("#text", this.page), { textContent: node }) : node);
    }
  }

  replaceChildren(...nodes) {
    this.children = [];
    this.append(...nodes);
  }

  setAttribute(name, value) {
    this.attributes[name] = String(value);
  }

  addEventListener(type, listener) {
    (this.listeners[type] ??= []).push(listener);
  }

  // Runs the listeners and waits for whatever they return.
  async dispatch(type, fields = {}) {
    const event = { type, isTrusted: true, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, ...fields };
    await Promise.all((this.listeners[type] ?? []).map((listener) => listener(event)));
    return event;
  }

  focus() {
    this.page.focused = this;
  }

  // What a link's click() would start, recorded on the page: the report
  // Save in the dashboard (decision 0014 §5).
  click() {
    (this.page.clicks ??= []).push({ tagName: this.tagName, href: this.href, download: this.download });
  }

  // Descendants, depth first.
  descendants() {
    return this.children.flatMap((child) => [child, ...child.descendants()]);
  }

  querySelectorAll(selector) {
    return this.descendants().filter((element) => matches(element, selector));
  }

  // What a person would read: own text, then the children's.
  get text() {
    return [this.textContent, ...this.children.map((child) => child.text)].filter(Boolean).join(" ");
  }
}

function matches(element, selector) {
  if (selector === "[data-focus-key]") return element.dataset?.focusKey !== undefined;
  const attribute = /^(\w+)\[(\w+)="([^"]*)"\]$/.exec(selector);
  if (attribute) {
    return element.tagName === attribute[1].toUpperCase() && element.attributes[attribute[2]] === attribute[3];
  }
  return element.tagName === selector.toUpperCase();
}

// ids: the elements the page's HTML has, by id. Each gets a tag name.
export function fakePage(ids) {
  const page = { focused: null };
  const root = new FakeElement("body", page);
  const byId = {};
  for (const [id, tagName] of Object.entries(ids)) {
    byId[id] = new FakeElement(tagName, page);
    byId[id].id = id;
    root.append(byId[id]);
  }
  page.root = root;
  page.byId = byId;
  page.document = {
    getElementById: (id) => byId[id] ?? root.descendants().find((element) => element.id === id) ?? null,
    createElement: (tagName) => new FakeElement(tagName, page),
    querySelectorAll: (selector) => root.querySelectorAll(selector),
    get activeElement() {
      return page.focused;
    }
  };
  return page;
}

// Installs `globals` (document, chrome, location, window...) and imports the
// page module fresh. Returns the module.
let imports = 0;
export async function loadPage(moduleUrl, globals) {
  for (const [name, value] of Object.entries(globals)) {
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  }
  imports += 1;
  return import(`${moduleUrl}?page=${imports}`);
}
