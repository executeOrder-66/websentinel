// Regression test over tests/fixtures/blocking-page.html: each file the
// page requests is blocked, or not, by the committed rulesets as the page
// says. Matching uses tests/helpers/rule-matcher.js, a model of Chrome's
// documented matching; the Brave smoke test and the fixture server's log
// check the browser.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ruleApplies } from "./helpers/rule-matcher.js";
import { LISTS } from "../tools/filter-lists/convert.js";
import { ASK_WORKER_SOURCE } from "./helpers/ask-worker.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const html = readFileSync(path.join(ROOT, "tests/fixtures/blocking-page.html"), "utf8");
const rules = LISTS.flatMap((list) =>
  JSON.parse(readFileSync(path.join(ROOT, `extension/blocking/rules/${list.id}.json`), "utf8")).map((rule) => ({
    list: list.title,
    ...rule
  }))
);

// The page's FILES table, read from its script.
const FILES = [...html.matchAll(/\{ path: "([^"]+)", kind: "(\w+)", rule: "([^"]+)", expected: "([^"]+)" \}/g)].map(
  ([, filePath, kind, rule, expected]) => ({ filePath, kind, rule, expected })
);

// What Chrome would decide for a request from this page: blocked when a
// block rule applies and no allow rule does (at the same priority, "allow
// or allowAllRequests > block").
function decide(file) {
  const request = {
    url: `http://localhost:8000/${file.filePath}`,
    type: file.kind,
    initiator: "localhost",
    thirdParty: false
  };
  const matching = rules.filter((rule) => ruleApplies(rule, request));

  return {
    blocked: matching.some((rule) => rule.action.type === "block") && !matching.some((rule) => rule.action.type === "allow"),
    by: matching.map((rule) => `${rule.list}: ${rule.condition.urlFilter ?? "domains"}`)
  };
}

test("the page requests two files a rule blocks and two controls, all on disk", () => {
  assert.deepEqual(
    FILES.map((file) => file.expected),
    ["Blocked or failed", "Blocked or failed", "Loaded", "Loaded"]
  );
  for (const file of FILES) {
    assert.ok(existsSync(path.join(ROOT, "tests/fixtures", file.filePath)), file.filePath);
  }
});

test("each file is blocked, or not, by the rule the page names", () => {
  for (const file of FILES) {
    const { blocked, by } = decide(file);

    if (file.expected === "Loaded") {
      assert.equal(blocked, false, `${file.filePath} would be blocked by ${by.join(", ")}`);
      assert.equal(file.rule, "none");
    } else {
      assert.equal(blocked, true, file.filePath);
      assert.ok(by.includes(file.rule), `${file.filePath}: matched ${by.join(", ")}, page says ${file.rule}`);
    }
  }
});

// Chrome never applies a rule without resourceTypes to the page itself.
test("the page itself isn't blocked", () => {
  const { blocked } = decide({ filePath: "blocking-page.html", kind: "main_frame" });
  assert.equal(blocked, false);
});

// Element hiding (decision 0006): the boxes the page shows, against the
// committed generic stylesheets.
const indexedCss = readFileSync(path.join(ROOT, "extension/blocking/hiding/generic-indexed.css"), "utf8");
const unindexedCss = readFileSync(path.join(ROOT, "extension/blocking/hiding/generic-unindexed.css"), "utf8");
const rule = (selector) => `\n${selector} { display: none !important; }\n`;

test("box 1's class rule is in the indexed stylesheet, box 2's attribute rule in the other", () => {
  assert.match(html, /<div class="ad-slot-container hiding-box"/);
  assert.match(html, /<div data-ad-name="fixture" class="hiding-box"/);
  assert.ok(indexedCss.includes(rule(".ad-slot-container")));
  assert.ok(unindexedCss.includes(rule("[data-ad-name]")));
});

test("no generic rule names the control box's class, and localhost isn't an exception site", () => {
  assert.match(html, /<div class="websentinel-fixture-control hiding-box"/);
  assert.ok(!(indexedCss + unindexedCss).includes("websentinel-fixture"));
  const exceptions = JSON.parse(readFileSync(path.join(ROOT, "extension/blocking/hiding/exception-sites.json"), "utf8"));
  assert.ok(!exceptions.includes("localhost"));
});

// Phase 12: the popup's summary for this page, in the panel's own wording.
test("the page's expected summary is what the panel would say for its two blocked files", async () => {
  const vm = await import("node:vm");
  const panelSource = readFileSync(path.join(ROOT, "extension/popup/blocking-panel.js"), "utf8");
  const element = () => ({ textContent: "", hidden: true, addEventListener() {} });
  const nodes = { "blocking-status": element(), "blocking-summary": element(), "blocking-button": element(), "blocking-note": element() };
  const blockedFiles = FILES.filter((file) => decide(file).blocked);
  const byList = { easylist: 0, easyprivacy: 0 };
  for (const file of blockedFiles) byList[file.rule.startsWith("EasyList:") ? "easylist" : "easyprivacy"] += 1;

  const context = vm.createContext({
    console,
    setTimeout,
    clearTimeout,
    document: { getElementById: (id) => nodes[id] },
    chrome: {
      runtime: {
        sendMessage: async () => ({
          type: "blocking-state",
          host: "localhost",
          blocking: true,
          blocked: { counted: true, total: blockedFiles.length, byList }
        })
      }
    }
  });
  vm.runInContext(ASK_WORKER_SOURCE, context);
  vm.runInContext(panelSource, context);
  await vm.runInContext("blockingPanelShown", context);

  const expected = /<span id="expected-summary">"([\s\S]*?)"<\/span>/.exec(html)[1].replace(/\s+/g, " ");
  assert.equal(nodes["blocking-summary"].textContent, expected);
});

// Decision 0051 §3.3 (flag F40): the page says the popup's reload line goes
// once the page has reloaded, quoting the line as the panel has it.
test("the page's switch steps quote the panel's reload line and say it goes", () => {
  const panelSource = readFileSync(path.join(ROOT, "extension/popup/blocking-panel.js"), "utf8");
  const reloading = /const RELOADING_NOTE = "([^"]+)";/.exec(panelSource)[1];
  const text = html.replace(/\s+/g, " ");
  assert.ok(text.includes(`once it has, the popup's "${reloading}" goes and it says "Off for localhost."`));
  assert.doesNotMatch(text, /in the popup and reload this page/);
});
