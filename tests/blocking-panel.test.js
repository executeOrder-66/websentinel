// Tests for extension/popup/blocking-panel.js: the popup's ad and tracker
// blocking panel (decision 0005 §2). It shows what the service worker says
// and asks it to switch; it decides nothing.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { EXTENSION_ROOT } from "./helpers/content-script-sandbox.js";

const SOURCE = readFileSync(path.join(EXTENSION_ROOT, "popup/blocking-panel.js"), "utf8");
const POPUP_HTML = readFileSync(path.join(EXTENSION_ROOT, "popup/popup.html"), "utf8");

function fakeElement() {
  return {
    textContent: "",
    hidden: false,
    handlers: {},
    addEventListener(type, handler) { this.handlers[type] = handler; }
  };
}

// Opens the panel with a fake worker; `answer(message)` is what it replies.
async function openPanel(answer) {
  const nodes = {
    "blocking-status": fakeElement(),
    "blocking-button": fakeElement(),
    "blocking-note": fakeElement()
  };
  nodes["blocking-button"].hidden = true;
  nodes["blocking-note"].hidden = true;

  const sent = [];
  const context = vm.createContext({
    console: { ...console, error() {} },
    document: { getElementById: (id) => nodes[id] },
    chrome: {
      runtime: {
        sendMessage: async (message) => {
          // A plain copy: objects made in the sandbox have its own
          // Object.prototype, which deepStrictEqual counts as a difference.
          sent.push(JSON.parse(JSON.stringify(message)));
          return answer(message);
        }
      }
    }
  });

  vm.runInContext(SOURCE, context);
  await vm.runInContext("blockingPanelShown", context);

  return {
    nodes,
    sent,
    click: () => nodes["blocking-button"].handlers.click(),
    status: () => nodes["blocking-status"].textContent,
    button: () => (nodes["blocking-button"].hidden ? null : nodes["blocking-button"].textContent),
    note: () => (nodes["blocking-note"].hidden ? null : nodes["blocking-note"].textContent)
  };
}

const state = (blocking, host = "www.youtube.com") => ({ type: "blocking-state", host, blocking });

test("popup.html has the panel's elements and loads its script", () => {
  for (const id of ["blocking-status", "blocking-button", "blocking-note"]) {
    assert.ok(POPUP_HTML.includes(`id="${id}"`), id);
  }
  assert.ok(POPUP_HTML.includes('src="blocking-panel.js"'));
  assert.ok(POPUP_HTML.includes("EasyList and EasyPrivacy"));
});

test("on opening, the panel asks for this site's state and shows it", async () => {
  const panel = await openPanel(() => state(true));

  assert.deepEqual(panel.sent, [{ type: "blocking-state" }]);
  assert.equal(panel.status(), "On for www.youtube.com.");
  assert.equal(panel.button(), "Turn off for this site");
  assert.equal(panel.note(), null);
});

test("the button switches blocking off, then the page says to reload", async () => {
  const panel = await openPanel((message) => (message.type === "set-blocking" ? state(message.blocking) : state(true)));

  await panel.click();

  assert.deepEqual(panel.sent.at(-1), { type: "set-blocking", blocking: false });
  assert.equal(panel.status(), "Off for www.youtube.com.");
  assert.equal(panel.button(), "Turn on for this site");
  assert.equal(panel.note(), "Reload the page for this to take effect.");
});

test("when it's off, the button switches it back on", async () => {
  const panel = await openPanel((message) => (message.type === "set-blocking" ? state(message.blocking) : state(false)));

  assert.equal(panel.status(), "Off for www.youtube.com.");
  await panel.click();
  assert.deepEqual(panel.sent.at(-1), { type: "set-blocking", blocking: true });
  assert.equal(panel.status(), "On for www.youtube.com.");
});

test("when the switch isn't available, the panel says why and offers no button", async () => {
  const cases = [
    [{ type: "blocking-unavailable", reason: "private-window" }, /private window/],
    [{ type: "blocking-unavailable", reason: "unreachable" }, /can't be switched for this page/],
    [{ type: "blocking-unavailable", reason: "no-tab" }, /can't be switched for this page/],
    [{ type: "blocking-error" }, /bug in WebSentinel/],
    [undefined, /can't be switched for this page/]
  ];

  for (const [answer, expected] of cases) {
    const panel = await openPanel(() => answer);
    assert.match(panel.status(), expected, JSON.stringify(answer));
    assert.equal(panel.button(), null);
  }

  const failing = await openPanel(() => {
    throw new Error("Could not establish connection.");
  });
  assert.match(failing.status(), /can't be switched for this page/);
});

// The worker's reply sets the state; a reply for another site (the tab
// changed) is shown as it is, never mixed with the earlier one.
test("the panel shows the host the worker answered for", async () => {
  const panel = await openPanel((message) =>
    message.type === "set-blocking" ? state(message.blocking, "news.example") : state(true)
  );

  await panel.click();
  assert.equal(panel.status(), "Off for news.example.");
});
