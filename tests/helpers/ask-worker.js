// extension/popup/ask-worker.js (decision 0035), loaded for a test the way a
// page loads it: as a classic script, against the test's fake `chrome`. The
// pages' module scripts get its globals through loadPage(); the classic
// ones are run in the same context after it (ASK_WORKER_SOURCE).
import { readFileSync } from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { EXTENSION_ROOT } from "./content-script-sandbox.js";

export const ASK_WORKER_SOURCE = readFileSync(path.join(EXTENSION_ROOT, "popup/ask-worker.js"), "utf8");

// { requestFromWorker, WORKER_NO_ANSWER_TEXT, WORKER_TIME_LIMIT_MS }. The
// timers are the caller's, so Node's mock timers can drive the limit;
// errors it logs go to `console` (quiet by default).
export function askWorkerGlobals(chrome, { setTimeout: set = setTimeout, clearTimeout: clear = clearTimeout, console: log = { error() {} } } = {}) {
  const context = vm.createContext({ chrome, setTimeout: set, clearTimeout: clear, console: log, Promise });
  vm.runInContext(ASK_WORKER_SOURCE, context, { filename: "popup/ask-worker.js" });
  return {
    requestFromWorker: vm.runInContext("requestFromWorker", context),
    WORKER_NO_ANSWER_TEXT: vm.runInContext("WORKER_NO_ANSWER_TEXT", context),
    WORKER_TIME_LIMIT_MS: vm.runInContext("WORKER_TIME_LIMIT_MS", context)
  };
}

// A clock the test moves by hand: setTimeout records each timer, and
// fire() runs the ones not cleared. waitForTimer() lets a page reach its
// request first, without timers of its own.
export function manualClock() {
  const timers = [];
  return {
    timers,
    setTimeout: (callback, ms) => {
      timers.push({ callback, ms, cleared: false });
      return timers.length;
    },
    clearTimeout: (id) => {
      if (timers[id - 1]) timers[id - 1].cleared = true;
    },
    pending: () => timers.filter((timer) => !timer.cleared),
    async waitForTimer() {
      for (let i = 0; i < 500 && timers.filter((timer) => !timer.cleared).length === 0; i++) {
        await new Promise((resolve) => setImmediate(resolve));
      }
    },
    fire() {
      for (const timer of timers) {
        if (!timer.cleared) {
          timer.cleared = true;
          timer.callback();
        }
      }
    }
  };
}

// A manual clock for a page whose worker never answers: once the page has
// asked, it records the timers' lengths and what `readBefore` reads, then
// fires them. `done` settles when it has. The page's test helper calls
// onStart or onClick while the page's request is pending.
export function limitClock(readBefore) {
  const clock = manualClock();
  clock.seen = null;
  const start = (target) => {
    clock.done = (async () => {
      await clock.waitForTimer();
      clock.seen = { ms: clock.pending().map((timer) => timer.ms), before: readBefore(target) };
      clock.fire();
    })();
  };
  clock.onStart = start;
  clock.onClick = start;
  return clock;
}
