// Regression test over tests/fixtures/forms-page.html's states, which live in
// tests/fixtures/forms-cases.js so the page and this test read the same
// definitions (decision 0018 §4, step 4; Lesson 11.2.4).
//
// Each state's elements become fake elements (tests/helpers/forms.js), given
// the facts the state predicts the browser reports about them: each control's
// type, owner form, autocomplete and formAction, and what form.elements lists.
// The page's status line checks the same facts in the browser. The real
// scanner files record the page; the real rules and risk engine judge it; and
// the real Inspect Mode controller, observation and panel run on a press at
// each aim. Where the browser sends a click, and what it sends, is what the
// page-only check and the Brave check measure against the page's predictions.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { CASES, GROUPS, LABELS, PANEL, modelFacts, hitAt, scanState, inspectState } from "./helpers/forms.js";

const html = readFileSync(new URL("./fixtures/forms-page.html", import.meta.url), "utf8");
const presentation = vm.createContext({});
vm.runInContext(readFileSync(new URL("../extension/popup/presentation.js", import.meta.url), "utf8"), presentation);
const POPUP_LABELS = JSON.parse(JSON.stringify(vm.runInContext("FINDING_TYPE_LABELS", presentation)));

const LESSON_IDS = [
  "a1", "a2", "a3", "a4", "a5", "a6", "a7", "a8", "a9", "a10", "a11", "a12", "a13", "a14",
  "b1", "b2", "b3", "b4", "b5", "b6", "b7", "b8", "b9", "b10", "b11", "b12", "b13", "b14",
  "c1", "c2", "c3", "c4", "c5", "c6", "c7", "c8", "c9", "c10", "c11", "c12", "c13", "c14", "c15", "c16"
];

const summary = (findings) => findings.map(({ type, severity, count, reasons }) => ({ type, severity, count, reasons }));
const nodeIds = (state) => {
  const ids = [];
  const walk = (nodes) => nodes.forEach((node) => typeof node !== "string" && (ids.push(node), walk(node.children ?? [])));
  walk(state.nodes);
  return ids;
};

test("the page loads the case definitions before its own script", () => {
  assert.ok(html.indexOf('src="forms-cases.js"') < html.indexOf("const chosen ="));
});

test("the page's own markup holds no link, button, field or form, so a state's scan reads only its own", () => {
  const markup = html.replace(/<script[\s\S]*?<\/script>/gi, "").replace(/<style[\s\S]*?<\/style>/gi, "");
  assert.doesNotMatch(markup, /<(a|area|button|input|select|textarea|iframe|form)\b/i);
});

