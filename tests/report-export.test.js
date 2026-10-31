// Tests for extension/report/report-export.js, "Copy or save this report" on
// the full report page (decision 0015 §5), on the fake page with the real
// presentation.js and a fake chrome; and for the page's own policy.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolveObjectURL } from "node:buffer";
import vm from "node:vm";
import { fakePage, loadPage } from "./helpers/fake-page.js";
import { SCAN_EXPORT_NOTICE, EXPORT_MESSAGES } from "../extension/dashboard/export-controls.js";

const ROOT = new URL("../extension/", import.meta.url);
const MODULE = new URL("report/report-export.js", ROOT).href;
const PRESENTATION = readFileSync(new URL("popup/presentation.js", ROOT), "utf8");

const RECORD = {
  scannedAt: 1,
  page: { host: "shop.example", protocol: "https:" },
  counts: { elements: 40, links: 5, buttons: 2, forms: 1, iframes: 0 },
  findings: [{ type: "text-destination-mismatch", severity: "medium", count: 1, reasons: ['The link text says "paypal.com", but the link goes to www.evil.example.'] }],
  risk: { score: 25, contributions: [{ type: "text-destination-mismatch", severity: "medium", points: 25 }] }
};

async function openPage({ search = "?tab=9", stored = { "scan:9": RECORD } } = {}) {
  const page = fakePage({ "report-export": "section", announce: "p" });
  const presentation = vm.createContext({ document: page.document });
  vm.runInContext(PRESENTATION, presentation);
  const reads = [];
  const writes = [];
  const module = await loadPage(MODULE, {
    document: page.document,
    location: { search },
    chrome: {
      storage: {
        session: {
          get: async (key) => {
            reads.push(key);
            return key in stored ? { [key]: structuredClone(stored[key]) } : {};
          }
        }
      }
    },
    navigator: { clipboard: { writeText: async (text) => writes.push(text) } },
    FINDING_TYPE_LABELS: vm.runInContext("FINDING_TYPE_LABELS", presentation),
    describeFindingContext: presentation.describeFindingContext,
    describeDownloadChecks: presentation.describeDownloadChecks
  });
  await module.exportShown;
  const section = page.byId["report-export"];
  const find = (predicate) => section.descendants().find(predicate);
  return {
    page,
    section,
    reads,
    writes,
    button: (text) => find((node) => node.tagName === "BUTTON" && node.textContent === text),
    radio: (value) => find((node) => node.tagName === "INPUT" && node.value === value),
    announced: () => page.byId.announce.textContent
  };
}

test("for a stored scan: a format choice, Copy and Save, and the notice for page text", async () => {
  const view = await openPage();
  assert.equal(view.section.hidden, false);
  assert.deepEqual(view.reads, ["scan:9"], "only this tab's scan");
  assert.match(view.section.text, /Copy or save this report/);
  assert.deepEqual(["text", "markdown", "pdf"].map((value) => Boolean(view.radio(value))), [true, true, true]);
  assert.equal(view.radio("text").checked, true);
  assert.ok(view.button("Copy report text") && view.button("Save report file"));
  assert.ok(view.section.text.includes(SCAN_EXPORT_NOTICE));
});

test("Copy writes the Page Scan Report; a new format changes what's copied, and keeps focus", async () => {
  const view = await openPage();
  await view.button("Copy report text").dispatch("click");
  assert.ok(view.writes[0].startsWith("Page Scan Report\n================\n"));
  assert.ok(view.writes[0].includes("  - Site: shop[.]example\n"));
  assert.ok(view.writes[0].includes("www[.]evil[.]example"), "page text prepared");
  assert.equal(view.announced(), EXPORT_MESSAGES.copied);

  const markdown = view.radio("markdown");
  markdown.checked = true;
  await markdown.dispatch("change");
  assert.equal(view.page.focused?.dataset.focusKey, "report-format:markdown");
  assert.equal(view.announced(), "The report will be saved as Markdown.");
  assert.doesNotMatch(view.section.text, /copied to the clipboard/, "the old sentence went with the old choice");
  await view.button("Copy report text").dispatch("click");
  assert.ok(view.writes[1].startsWith("# Page Scan Report\n"));
  assert.ok(view.writes[1].includes("- **Site:** shop\\[\\.\\]example"));
});

test("Save hands the browser websentinel-page-scan, built from the stored scan", async () => {
  const view = await openPage();
  const pdf = view.radio("pdf");
  pdf.checked = true;
  await pdf.dispatch("change");
  await view.button("Save report file").dispatch("click");
  const [click] = view.page.clicks;
  assert.equal(click.download, "websentinel-page-scan.pdf");
  const saved = await resolveObjectURL(click.href).text();
  assert.ok(saved.startsWith("%PDF-1.4\n") && saved.includes("(Page Scan Report) Tj"));
  assert.equal(view.announced(), EXPORT_MESSAGES.saveStarted);
});

test("no stored scan, or no tab in the address: the section stays hidden", async () => {
  assert.equal((await openPage({ stored: {} })).section.hidden, true);
  for (const search of ["", "?tab=abc", "?tab=-1", "?tab=1e3", "?other=9"]) {
    const view = await openPage({ search });
    assert.equal(view.section.hidden, true, search);
    assert.deepEqual(view.reads, [], `${search}: nothing read`);
  }
  assert.equal((await openPage({ stored: { "scan:9": ["not", "a", "record"] } })).section.hidden, true);
});

test("the page carries the dashboard's policy, a live region, and loads the module after presentation.js", () => {
  const html = readFileSync(new URL("report/report.html", ROOT), "utf8");
  assert.match(html, /http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'none'; form-action 'none'; base-uri 'none'"/);
  assert.equal((html.match(/<script(?![^>]*\bsrc=)/g) ?? []).length, 0, "no inline script");
  assert.doesNotMatch(html, /\sstyle=|\son[a-z]+=/i, "no inline style or handler");
  assert.ok(html.indexOf('src="../popup/presentation.js"') < html.indexOf('type="module" src="report-export.js"'));
  assert.match(html, /<p id="announce" class="visually-hidden" role="status"><\/p>/);
  assert.match(html, /<section id="report-export" class="report-export" aria-labelledby="export-heading" hidden><\/section>/);
});

test("the module reads only the stored scan: no network, HTML sink, storage write or listener", () => {
  const source = readFileSync(new URL("report/report-export.js", ROOT), "utf8").replace(/\/\/.*$/gm, "");
  for (const [what, pattern] of [
    ["an HTML sink", /\.(innerHTML|outerHTML)\b|insertAdjacentHTML|document\.write/],
    ["a network call", /\bfetch\(|XMLHttpRequest|WebSocket|sendBeacon|EventSource/],
    ["a storage write", /storage\.(session|local|sync)\.(set|remove|clear)\b/],
    ["a message listener", /onMessage|onConnect|runtime\.connect/],
    ["the clipboard or a blob directly", /navigator\.clipboard|createObjectURL|new Blob/]
  ]) {
    assert.doesNotMatch(source, pattern, what);
  }
  assert.deepEqual([...new Set(source.match(/chrome\.[a-zA-Z]+\.[a-zA-Z]+/g))], ["chrome.storage.session"]);
});
