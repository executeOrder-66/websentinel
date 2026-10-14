// Tests for extension/blocking/hiding.js: element hiding's registrations
// and site lookups (decision 0006).
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  GENERIC_HIDING_STYLESHEETS,
  sitePatterns,
  switchedOffHosts,
  isHostSwitchedOff,
  genericHidingScripts,
  siteSelectors,
  hidingCss
} from "../extension/blocking/hiding.js";
import { siteAllowRule } from "../extension/blocking/site-switch.js";

test("a site's patterns cover it and its subdomains; an IP address only itself", () => {
  assert.deepEqual(sitePatterns("example.com"), ["*://example.com/*", "*://*.example.com/*"]);
  assert.deepEqual(sitePatterns("192.168.1.10"), ["*://192.168.1.10/*"]);
});

test("the switched-off hosts are the switch's allow rules, and they cover subdomains", () => {
  const rules = [
    siteAllowRule(1, "theguardian.com"),
    { id: 2, priority: 1, action: { type: "block" }, condition: { requestDomains: ["ads.example"] } }
  ];

  assert.deepEqual(switchedOffHosts(rules), ["theguardian.com"]);
  assert.equal(isHostSwitchedOff(rules, "theguardian.com"), true);
  assert.equal(isHostSwitchedOff(rules, "www.theguardian.com"), true);
  assert.equal(isHostSwitchedOff(rules, "nottheguardian.com"), false);
  assert.equal(isHostSwitchedOff(rules, "ads.example"), false);
});

test("both generic stylesheets are registered alike: every page, top frame, document_start", () => {
  const scripts = genericHidingScripts(["b.example", "a.example", "b.example"]);

  assert.deepEqual(scripts.map((script) => script.id), GENERIC_HIDING_STYLESHEETS.map(({ id }) => id));
  for (const script of scripts) {
    assert.deepEqual(script.matches, ["<all_urls>"]);
    assert.deepEqual(script.excludeMatches, ["*://a.example/*", "*://*.a.example/*", "*://b.example/*", "*://*.b.example/*"]);
    assert.deepEqual([script.runAt, script.allFrames, script.persistAcrossSessions], ["document_start", false, true]);
  }
  assert.deepEqual(scripts.map((script) => script.css[0]), ["blocking/hiding/generic-indexed.css", "blocking/hiding/generic-unindexed.css"]);
});

test("a page gets its own site's selectors and its parent domains', never the bare top-level domain's", () => {
  const sites = { "example.com": [".a", ".b"], "www.example.com": [".b", ".c"], com: [".never"], "other.com": [".x"] };

  assert.deepEqual(siteSelectors(sites, "www.example.com").sort(), [".a", ".b", ".c"]);
  assert.deepEqual(siteSelectors(sites, "example.com"), [".a", ".b"]);
  assert.deepEqual(siteSelectors(sites, "localhost"), []);
});

test("the inserted CSS is one display:none rule per selector", () => {
  assert.equal(hidingCss([".a", "#b"]), ".a { display: none !important; }\n#b { display: none !important; }");
});
