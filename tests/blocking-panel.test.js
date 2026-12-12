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
import { ASK_WORKER_SOURCE, limitClock } from "./helpers/ask-worker.js";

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
// `tabs` gives it chrome.tabs, with the popup's tab's id, so a test can send
// the tab's loading events (decision 0051 §3.3).
async function openPanel(answer, clock = { setTimeout, clearTimeout }, { tabs = false, tabId = 7 } = {}) {
  const nodes = {
    "blocking-status": fakeElement(),
    "blocking-summary": fakeElement(),
    "blocking-button": fakeElement(),
    "blocking-note": fakeElement()
  };
  nodes["blocking-button"].hidden = true;
  nodes["blocking-note"].hidden = true;
  nodes["blocking-summary"].hidden = true;

  const sent = [];
  const queries = [];
  const updated = [];
  const tabsApi = {
    query: async (query) => {
      queries.push(JSON.parse(JSON.stringify(query)));
      return [{ id: tabId }];
    },
    onUpdated: { addListener: (listener) => updated.push(listener) }
  };
  const context = vm.createContext({
    // ask-worker.js's time limit (decision 0035).
    setTimeout: clock.setTimeout,
    clearTimeout: clock.clearTimeout,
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
      },
      ...(tabs ? { tabs: tabsApi } : {})
    }
  });

  vm.runInContext(ASK_WORKER_SOURCE, context);
  vm.runInContext(SOURCE, context);
  if (clock.onStart) clock.onStart(nodes);
  await vm.runInContext("blockingPanelShown", context);

  return {
    context,
    nodes,
    sent,
    queries,
    listeners: updated,
    // A tab's onUpdated event, and whatever the panel asks because of it.
    update: (id, changeInfo) => Promise.all(updated.map((listener) => listener(id, changeInfo))),
    click: () => nodes["blocking-button"].handlers.click(),
    status: () => nodes["blocking-status"].textContent,
    button: () => (nodes["blocking-button"].hidden ? null : nodes["blocking-button"].textContent),
    note: () => (nodes["blocking-note"].hidden ? null : nodes["blocking-note"].textContent),
    summary: () => (nodes["blocking-summary"].hidden ? null : nodes["blocking-summary"].textContent)
  };
}

const state = (blocking, host = "www.youtube.com") => ({ type: "blocking-state", host, blocking });

