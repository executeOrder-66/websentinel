// Tests for extension/background/service-worker.js -- the relay between the
// popup and the content script, and the one place that turns a failure into
// a message the user reads.
//
// service-worker.js registers a chrome.runtime.onMessage listener when it
// loads, so it can only be imported once a `chrome` global exists. This file
// installs a fake before importing it, captures the listener, and drives it
// directly. The fake's tabs.query/sendMessage are swapped per test.
//
// Run with: node --test "tests/**/*.test.js"

import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";

const listeners = [];
const tabs = {};

globalThis.chrome = {
  runtime: { onMessage: { addListener: (listener) => listeners.push(listener) } },
  tabs
};

await import("../extension/background/service-worker.js");

const [onMessage] = listeners;
const originalConsoleError = console.error;

beforeEach(() => {
  // The worker logs failures; the tests assert on what the user is shown.
  console.error = () => {};
  tabs.query = async () => [{ id: 7 }];
  tabs.sendMessage = async () => ({
    type: "scan-response",
    observations: { page: { host: "site.example", protocol: "https:" }, elementCount: 1, links: [], buttons: [], forms: [], iframes: [] }
  });
});

afterEach(() => {
  console.error = originalConsoleError;
});

function scan() {
  return new Promise((resolve) => {
    const keepsChannelOpen = onMessage({ type: "scan-page" }, {}, resolve);
    assert.equal(keepsChannelOpen, true, "listener must return true to answer asynchronously");
  });
}

test("the worker registers exactly one message listener", () => {
  assert.equal(listeners.length, 1);
});

test("a successful scan returns observations, findings, and a risk score", async () => {
  const response = await scan();

  assert.equal(response.type, "scan-response");
  assert.deepEqual(response.findings, []);
  assert.equal(response.risk.score, 0);
  assert.equal(response.observations.page.host, "site.example");
});

test("with no active tab, the user is told exactly that", async () => {
  tabs.query = async () => [];

  assert.deepEqual(await scan(), { type: "scan-error", message: "There's no active tab to scan." });
});

test("an unreachable page suggests reloading and names what can't be scanned", async () => {
  tabs.sendMessage = async () => {
    throw new Error("Could not establish connection. Receiving end does not exist.");
  };

  const response = await scan();

  assert.equal(response.type, "scan-error");
  assert.match(response.message, /reload the tab and scan again/);
  assert.match(response.message, /browser's own pages/);
});

// Before the split, this surfaced as "Unable to contact the page" and sent
// the user to reload a tab that was fine.
test("a detection failure is reported as a WebSentinel bug, not a page problem", async () => {
  tabs.sendMessage = async () => ({ type: "scan-response", observations: { links: 42 } });

  const response = await scan();

  assert.equal(response.type, "scan-error");
  assert.match(response.message, /bug in WebSentinel, not a sign of anything about the page/);
  assert.doesNotMatch(response.message, /reload/i);
});

test("a content-script reply without observations is passed through unchanged", async () => {
  const reply = { type: "scan-error", message: "Content script refused." };
  tabs.sendMessage = async () => reply;

  assert.deepEqual(await scan(), reply);
});

test("messages other than scan-page are ignored", () => {
  assert.equal(onMessage({ type: "something-else" }, {}, () => assert.fail("should not respond")), undefined);
  assert.equal(onMessage(null, {}, () => assert.fail("should not respond")), undefined);
});
