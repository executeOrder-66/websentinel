// Tests for extension/content/content.js: the content script's two replies
// to the service worker, the scan and the page's hostname (the site the
// blocking switch acts on, decision 0005). Run in a node:vm sandbox with
// scanPage() stubbed: the scanners have their own tests.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { EXTENSION_ROOT } from "./helpers/content-script-sandbox.js";

const SOURCE = readFileSync(path.join(EXTENSION_ROOT, "content/content.js"), "utf8");

function loadContentScript(pageUrl) {
  const listeners = [];
  const context = vm.createContext({
    console: { ...console, log() {} },
    location: new URL(pageUrl),
    performance: { timeOrigin: 1760600000123.4 },
    scanPage: () => ({ page: { host: "stub" } }),
    // A stand-in with the real controller's toggle() and stop().
    inspectController: {
      active: false,
      toggle() {
        this.active = !this.active;
        return this.active;
      },
      stop() {
        this.active = false;
      }
    },
    chrome: { runtime: { onMessage: { addListener: (listener) => listeners.push(listener) } } }
  });

  vm.runInContext(SOURCE, context);
  assert.equal(listeners.length, 1);

  return (message) => {
    let reply;
    listeners[0](message, { id: "abcdefghijklmnopabcdefghijklmnop" }, (response) => {
      reply = JSON.parse(JSON.stringify(response));
    });
    return reply;
  };
}

test("page-host answers with the hostname only, no port, path or query, and when the page started", () => {
  const ask = loadContentScript("https://www.example.com:8443/account/settings?token=secret#x");

  assert.deepEqual(ask({ type: "page-host" }), { type: "page-host", host: "www.example.com", startedAt: 1760600000123.4 });
});

test("scan-page answers with the scan", () => {
  const ask = loadContentScript("https://www.example.com/");

  // With the page's start time, for downloads placed on it (decision 0012 §4a).
  assert.deepEqual(ask({ type: "scan-page" }), {
    type: "scan-response",
    observations: { page: { host: "stub" } },
    startedAt: 1760600000123.4
  });
});

test("other messages get no answer", () => {
  const ask = loadContentScript("https://www.example.com/");

  for (const message of [{ type: "something-else" }, { type: "tab-opened-from-here" }, {}, null]) {
    assert.equal(ask(message), undefined, JSON.stringify(message));
  }
});

test("inspect-toggle switches Inspect Mode and says which it is now", () => {
  const ask = loadContentScript("https://www.example.com/");

  assert.deepEqual(ask({ type: "inspect-toggle" }), { type: "inspect-state", active: true });
  assert.deepEqual(ask({ type: "inspect-toggle" }), { type: "inspect-state", active: false });
});

// Decision 0026 §4b: the worker stops Inspect Mode when the person closes
// its panel. Already off is answered the same.
test("inspect-stop switches Inspect Mode off, and says so when it was already off", () => {
  const ask = loadContentScript("https://www.example.com/");

  assert.deepEqual(ask({ type: "inspect-toggle" }), { type: "inspect-state", active: true });
  assert.deepEqual(ask({ type: "inspect-stop" }), { type: "inspect-state", active: false });
  assert.deepEqual(ask({ type: "inspect-stop" }), { type: "inspect-state", active: false });
  assert.deepEqual(ask({ type: "inspect-toggle" }), { type: "inspect-state", active: true });
});

// Decision 0027, F8: nothing in the page's console when the script loads.
test("loading the content script writes nothing to the page's console", () => {
  const written = [];
  const spy = Object.fromEntries(["log", "info", "warn", "error", "debug"].map((name) => [name, (...args) => written.push([name, ...args])]));
  const context = vm.createContext({
    console: spy,
    location: new URL("https://www.example.com/"),
    performance: { timeOrigin: 1 },
    scanPage: () => ({}),
    inspectController: { active: false, toggle() {}, stop() {} },
    chrome: { runtime: { onMessage: { addListener() {} } } }
  });

  vm.runInContext(SOURCE, context);
  assert.deepEqual(written, []);
});
