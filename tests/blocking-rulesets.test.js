// Tests over the committed filter-list rulesets (decision 0005): they are
// exactly what the converter makes from the committed sources, they fit
// Chrome's limits, and the manifest, ledger and licence notice agree.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { LISTS, convertList, convertHiding, hidingStylesheet, allowRuleIds, STATIC_RULE_BUDGET, DOMAINS_PER_RULE } from "../tools/filter-lists/convert.js";
import { urlFilterRegex } from "./helpers/rule-matcher.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (file) => readFileSync(path.join(ROOT, file), "utf8");
const manifest = JSON.parse(read("extension/manifest.json"));
const committedReport = JSON.parse(read("extension/blocking/conversion-report.json"));
const rulesets = Object.fromEntries(
  LISTS.map((list) => [list.id, JSON.parse(read(`extension/blocking/rules/${list.id}.json`))])
);

test("each committed ruleset is exactly the converter's output for its committed source", () => {
  for (const list of LISTS) {
    const { rules, report } = convertList(read(`tools/filter-lists/sources/${list.source}`));

    assert.deepEqual(rulesets[list.id], rules, `${list.id}: rerun node tools/filter-lists/convert.js`);
    assert.deepEqual(committedReport.lists[list.id], { title: list.title, covers: list.covers, source: list.source, ...report });
  }
  assert.equal(committedReport.domainsPerRule, DOMAINS_PER_RULE);
});

test("the rulesets fit Chrome's guaranteed static rules, with no regular expressions", () => {
  const total = Object.values(rulesets).reduce((sum, rules) => sum + rules.length, 0);

  assert.equal(total, committedReport.totalRules);
  assert.ok(total <= STATIC_RULE_BUDGET, `${total} > ${STATIC_RULE_BUDGET}`);
  for (const rules of Object.values(rulesets)) {
    assert.equal(rules.filter((rule) => rule.condition.regexFilter).length, 0);
  }
});

test("every rule is well formed for Chrome", () => {
  for (const [id, rules] of Object.entries(rulesets)) {
    rules.forEach((rule, index) => {
      const where = `${id} rule ${rule.id}`;

      assert.equal(rule.id, index + 1, where);
      assert.equal(rule.priority, 1, where);
      assert.ok(["block", "allow"].includes(rule.action.type), where);

      const { urlFilter, requestDomains, resourceTypes, excludedResourceTypes } = rule.condition;
      if (urlFilter !== undefined) {
        assert.ok(urlFilter.length > 0 && /^[\x21-\x7e]+$/.test(urlFilter) && !urlFilter.startsWith("||*"), where);
        assert.doesNotThrow(() => urlFilterRegex(urlFilter), where);
      }
      if (requestDomains !== undefined) {
        assert.ok(requestDomains.length > 0 && requestDomains.length <= DOMAINS_PER_RULE, where);
        assert.ok(requestDomains.every((domain) => /^[a-z0-9.-]+$/.test(domain)), where);
      }
      assert.ok(!(resourceTypes && excludedResourceTypes), `${where}: both type lists`);
      assert.ok(!resourceTypes || resourceTypes.length > 0, where);
    });
  }
});

test("the manifest declares the permission and both rulesets, enabled", () => {
  assert.ok(manifest.permissions.includes("declarativeNetRequest"));
  assert.deepEqual(
    manifest.declarative_net_request.rule_resources,
    LISTS.map((list) => ({ id: list.id, enabled: true, path: `blocking/rules/${list.id}.json` }))
  );
  for (const resource of manifest.declarative_net_request.rule_resources) {
    assert.ok(existsSync(path.join(ROOT, "extension", resource.path)), resource.path);
  }
});

// CLAUDE.md hard boundary #3: every permission traces to a feature, in the
// ledger, in the same commit.
test("the permission ledger has a row for declarativeNetRequest", () => {
  const ledger = read("docs/architecture.md");
  assert.match(ledger, /\| `declarativeNetRequest` \|/);
});

test("the licence notice names the sources, their versions, the authors and the licence", () => {
  const notice = read("extension/blocking/LICENSE-filter-lists.md");

  assert.match(notice, /The EasyList authors/);
  assert.match(notice, /Creative Commons\s+Attribution-ShareAlike 3\.0 Unported/);
  // Every file made from the lists is named, pop-up rules included (decision 0009).
  for (const file of ["rules/", "hiding/", "popup-rules.json", "conversion-report.json"]) {
    assert.ok(notice.includes(`\`${file}\``), file);
  }
  for (const list of LISTS) {
    assert.ok(notice.includes(`rules/${list.id}.json`), list.id);
    assert.ok(notice.includes(committedReport.lists[list.id].version), `${list.id} version`);
  }
});

// Element hiding (decision 0006): the committed files are exactly the
// converter's output, and the report agrees.
test("the committed hiding files are exactly the converter's output", () => {
  const hiding = convertHiding(
    Object.fromEntries(LISTS.map((list) => [list.id, read(`tools/filter-lists/sources/${list.source}`)]))
  );

  assert.equal(read("extension/blocking/hiding/generic-indexed.css"), hidingStylesheet(hiding.indexed));
  assert.equal(read("extension/blocking/hiding/generic-unindexed.css"), hidingStylesheet(hiding.unindexed));
  assert.deepEqual(JSON.parse(read("extension/blocking/hiding/sites.json")), hiding.sites);
  assert.deepEqual(JSON.parse(read("extension/blocking/hiding/exception-sites.json")), hiding.exceptionSites);
  assert.deepEqual(committedReport.hiding, {
    lists: hiding.reports,
    genericIndexed: hiding.indexed.length,
    genericUnindexed: hiding.unindexed.length,
    sites: Object.keys(hiding.sites).length,
    siteSelectors: Object.values(hiding.sites).reduce((sum, selectors) => sum + selectors.length, 0),
    exceptionSites: hiding.exceptionSites.length
  });
});

test("the Guardian's empty ad box is covered by the generic stylesheet", () => {
  const css = read("extension/blocking/hiding/generic-indexed.css");
  for (const selector of [".top-banner-ad-container", ".ad-slot-container"]) {
    assert.ok(css.includes(`\n${selector} { display: none !important; }\n`), selector);
  }
});

test("the manifest has the scripting permission, and the ledger a row for it", () => {
  assert.ok(manifest.permissions.includes("scripting"));
  assert.match(read("docs/architecture.md"), /\| `scripting` \|/);
});

// Decision 0006 §3: added only because Brave refused scripting without it
// (2026-10-16), with a ledger row saying what it adds.
test("host_permissions is <all_urls> and nothing more, with a ledger row", () => {
  assert.deepEqual(manifest.host_permissions, ["<all_urls>"]);
  assert.match(read("docs/architecture.md"), /\| `host_permissions: \["<all_urls>"\]` \|/);
});

// Phase 12's summary leaves the lists' allow rules out of its count.
test("allow-rules.json lists exactly each ruleset's allow rules", () => {
  const allowRules = JSON.parse(read("extension/blocking/allow-rules.json"));

  assert.deepEqual(Object.keys(allowRules), LISTS.map((list) => list.id));
  for (const list of LISTS) {
    assert.deepEqual(allowRules[list.id], allowRuleIds(rulesets[list.id]), list.id);
    assert.ok(allowRules[list.id].length > 0, list.id);
  }
});

test("the manifest has activeTab, and the ledger a row for it", () => {
  assert.ok(manifest.permissions.includes("activeTab"));
  assert.match(read("docs/architecture.md"), /\| `activeTab` \|/);
});
