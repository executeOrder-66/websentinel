// Tests for Inspect Mode's panel page in the browser's side panel (decision
// 0026): inspect/side-panel.html and its scripts, in the order the page
// loads them, against a fake page and a fake chrome. What the panel draws
// from a view is tested in tests/inspect-panel.test.js, with the content
// script that sends it. What Brave does with the side panel is the Brave
// check's (decision 0026 §7).
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { EXTENSION_ROOT, createdElement, renderedText, FAKE_EXTENSION_ID } from "./helpers/content-script-sandbox.js";

const HTML = readFileSync(path.join(EXTENSION_ROOT, "inspect/side-panel.html"), "utf8");
const MANIFEST = JSON.parse(readFileSync(path.join(EXTENSION_ROOT, "manifest.json"), "utf8"));
const ARCHITECTURE = readFileSync(path.join(EXTENSION_ROOT, "../docs/architecture.md"), "utf8");
const SCRIPTS = [...HTML.matchAll(/<script src="([^"]+)"><\/script>/g)].map(([, src]) => path.join("inspect", src));

const STOPPED = "Inspect mode is off.";
const INSTRUCTIONS = /^Click an element to inspect it\. Press Esc to stop\./;

// An element of the page's own markup, with listeners a test can call.
function markupElement(tagName) {
  const element = createdElement(tagName);
  element.listeners = {};
  element.addEventListener = (type, listener) => {
    element.listeners[type] = listener;
  };
  return element;
}

