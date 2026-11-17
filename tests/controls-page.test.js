// Regression test over tests/fixtures/controls-page.html's states, which live
// in tests/fixtures/controls-cases.js so the page and this test read the same
// definitions (decision 0018 §4, step 3; Lesson 11.2.3).
//
// Each state's elements become fake elements laid out in a 1280 by 720 window
// (tests/helpers/controls.js). The real scanner files record them; the real
// rules and risk engine judge the page scan; the real Inspect Mode controller,
// observation and panel run on a press at the state's aim; the real press
// observer and rule judge a click that opens a tab; and the real reading of a
// finished download (downloads/download-watch.js) compares a saved file with
// its address. What the browser does with a click, and where it sends a hit
// test, is what the Brave check measures against the page's predictions.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { CASES, GROUPS, LABELS, PANEL, hitAtAim, scanState, inspectState, clickState } from "./helpers/controls.js";
import { collectFindings } from "../extension/detection/collect-findings.js";
import { observeDownload } from "../extension/downloads/download-watch.js";

const html = readFileSync(new URL("./fixtures/controls-page.html", import.meta.url), "utf8");
const presentation = vm.createContext({});
vm.runInContext(readFileSync(new URL("../extension/popup/presentation.js", import.meta.url), "utf8"), presentation);
const POPUP_LABELS = JSON.parse(JSON.stringify(vm.runInContext("FINDING_TYPE_LABELS", presentation)));

const LESSON_IDS = [
  "d01", "d02", "d03", "d04", "d05", "d06", "d07", "d08", "d09",
  "p1", "p2", "p3", "p4", "p5", "p6",
  "c1", "c2", "c3", "c4", "c5", "c6",
  "s1", "s2", "s3", "s4", "s5", "s6", "s7"
];

const summary = (findings) => findings.map(({ type, severity, count }) => ({ type, severity, count }));

test("the page loads the case definitions before its own script", () => {
  assert.ok(html.indexOf('src="controls-cases.js"') < html.indexOf("const chosen ="));
});

test("the page's own markup holds no link, button or field, so a state's scan reads only its control", () => {
  const markup = html.replace(/<script[\s\S]*?<\/script>/gi, "").replace(/<style[\s\S]*?<\/style>/gi, "");
  assert.doesNotMatch(markup, /<(a|area|button|input|select|textarea|iframe|form)\b/i);
});

