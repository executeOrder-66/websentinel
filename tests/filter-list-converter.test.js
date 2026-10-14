// Tests for tools/filter-lists/convert.js: filter-list lines to Chrome
// declarativeNetRequest rules (decision 0005 §2). Each supported syntax
// converts to the rule it means; each unsupported one is skipped and
// counted, never approximated.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { parseLine, convertList, listVersion } from "../tools/filter-lists/convert.js";

const rule = (line) => {
  const parsed = parseLine(line);
  assert.equal(parsed.kind, "rule", `${line}: ${parsed.reason ?? parsed.kind}`);
  return parsed;
};
const skipped = (line) => {
  const parsed = parseLine(line);
  assert.equal(parsed.kind, "skipped", line);
  return parsed.reason;
};

test("comments, headers and blank lines are comments", () => {
  for (const line of ["", "   ", "! Title: EasyList", "[Adblock Plus 2.0]"]) {
    assert.equal(parseLine(line).kind, "comment", JSON.stringify(line));
  }
});

test("element-hiding rules of every form are set aside", () => {
  for (const line of ["##.ad-banner", "example.com##.ad", "example.com#@#.ad", "example.com#?#div:-abp-has(.ad)", "example.com#$#abort-on-property-read x", "example.com#%#//scriptlet('x')"]) {
    assert.equal(parseLine(line).kind, "cosmetic", line);
  }
});

test("||domain^ alone is a domain to group, lowercased", () => {
  assert.deepEqual(rule("||Ads.Example.com^"), { kind: "rule", action: "block", condition: {}, domain: "ads.example.com" });
  assert.deepEqual(rule("@@||cdn.example.com^"), { kind: "rule", action: "allow", condition: {}, domain: "cdn.example.com" });
});

test("an IP address or an odd label stays a urlFilter", () => {
  assert.deepEqual(rule("||1.2.3.4^").condition, { urlFilter: "||1.2.3.4^" });
  assert.deepEqual(rule("||-bad.example^").condition, { urlFilter: "||-bad.example^" });
});

test("other patterns are used as urlFilter unchanged", () => {
  for (const pattern of ["/jquery.popunder.js", "||example.com/ads/", "|https://ads.", "&rb=&uuid=", "/banner*.gif|", "-ad-300x250^"]) {
    assert.deepEqual(rule(pattern).condition, { urlFilter: pattern }, pattern);
  }
});

test("$third-party and $~third-party set the domain type", () => {
  assert.deepEqual(rule("||ads.example^$third-party"), { kind: "rule", action: "block", condition: { domainType: "thirdParty" }, domain: "ads.example" });
  assert.deepEqual(rule("/pixel.gif$~third-party").condition, { urlFilter: "/pixel.gif", domainType: "firstParty" });
});

test("resource-type options set resourceTypes, or excludedResourceTypes when all are negated", () => {
  assert.deepEqual(rule("/ad.js$script,subdocument").condition, { urlFilter: "/ad.js", resourceTypes: ["script", "sub_frame"] });
  assert.deepEqual(rule("/ad.js$~image,~media").condition, { urlFilter: "/ad.js", excludedResourceTypes: ["image", "media"] });
  assert.deepEqual(rule("/ad.js$script,image,~image").condition, { urlFilter: "/ad.js", resourceTypes: ["script"] });
  assert.equal(skipped("/ad.js$script,~script"), "resource types cancel out");
  for (const [option, type] of [["xmlhttprequest", "xmlhttprequest"], ["stylesheet", "stylesheet"], ["object", "object"], ["ping", "ping"], ["font", "font"], ["websocket", "websocket"], ["other", "other"], ["media", "media"]]) {
    assert.deepEqual(rule(`/x$${option}`).condition.resourceTypes, [type], option);
  }
});

test("$domain= sets initiatorDomains and excludedInitiatorDomains", () => {
  assert.deepEqual(rule("/ads/*$domain=a.example|~b.a.example|C.example").condition, {
    urlFilter: "/ads/*",
    initiatorDomains: ["a.example", "c.example"],
    excludedInitiatorDomains: ["b.a.example"]
  });
  assert.deepEqual(rule("/ads/*$domain=bücher.example").condition.initiatorDomains, ["xn--bcher-kva.example"]);
  assert.equal(skipped("/ads/*$domain=google.*"), "$domain= entry that isn't a plain domain");
});

