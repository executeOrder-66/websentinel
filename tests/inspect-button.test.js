// Tests for extension/popup/inspect-button.js: the popup's Inspect Mode
// button (decision 0007), which opens the tab's inspection panel in the
// browser's side panel (decision 0026).
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { EXTENSION_ROOT } from "./helpers/content-script-sandbox.js";

const SOURCE = readFileSync(path.join(EXTENSION_ROOT, "popup/inspect-button.js"), "utf8");
const POPUP_HTML = readFileSync(path.join(EXTENSION_ROOT, "popup/popup.html"), "utf8");

async function press(answer, { openPanel = async () => {} } = {}) {
  const element = () => ({
    textContent: "",
    hidden: true,
    handlers: {},
    addEventListener(type, handler) {
      this.handlers[type] = handler;
    }
  });
  const nodes = { "inspect-button": element(), "inspect-status": element() };
  const sent = [];
  const opened = [];
  let closed = false;
  const context = vm.createContext({
    console: { ...console, error() {} },
    document: { getElementById: (id) => nodes[id] },
    window: {
      close: () => {
        closed = true;
      }
    },
    chrome: {
      runtime: {
        sendMessage: async (message) => {
          sent.push(JSON.parse(JSON.stringify(message)));
          return answer(sent.length);
        }
      },
      sidePanel: {
        open: async (options) => {
          opened.push(JSON.parse(JSON.stringify(options)));
          return openPanel(options);
        }
      }
    }
  });
  vm.runInContext(SOURCE, context);
  await nodes["inspect-button"].handlers.click();
  return { sent, opened, closed, status: nodes["inspect-status"].hidden ? null : nodes["inspect-status"].textContent };
}

test("popup.html has the button and its status line, and loads the script", () => {
  assert.ok(POPUP_HTML.includes('id="inspect-button"'));
  assert.ok(POPUP_HTML.includes('id="inspect-status"'));
  assert.ok(POPUP_HTML.includes('src="inspect-button.js"'));
});

test("when Inspect Mode turns on, the popup opens the tab's panel, then closes so the next press lands on the page", async () => {
  const result = await press(() => ({ type: "inspect-state", active: true, tabId: 7 }));
  assert.deepEqual(result, { sent: [{ type: "inspect-toggle" }], opened: [{ tabId: 7 }], closed: true, status: null });
});

test("when the panel can't open, Inspect Mode is switched off again and the popup says so", async () => {
  const result = await press((count) => (count === 1 ? { type: "inspect-state", active: true, tabId: 7 } : { type: "inspect-state", active: false }), {
    openPanel: async () => {
      throw new Error("`sidePanel.open()` may only be called in response to a user gesture.");
    }
  });
  assert.deepEqual(result, {
    sent: [{ type: "inspect-toggle" }, { type: "inspect-toggle" }],
    opened: [{ tabId: 7 }],
    closed: false,
    status: "WebSentinel couldn't open its inspection panel, so Inspect mode is off."
  });

  const failedToSet = await press(() => ({ type: "inspect-panel-failed" }));
  assert.deepEqual(failedToSet, {
    sent: [{ type: "inspect-toggle" }],
    opened: [],
    closed: false,
    status: "WebSentinel couldn't open its inspection panel, so Inspect mode is off."
  });
});

test("when it turns off, or can't start, the popup says so, stays open and opens no panel", async () => {
  assert.deepEqual(await press(() => ({ type: "inspect-state", active: false })), {
    sent: [{ type: "inspect-toggle" }],
    opened: [],
    closed: false,
    status: "Inspect mode is off."
  });

  const failures = [
    () => ({ type: "inspect-unavailable" }),
    () => undefined,
    () => {
      throw new Error("boom");
    }
  ];
  for (const answer of failures) {
    const result = await press(answer);
    assert.equal(result.closed, false);
    assert.deepEqual(result.opened, []);
    assert.match(result.status, /can't be inspected/);
  }
});