// A link in the page's own tree would be scanned, and every state would count
// 45 more. The scan reads document.querySelectorAll, which doesn't go into a
// shadow root. The page-only check counts what a scan sees.
test("the index of states is built from the cases, in a shadow root, with no address typed", () => {
  assert.match(html, /host\.attachShadow\(\{ mode: "open" \}\)/);
  assert.match(html, /for \(const entry of FORM_CASES\.filter\(/);
  assert.match(html, /link\.href = `\?case=\$\{entry\.id\}`/);
  assert.doesNotMatch(html, /href="\?case=/);
});

// The Allow check reads at most three containers above a control and stops at
// <body>. The stage must be the body's own child, so the page's headings,
// status lines and predictions are never among them.
test("the stage is a child of the body, apart from the page's own text", () => {
  assert.match(html, /document\.body\.insertBefore\(stage, after\)/);
});

test("the states are the lesson's 44 ids, with a15 and d1 to d7 added", () => {
  const ids = CASES.map((state) => state.id);
  assert.equal(new Set(ids).size, ids.length, "every state has its own address");
  assert.deepEqual(CASES.filter((state) => !state.added).map((state) => state.id), LESSON_IDS);
  assert.deepEqual(CASES.filter((state) => state.added).map((state) => state.id), ["a15", "d1", "d2", "d3", "d4", "d5", "d6", "d7"]);
  for (const state of CASES) {
    assert.ok(GROUPS.some((group) => group.id === state.group), state.id);
  }
});

test("every state is well formed, and every control has its facts", () => {
  for (const state of CASES) {
    const nodes = nodeIds(state);
    const ids = nodes.map((node) => node.id);
    assert.equal(new Set(ids).size, ids.length, `${state.id}: node ids are unique`);
    // Pages A and B list facts for every control; page C's buttons belong to
    // no form, and their type is the markup's.
    const controls = nodes.filter((node) => ["input", "button", "select", "textarea"].includes(node.tag)).map((node) => node.id);
    if (state.group === "c") {
      assert.equal(state.facts.controls, undefined, state.id);
    } else {
      assert.deepEqual(state.facts.controls.map((fact) => fact.id).sort(), [...controls].sort(), `${state.id}: facts for every control`);
    }
    assert.deepEqual(
      (state.facts.forms ?? []).map((fact) => fact.id),
      nodes.filter((node) => node.tag === "form").map((node) => node.id),
      `${state.id}: facts for every form`
    );
    assert.ok(state.inspect.length > 0, `${state.id}: at least one aim`);
    for (const aim of state.inspect) {
      assert.ok(ids.includes(aim.aim) && ids.includes(aim.hit) && ids.includes(aim.selected), `${state.id}: ${aim.aim}`);
    }
    for (const click of state.clicks) {
      assert.ok(ids.includes(click.press), `${state.id}: ${click.press}`);
    }
    if (state.group === "c") {
      assert.deepEqual(state.facts.allow.map((fact) => fact.id), state.inspect.map((aim) => aim.aim), `${state.id}: facts for every aim`);
    }
  }
});

test("the page scan finds the form rule in nine form states and eight field states, and nothing on page C", () => {
  const flagged = (group) => CASES.filter((state) => state.group === group && state.scan.findings.length > 0).map((state) => state.id);
  assert.deepEqual(flagged("a"), ["a3", "a5", "a6", "a7", "a8", "a9", "a10", "a11", "a13"]);
  assert.deepEqual(flagged("b"), ["b1", "b2", "b3", "b5", "b6", "b8", "b9", "b12"]);
  assert.deepEqual(flagged("c"), []);
  // Decision 0032: a form that opens another site's page with access back.
  assert.deepEqual(flagged("d"), ["d2", "d3", "d5"]);
});

test("Inspect Mode finds the Allow rule on eight controls, all of page C", () => {
  const flagged = CASES.flatMap((state) =>
    state.inspect.filter((aim) => aim.findings.some((finding) => finding.type === "notification-allow-pretext")).map((aim) => aim.aim)
  );
  assert.deepEqual(flagged, ["c1-allow", "c2-allow", "c3-allow", "c7-allow", "c9-allow", "c10-allow", "c11-allow", "c14-allow"]);
});

test("the page's finding labels are the popup's", () => {
  for (const [type, label] of Object.entries(LABELS)) {
    assert.equal(label, POPUP_LABELS[type], type);
  }
});

for (const state of CASES) {
  test(`state ${state.id}: the fake elements hold the facts the page checks in the browser`, () => {
    assert.deepEqual(modelFacts(state), state.facts);
  });

  for (const aim of state.inspect) {
    test(`state ${state.id}: a press at ${aim.aim}${aim.at ? ` (${aim.at.join(", ")} from its corner)` : ""} reaches ${aim.hit}`, () => {
      assert.equal(hitAt(state, aim), aim.hit);
    });
  }

  test(`state ${state.id}: the page scan holds ${state.scan.forms} form${state.scan.forms === 1 ? "" : "s"} and ${state.scan.findings.length ? "the form finding" : "no finding"}`, () => {
    const { scan, findings, risk } = scanState(state);

    assert.equal(scan.forms.length, state.scan.forms);
    assert.equal(scan.iframes.length, state.scan.frames);
    assert.deepEqual(scan.links.map((link) => link.text), state.scan.links);
    assert.deepEqual(scan.buttons.map((button) => button.text), state.scan.buttons);
    assert.deepEqual(summary(findings), state.scan.findings);
    assert.equal(risk.score, state.scan.score);
  });

  for (const aim of state.inspect) {
    test(`state ${state.id}: Inspect Mode at ${aim.aim} selects ${aim.selected} and reports what the state predicts`, async () => {
      const { result, panel, selectedId, layers, clickCancelled, pressWasRecorded } = await inspectState(state, aim);

      // A field's value is never read: reading one throws and fails the analysis.
      assert.equal(result.status, "done");
      assert.equal(selectedId, aim.selected);
      assert.equal(result.observation.profile.tagName, aim.tag);
      assert.equal(result.observation.profile.inputType, aim.inputType);
      assert.equal(result.observation.profile.text, aim.text);
      if (aim.panelText) {
        assert.ok(panel.includes(aim.panelText), aim.panelText);
      }

      const found = result.findings.map(({ type, severity, reasons }) => ({ type, severity, reasons }));
      assert.deepEqual(found, aim.findings);
      if (aim.findings.length === 0) {
        assert.ok(panel.includes(PANEL.noFindings));
      }
      for (const finding of aim.findings) {
        assert.ok(panel.includes(LABELS[finding.type]), `panel shows "${LABELS[finding.type]}"`);
      }

      // The destination, as the panel words it.
      const destination = aim.destination;
      if (destination === null) {
        assert.equal(result.observation.destination, null);
        assert.ok(panel.includes(PANEL.noDestination));
      } else {
        assert.equal(result.observation.destination.destination.category, destination.category);
        assert.equal(result.observation.destination.relation, destination.relation);
        assert.ok(panel.includes(PANEL[destination.category]), PANEL[destination.category]);
        assert.ok(panel.includes(destination.address), destination.address);
        assert.equal(panel.includes(PANEL.queryHidden), destination.queryHidden);
        assert.equal(panel.includes(PANEL.submits), destination.relation === "submits");
        assert.ok(!panel.includes(PANEL.noDestination));
      }

      // One layer under every aim: nothing covers another here.
      assert.deepEqual(layers.length >= 2 ? layers : [], []);
      assert.ok(!panel.includes(PANEL.layers));

      // The press selects; the click after it is cancelled before the page's
      // own listeners, so nothing is submitted or followed, and a14's handler
      // doesn't run. The press observer never saw it.
      assert.equal(clickCancelled, true);
      assert.equal(pressWasRecorded, false);
    });
  }
}
