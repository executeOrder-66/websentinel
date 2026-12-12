// Regression test over tests/fixtures/blocked-sites-page.html's cases, which
// live in tests/fixtures/blocked-sites-cases.js so the page and this test
// read the same definitions (decision 0010 §6).
//
// Each case's request is matched against the rules buildBlockedSiteRules()
// makes for the fixture's list, with tests/helpers/rule-matcher.js, a model
// of Chrome's documented matching. Of the rules that apply, the one with
// the highest priority wins, and at equal priority Chrome orders "allow >
// allowAllRequests > block > upgradeScheme > redirect". What Brave really
// does, and that no request reaches the server, is the Brave check's.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import vm from "node:vm";
import { ruleApplies } from "./helpers/rule-matcher.js";
import { buildBlockedSiteRules, blockedAddressState, BLOCKED_SITE_RULE_IDS } from "../extension/blocking/blocked-sites.js";
import { ALL_WARNING_SENTENCES } from "../extension/warning/warning-view.js";

const CREDENTIALS_NOTE = ALL_WARNING_SENTENCES.find((sentence) => sentence.startsWith("The address had a username or password."));
import { siteAllowRule } from "../extension/blocking/site-switch.js";

const FIXTURES = new URL("./fixtures/", import.meta.url);
const html = readFileSync(new URL("blocked-sites-page.html", FIXTURES), "utf8");
const context = vm.createContext({});
vm.runInContext(readFileSync(new URL("blocked-sites-cases.js", FIXTURES), "utf8"), context);
const { BLOCKED_SITES, BLOCKED_SITES_CASES, WARNING_PAGE_CASES } = JSON.parse(
  JSON.stringify(vm.runInContext("({ BLOCKED_SITES, BLOCKED_SITES_CASES, WARNING_PAGE_CASES })", context))
);

const EXTENSION_ID = "abcdefghijklmnopabcdefghijklmnop";
const rulesFor = (action) =>
  buildBlockedSiteRules({
    sites: BLOCKED_SITES,
    action,
    warningPageUrl: `chrome-extension://${EXTENSION_ID}/warning/warning.html`,
    extensionId: EXTENSION_ID
  });

const ORDER = ["allow", "allowAllRequests", "block", "upgradeScheme", "redirect"];

// The rule that decides a request, or null when none applies.
function winner(rules, request) {
  const applying = rules.filter((rule) => ruleApplies(rule, request));
  applying.sort((a, b) => b.priority - a.priority || ORDER.indexOf(a.action.type) - ORDER.indexOf(b.action.type));
  return applying[0] ?? null;
}

const requestFor = (spec, initiator = "localhost") => ({
  url: spec.address,
  type: spec.how === "frame" ? "sub_frame" : "main_frame",
  initiator,
  thirdParty: true
});

const EXPECTED_ACTION = { warned: "redirect", loads: null, "frame-blocked": "block", "frame-loads": null };

test("the page loads the case definitions before its own script", () => {
  assert.ok(html.indexOf('src="blocked-sites-cases.js"') < html.indexOf("const EXPECTED ="));
  assert.ok(existsSync(new URL("blocked-landing.html", FIXTURES)));
  assert.ok(readFileSync(new URL("warning-frame.html", FIXTURES), "utf8").includes("/warning/warning.html#http://blocked.localhost:8000/"));
});

// Otherwise the browser's cache can answer a request that got through, and
// the server's log, the check that nothing left, never sees it.
test("each load gives the page's and the landing page's addresses a new number", () => {
  assert.match(html, /const address = fresh\(spec\.address\);/);
  assert.equal(html.match(/spec\.address/g).length, 1);
  assert.match(readFileSync(new URL("blocked-landing.html", FIXTURES), "utf8"), /case=again&load=\$\{Date\.now\(\)/);
});

test("the cases cover the decision's list, each way of opening, and controls", () => {
  const ids = BLOCKED_SITES_CASES.map((c) => c.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const id of ["link", "uppercase", "trailing-dot", "subdomain", "credentials", "unlisted", "new-tab", "script", "frame"]) {
    assert.ok(ids.includes(id), id);
  }
  assert.deepEqual([...new Set(BLOCKED_SITES_CASES.map((c) => c.how))].sort(), ["frame", "link", "new-tab", "script"]);
  assert.ok(BLOCKED_SITES_CASES.filter((c) => c.expect === "loads" || c.expect === "frame-loads").length >= 2);
});

for (const spec of BLOCKED_SITES_CASES) {
  test(`case "${spec.id}": ${spec.expect}`, () => {
    for (const action of ["warn", "stop"]) {
      assert.equal(winner(rulesFor(action), requestFor(spec))?.action.type ?? null, EXPECTED_ACTION[spec.expect], action);
    }
  });
}

test("with ad blocking switched off for localhost, the list still decides", () => {
  const rules = [...rulesFor("warn"), siteAllowRule(5, "localhost")];
  for (const spec of BLOCKED_SITES_CASES.filter((c) => c.how !== "frame")) {
    const decided = winner(rules, requestFor(spec))?.action.type;
    assert.equal(decided, spec.expect === "warned" ? "redirect" : "allowAllRequests", spec.id);
  }
});

test("Open it once lets only WebSentinel's own navigation through, and only with a warning", () => {
  const link = BLOCKED_SITES_CASES.find((c) => c.id === "link");

  assert.equal(winner(rulesFor("warn"), requestFor(link, EXTENSION_ID)).action.type, "allow");
  assert.equal(winner(rulesFor("stop"), requestFor(link, EXTENSION_ID)).action.type, "redirect");
  // The landing page's "same site again" link: started by the site, so stopped again.
  assert.equal(winner(rulesFor("warn"), requestFor(link, "blocked.localhost")).action.type, "redirect");
  // A frame the blocked site starts itself, once opened, isn't blocked.
  const frame = BLOCKED_SITES_CASES.find((c) => c.id === "frame");
  assert.equal(winner(rulesFor("warn"), requestFor(frame, "blocked.localhost")), null);
});

// Decision 0053: the credentials rule decides the case with a user name and
// password, and the general rule every other warned case.
test("the case with a user name and password takes the rule that leaves them out", () => {
  for (const action of ["warn", "stop"]) {
    for (const spec of BLOCKED_SITES_CASES.filter((c) => c.expect === "warned")) {
      const expected = spec.id === "credentials" ? BLOCKED_SITE_RULE_IDS.credentials : BLOCKED_SITE_RULE_IDS.redirect;
      assert.equal(winner(rulesFor(action), requestFor(spec)).id, expected, `${spec.id}, ${action}`);
    }
  }
  const credentials = BLOCKED_SITES_CASES.find((c) => c.id === "credentials");
  assert.ok(credentials.note.includes("left them out"));
  assert.ok(html.replace(/\s+/g, " ").includes(CREDENTIALS_NOTE), "the page's step quotes the note");
});

test("the warning page opened by hand shows the state each case names", () => {
  for (const spec of WARNING_PAGE_CASES) {
    assert.equal(blockedAddressState(spec.fragment, { sites: BLOCKED_SITES, action: "warn" }).state, spec.expect, spec.id);
  }
});