function openPanel(search = "?tab=42") {
  const body = markupElement("main");
  const stop = markupElement("button");
  const windowListeners = {};
  const connections = [];
  const toWorker = [];
  // As in Chromium (decision 0052 §2.1): a port's close can carry an error,
  // which chrome.runtime.lastError gives only while the close listeners run,
  // and which is reported afterwards unless one of them read it.
  let lastError = null;
  const unread = [];
  const context = vm.createContext({
    console,
    URLSearchParams,
    Promise,
    location: { search },
    document: {
      createElement: (tag) => createdElement(tag),
      getElementById: (id) => ({ body, stop })[id] ?? null
    },
    addEventListener: (type, listener) => {
      windowListeners[type] = listener;
    },
    chrome: {
      runtime: {
        id: FAKE_EXTENSION_ID,
        get lastError() {
          if (lastError === null) {
            return undefined;
          }
          lastError.read = true;
          return { message: lastError.message };
        },
        sendMessage: async (message) => {
          toWorker.push(JSON.parse(JSON.stringify(message)));
        }
      },
      tabs: {
        connect(tabId, options) {
          const port = {
            tabId,
            // Copied out of the page's realm, for deepStrictEqual.
            options: JSON.parse(JSON.stringify(options)),
            posted: [],
            messageListeners: [],
            disconnectListeners: [],
            postMessage(message) {
              port.posted.push(JSON.parse(JSON.stringify(message)));
            },
            onMessage: { addListener: (listener) => port.messageListeners.push(listener) },
            onDisconnect: { addListener: (listener) => port.disconnectListeners.push(listener) },
            // The page's side.
            deliver(message) {
              for (const listener of port.messageListeners) listener(JSON.parse(JSON.stringify(message)));
            },
            // The page's side or the browser's, with an error's message or none.
            drop(errorMessage) {
              lastError = errorMessage === undefined ? null : { message: errorMessage, read: false };
              for (const listener of port.disconnectListeners) listener();
              if (lastError !== null && !lastError.read) {
                unread.push(lastError.message);
              }
              lastError = null;
            }
          };
          connections.push(port);
          return port;
        }
      }
    }
  });
  for (const file of SCRIPTS) {
    vm.runInContext(readFileSync(path.join(EXTENSION_ROOT, file), "utf8"), context, { filename: file });
  }
  return {
    body,
    stop,
    connections,
    toWorker,
    unread,
    get port() {
      return connections[0];
    },
    text: () => renderedText(body),
    key: (key) => {
      const event = { key, prevented: false, preventDefault() { event.prevented = true; } };
      windowListeners.keydown(event);
      return event;
    }
  };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
const DONE = {
  status: "done",
  element: {
    tagName: "a", inputType: null, text: "Next", isTruncated: false, hiddenText: "", isHiddenTextTruncated: false,
    hiddenTextLimitReached: false, rect: { left: 1, top: 2, width: 30, height: 10 }, opacity: "1", visibility: "visible",
    position: "static", zIndex: "auto", pointerEvents: "auto"
  },
  layers: { items: [{ tagName: "div", text: "" }, { tagName: "a", text: "Next" }], index: 0 },
  findings: [],
  destination: null,
  fileKind: null
};

test("the page loads presentation.js, then the renderer, then its own script, and has its title and Stop button", () => {
  assert.deepEqual(SCRIPTS, ["popup/presentation.js", "inspect/side-panel-view.js", "inspect/side-panel.js"]);
  assert.match(HTML, /<title>WebSentinel Inspection<\/title>/);
  assert.match(HTML, /<span class="title">WebSentinel Inspection<\/span>/);
  assert.match(HTML, /<button id="stop" class="stop" type="button">Stop inspecting<\/button>/);
  assert.match(HTML, /<main id="body" class="body"><\/main>/);
});

test("the manifest asks for sidePanel, names no default side panel, and the ledger has a row for it", () => {
  assert.ok(MANIFEST.permissions.includes("sidePanel"));
  assert.equal(MANIFEST.side_panel, undefined);
  assert.match(ARCHITECTURE, /\| `sidePanel` \|/);
});

test("it connects to its tab's top frame, by the port's name, and shows the instructions until the page answers", () => {
  const panel = openPanel("?tab=42");
  assert.equal(panel.connections.length, 1);
  assert.equal(panel.port.tabId, 42);
  assert.deepEqual(panel.port.options, { name: "websentinel-inspect-panel", frameId: 0 });
  assert.match(panel.text(), INSTRUCTIONS);
  assert.deepEqual(panel.toWorker, []);
});

test("it draws each view the page sends", () => {
  const panel = openPanel();
  panel.port.deliver({ type: "view", view: { status: "analysing", element: DONE.element, layers: null } });
  assert.match(panel.text(), /Checking this element…/);

  panel.port.deliver({ type: "view", view: DONE });
  assert.match(panel.text(), /<a>\nNext/);
  assert.match(panel.text(), /WebSentinel didn't find anything it checks for on this element/);

  panel.port.deliver({ type: "other", view: null });
  assert.match(panel.text(), /WebSentinel didn't find anything/, "only views are drawn");
});

test("Stop inspecting, and Esc in the panel, ask the page to stop", () => {
  const panel = openPanel();
  panel.stop.listeners.click();
  const event = panel.key("Escape");
  panel.key("a");

  assert.deepEqual(panel.port.posted, [{ type: "stop" }, { type: "stop" }]);
  assert.equal(event.prevented, true);
});

test("a pick under Under this spot sends the layer's position", () => {
  const panel = openPanel();
  panel.port.deliver({ type: "view", view: DONE });
  const buttons = [];
  const walk = (node) => {
    if (node.dataset?.action === "layer") buttons.push(node);
    (node.__children ?? []).forEach(walk);
  };
  walk(panel.body);
  assert.equal(buttons.length, 2);

  panel.body.listeners.click({ target: { closest: () => buttons[1] } });
  panel.body.listeners.click({ target: { closest: () => null } });
  assert.deepEqual(panel.port.posted, [{ type: "layer", index: 1 }]);
});

test("when the page says Inspect Mode is off, the panel says so, asks the worker to close it, and draws nothing more", async () => {
  const panel = openPanel();
  panel.port.deliver({ type: "view", view: { status: "stopped" } });
  await settle();

  assert.equal(panel.text(), STOPPED);
  assert.deepEqual(panel.toWorker, [{ type: "inspect-panel-closed" }]);
  panel.port.deliver({ type: "view", view: DONE });
  assert.equal(panel.text(), STOPPED);
});

test("when the port closes (the page left), the panel says Inspect Mode is off and asks the worker to close it, once", async () => {
  const panel = openPanel();
  panel.port.drop();
  panel.stop.listeners.click();
  panel.key("Escape");
  await settle();

  assert.equal(panel.text(), STOPPED);
  assert.deepEqual(panel.toWorker, [{ type: "inspect-panel-closed" }]);
  assert.deepEqual(panel.port.posted, [], "nothing is sent on a closed port");
  assert.deepEqual(panel.unread, []);
});

// The browser's words for the close, from the maintainer's extensions page
// in Chrome, 2026-12-09 (decision 0052).
const BFCACHE_CLOSE = "The page keeping the extension port is moved into back/forward cache, so the message channel is closed.";

test("when the browser closes the port with an error (the page went into the back/forward cache), the panel reads it, then closes, once", async () => {
  const panel = openPanel();
  panel.port.drop(BFCACHE_CLOSE);
  await settle();

  assert.deepEqual(panel.unread, [], "an unread error shows as Errors on the extensions page");
  assert.equal(panel.text(), STOPPED);
  assert.deepEqual(panel.toWorker, [{ type: "inspect-panel-closed" }]);
});

test("the error is read even when the page's \"stopped\" closed the panel first, the order Chrome showed it in", async () => {
  const panel = openPanel();
  panel.port.deliver({ type: "view", view: { status: "stopped" } });
  panel.port.drop(BFCACHE_CLOSE);
  await settle();

  assert.deepEqual(panel.unread, []);
  assert.equal(panel.text(), STOPPED);
  assert.deepEqual(panel.toWorker, [{ type: "inspect-panel-closed" }]);
});

test("the fake reports an error no close listener reads", () => {
  const panel = openPanel();
  panel.port.disconnectListeners.length = 0;
  panel.port.drop(BFCACHE_CLOSE);
  assert.deepEqual(panel.unread, [BFCACHE_CLOSE]);
});

test("an address with no usable tab connects to nothing and asks the worker to close the panel", async () => {
  for (const search of ["", "?tab=", "?tab=abc", "?tab=-1", "?tab=1.5"]) {
    const panel = openPanel(search);
    await settle();
    assert.equal(panel.connections.length, 0, search);
    assert.equal(panel.text(), STOPPED, search);
    assert.deepEqual(panel.toWorker, [{ type: "inspect-panel-closed" }], search);
  }
});