test("popup.html has the panel's elements and loads its script", () => {
  for (const id of ["blocking-status", "blocking-summary", "blocking-button", "blocking-note"]) {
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

test("the button switches blocking off, and says the page is reloading", async () => {
  const panel = await openPanel((message) =>
    message.type === "set-blocking" ? { ...state(message.blocking), reloaded: true } : state(true)
  );

  await panel.click();

  assert.deepEqual(panel.sent.at(-1), { type: "set-blocking", blocking: false });
  assert.equal(panel.status(), "Off for www.youtube.com.");
  assert.equal(panel.button(), "Turn on for this site");
  assert.equal(panel.note(), "Reloading the page…");
});

test("if the worker couldn't reload the page, the panel asks the person to", async () => {
  for (const reloaded of [false, undefined]) {
    const panel = await openPanel((message) =>
      message.type === "set-blocking" ? { ...state(message.blocking), reloaded } : state(true)
    );
    await panel.click();
    assert.equal(panel.note(), "Reload the page for this to take effect.", String(reloaded));
  }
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
    // No answer is said as such, not blamed on the page (decision 0035).
    [undefined, /^WebSentinel didn't answer\. Reloading it from the browser's extensions page may help\.$/],
    [{ type: "something-else" }, /^WebSentinel didn't answer\./]
  ];

  for (const [answer, expected] of cases) {
    const panel = await openPanel(() => answer);
    assert.match(panel.status(), expected, JSON.stringify(answer));
    assert.equal(panel.button(), null);
  }

  const failing = await openPanel(() => {
    throw new Error("Could not establish connection.");
  });
  assert.match(failing.status(), /^WebSentinel didn't answer\./);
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

// Phase 12: what the lists blocked on this page, as the worker counted it.
const counted = (easylist, easyprivacy) => ({
  counted: true,
  total: easylist + easyprivacy,
  byList: { easylist, easyprivacy }
});
const NOTE = "WebSentinel didn't judge these requests itself: the lists decide what counts as an ad or a tracker.";

test("the summary says how many requests each list's rules blocked, and that the lists decide", async () => {
  const cases = [
    [counted(9, 3), `Blocked 12 requests on this page: 9 matching EasyList (ads) rules and 3 matching EasyPrivacy (trackers) rules. ${NOTE}`],
    [counted(1, 1), `Blocked 2 requests on this page: 1 matching EasyList (ads) rule and 1 matching EasyPrivacy (trackers) rule. ${NOTE}`],
    [counted(0, 5), `Blocked 5 requests on this page, 5 matching EasyPrivacy (trackers) rules. ${NOTE}`],
    [counted(1, 0), `Blocked 1 request on this page, 1 matching EasyList (ads) rule. ${NOTE}`],
    [counted(0, 0), "No requests on this page matched the filter lists."],
    [{ counted: false }, "WebSentinel couldn't count what was blocked on this page."]
  ];

  for (const [blocked, expected] of cases) {
    const panel = await openPanel(() => ({ ...state(true), blocked }));
    assert.equal(panel.summary(), expected, JSON.stringify(blocked));
  }
});

// Pop-up blocking (decision 0009 §5): tabs the page opened that
// WebSentinel closed, after the request count.
test("the summary adds the tabs closed as pop-ups, naming the list", async () => {
  const cases = [
    [counted(1, 0), { total: 1, byList: { easylist: 1 } }, `Blocked 1 request on this page, 1 matching EasyList (ads) rule. ${NOTE} Closed 1 tab this page opened: its address is on EasyList's pop-up list.`],
    [counted(0, 0), { total: 2, byList: { easylist: 2 } }, "No requests on this page matched the filter lists. Closed 2 tabs this page opened: their addresses are on EasyList's pop-up list."],
    [{ counted: false }, { total: 3, byList: { easylist: 1, easyprivacy: 2 } }, "WebSentinel couldn't count what was blocked on this page. Closed 3 tabs this page opened: their addresses are on EasyList's or EasyPrivacy's pop-up lists."],
    [counted(0, 0), { total: 0, byList: {} }, "No requests on this page matched the filter lists."],
    [counted(0, 0), null, "No requests on this page matched the filter lists."],
    [counted(0, 0), { total: 1, byList: { unknown: 1 } }, "No requests on this page matched the filter lists."]
  ];

  for (const [blocked, closedTabs, expected] of cases) {
    const panel = await openPanel(() => ({ ...state(true), blocked, closedTabs }));
    assert.equal(panel.summary(), expected, JSON.stringify(closedTabs));
  }
});

// CLAUDE.md hard boundary #4: never a verdict about the page.
test("no summary sentence claims anything about the page itself", async () => {
  for (const blocked of [counted(9, 3), counted(0, 0), { counted: false }]) {
    const panel = await openPanel(() => ({ ...state(true), blocked, closedTabs: { total: 2, byList: { easylist: 2 } } }));
    assert.doesNotMatch(panel.summary(), /\b(safe|malicious|dangerous|clean|no ads|ad-free|blocked a pop-up|prevented|stopped)\b/i);
  }
});

test("no summary while blocking is off, without a count, or after a switch", async () => {
  const off = await openPanel(() => ({ ...state(false), blocked: counted(2, 0) }));
  assert.equal(off.summary(), null);

  const none = await openPanel(() => state(true));
  assert.equal(none.summary(), null);

  const switched = await openPanel((message) =>
    message.type === "set-blocking" ? { ...state(message.blocking), blocked: counted(2, 0) } : { ...state(true), blocked: counted(2, 0) }
  );
  assert.ok(switched.summary());
  await switched.click();
  assert.equal(switched.summary(), null);

  // Switching back on: the page hasn't reloaded, so no count is shown yet.
  const switchedOn = await openPanel((message) =>
    message.type === "set-blocking" ? { ...state(message.blocking), blocked: counted(2, 0) } : state(false)
  );
  await switchedOn.click();
  assert.equal(switchedOn.status(), "On for www.youtube.com.");
  assert.equal(switchedOn.summary(), null);
});

// The blocked-sites line reads this reply for the page's site (decision
// 0010's 2026-10-24 amendment), so it must resolve to it, or to null.
test("the first request resolves to the worker's reply, or null when there's none", async () => {
  const reply = state(true, "www.example.com");
  const shown = await openPanel(() => reply);
  assert.deepEqual(JSON.parse(JSON.stringify(await vm.runInContext("blockingPanelShown", shown.context))), reply);

  const failed = await openPanel(() => {
    throw new Error("no worker");
  });
  assert.equal(await vm.runInContext("blockingPanelShown", failed.context), null);
});

// Decision 0035: a worker that never answers.
test("with no answer, after 15 seconds and not before, the panel says WebSentinel didn't answer", async () => {
  const clock = limitClock((nodes) => nodes["blocking-status"].textContent);
  const panel = await openPanel(() => new Promise(() => {}), clock);
  await clock.done;
  assert.deepEqual(clock.seen, { ms: [15000], before: "" });
  assert.equal(panel.status(), "WebSentinel didn't answer. Reloading it from the browser's extensions page may help.");
  assert.equal(panel.button(), null);
  assert.equal(await vm.runInContext("blockingPanelShown", panel.context), null);
});

// --- After a switch: the reload line (decision 0051 §3.3, flag F40) ---------

const counted2 = { counted: true, total: 2, byList: { easylist: 1, easyprivacy: 1 } };
const SUMMARY_2 = `Blocked 2 requests on this page: 1 matching EasyList (ads) rule and 1 matching EasyPrivacy (trackers) rule. ${NOTE}`;

// A worker whose blocking starts off and is switched on; after the switch,
// its state for the reloaded page has a count.
function switchingWorker({ reloaded = true, hold = null } = {}) {
  let on = false;
  return (message) => {
    if (message.type === "set-blocking") {
      on = message.blocking;
      const reply = { ...state(on, "localhost"), reloaded };
      return hold ? hold.then(() => reply) : reply;
    }
    return on ? { ...state(true, "localhost"), blocked: counted2 } : state(false, "localhost");
  };
}

test("after a switch, the panel asks again once its tab has reloaded: the line goes and the count shows", async () => {
  const panel = await openPanel(switchingWorker(), undefined, { tabs: true });
  assert.deepEqual(panel.queries, [{ active: true, currentWindow: true }]);
  await panel.click();
  assert.equal(panel.note(), "Reloading the page…");
  assert.equal(panel.summary(), null);

  await panel.update(7, { status: "loading" });
  assert.equal(panel.sent.length, 2, "not before the load has finished");
  await panel.update(7, { status: "complete" });

  assert.deepEqual(panel.sent, [{ type: "blocking-state" }, { type: "set-blocking", blocking: true }, { type: "blocking-state" }]);
  assert.equal(panel.status(), "On for localhost.");
  assert.equal(panel.note(), null);
  assert.equal(panel.summary(), SUMMARY_2);

  // Once: a later load of the tab doesn't ask again.
  await panel.update(7, { status: "loading" });
  await panel.update(7, { status: "complete" });
  assert.equal(panel.sent.length, 3);
});

test("the load can finish before the worker answers: its answer then asks again", async () => {
  let release;
  const hold = new Promise((resolve) => (release = resolve));
  const panel = await openPanel(switchingWorker({ hold }), undefined, { tabs: true });
  const clicked = panel.click();
  await panel.update(7, { status: "loading" });
  await panel.update(7, { status: "complete" });
  assert.equal(panel.sent.length, 2, "not before the worker's answer");

  release();
  await clicked;
  assert.deepEqual(panel.sent.at(-1), { type: "blocking-state" });
  assert.equal(panel.note(), null);
  assert.equal(panel.summary(), SUMMARY_2);
});

test("only a load of the popup's tab that started after the press ends the wait", async () => {
  const panel = await openPanel(switchingWorker(), undefined, { tabs: true });
  await panel.click();

  // Another tab's load.
  await panel.update(8, { status: "loading" });
  await panel.update(8, { status: "complete" });
  // A load that was already under way: "complete" with no "loading" since.
  await panel.update(7, { status: "complete" });
  // Other changes to the tab.
  await panel.update(7, { audible: true });
  assert.equal(panel.sent.length, 2);
  assert.equal(panel.note(), "Reloading the page…");

  await panel.update(7, { status: "loading" });
  await panel.update(7, { status: "complete" });
  assert.equal(panel.sent.length, 3);
  assert.equal(panel.note(), null);
});

test("when the worker couldn't reload, the line stays until the person's own reload", async () => {
  const panel = await openPanel(switchingWorker({ reloaded: false }), undefined, { tabs: true });
  await panel.click();
  assert.equal(panel.note(), "Reload the page for this to take effect.");

  await panel.update(7, { status: "loading" });
  await panel.update(7, { status: "complete" });
  assert.equal(panel.note(), null);
  assert.equal(panel.summary(), SUMMARY_2);
});

test("a load with no switch asks nothing, and a switch the worker refused isn't waited on", async () => {
  const quiet = await openPanel(switchingWorker(), undefined, { tabs: true });
  await quiet.update(7, { status: "loading" });
  await quiet.update(7, { status: "complete" });
  assert.equal(quiet.sent.length, 1);

  const refused = await openPanel(
    (message) => (message.type === "set-blocking" ? { type: "blocking-error" } : state(true)),
    undefined,
    { tabs: true }
  );
  await refused.click();
  await refused.update(7, { status: "loading" });
  await refused.update(7, { status: "complete" });
  assert.equal(refused.sent.length, 2);
  assert.match(refused.status(), /bug in WebSentinel/);
});

test("a second press while the first reload is pending waits for its own answer", async () => {
  const panel = await openPanel(switchingWorker(), undefined, { tabs: true });
  await panel.click();
  await panel.click();
  assert.deepEqual(panel.sent.slice(1).map((m) => m.blocking), [true, false]);
  assert.equal(panel.status(), "Off for localhost.");
  await panel.update(7, { status: "loading" });
  await panel.update(7, { status: "complete" });
  assert.deepEqual(panel.sent.at(-1), { type: "blocking-state" });
  assert.equal(panel.status(), "Off for localhost.");
  assert.equal(panel.note(), null);
  assert.equal(panel.sent.length, 4, "asked once");
});

// Two presses in flight: the first's late refusal doesn't cancel the
// second's wait.
test("an earlier press's late answer doesn't end a later press's wait", async () => {
  let release;
  const hold = new Promise((resolve) => (release = resolve));
  let presses = 0;
  const panel = await openPanel(
    (message) => {
      if (message.type !== "set-blocking") return state(true, "localhost");
      presses += 1;
      return presses === 1 ? hold.then(() => ({ type: "blocking-error" })) : { ...state(message.blocking, "localhost"), reloaded: true };
    },
    undefined,
    { tabs: true }
  );
  const first = panel.click();
  await panel.click();
  release();
  await first;
  await panel.update(7, { status: "loading" });
  await panel.update(7, { status: "complete" });
  assert.deepEqual(panel.sent.at(-1), { type: "blocking-state" }, "the second press's wait still ends with a question");
});

test("without chrome.tabs the panel works as before: the line stays", async () => {
  const panel = await openPanel(switchingWorker());
  await panel.click();
  assert.equal(panel.note(), "Reloading the page…");
  assert.equal(panel.listeners.length, 0);
});

// Decision 0051 §3.3: the panel reads its tab's id and loading status, and
// no address, title or icon, so it needs no "tabs" permission.
test("the panel reads only its tab's id and status", () => {
  assert.doesNotMatch(SOURCE, /\.(url|pendingUrl|title|favIconUrl)\b/);
  const reads = [...SOURCE.matchAll(/\b(tab|changeInfo)\?*\.(\w+)/g)].map((match) => `${match[1]}.${match[2]}`);
  assert.deepEqual([...new Set(reads)].sort(), ["changeInfo.status", "tab.id"]);
  const manifest = JSON.parse(readFileSync(path.join(EXTENSION_ROOT, "manifest.json"), "utf8"));
  assert.ok(!manifest.permissions.includes("tabs"));
});
