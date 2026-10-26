// Tests for the activity record (decision 0013 §4; Lessons 10.10.1-10.10.3):
// extension/models/activity-event.js, extension/activity/activity-record.js
// and extension/storage/activity-store.js, with a fake
// chrome.storage.session.
//
// Run with: node --test "tests/**/*.test.js"

import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { createActivityEvent, ACTIVITY_EVENT_TYPES, MAX_ACTIVITY_LABEL_LENGTH } from "../extension/models/activity-event.js";
import { eventsForScan, eventsForInspection } from "../extension/activity/activity-record.js";
import { calculateRisk } from "../extension/risk/risk-engine.js";

const STORE = new URL("../extension/storage/activity-store.js", import.meta.url).href;
let fresh = 0;
const freshStore = () => import(`${STORE}?fresh=${++fresh}`);

// --- The model -----------------------------------------------------------

test("three types, with the level stamped from the table", () => {
  assert.deepEqual(Object.keys(ACTIVITY_EVENT_TYPES), ["scan-completed", "element-inspected", "finding-created"]);
  const event = createActivityEvent("finding-created", { findingType: "x", findingSeverity: "low", source: "scan" }, 5);
  assert.deepEqual(event, { type: "finding-created", level: "notable", timestamp: 5, details: { findingType: "x", findingSeverity: "low", source: "scan" } });
  assert.equal(createActivityEvent("scan-completed", {}, 1).level, "routine");
  assert.ok(Object.isFrozen(event) && Object.isFrozen(event.details));
});

test("the factory fails closed: unknown types and keys, wrong kinds, and no page loads", () => {
  for (const type of ["page-loaded", "scan-started", "constructor", "__proto__", "toString", 5, null, undefined]) {
    assert.equal(createActivityEvent(type), null, String(type));
  }
  const refused = [
    ["element-inspected", { tagName: "a", text: "Download now" }],
    ["element-inspected", { tagName: "a", url: "https://x.example/" }],
    ["scan-completed", { elementCount: "214" }],
    ["scan-completed", { elementCount: -1 }],
    ["scan-completed", { elementCount: 1.5 }],
    ["scan-completed", { riskScore: 1e21 }],
    ["finding-created", { findingType: 5 }],
    ["scan-completed", null],
    ["scan-completed", []]
  ];
  for (const [type, details] of refused) {
    assert.equal(createActivityEvent(type, details), null, JSON.stringify(details));
  }
  assert.equal(createActivityEvent("finding-created", JSON.parse('{"__proto__": "x"}')), null, "an own __proto__ key");
});

test("a long label is cut, and the caller's object isn't kept", () => {
  const details = { tagName: `x-${"a".repeat(200)}` };
  const event = createActivityEvent("element-inspected", details);
  assert.equal(event.details.tagName.length, MAX_ACTIVITY_LABEL_LENGTH);
  details.tagName = "changed";
  assert.notEqual(event.details.tagName, "changed");
});

test("an event has no severity, so the risk engine scores it 0", () => {
  const events = [createActivityEvent("scan-completed", {}), createActivityEvent("finding-created", { findingSeverity: "high" })];
  assert.equal(calculateRisk(events).score, 0);
});

// --- What's recorded -------------------------------------------------------------

const RECORD = {
  page: { host: "bank.example", protocol: "https:" },
  counts: { elements: 30, links: 4, buttons: 2, forms: 1, iframes: 0 },
  findings: [
    { type: "text-destination-mismatch", severity: "medium", score: 25, reasons: ['The link text says "paypal.com"…'], count: 2 },
    { type: "unencrypted-form-submission", severity: "high", score: 40, reasons: ["The form sends…"], count: 1 }
  ],
  risk: { score: 65 }
};

test("a scan: its counts and risk score, then one finding event per finding, with no page or reason", () => {
  const events = eventsForScan(RECORD, 9);
  assert.deepEqual(events.map(({ type, details }) => [type, details]), [
    ["scan-completed", { elementCount: 30, linkCount: 4, buttonCount: 2, formCount: 1, iframeCount: 0, riskScore: 65 }],
    ["finding-created", { findingType: "text-destination-mismatch", findingSeverity: "medium", source: "scan" }],
    ["finding-created", { findingType: "unencrypted-form-submission", findingSeverity: "high", source: "scan" }]
  ]);
  assert.doesNotMatch(JSON.stringify(events), /bank\.example|paypal|sends/);
});

