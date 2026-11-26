// Unit tests for extension/detection/form-new-tab-opener-rule.js (decision
// 0032, flag F30): a form that opens the page it sends to with access back
// to this one. The cases follow the Brave measurement in decision 0032 §2,
// in form-scanner.js's observation shape.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { detectFormNewTabOpenerAccess } from "../extension/detection/form-new-tab-opener-rule.js";
import { collectFindings, FORM_RULES } from "../extension/detection/collect-findings.js";

const OTHER = { category: "cross-origin", isHttp: true, sameOrigin: false };
const SAME = { category: "same-origin", isHttp: true, sameOrigin: true };

function submission({ target = null, action = "https://partner.example/s", destination = OTHER, method = "get", viaSubmitButton = false, targetsFrame = false } = {}) {
  return { action, method, destination, effectiveTarget: target, targetsFrame, viaSubmitButton };
}
function form({ rel = [], targets = [submission()] } = {}) {
  return { action: targets[0]?.action ?? null, method: "get", target: "", rel, destination: OTHER, submitters: [], submissionTargets: targets };
}

const BLANK_REASON = (host, sends = `The form sends what's typed into it to ${host}`) =>
  `${sends} in a new tab and lets that site change what this tab shows. Browsers block this by default; this page turned it back on (rel="opener").`;
const NAMED_REASON = (host, name, sends = `The form sends what's typed into it to ${host}`) =>
  `${sends} in a window named "${name}", and that site can change what this tab shows. Browsers block this by default only for target="_blank", and this form has no rel="noopener".`;

test("the rule is one of the form rules", () => {
  assert.ok(FORM_RULES.includes(detectFormNewTabOpenerAccess));
});

test("_blank with rel=opener, in any case, is a low finding with the new-tab reason", () => {
  for (const target of ["_blank", "_BLANK"]) {
    const result = detectFormNewTabOpenerAccess(form({ rel: ["opener"], targets: [submission({ target })] }));
    assert.equal(result.type, "form-new-tab-opener-access");
    assert.equal(result.severity, "low");
    assert.equal(result.score, 10);
    assert.deepEqual(result.reasons, [BLANK_REASON("partner.example")]);
  }
});

test("plain _blank, and a named window with noopener or noreferrer, give nothing", () => {
  assert.equal(detectFormNewTabOpenerAccess(form({ targets: [submission({ target: "_blank" })] })), null);
  for (const rel of [["noopener"], ["noreferrer"], ["opener", "noopener"]]) {
    assert.equal(detectFormNewTabOpenerAccess(form({ rel, targets: [submission({ target: "pay-window" })] })), null, rel.join(" "));
  }
});

test("a named window keeps access back and is reported with its name", () => {
  const result = detectFormNewTabOpenerAccess(form({ targets: [submission({ target: "pay-window" })] }));
  assert.deepEqual(result.reasons, [NAMED_REASON("partner.example", "pay-window")]);
});

test("a button's formtarget is reported as the button's", () => {
  const result = detectFormNewTabOpenerAccess(
    form({ targets: [submission({ target: null }), submission({ target: "pay-window", viaSubmitButton: true })] })
  );
  assert.deepEqual(result.reasons, [NAMED_REASON("partner.example", "pay-window", "One of the form's buttons sends it to partner.example")]);
});

test("a target naming a frame on this page, this same site, a dialog or another scheme give nothing", () => {
  assert.equal(detectFormNewTabOpenerAccess(form({ targets: [submission({ target: "pay-frame", targetsFrame: true })] })), null);
  assert.equal(detectFormNewTabOpenerAccess(form({ targets: [submission({ target: "pay-window", destination: SAME })] })), null);
  assert.equal(detectFormNewTabOpenerAccess(form({ targets: [submission({ target: "pay-window", method: "dialog" })] })), null);
  const mail = submission({ target: "pay-window", action: "mailto:someone@partner.example", destination: { category: "special-scheme", isHttp: false, sameOrigin: false } });
  assert.equal(detectFormNewTabOpenerAccess(form({ targets: [mail] })), null);
});

test("_self, _parent, _top and no target keep the page in this tab", () => {
  for (const target of [null, "", "_self", "_Parent", "_TOP"]) {
    assert.equal(detectFormNewTabOpenerAccess(form({ rel: ["opener"], targets: [submission({ target })] })), null, String(target));
  }
});

test("several submissions give one finding with a reason each", () => {
  const result = detectFormNewTabOpenerAccess(
    form({
      rel: ["opener"],
      targets: [submission({ target: "_blank" }), submission({ target: "pay-window", action: "https://collector.example/p", viaSubmitButton: true })]
    })
  );
  assert.deepEqual(result.reasons, [
    BLANK_REASON("partner.example"),
    NAMED_REASON("collector.example", "pay-window", "One of the form's buttons sends it to collector.example")
  ]);
});

test("an observation from before decision 0032 is not a crash, and gives nothing", () => {
  assert.equal(detectFormNewTabOpenerAccess({ action: "https://partner.example/s", target: "pay-window", destination: OTHER }), null);
  assert.equal(detectFormNewTabOpenerAccess(undefined), null);
});

test("the pipeline reports it beside the form rules, in the page scan", () => {
  const findings = collectFindings({ page: { host: "localhost:8000", protocol: "http:" }, links: [], forms: [form({ targets: [submission({ target: "pay-window" })] })] });
  assert.deepEqual(findings.map(({ type, severity, count }) => [type, severity, count]), [["form-new-tab-opener-access", "low", 1]]);
});
