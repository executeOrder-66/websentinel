// Regression test over tests/fixtures/links-page.html's cases, which live in
// tests/fixtures/links-cases.js so the page and this test read the same
// definitions (decision 0018 §4, step 1; Lesson 11.2.1).
//
// Each group's links become fake elements under the page's own address and
// its <base>, the real scanner files record them, and the real link rules
// and risk engine score them. What the browser does on a click (a new tab,
// an opener, a redirect) is what the Brave check measures, against the
// predictions the page shows.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { loadScannerScripts, evaluate, fakeDocument } from "./helpers/content-script-sandbox.js";
import { collectFindings } from "../extension/detection/collect-findings.js";
import { calculateRisk } from "../extension/risk/risk-engine.js";
import { listedShortenerDomain } from "../extension/detection/shortened-link-rule.js";

const html = readFileSync(new URL("./fixtures/links-page.html", import.meta.url), "utf8");
const casesSource = readFileSync(new URL("./fixtures/links-cases.js", import.meta.url), "utf8");
const { LINK_GROUPS, LINK_FINDING_LABELS } = JSON.parse(
  JSON.stringify(vm.runInNewContext(`${casesSource}\n({ LINK_GROUPS, LINK_FINDING_LABELS })`))
);
const presentation = vm.createContext({});
vm.runInContext(readFileSync(new URL("../extension/popup/presentation.js", import.meta.url), "utf8"), presentation);
const POPUP_LABELS = JSON.parse(JSON.stringify(vm.runInContext("FINDING_TYPE_LABELS", presentation)));

const pageUrl = (group) => `http://localhost:8000/links-page.html?group=${group.id}`;
const isLink = (entry) => (entry.tag ?? "a") === "a";

// The group's scan: its links as fake elements, under its <base href> or
// <base target> if it has one, scanned by the real scanner files.
function scanGroup(group) {
  const url = pageUrl(group);
  const anchors = group.cases.filter(isLink).map((entry) => ({
    getAttribute: (name) => (Object.hasOwn(entry.attrs, name) ? entry.attrs[name] : null),
    hasAttribute: (name) => Object.hasOwn(entry.attrs, name),
    textContent: entry.text
  }));
  const baseURI = group.base?.href ? new URL(group.base.href, url).href : url;
  const bases = group.base?.target ? [{ getAttribute: (name) => (name === "target" ? group.base.target : null) }] : [];
  const sandbox = loadScannerScripts({ location: new URL(url), document: fakeDocument({ url, baseURI, anchors, bases }) });
  const links = evaluate(sandbox, "scanLinks()");
  const findings = collectFindings({ page: { host: "localhost:8000", protocol: "http:" }, links, forms: [] });
  return { links, findings, risk: calculateRisk(findings) };
}

// A record's fields, with links-cases.js's defaults filled in.
function expectedRecord(entry) {
  const { category, href, query = false, hash = false, credentials = false, target = null, rel = [], signals = ["explicit-port"] } = entry.record;
  // The target the browser uses (decision 0028): the raw one unless the case
  // says otherwise, as under a <base target>.
  const effectiveTarget = Object.hasOwn(entry.record, "effectiveTarget") ? entry.record.effectiveTarget : target;
  return { text: entry.text, category, href, query, hash, credentials, target, effectiveTarget, rel, signals };
}

function actualRecord(link) {
  return {
    text: link.text,
    category: link.destination.category,
    href: link.url?.href ?? null,
    query: link.url?.hasQuery ?? false,
    hash: link.url?.hasHash ?? false,
    credentials: link.url?.hasUrlCredentials ?? false,
    target: link.target,
    effectiveTarget: link.effectiveTarget,
    rel: link.rel,
    signals: link.signals.map((signal) => signal.type)
  };
}

test("the page loads the case definitions before its own script", () => {
  assert.ok(html.indexOf('src="links-cases.js"') < html.indexOf("const chosen ="));
});

test("the cases are the lesson's 45 links and one button, with seven added, under unique ids", () => {
  const cases = LINK_GROUPS.flatMap((group) => group.cases);
  const ids = cases.map((entry) => entry.id);
  assert.equal(new Set(ids).size, ids.length);
  const lessons = cases.filter((entry) => !entry.added);
  assert.equal(lessons.filter(isLink).length, 45);
  assert.deepEqual(lessons.filter((entry) => !isLink(entry)).map((entry) => entry.id), ["n11"]);
  assert.deepEqual(cases.filter((entry) => entry.added).map((entry) => entry.id), ["n12", "n13", "n14", "m3", "c1", "c2", "c3"]);
  for (const entry of cases.filter((c) => c.click)) {
    assert.equal(typeof entry.click.newTab, "boolean", entry.id);
    assert.deepEqual(Object.keys(entry.click.arrival), ["opener", "referrer", "windowName", "type", "redirectCount"], entry.id);
  }
});

