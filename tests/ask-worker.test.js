// Tests for extension/popup/ask-worker.js (decision 0035, flag F32): every
// request an extension page makes to the service worker, with a time limit.
// A manual clock (tests/helpers/ask-worker.js) stands in for the timers, so
// "after 15 seconds and not before" is checked without waiting. What Brave
// does with a broken worker is the check's and the Brave pass's.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { EXTENSION_ROOT } from "./helpers/content-script-sandbox.js";
import { askWorkerGlobals, manualClock } from "./helpers/ask-worker.js";

const NO_ANSWER = "WebSentinel didn't answer. Reloading it from the browser's extensions page may help.";
const settle = () => new Promise((resolve) => setImmediate(resolve));

function worker(sendMessage) {
  const clock = manualClock();
  const errors = [];
  const globals = askWorkerGlobals({ runtime: { sendMessage } }, { ...clock, console: { error: (...args) => errors.push(args.join(" ")) } });
  return { ...globals, clock, errors };
}

test("the limit is 15 seconds, and the sentence says only that WebSentinel didn't answer", () => {
  const { WORKER_TIME_LIMIT_MS, WORKER_NO_ANSWER_TEXT } = worker(async () => ({}));
  assert.equal(WORKER_TIME_LIMIT_MS, 15000);
  assert.equal(WORKER_NO_ANSWER_TEXT, NO_ANSWER);
});

test("an answer in time is passed on, and its timer is cleared", async () => {
  const { requestFromWorker, clock, errors } = worker(async (message) => ({ type: "echo", message }));
  const result = await requestFromWorker({ type: "scan-page" });
  assert.deepEqual(JSON.parse(JSON.stringify(result)), { answered: true, reply: { type: "echo", message: { type: "scan-page" } } });
  assert.deepEqual(clock.timers.map((timer) => timer.ms), [15000]);
  assert.deepEqual(clock.pending(), []);
  assert.deepEqual(errors, []);
});

test("a slow answer that comes before the limit is passed on", async () => {
  let answer;
  const { requestFromWorker, clock } = worker(() => new Promise((resolve) => (answer = resolve)));
  const asking = requestFromWorker({ type: "blocking-state" });
  await clock.waitForTimer();
  answer({ type: "blocking-state" });
  const result = await asking;
  assert.equal(result.answered, true);
  assert.deepEqual(clock.pending(), []);
});

test("no answer settles only when the limit passes, and is logged as an error", async () => {
  const { requestFromWorker, clock, errors } = worker(() => new Promise(() => {}));
  let result = null;
  requestFromWorker({ type: "download-checks" }).then((settled) => (result = settled));
  await clock.waitForTimer();
  await settle();
  assert.equal(result, null, "still waiting before the limit");
  clock.fire();
  await settle();
  assert.deepEqual(JSON.parse(JSON.stringify(result)), { answered: false });
  assert.equal(errors.length, 1);
  assert.match(errors[0], /"download-checks"/);
});

test("a failed request, no reply, or a request that throws settles at once as no answer", async () => {
  for (const sendMessage of [
    async () => {
      throw new Error("Could not establish connection. Receiving end does not exist.");
    },
    async () => undefined,
    () => {
      throw new Error("Extension context invalidated.");
    }
  ]) {
    const { requestFromWorker, clock, errors } = worker(sendMessage);
    const result = await requestFromWorker({ type: "inspect-toggle" });
    assert.deepEqual(JSON.parse(JSON.stringify(result)), { answered: false });
    assert.deepEqual(clock.pending(), [], "the timer is cleared");
    assert.equal(errors.length, 1);
  }
});

test("an answer that comes after the limit is ignored", async () => {
  let answer;
  const { requestFromWorker, clock } = worker(() => new Promise((resolve) => (answer = resolve)));
  const asking = requestFromWorker({ type: "clear-activity" });
  await clock.waitForTimer();
  clock.fire();
  answer({ type: "activity-cleared", cleared: 1 });
  assert.deepEqual(JSON.parse(JSON.stringify(await asking)), { answered: false });
});

test("the popup, dashboard and warning page load ask-worker.js before their own scripts", () => {
  const order = (file, helper, own) => {
    const html = readFileSync(path.join(EXTENSION_ROOT, file), "utf8");
    assert.ok(html.includes(helper), `${file} loads ${helper}`);
    assert.ok(html.indexOf(helper) < html.indexOf(own), `${file}: ${helper} before ${own}`);
  };
  order("popup/popup.html", 'src="ask-worker.js"', 'src="popup.js"');
  order("dashboard/dashboard.html", 'src="../popup/ask-worker.js"', 'src="dashboard.js"');
  order("warning/warning.html", 'src="../popup/ask-worker.js"', 'src="warning.js"');
});

// So no page can wait on the worker without the limit again. The side
// panel's one message is sent without waiting for an answer.
test("no page script but ask-worker.js asks the worker directly", () => {
  const files = (directory) =>
    readdirSync(directory).flatMap((name) => {
      const full = path.join(directory, name);
      return statSync(full).isDirectory() ? files(full) : name.endsWith(".js") ? [full] : [];
    });
  const askers = ["popup", "dashboard", "warning", "settings", "report"]
    .flatMap((directory) => files(path.join(EXTENSION_ROOT, directory)))
    .filter((file) => readFileSync(file, "utf8").includes("chrome.runtime.sendMessage("))
    .map((file) => path.relative(EXTENSION_ROOT, file));
  assert.deepEqual(askers, ["popup/ask-worker.js"]);
});
