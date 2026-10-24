// Tests for extension/scanner/notification-request-hook.js (decision 0011
// §3): the real file, run on its own in a node:vm context standing in for
// the page's world, with fake Notification and PushManager. The content
// script sandbox skips it, because in the browser it isn't in WebSentinel's
// isolated world.
//
// What these show: the page's calls pass through unchanged, the signal
// comes first and carries nothing, and nothing the hook does can break the
// call. Whether Brave's real prompt still answers is the Brave check's
// (decision 0011 §9).
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { EXTENSION_ROOT } from "./helpers/content-script-sandbox.js";

const HOOK = readFileSync(path.join(EXTENSION_ROOT, "scanner/notification-request-hook.js"), "utf8");
const REQUEST_EVENT = "websentinel-notification-request";

// A page world with the two APIs. `log` records signals and calls in order.
function page({ notification = true, push = true, dispatchThrows = false } = {}) {
  const log = [];
  const window = {};
  class FakeEvent {
    constructor(...args) {
      this.args = args;
    }
  }
  const EventTarget = function () {};
  EventTarget.prototype.dispatchEvent = function (event) {
    if (dispatchThrows) throw new Error("dispatch failed");
    log.push(["signal", this === window, event.args]);
    return true;
  };
  class Notification {
    static requestPermission(...args) {
      log.push(["requestPermission", this, args]);
      if (args[0] === "throw") throw new TypeError("from the original");
      return Notification.answer;
    }
  }
  Notification.answer = Promise.resolve("denied");
  class PushManager {
    subscribe(...args) {
      log.push(["subscribe", this, args]);
      return "subscription";
    }
  }

  const globals = { window, EventTarget, Event: FakeEvent, ...(notification ? { Notification } : {}), ...(push ? { PushManager } : {}) };
  const context = vm.createContext(globals);
  const before = Object.getOwnPropertyNames(context);
  vm.runInContext(HOOK, context, { filename: "notification-request-hook.js" });
  return { context, log, Notification, PushManager, window, before };
}

test("a requestPermission() call signals first, then gets exactly the original's answer", () => {
  const { log, Notification } = page();
  const callback = () => {};

  const answer = Notification.requestPermission(callback);

  assert.equal(answer, Notification.answer, "the same promise");
  assert.deepEqual(log, [
    ["signal", true, [REQUEST_EVENT]],
    ["requestPermission", Notification, [callback]]
  ]);
});

test("the signal carries nothing but its name", () => {
  const { log, Notification } = page();
  Notification.requestPermission();
  assert.deepEqual(log[0][2], [REQUEST_EVENT]);
});

test("a subscribe() call keeps its this and arguments", () => {
  const { log, PushManager } = page();
  const manager = new PushManager();
  const options = { userVisibleOnly: true };

  assert.equal(manager.subscribe(options), "subscription");
  assert.deepEqual(log, [
    ["signal", true, [REQUEST_EVENT]],
    ["subscribe", manager, [options]]
  ]);
});

test("the original's error reaches the page unchanged, after the signal", () => {
  const { log, Notification } = page();

  assert.throws(() => Notification.requestPermission("throw"), { name: "TypeError", message: "from the original" });
  assert.equal(log[0][0], "signal");
});

test("a failed signal never changes the page's call", () => {
  const { log, Notification } = page({ dispatchThrows: true });

  assert.equal(Notification.requestPermission(), Notification.answer);
  assert.deepEqual(log.map(([what]) => what), ["requestPermission"]);
});

test("the wrappers keep the originals' names, lengths and property attributes, and aren't constructors", () => {
  const { Notification, PushManager } = page();

  for (const [owner, name] of [[Notification, "requestPermission"], [PushManager.prototype, "subscribe"]]) {
    const wrapped = owner[name];
    const descriptor = Object.getOwnPropertyDescriptor(owner, name);
    assert.equal(wrapped.name, name);
    assert.equal(wrapped.length, 0);
    assert.equal(descriptor.writable, true);
    assert.equal(descriptor.configurable, true);
    assert.equal(descriptor.enumerable, false);
    assert.throws(() => new wrapped(), TypeError);
  }
});

test("a page without the APIs is left alone, and the hook leaves no name in the page's scope", () => {
  for (const options of [{ notification: false }, { push: false }, { notification: false, push: false }]) {
    const { context, before } = page(options);
    assert.deepEqual(Object.getOwnPropertyNames(context), before, JSON.stringify(options));
  }
});

test("the event's name is the one the isolated-world observer listens for", () => {
  const observer = readFileSync(path.join(EXTENSION_ROOT, "scanner/notification-request-observer.js"), "utf8");
  assert.ok(observer.includes(`const REQUEST_EVENT = "${REQUEST_EVENT}";`));
  assert.ok(HOOK.includes(`const REQUEST_EVENT = "${REQUEST_EVENT}";`));
});

test("the manifest runs the hook alone, in the page's world, at document_start, top frame only", () => {
  const manifest = JSON.parse(readFileSync(path.join(EXTENSION_ROOT, "manifest.json"), "utf8"));
  const entries = manifest.content_scripts.filter((entry) => entry.js.includes("scanner/notification-request-hook.js"));

  assert.deepEqual(entries, [
    { matches: ["<all_urls>"], js: ["scanner/notification-request-hook.js"], run_at: "document_start", world: "MAIN" }
  ]);
  const observerEntry = manifest.content_scripts.find((entry) => entry.js.includes("scanner/notification-request-observer.js"));
  assert.equal(observerEntry.run_at, "document_start");
  assert.equal(observerEntry.world, undefined);
});