test("a count the result doesn't hold is left out, not recorded as 0", () => {
  const [scan] = eventsForScan({ counts: { elements: 3 }, findings: [] });
  assert.deepEqual(scan.details, { elementCount: 3 });
  assert.deepEqual(eventsForScan(undefined).map((event) => event.type), ["scan-completed"]);
});

test("an inspection: the element's two labels, its link's URL signals, and its findings", () => {
  const events = eventsForInspection(
    { tagName: "a", destinationCategory: "cross-origin" },
    { links: [{ signals: [{}, {}], text: "MARKER" }] },
    [{ type: "suspicious-url-structure", severity: "medium", reasons: ["MARKER"] }]
  );
  assert.deepEqual(events.map(({ type, details }) => [type, details]), [
    ["element-inspected", { tagName: "a", destinationCategory: "cross-origin", urlSignalCount: 2, findingCount: 1 }],
    ["finding-created", { findingType: "suspicious-url-structure", findingSeverity: "medium", source: "inspect" }]
  ]);
  assert.doesNotMatch(JSON.stringify(events), /MARKER/);

  const plain = eventsForInspection({ tagName: "div", destinationCategory: null }, { links: [] }, []);
  assert.deepEqual(plain[0].details, { tagName: "div", findingCount: 0 }, "no destination, no link: left out");
});

// --- The store ----------------------------------------------------------------------

let stored;
beforeEach(() => {
  stored = {};
  globalThis.chrome = {
    storage: {
      session: {
        get: async (key) => (key === null ? structuredClone(stored) : key in stored ? { [key]: structuredClone(stored[key]) } : {}),
        set: async (values) => Object.assign(stored, structuredClone(values)),
        remove: async (key) => {
          delete stored[key];
        }
      }
    }
  };
});

const event = (n) => createActivityEvent("scan-completed", { elementCount: n }, n);

test("events are kept per tab, in order, newest 200", async () => {
  const store = await freshStore();
  await store.appendActivity(7, [event(1), event(2)]);
  await store.appendActivity(8, [event(3)]);
  for (let n = 4; n <= 250; n++) await store.appendActivity(7, [event(n)]);

  assert.equal(stored["activity:7"].length, 200);
  assert.deepEqual(stored["activity:7"].map((e) => e.details.elementCount).slice(0, 2), [51, 52], "1, 2 and 4-50 dropped");
  assert.equal(stored["activity:7"].at(-1).details.elementCount, 250);
  assert.equal(stored["activity:8"].length, 1);
});

test("appends at once all land, through the queue", async () => {
  const store = await freshStore();
  await Promise.all(Array.from({ length: 30 }, (_, n) => store.appendActivity(7, [event(n)])));
  assert.deepEqual(stored["activity:7"].map((e) => e.details.elementCount), Array.from({ length: 30 }, (_, n) => n));
});

test("a bad tab id or no events writes nothing; a closed tab's list goes", async () => {
  const store = await freshStore();
  await store.appendActivity(-1, [event(1)]);
  await store.appendActivity("7", [event(1)]);
  await store.appendActivity(7, []);
  assert.deepEqual(stored, {});
  await store.appendActivity(7, [event(1)]);
  await store.removeTabActivity(7);
  assert.deepEqual(stored, {});
});

test("clearing removes every tab's list and nothing else, inside the queue", async () => {
  const store = await freshStore();
  stored["scan:7"] = { kept: true };
  stored["downloads:checked"] = 2;
  await store.appendActivity(7, [event(1)]);
  await store.appendActivity(8, [event(2)]);

  // An append queued before the clear lands first; one after lands after.
  const before = store.appendActivity(9, [event(3)]);
  const cleared = store.clearAllActivity();
  const after = store.appendActivity(10, [event(4)]);
  await Promise.all([before, after]);

  assert.equal(await cleared, 3);
  assert.deepEqual(Object.keys(stored).sort(), ["activity:10", "downloads:checked", "scan:7"]);
});

test("getKeys() is used where Chrome has it", async () => {
  const store = await freshStore();
  stored["activity:3"] = [];
  let usedGetKeys = false;
  chrome.storage.session.getKeys = async () => {
    usedGetKeys = true;
    return Object.keys(stored);
  };
  assert.equal(await store.clearAllActivity(), 1);
  assert.ok(usedGetKeys);
});
