// Tests for extension/report/report.js -- the full-report page. Like the
// popup, it renders and must not compute.
//
// report.js is a classic script that reads the DOM, `location`, and
// chrome.storage.session at load time, so it runs here in a node:vm sandbox
// after ../popup/presentation.js, the way report.html loads them. The
// page's real rendering is checked by the browser smoke tests in
// docs/phases.md.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { EXTENSION_ROOT } from "./helpers/content-script-sandbox.js";
import { REPORT_SOURCES, texts, findAll, openReport } from "./helpers/report-page.js";
import { SCAN_KEY_PREFIX, scanKey } from "../extension/storage/scan-store.js";

const REPORT_HTML = readFileSync(path.join(EXTENSION_ROOT, "report/report.html"), "utf8");

function record(overrides = {}) {
  return {
    scannedAt: Date.UTC(2026, 9, 6, 12, 0, 0),
    page: { host: "localhost:8000", protocol: "http:" },
    counts: { elements: 300, links: 42, buttons: 7, forms: 13, iframes: 1 },
    findings: [
      {
        type: "new-tab-opener-access",
        severity: "low",
        score: 10,
        count: 1,
        reasons: ["The link opens partner.example in a new tab with rel=\"opener\"."]
      },
      {
        type: "suspicious-url-structure",
        severity: "high",
        score: 40,
        count: 3,
        reasons: ["The link isn't an ordinary web address: it starts with \"javascript:\".", "The address names a port (8080), which ordinary site addresses usually don't."]
      },
      {
        type: "sensitive-form-other-host",
        severity: "medium",
        score: 25,
        count: 6,
        reasons: ["The form declares a password field, and its action resolves to \"login.example\"."]
      }
    ],
    risk: {
      score: 75,
      contributions: [
        { type: "new-tab-opener-access", severity: "low", points: 10 },
        { type: "suspicious-url-structure", severity: "high", points: 40 },
        { type: "sensitive-form-other-host", severity: "medium", points: 25 }
      ]
    },
    ...overrides
  };
}

const UNAVAILABLE = /isn't available any more/;

test("the page reads the key the service worker writes", async () => {
  assert.equal(SCAN_KEY_PREFIX, "scan:");
  const { root, reads } = await openReport("?tab=7", { [scanKey(7)]: record() });

  assert.deepEqual(reads, [scanKey(7)]);
  assert.doesNotMatch(texts(root).join("\n"), UNAVAILABLE);
});

test("report.html loads presentation.js before report.js", () => {
  assert.ok(REPORT_HTML.indexOf("../popup/presentation.js") < REPORT_HTML.indexOf('src="report.js"'));
});

test("a stored scan renders the page, headline, counts, and every reason", async () => {
  const { root, document } = await openReport("?tab=7", { "scan:7": record() });
  const all = texts(root);

  assert.equal(document.title, "WebSentinel report: localhost:8000");
  assert.ok(all.includes("localhost:8000"));
  assert.ok(all.includes("Risk score: 75/100."));
  assert.deepEqual(
    findAll(root, "severity-badge severity-high").map((node) => node.textContent),
    ["Highest severity: High", "Severity: High"],
    "the headline's badge and the high finding's"
  );
  assert.ok(all.includes("Severity: Medium"));
  assert.ok(all.includes("Checked 300 parts of the page, including 42 links, 7 buttons, 13 forms and 1 embedded frame."));
  assert.ok(all.includes("The address names a port (8080), which ordinary site addresses usually don't."));
  assert.ok(all.includes("Found on 6 parts of this page."));
  assert.ok(all.some((text) => text.startsWith("Scanned ")));
});

test("a new-tab finding's count says tabs", async () => {
  const { root } = await openReport("?tab=7", {
    "scan:7": record({
      findings: [
        {
          type: "new-tab-after-press",
          severity: "low",
          score: 10,
          count: 1,
          reasons: ["That click was on a link that opens in this same tab."]
        }
      ]
    })
  });

  assert.ok(texts(root).includes("Seen for 1 new tab."));
});

test("findings are listed highest severity first", async () => {
  const { root } = await openReport("?tab=7", { "scan:7": record() });

  assert.deepEqual(
    findAll(root, "finding-type").map((node) => node.textContent),
    [
      "Unusual link address",
      "Password or payment form sends to another site",
      "Link lets the new tab redirect this page"
    ]
  );
});

test("the score breakdown shows each type's points and the cap", async () => {
  const capped = record({
    risk: {
      score: 100,
      contributions: [
        { type: "suspicious-url-structure", severity: "high", points: 40 },
        { type: "unencrypted-form-submission", severity: "high", points: 40 },
        { type: "sensitive-form-other-host", severity: "medium", points: 25 }
      ]
    }
  });
  const { root } = await openReport("?tab=7", { "scan:7": capped });
  const plain = await openReport("?tab=7", { "scan:7": record() });

  assert.ok(texts(root).includes("Unusual link address (High): 40 points"));
  assert.equal(findAll(root, "score-total")[0].textContent, "Total: 105 points, capped at 100.");
  assert.equal(findAll(plain.root, "score-total")[0].textContent, "Total: 75 points.");
});

