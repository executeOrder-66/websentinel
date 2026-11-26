// Regression test over tests/fixtures/smoke-page.html -- the same page used
// for the manual browser smoke tests recorded in docs/phases.md.
//
// Runs the real scanner files (loaded as classic scripts in manifest order),
// the real collectFindings(), and the real risk engine over the fixture's own
// links, and asserts what the popup showed in Brave on 2026-09-29. The
// fixture's expected popup and full-report boxes describe the same numbers for a human; if a
// change moves one, update both.
//
// The page URL is fixed at http://localhost:8000/smoke-page.html, where the
// manual test serves it. That matters: relative links pick up the port,
// which the explicit-port heuristic reports.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  loadScannerScripts,
  evaluate,
  parseElements,
  parseForms,
  fakeDocument,
  FakeHTMLFormElement
} from "./helpers/content-script-sandbox.js";
import { collectFindings, LINK_RULES, FORM_RULES } from "../extension/detection/collect-findings.js";
import { detectSuspiciousUrlStructure } from "../extension/detection/url-structure-rule.js";
import { calculateRisk } from "../extension/risk/risk-engine.js";

const PAGE_URL = "http://localhost:8000/smoke-page.html";
const html = readFileSync(new URL("./fixtures/smoke-page.html", import.meta.url), "utf8");
const anchors = parseElements(html, "a");
const { forms: formElements, controls } = parseForms(html, { baseURI: PAGE_URL, documentURL: PAGE_URL });
const page = { host: "localhost:8000", protocol: "http:" };

const sandbox = loadScannerScripts({
  HTMLFormElement: FakeHTMLFormElement,
  location: new URL(PAGE_URL),
  document: fakeDocument({ url: PAGE_URL, anchors, forms: formElements, controls })
});

const links = evaluate(sandbox, "scanLinks()");
const forms = evaluate(sandbox, "scanForms()");
const findings = collectFindings({ page, links, forms });
const risk = calculateRisk(findings);

test("the scanner sees every link and form on the fixture page", () => {
  assert.equal(links.length, 40);
  assert.equal(forms.length, 16);
});

test("findings match what the popup showed, type by type", () => {
  assert.deepEqual(
    findings.map(({ type, severity, count, reasons }) => ({
      type,
      severity,
      count,
      reasonCount: reasons.length
    })),
    [
      { type: "suspicious-url-structure", severity: "high", count: 3, reasonCount: 4 },
      { type: "text-destination-mismatch", severity: "medium", count: 3, reasonCount: 3 },
      { type: "download-indicator-link", severity: "medium", count: 2, reasonCount: 2 },
      { type: "new-tab-opener-access", severity: "low", count: 2, reasonCount: 2 },
      { type: "unencrypted-form-submission", severity: "high", count: 3, reasonCount: 5 },
      { type: "sensitive-form-other-host", severity: "medium", count: 8, reasonCount: 8 }
    ]
  );
});

test("the score caps at 100 from a raw total of 165", () => {
  assert.equal(findings.reduce((total, finding) => total + finding.score, 0), 165);
  assert.equal(risk.score, 100);
});

test("the lookalike and double-extension cases produce their specific reasons", () => {
  const byType = Object.fromEntries(findings.map((finding) => [finding.type, finding]));

  assert.ok(
    byType["text-destination-mismatch"].reasons.includes(
      'The link text says "paypal.com", but the link goes to paypal.com.evil.example.'
    )
  );
  assert.deepEqual(byType["download-indicator-link"].reasons, [
    'The file name "invoice.pdf.exe" ends in ".exe", which is a program or installer, though the ".pdf" before it makes it look like a document.',
    'The suggested file name "statement.pdf.exe" ends in ".exe", which is a program or installer, though the ".pdf" before it makes it look like a document.'
  ]);
});

// Checked link by link rather than inferred from the totals above: a control
// that started firing could otherwise hide behind a finding type that was
// already present.
test("no control link trips any rule", () => {
  const controls = anchors
    .map((anchor, index) => ({ anchor, link: links[index] }))
    .filter(({ anchor }) => anchor.hasAttribute("data-control"));

  // 30 since decision 0028 moved the named-target link into Group 4.
  assert.equal(controls.length, 30);

  for (const { link } of controls) {
    for (const rule of LINK_RULES) {
      assert.equal(
        rule(link),
        null,
        `${rule.name} fired on control link ${JSON.stringify(link.text)}`
      );
    }
  }
});