// In filter syntax a pattern between slashes is a regular expression, even
// one with no special characters; "/ads/*" is how lists write the path.
test("a pattern between slashes is a regular expression", () => {
  assert.equal(skipped("/ads/"), "regular expression");
  assert.equal(skipped("/ads/$domain=a.example"), "regular expression");
});

test("$match-case makes the filter case-sensitive and keeps it out of the domain groups", () => {
  assert.deepEqual(rule("/AdBanner.$match-case").condition, { urlFilter: "/AdBanner.", isUrlFilterCaseSensitive: true });
  assert.deepEqual(rule("||ads.example^$match-case").condition, { urlFilter: "||ads.example^", isUrlFilterCaseSensitive: true });
});

test("exceptions are allow rules with the same conditions", () => {
  assert.deepEqual(rule("@@||youtube.com/get_video_info?$xmlhttprequest,domain=music.youtube.com"), {
    kind: "rule",
    action: "allow",
    condition: { urlFilter: "||youtube.com/get_video_info?", resourceTypes: ["xmlhttprequest"], initiatorDomains: ["music.youtube.com"] }
  });
});

test("an empty pattern is kept only when an option narrows it", () => {
  assert.deepEqual(rule("$script,domain=a.example").condition, { resourceTypes: ["script"], initiatorDomains: ["a.example"] });
  assert.equal(skipped("*"), "matches every request");
  assert.equal(skipped("@@*"), "matches every request");
});

test("anything Chrome can't express exactly is skipped, with its reason", () => {
  assert.equal(skipped("||popunder.example^$popup"), "option $popup");
  assert.equal(skipped("||bad.example^$document"), "option $document");
  assert.equal(skipped("@@||site.example^$generichide"), "option $generichide");
  assert.equal(skipped("||x.example^$csp=script-src 'none'"), "option $csp");
  assert.equal(skipped("||x.example/ad.js$script,redirect=noop.js"), "option $redirect");
  assert.equal(skipped("||x.example^$important"), "option $important");
  assert.equal(skipped("||x.example^$popup,third-party"), "option $popup");
  assert.equal(skipped("/ads.js$"), "option $(empty)");
  assert.equal(skipped("/^https?:\\/\\/ad\\./"), "regular expression");
  assert.equal(skipped("/ad[0-9]+\\.js/$script"), "regular expression");
  assert.equal(skipped("||*ads.example^"), "pattern starting ||*");
  assert.equal(skipped("/rèclame/"), "regular expression");
  assert.equal(skipped("/réclame.js"), "pattern that isn't printable ASCII");
});

test("$badfilter stops the conversion rather than being dropped", () => {
  assert.throws(() => parseLine("||ads.example^$badfilter"), /badfilter/);
});

test("a list converts to grouped domain rules first, then the rest, numbered from 1", () => {
  const text = [
    "! Version: 202601010000",
    "||a.example^",
    "/banner.js",
    "||b.example^",
    "||c.example^$third-party",
    "@@||d.example^",
    "||a.example^",
    "example.com##.ad",
    "||e.example^$popup"
  ].join("\n");

  const { rules, report } = convertList(text, { domainsPerRule: 1 });

  assert.deepEqual(rules, [
    { id: 1, priority: 1, action: { type: "block" }, condition: { requestDomains: ["a.example"] } },
    { id: 2, priority: 1, action: { type: "block" }, condition: { requestDomains: ["b.example"] } },
    { id: 3, priority: 1, action: { type: "block" }, condition: { requestDomains: ["c.example"], domainType: "thirdParty" } },
    { id: 4, priority: 1, action: { type: "allow" }, condition: { requestDomains: ["d.example"] } },
    { id: 5, priority: 1, action: { type: "block" }, condition: { urlFilter: "/banner.js" } }
  ]);
  assert.deepEqual(report, {
    version: "202601010000",
    lines: 9,
    comments: 1,
    elementHiding: 1,
    networkRules: 7,
    converted: 5,
    groupedDomains: 4,
    duplicates: 1,
    skipped: { "option $popup": 1 },
    rules: 5
  });

  // With room for both, a and b share one rule.
  assert.deepEqual(convertList(text).rules[0].condition.requestDomains, ["a.example", "b.example"]);
});

test("the same list always converts to the same rules", () => {
  const text = "||a.example^\n/x.js$script\n||b.example^\n";
  assert.deepEqual(convertList(text), convertList(text));
});

test("the version comes from the list's header", () => {
  assert.equal(listVersion("! Title: X\n! Version: 202610131011\n"), "202610131011");
  assert.equal(listVersion("! Title: X\n"), null);
});