// Hard boundary #4, as in the popup.
test("a scan with no findings says so without calling the page safe", async () => {
  const empty = record({ findings: [], risk: { score: 0, contributions: [] } });
  const { root } = await openReport("?tab=7", { "scan:7": empty });
  const all = texts(root);

  assert.ok(all.includes("Risk score: 0/100."));
  assert.ok(all.some((text) => /doesn't mean the page is safe/.test(text)));
  assert.equal(findAll(root, "score-total")[0].textContent, "Total: 0 points.");
});

test("a missing, malformed, or unreadable report says it's no longer available", async () => {
  const cases = [
    await openReport("?tab=7", {}),
    await openReport("?tab=7", { "scan:7": { findings: "nope" } }),
    await openReport("?tab=7", { "scan:7": record({ risk: { score: "high" } }) }),
    await openReport("?tab=7", { "scan:7": record() }, { getFails: true })
  ];

  for (const { root } of cases) {
    assert.match(texts(root).join("\n"), UNAVAILABLE);
  }
});

test("a bad tab id in the address doesn't touch storage", async () => {
  for (const search of ["", "?tab=", "?tab=abc", "?tab=-1", "?tab=1.5", "?tab=1e3", "?tab=7&tab=8x"]) {
    const { root, reads } = await openReport(search, { "scan:7": record() });

    if (search === "?tab=7&tab=8x") {
      // URLSearchParams.get returns the first value; "7" is valid.
      assert.deepEqual(reads, ["scan:7"]);
      continue;
    }
    assert.deepEqual(reads, [], search);
    assert.match(texts(root).join("\n"), UNAVAILABLE, search);
  }
});

// Lesson 9.4.1 §9: page-derived text is rendered with textContent, never as
// HTML. The fake DOM has no innerHTML, so check the source as well.
test("the report never inserts HTML", () => {
  assert.doesNotMatch(REPORT_SOURCES[1], /innerHTML|outerHTML|insertAdjacentHTML|document\.write/);
});

// The popup and the report both show severity through describeSeverity(),
// so they can't drift apart.
test("severity reads the same everywhere, and an unknown value isn't hidden", () => {
  const context = vm.createContext({});
  vm.runInContext(REPORT_SOURCES[0], context);

  assert.deepEqual(
    ["high", "medium", "low", "critical"].map((value) => vm.runInContext(`describeSeverity(${JSON.stringify(value)})`, context)),
    ["High", "Medium", "Low", "critical"]
  );
});

// Decided 2026-10-18: severity as a coloured badge with the level written
// in it. Yellow, orange, red; no green (hard boundary #4: a finding isn't a
// sign that something is fine).
test("each severity has its own badge colour, none of them green, and unknown is grey", async () => {
  const context = vm.createContext({
    document: {
      createElement: () => {
        const declarations = {};
        return { className: "", textContent: "", style: { declarations, setProperty: (name, value) => (declarations[name] = value) } };
      }
    }
  });
  vm.runInContext(REPORT_SOURCES[0], context);
  const badge = (severity) => vm.runInContext(`createSeverityBadge(${JSON.stringify(severity)})`, context);

  const colours = ["low", "medium", "high"].map((severity) => badge(severity).style.declarations.background);
  assert.deepEqual(colours, ["#fbc02d", "#ef6c00", "#c62828"]);
  assert.equal(new Set(colours).size, 3);
  for (const hex of colours) {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    assert.ok(!(g > r && g > b), `${hex} is green`);
  }
  assert.equal(badge("high").textContent, "Severity: High");
  assert.equal(badge("critical").className, "severity-badge severity-unknown");
  assert.equal(badge("critical").textContent, "Severity: critical");
});

test("each finding in the report carries its kind's context line", async () => {
  const { root } = await openReport("?tab=7", { "scan:7": record() });
  const contexts = findAll(root, "finding-context").map((node) => node.textContent);

  assert.equal(contexts.length, 3);
  assert.ok(contexts.includes("Addresses like this can be used to disguise where a link goes, though some ordinary services use them too."));
});

// Decision 0019: a reason quoting a file name with a direction override, a
// lookalike letter and a terminal escape. Each is built from its code
// point, so this file holds none raw.
test("a reason's hidden and lookalike characters are drawn as codes, with one note under the findings", async () => {
  const fromCode = (code) => String.fromCodePoint(code);
  const names = [`report${fromCode(0x202e)}cod.pdf.exe`, `p${fromCode(0x430)}ypal.pdf.exe`, `${fromCode(0x1b)}[31mred.pdf.exe`];
  const download = {
    type: "download-indicator-link",
    severity: "medium",
    score: 25,
    count: 3,
    reasons: names.map((name) => `The suggested file name "${name}" ends in ".exe".`)
  };
  const stored = record({ findings: [...record().findings, download] });
  const { root } = await openReport("?tab=7", { "scan:7": stored });

  const reasons = findAll(root, "finding-reasons").flatMap((list) => list.children.map((item) => item.textContent));
  for (const name of ["report[U+202E]cod.pdf.exe", "p[U+0430]ypal.pdf.exe", "[U+001B][31mred.pdf.exe"]) {
    assert.ok(reasons.includes(`The suggested file name "${name}" ends in ".exe".`), name);
  }
  assert.ok(reasons.every((reason) => /^[\x20-\x7e]*$/.test(reason)), "no reason holds a raw character outside printable ASCII");
  assert.deepEqual(
    findAll(root, "codes-note").map((node) => node.textContent),
    ["Characters outside plain ASCII are written as their Unicode code point, so hidden and lookalike characters show."]
  );
  const findings = findAll(root, "findings")[0];
  assert.equal(findings.children.at(-1).className, "codes-note", "the note is the findings section's last line");
});

test("ASCII reasons are drawn as they are, with no note", async () => {
  const { root } = await openReport("?tab=7", { "scan:7": record() });
  const reasons = findAll(root, "finding-reasons").flatMap((list) => list.children.map((item) => item.textContent));
  assert.deepEqual([...reasons].sort(), record().findings.flatMap((finding) => finding.reasons).sort());
  assert.deepEqual(findAll(root, "codes-note"), []);
});