// The page says each single-signal control "fires as a signal" and alone
// gives no finding. Their hosts are reserved names (decision 0018 §2), so
// this pins that each still trips exactly its one signal.
test("each single-signal control trips exactly its signal", () => {
  const byText = (text) => links.find((link) => link.text === text);
  const expected = [
    ["mailto: destination", ["special-url-scheme"]],
    ["punycode hostname", ["punycode-hostname"]],
    ["deeply nested subdomain", ["deep-hostname"]],
    ["unusually long hostname", ["long-hostname"]]
  ];
  for (const [text, signals] of expected) {
    assert.deepEqual(byText(text)?.signals.map((signal) => signal.type), signals, text);
  }
});

test("the WordPress-style form is read by its real action, not its hidden field", () => {
  const byType = Object.fromEntries(findings.map((finding) => [finding.type, finding]));

  assert.ok(forms.some((form) => form.action === "https://accounts.example/login"));
  assert.ok(
    byType["sensitive-form-other-host"].reasons.includes(
      'The form has a field marked for a password, and it sends to accounts.example, not to this site (localhost).'
    )
  );
});

test("no control form trips any form rule", () => {
  const controls = formElements
    .map((element, index) => ({ element, form: forms[index] }))
    .filter(({ element }) => element.hasAttribute("data-control"));

  assert.equal(controls.length, 8);

  for (const { form } of controls) {
    for (const rule of FORM_RULES) {
      assert.equal(rule(form, { page }), null, `${rule.name} fired on control form ${form.action}`);
    }
  }
});

// Lesson 10.11.2 §5: a field a "show password" toggle switched to
// type="text" is still declared by its autocomplete.
test("a password field declared only by autocomplete is caught", () => {
  const byType = Object.fromEntries(findings.map((finding) => [finding.type, finding]));

  assert.ok(
    byType["sensitive-form-other-host"].reasons.includes(
      'The form has a field marked for a password, and it sends to signin.example, not to this site (localhost).'
    )
  );
});

// Lesson 10.11.3 §5: payment-card and one-time-code fields count too
// (added 2026-10-09). The hidden cc-number input is a control.
test("payment-card and one-time-code forms are caught by the form rules", () => {
  const byType = Object.fromEntries(findings.map((finding) => [finding.type, finding]));

  assert.deepEqual(byType["sensitive-form-other-host"].reasons.slice(-2), [
    'The form has a field marked for a card number, and it sends to pay.example, not to this site (localhost).',
    'The form has a field marked for a one-time code, and it sends to verify.example, not to this site (localhost).'
  ]);
  assert.deepEqual(byType["unencrypted-form-submission"].reasons.slice(-2), [
    "The form sends what's typed into it to verify.example over an unencrypted connection (http:).",
    "The form has a field marked for a one-time code."
  ]);
  assert.equal(JSON.stringify(findings).includes("hidden-card.example"), false);
});

// The three formaction routes around the form rules: a button inside the
// form, an image input (absent from `elements`), and a button outside the
// form linked by form="...".
test("submit buttons that redirect a form are caught by both form rules", () => {
  const byType = Object.fromEntries(findings.map((finding) => [finding.type, finding]));
  const otherHost = byType["sensitive-form-other-host"].reasons;

  assert.ok(
    byType["unencrypted-form-submission"].reasons.includes(
      "One of the form's buttons sends it to collector.example over an unencrypted connection (http:)."
    )
  );
  for (const host of ["collector.example", "images.example", "detached.example"]) {
    assert.ok(
      otherHost.includes(
        `The form has a field marked for a password, and one of its buttons sends it to ${host}, not to this site (localhost).`
      ),
      `missing the submit-button reason for ${host}`
    );
  }
});

// The page's console check, run here too: the fixture carries tokens in a
// link's query and fragment and a form's action, and none may survive into
// the observations (hard boundary #1; Lesson 10.4.1 §3).
test("the fixture's tokens don't reach the scan result", () => {
  assert.equal(JSON.stringify({ links, forms }).includes("SECRET"), false);
});

// The URL-structure tuning (2026-10-03): only code-running javascript: links
// and multi-signal destinations are reported, and code hidden after "?" in a
// placeholder is still caught.
test("the URL-structure finding is exactly the two script links and the IP-with-port link", () => {
  const urlFindingLinks = links.filter((link) => detectSuspiciousUrlStructure(link) !== null);

  assert.deepEqual(
    urlFindingLinks.map((link) => link.text),
    [
      "javascript: link that runs code",
      "javascript: placeholder with code hidden after ?",
      "raw IP host with port"
    ]
  );
  assert.deepEqual(
    findings.find((finding) => finding.type === "suspicious-url-structure").reasons,
    [
      "The link isn't an ordinary web address: it starts with \"javascript:\".",
      "Clicking it would run code on this page instead of opening a page.",
      "The link goes to a numeric address (127.0.0.1) instead of a named site.",
      "The address names a port (8080), which ordinary site addresses usually don't."
    ]
  );
});
