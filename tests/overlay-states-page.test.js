// Regression test over tests/fixtures/overlay-states-page.html's states,
// which live in tests/fixtures/overlay-states-cases.js so the page and this
// test read the same definitions (decision 0018 §4, step 2; Lesson 11.2.2).
//
// Each state's layers become fake elements laid out in a 1280 by 720
// viewport (tests/helpers/overlay-states.js), the real scanner files record
// them, and the real overlay rule, aggregation and risk engine judge them.
// What the browser does with a click at each button is the state's `hits`,
// which Node can't compute: the Brave check measures those, against the
// predictions the page shows. The same states are also run the way Inspect
// Mode would, one selected element at a time, as the lesson's probe did.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { STATES, LABEL, keyOf, fadeOpacity, scanState } from "./helpers/overlay-states.js";

const html = readFileSync(new URL("./fixtures/overlay-states-page.html", import.meta.url), "utf8");
const presentation = vm.createContext({});
vm.runInContext(readFileSync(new URL("../extension/popup/presentation.js", import.meta.url), "utf8"), presentation);
const POPUP_LABELS = JSON.parse(JSON.stringify(vm.runInContext("FINDING_TYPE_LABELS", presentation)));

test("the page loads the case definitions before its own script", () => {
  assert.ok(html.indexOf('src="overlay-states-cases.js"') < html.indexOf("const chosen ="));
});

test("the states are the lesson's 22 rows and 22 ids, with two samples of m6 added", () => {
  const keys = STATES.map(keyOf);
  assert.equal(new Set(keys).size, keys.length, "every state has its own address");

  const lessons = STATES.filter((state) => !state.added);
  assert.equal(lessons.length, 22, "the lesson's table: m2 twice, no m6");
  assert.deepEqual(STATES.filter((state) => state.added).map(keyOf), ["m6@100", "m6@110"]);

  const ids = new Set(STATES.map((state) => state.id));
  const expected = ["m1", "m2", "m3", "m4", "m5", "m6", "t1", "t2", "t3", "t4", "t5", "t6", "t7", "t8", "n1", "n2", "n3", "n4", "n5", "p1", "p2", "p3"];
  assert.deepEqual([...ids].sort(), expected.sort());

  // A fade is stopped at a time; a state with a fading node says which.
  for (const state of STATES) {
    const fades = JSON.stringify(state.nodes).includes('"fade"');
    assert.equal(fades, state.at !== undefined, keyOf(state));
  }
});

test("the page's finding label is the popup's", () => {
  assert.equal(LABEL, POPUP_LABELS["possible-click-interception"]);
});

// Our model of CSS's `ease` against what the lesson measured in Chromium
// 141 for its m6: 0.0947963 at 100 ms and 0.110782 at 110 ms.
test("the fade model gives the opacities the lesson measured", () => {
  assert.equal(fadeOpacity("linear", 50), 0.05);
  assert.ok(Math.abs(fadeOpacity("ease", 100) - 0.0947963) < 1e-4, String(fadeOpacity("ease", 100)));
  assert.ok(Math.abs(fadeOpacity("ease", 110) - 0.110782) < 1e-4, String(fadeOpacity("ease", 110)));
});

for (const state of STATES) {
  test(`state ${keyOf(state)}: the rule's findings, the popup's finding and the score are as predicted`, () => {
    const { flagged, findings, risk } = scanState(state);

    assert.deepEqual(flagged, state.flagged);
    assert.deepEqual(
      findings.map(({ type, severity, count }) => ({ type, severity, count })),
      state.finding ? [{ type: "possible-click-interception", ...state.finding }] : []
    );
    assert.equal(risk.score, state.score);
  });

  test(`state ${keyOf(state)}: Inspect Mode gives each element the answer the page scan does`, () => {
    const { inspected } = scanState(state);

    for (const [id, severity] of Object.entries(inspected)) {
      assert.equal(severity, state.flagged[id] ?? null, id);
    }
  });
}

// Decision 0020 (flag F21). In the step's Brave check, Inspect Mode's panel
// lay over Button B, and at 400 percent zoom over both buttons: p1's top
// layer lost its hit reason, then its High. With the panel's stand-in over
// every control, each state must read as it does without it.
for (const state of STATES) {
  test(`state ${keyOf(state)}: WebSentinel's own panel over both buttons changes nothing`, () => {
    const closed = scanState(state);
    const open = scanState(state, { panel: true });

    assert.deepEqual(open.flagged, state.flagged);
    assert.deepEqual(open.reasons, closed.reasons);
    assert.deepEqual(open.inspected, closed.inspected);
    assert.equal(open.risk.score, state.score);
    assert.deepEqual(open.scan.overlays, closed.scan.overlays, "the panel isn't recorded as part of the page");
  });
}

test("a flagged layer's reasons state what was measured", () => {
  const byKey = Object.fromEntries(STATES.map((state) => [keyOf(state), state]));
  const WHOLE = "An element (a part of the page) is as large as 100% of the visible page.";
  const HIT = "Clicking the middle of 2 buttons on this page would hit this layer instead.";
  const RECEIVE = "It's set to receive clicks.";

  assert.deepEqual(scanState(byKey.t1).reasons.t1, [WHOLE, "It's almost fully see-through (opacity 0.02).", RECEIVE, HIT]);
  assert.deepEqual(scanState(byKey.t4).reasons.t4, [
    WHOLE,
    "It draws nothing you can see: its background is transparent, and it has no image, border, text or other content.",
    RECEIVE,
    HIT
  ]);
  // No hit reason where the browser sends no click to the layer; the area
  // is the whole box's, 200% of the viewport, though most is off the page.
  assert.deepEqual(scanState(byKey.t7).reasons.t7, [
    "An element (a part of the page) is as large as 200% of the visible page.",
    "It's almost fully see-through (opacity 0.02).",
    RECEIVE
  ]);
  assert.equal(scanState(byKey["m2@50"]).reasons.m2[1], "It's almost fully see-through (opacity 0.05).");
});

test("a stack is one finding whose reasons are each sentence once", () => {
  const byKey = Object.fromEntries(STATES.map((state) => [keyOf(state), state]));

  for (const [key, count] of [["p1", 2], ["p3", 5]]) {
    const { findings } = scanState(byKey[key]);
    assert.equal(findings.length, 1, key);
    assert.equal(findings[0].count, count, key);
    assert.deepEqual(findings[0].reasons, [
      "An element (a part of the page) is as large as 100% of the visible page.",
      "It's almost fully see-through (opacity 0.02).",
      "It's set to receive clicks.",
      "Clicking the middle of 2 buttons on this page would hit this layer instead."
    ], key);
  }
});

// Nothing the rule reads is text or an address: a finding names a kind of
// element and numbers (CLAUDE.md hard boundary 1; decision 0003 §4).
test("no finding carries the dialog's text", () => {
  for (const state of STATES) {
    assert.doesNotMatch(JSON.stringify(scanState(state).findings), /dialog|Close|fictional/i, keyOf(state));
  }
});
