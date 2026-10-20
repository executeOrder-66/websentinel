// Tests for extension/blocking/site-switch.js: the per-site off switch's
// rule (decision 0005 §2).
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  SITE_ALLOW_PRIORITY,
  isSiteHost,
  siteAllowRule,
  findSiteAllowRule,
  nextRuleId
} from "../extension/blocking/site-switch.js";

test("the rule allows every request on the site's own pages, above the list rules", () => {
  assert.deepEqual(siteAllowRule(4, "www.youtube.com"), {
    id: 4,
    priority: SITE_ALLOW_PRIORITY,
    action: { type: "allowAllRequests" },
    condition: { requestDomains: ["www.youtube.com"], resourceTypes: ["main_frame"] }
  });
  assert.ok(SITE_ALLOW_PRIORITY > 1, "the converted list rules all have priority 1");
});

test("the switch's rule is found by its host, and nothing else is", () => {
  const rules = [
    siteAllowRule(1, "a.example"),
    { id: 2, priority: 1, action: { type: "block" }, condition: { requestDomains: ["b.example"] } },
    { id: 3, priority: 100, action: { type: "allowAllRequests" }, condition: { requestDomains: ["b.example", "c.example"] } },
    siteAllowRule(5, "b.example")
  ];

  assert.equal(findSiteAllowRule(rules, "a.example").id, 1);
  assert.equal(findSiteAllowRule(rules, "b.example").id, 5);
  assert.equal(findSiteAllowRule(rules, "c.example"), null);
  assert.equal(findSiteAllowRule(rules, "sub.a.example"), null);
  assert.equal(findSiteAllowRule([], "a.example"), null);
});

test("a new rule id is one above the highest in use", () => {
  assert.equal(nextRuleId([]), 1);
  assert.equal(nextRuleId([{ id: 3 }, { id: 9 }, { id: 4 }]), 10);
  // Blocked sites' reserved ids (decision 0010) don't count.
  assert.equal(nextRuleId([{ id: 3 }, { id: 900001 }, { id: 900003 }]), 4);
});

test("only a plain hostname is accepted as a site", () => {
  for (const host of ["localhost", "www.youtube.com", "xn--bcher-kva.example", "192.168.1.1", "a-b.example"]) {
    assert.equal(isSiteHost(host), true, host);
  }
  for (const host of ["", "WWW.EXAMPLE.COM", "[::1]", "example.com:8000", "a..b", "-a.example", "a-.example", "a/b", null, 7, "x".repeat(64) + ".example"]) {
    assert.equal(isSiteHost(host), false, String(host));
  }
});