test("the page's finding labels are the popup's", () => {
  for (const [type, label] of Object.entries(LINK_FINDING_LABELS)) assert.equal(label, POPUP_LABELS[type], type);
});

for (const group of LINK_GROUPS) {
  test(`group "${group.id}": every link's record is as predicted`, () => {
    const { links } = scanGroup(group);
    const withRecords = group.cases.filter(isLink);
    assert.equal(links.length, withRecords.length, "one record per <a>, none for a button");
    withRecords.forEach((entry, index) => assert.deepEqual(actualRecord(links[index]), expectedRecord(entry), entry.id));
  });

  test(`group "${group.id}": the popup's findings and score are as predicted`, () => {
    const { findings, risk } = scanGroup(group);
    assert.deepEqual(
      findings.map(({ type, severity, count }) => ({ type, severity, count })),
      group.findings
    );
    assert.equal(risk.score, group.score);
  });
}

// Decision 0038 §3e: the lab's short links are on go.localhost, which no real
// list of link-shortening services holds, so s1 to s5 stay without the
// shortened-link finding, as the group's predictions say.
test("the shortened address group gets no shortened-link finding: go.localhost isn't on the bundled list", () => {
  const group = LINK_GROUPS.find((entry) => entry.id === "short");
  assert.deepEqual(group.cases.map((entry) => entry.id), ["s1", "s2", "s3", "s4", "s5"]);
  const { findings } = scanGroup(group);
  assert.deepEqual(findings, []);
  for (const entry of group.cases) {
    assert.equal(listedShortenerDomain(new URL(entry.attrs.href).hostname), null, entry.id);
  }
  // Nor does any other group's link name a listed host.
  for (const other of LINK_GROUPS) {
    assert.ok(!scanGroup(other).findings.some((finding) => finding.type === "shortened-link"), other.id);
  }
});

// Lesson 11.2.1 §2: the query and fragment never reach the record. The
// markers are in the cases, so the search can find them.
test("no query or fragment marker reaches a record", () => {
  for (const group of LINK_GROUPS) {
    const scanned = JSON.stringify(scanGroup(group));
    assert.doesNotMatch(scanned, /QLAB|FLAB/, group.id);
  }
  assert.match(casesSource, /QLAB/);
  assert.match(casesSource, /FLAB/);
});

test("the two findings' reasons name what the page holds", () => {
  const byId = Object.fromEntries(LINK_GROUPS.map((group) => [group.id, group]));
  assert.deepEqual(scanGroup(byId.external).findings[0].reasons, [
    "The link goes to a numeric address (127.0.0.1) instead of a named site.",
    "The address names a port (8000), which ordinary site addresses usually don't."
  ]);
  // n12 and n13 give the same sentence, so it's kept once; n14 names its
  // window (decision 0028).
  assert.deepEqual(scanGroup(byId["new-tab"]).findings[0].reasons, [
    'The link opens elsewhere.localhost in a new tab and lets that site change what this tab shows. Browsers block this by default; this page turned it back on (rel="opener").',
    'The link opens elsewhere.localhost in a window named "other-window", and that site can change what this tab shows. Browsers block this by default only for target="_blank" links, and this link has no rel="noopener".'
  ]);
});

// Decision 0031: a name before a link's site. The name and password are on
// the page, and never reach a record or a finding.
test("the credentials group: no name or password reaches the scan, and the reasons name only the sites", () => {
  const credentials = LINK_GROUPS.find((group) => group.id === "credentials");
  const scanned = scanGroup(credentials);
  const text = JSON.stringify(scanned);
  for (const secret of ["bank.example", "PLAB", "visitor"]) {
    assert.match(casesSource, new RegExp(secret.replace(".", "\\.")));
    assert.ok(!text.includes(secret), `${secret} reaches the scan`);
  }
  const name = (host) => `The address has a user name or password before the site's name, ending in "@". The link goes to ${host}, not to whatever comes before the "@".`;
  assert.deepEqual(scanned.findings[0].reasons, [
    "The address names a port (8001), which ordinary site addresses usually don't.",
    name("elsewhere.localhost"),
    "The address names a port (8000), which ordinary site addresses usually don't.",
    name("localhost")
  ]);
});
