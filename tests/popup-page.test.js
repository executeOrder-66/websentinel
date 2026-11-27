// Regression test over tests/fixtures/popup-page.html's cases, which live in
// tests/fixtures/popup-cases.js so the page and this test read the same
// definitions (decision 0009 §7).
//
// Each case's address, as the browser resolves it from the page, is matched
// against the committed pop-up rules from the page's address, the way the
// service worker does. Whether Brave really closes the tab, and how soon, is
// what the Brave check and the page's "Reported" column show.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { POPUP_RULES_FILE, compilePopupRules, popupListFor } from "../extension/blocking/popup-rules.js";
import { ASK_WORKER_SOURCE } from "./helpers/ask-worker.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const FIXTURES = path.join(ROOT, "tests/fixtures");
const PAGE_URL = "http://localhost:8000/popup-page.html";
const html = readFileSync(path.join(FIXTURES, "popup-page.html"), "utf8");
const casesContext = vm.createContext({});
vm.runInContext(readFileSync(path.join(FIXTURES, "popup-cases.js"), "utf8"), casesContext);
const POPUP_CASES = JSON.parse(JSON.stringify(vm.runInContext("POPUP_CASES", casesContext)));
const rules = compilePopupRules(JSON.parse(readFileSync(path.join(ROOT, "extension", POPUP_RULES_FILE), "utf8")));
const resolve = (address) => new URL(address, PAGE_URL).href;

test("the page loads the case definitions before its own script", () => {
  assert.ok(html.indexOf('src="popup-cases.js"') < html.indexOf("const pressedAt ="));
});

test("each landing page exists and reports back", () => {
  const landing = readFileSync(path.join(FIXTURES, "popup-landing.html"), "utf8");
  const adServer = readFileSync(path.join(FIXTURES, "AdServer/landing.html"), "utf8");

  assert.ok(landing.indexOf('src="popup-cases.js"') < landing.indexOf('src="landing-report.js"'));
  assert.ok(adServer.includes('src="../landing-report.js"'));
  for (const spec of POPUP_CASES) {
    const file = new URL(resolve(spec.address)).pathname;
    assert.ok(existsSync(path.join(FIXTURES, file)), `${spec.id}: ${file}`);
  }
});

test("the cases cover the decision's list, each way of opening a tab, and more than one that stays open", () => {
  const ids = POPUP_CASES.map((c) => c.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const id of ["listed-open", "control-open", "listed-link", "blank-then-listed", "third-party", "first-party", "moves-after-load"]) {
    assert.ok(ids.includes(id), id);
  }
  assert.deepEqual([...new Set(POPUP_CASES.map((c) => c.how))].sort(), ["anywhere", "blank-then", "button", "link", "window"]);
  assert.ok(POPUP_CASES.filter((c) => c.expect === "open").length >= 3);
});

for (const spec of POPUP_CASES) {
  test(`case "${spec.id}": ${spec.expect}`, () => {
    const list = popupListFor(rules, resolve(spec.address), PAGE_URL);

    assert.equal(list, spec.expect === "closed" ? "easylist" : null);
    if (spec.later) {
      // The later address is listed, so the case shows the watch's end and
      // not just an unlisted page.
      assert.equal(popupListFor(rules, resolve(spec.later), PAGE_URL), "easylist");
    }
  });
}

// The popup's sentence for the closed cases, in the panel's own wording.
test("the page's expected summary is what the panel would say for its closed cases", async () => {
  const closing = POPUP_CASES.filter((c) => c.expect === "closed").length;
  const element = () => ({ textContent: "", hidden: true, addEventListener() {} });
  const nodes = { "blocking-status": element(), "blocking-summary": element(), "blocking-button": element(), "blocking-note": element() };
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
          blocked: { counted: true, total: 0, byList: { easylist: 0, easyprivacy: 0 } },
          closedTabs: { total: closing, byList: { easylist: closing } }
        })
      }
    }
  });
  vm.runInContext(ASK_WORKER_SOURCE, context);
  vm.runInContext(readFileSync(path.join(ROOT, "extension/popup/blocking-panel.js"), "utf8"), context);
  await vm.runInContext("blockingPanelShown", context);

  const sentence = `Closed ${closing} tabs this page opened: their addresses are on EasyList's pop-up list.`;
  assert.ok(nodes["blocking-summary"].textContent.endsWith(sentence), nodes["blocking-summary"].textContent);
  assert.ok(html.includes("`\"Closed ${closing} tabs this page opened: their addresses are on EasyList's pop-up list.\"`"));
});