// A link in the page's own tree would be scanned: every state would count 32
// more, and over p5's whole-window layer they would make its finding High.
// The scan reads document.querySelectorAll, which doesn't go into a shadow
// root. The browser check counts what a scan sees and clicks through the index.
test("the index of states is built from the cases, in a shadow root, with no address typed", () => {
  assert.match(html, /host\.attachShadow\(\{ mode: "open" \}\)/);
  assert.match(html, /for \(const entry of CONTROL_CASES\.filter\(/);
  assert.match(html, /link\.href = `\?case=\$\{entry\.id\}`/);
  assert.doesNotMatch(html, /href="\?case=/);
});

test("the states are the lesson's 28 ids, with four added", () => {
  const ids = CASES.map((state) => state.id);
  assert.equal(new Set(ids).size, ids.length, "every state has its own address");
  assert.deepEqual(CASES.filter((state) => !state.added).map((state) => state.id), LESSON_IDS);
  assert.deepEqual(CASES.filter((state) => state.added).map((state) => state.id), ["d10", "d11", "p7", "c7"]);
  for (const state of CASES) {
    assert.ok(GROUPS.some((group) => group.id === state.group), state.id);
  }
});

test("every state is well formed", () => {
  for (const state of CASES) {
    const ids = [];
    const walk = (nodes) => nodes.forEach((node) => (ids.push(node.id), walk(node.children ?? [])));
    walk(state.nodes);
    assert.equal(new Set(ids).size, ids.length, `${state.id}: node ids are unique`);
    assert.ok(ids.every((id) => typeof id === "string" && id.length > 0), state.id);
    if (state.aim) {
      assert.ok(ids.includes(state.aim), `${state.id}: the aim is a node`);
      assert.ok(ids.includes(state.hit), `${state.id}: the predicted hit is a node`);
      assert.ok(state.inspect, `${state.id}: a state with an aim predicts Inspect Mode`);
    } else {
      assert.equal(state.inspect, null, `${state.id}: no aim, no Inspect prediction`);
    }
    if (state.click.kind === "new-tab") {
      assert.ok("rescan" in state, `${state.id}: a state that opens a tab says what a rescan finds`);
    }
  }
});

test("only p5 predicts a finding from the page scan, and only d10 and p7 after a click", () => {
  assert.deepEqual(CASES.filter((state) => state.scan.finding).map((state) => state.id), ["p5"]);
  assert.deepEqual(CASES.filter((state) => state.rescan).map((state) => state.id), ["d10", "p7"]);
  assert.ok(CASES.filter((state) => !state.scan.finding).length > CASES.length * 0.9);
});

test("the page's finding labels are the popup's", () => {
  for (const [type, label] of Object.entries(LABELS)) {
    assert.equal(label, POPUP_LABELS[type], type);
  }
});

for (const state of CASES) {
  if (state.aim) {
    test(`state ${state.id}: a click at the middle of the aim goes to ${state.hit}`, () => {
      assert.equal(hitAtAim(state), state.hit);
    });
  }

  test(`state ${state.id}: the page scan lists the predicted links and buttons, and ${state.scan.finding ? "one finding" : "no finding"}`, () => {
    const { scan, findings, risk } = scanState(state);

    assert.deepEqual(scan.links.map((link) => link.text), state.scan.links);
    assert.deepEqual(scan.buttons.map((button) => button.text), state.scan.buttons);
    assert.deepEqual(summary(findings), state.scan.finding ? [state.scan.finding] : []);
    assert.equal(risk.score, state.scan.score);
  });

  // Added after the first run, from the plan posted before the build, when
  // planning the mutation checks showed nothing asserted it: a click at a real
  // button under a small veil goes to the veil in the browser's own hit test,
  // and that alone is no finding (the veil doesn't cover most of the window).
  if (state.id === "c7") {
    test("state c7: the hit test sends the button's click to the veil, and the veil is still no finding", () => {
      const { scan, findings } = scanState(state);
      const veilAt = scan.overlays.findIndex((overlay) => overlay.rect.width === 38 && overlay.rect.height === 38 && overlay.opacity === "0.02");
      assert.ok(veilAt >= 0, "the scan records the veil");

      const covered = scan.hitTests.filter((hitTest) => hitTest.coveredBy?.includes(veilAt));
      assert.deepEqual(covered.map((hitTest) => hitTest.tagName), ["button"]);
      assert.deepEqual(findings, []);
    });
  }

  if (state.inspect) {
    test(`state ${state.id}: Inspect Mode at the aim selects ${state.inspect.selected} and reports what the state predicts`, async () => {
      const expected = state.inspect;
      const { result, sent, panel, selectedId, layers, pressWasRecorded } = await inspectState(state);

      // A field's value is never read: reading one throws and fails the analysis.
      assert.equal(result.status, "done");
      assert.equal(selectedId, expected.selected);
      assert.equal(result.observation.profile.tagName, expected.tag);
      assert.equal(result.observation.profile.inputType, expected.inputType);
      assert.equal(result.observation.profile.text, expected.text);

      const found = result.findings.map(({ type, severity, reasons }) => ({ type, severity, reasons }));
      assert.deepEqual(found, expected.findings);
      if (expected.findings.length === 0) {
        assert.ok(panel.includes(PANEL.noFindings));
      }
      for (const finding of expected.findings) {
        assert.ok(panel.includes(LABELS[finding.type]), `panel shows "${LABELS[finding.type]}"`);
        assert.ok(!panel.includes("Clicking the middle"), "no control is under the layer");
      }

      // The destination, as the panel words it.
      const destination = expected.destination;
      if (destination === null) {
        assert.equal(result.observation.destination, null);
        assert.ok(panel.includes(PANEL.noDestination));
      } else {
        assert.equal(result.observation.destination.destination.category, destination.category);
        assert.equal(result.observation.destination.relation, "self");
        assert.equal(result.observation.destination.hasDownloadAttribute, destination.download);
        assert.ok(panel.includes(PANEL[destination.category]), PANEL[destination.category]);
        assert.ok(panel.includes(destination.address), destination.address);
        assert.equal(panel.includes(PANEL.markedDownload), destination.download);
        assert.equal(panel.includes(PANEL.queryHidden), destination.queryHidden);
        if (destination.fileNote) {
          const [, extension, kind] = /^(\.\w+) \((.+)\)$/.exec(destination.fileNote);
          assert.ok(panel.includes(`The file ends in "${extension}" (${kind}).`), destination.fileNote);
        } else {
          assert.ok(!panel.includes("The file ends in"));
        }
        assert.ok(!panel.includes(PANEL.noDestination));
      }

      // The layers under the pressed spot.
      assert.deepEqual(layers.length >= 2 ? layers : [], expected.layers);
      assert.equal(panel.includes(PANEL.layers), expected.layers.length > 0);
      for (const layer of expected.layers) {
        assert.ok(panel.includes(layer), layer);
      }

      // An input's value is never sent or shown.
      if (expected.tag === "input") {
        assert.ok(!sent.includes("Download") && !panel.includes("Download"));
      }
      // The press that selected the element was the person asking to inspect,
      // not a press on the page: the press observer never saw it.
      assert.equal(pressWasRecorded, false);
    });
  }

  if (state.click.kind === "new-tab") {
    test(`state ${state.id}: a click that opens a tab is ${state.rescan ? "reported as a new tab" : "not reported"}`, () => {
      const findings = clickState(state, { opensTab: true });

      if (!state.rescan) {
        assert.deepEqual(findings, []);
        return;
      }
      assert.deepEqual(summary(findings), [{ type: "new-tab-after-press", severity: state.rescan.severity, count: state.rescan.count }]);
      assert.deepEqual(findings[0].reasons, state.rescan.reasons);
    });
  } else if (state.aim) {
    test(`state ${state.id}: a click that opens no tab leaves the page scan with no tab to report`, () => {
      assert.deepEqual(clickState(state, { opensTab: false }), []);
    });
  }

  if (state.download) {
    test(`state ${state.id}: the saved file is read by its extensions and raises no finding`, () => {
      const { url, filename, addressExtension, fileExtension, innerExtension, finding } = state.download;
      const observation = observeDownload({ url, filename });

      assert.deepEqual(observation, { addressExtension, fileExtension, innerExtension });
      assert.deepEqual(summary(collectFindings({ downloads: [observation] })), finding ? [finding] : []);
      // Nothing kept holds the name or the address.
      assert.ok(!JSON.stringify(observation).includes("sample") && !JSON.stringify(observation).includes("lab-note"));
    });
  }
}
