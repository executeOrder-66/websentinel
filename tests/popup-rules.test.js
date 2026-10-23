// Tests for pop-up blocking's rules (decision 0009 §4): the converter's
// $popup part (tools/filter-lists/convert.js), the committed
// blocking/popup-rules.json, and the matcher (extension/blocking/popup-rules.js).
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { LISTS, parseLine, parsePopupLine, convertPopupList } from "../tools/filter-lists/convert.js";
import {
  POPUP_RULES_FILE,
  urlFilterRegex,
  partyOf,
  isThirdParty,
  compilePopupRules,
  popupListFor,
  countClosures
} from "../extension/blocking/popup-rules.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (file) => readFileSync(path.join(ROOT, file), "utf8");
const committed = JSON.parse(read(`extension/${POPUP_RULES_FILE}`));
const committedReport = JSON.parse(read("extension/blocking/conversion-report.json"));

// --- The converter -------------------------------------------------------

test("lines that aren't $popup rules give null", () => {
  for (const line of ["", "! comment", "[Adblock Plus 2.0]", "||ads.example^", "||ads.example^$script", "example.com##.ad", "||x.example^$~popup"]) {
    assert.equal(parsePopupLine(line), null, JSON.stringify(line));
  }
});

test("a $popup line keeps only its pop-up part", () => {
  assert.deepEqual(parsePopupLine("||ads.example^$popup"), { kind: "rule", action: "block", condition: {}, domain: "ads.example" });
  assert.deepEqual(parsePopupLine("@@||accounts.google.com^$popup"), {
    kind: "rule",
    action: "allow",
    condition: {},
    domain: "accounts.google.com"
  });
  // $document and resource types are about requests, not the new tab.
  assert.deepEqual(parsePopupLine("||loader.example^$document,popup"), {
    kind: "rule",
    action: "block",
    condition: {},
    domain: "loader.example"
  });
  assert.deepEqual(parsePopupLine("/earn.php?z=$popup,subdocument"), {
    kind: "rule",
    action: "block",
    condition: { urlFilter: "/earn.php?z=" }
  });
  assert.deepEqual(parsePopupLine("&popunder=$popup"), { kind: "rule", action: "block", condition: { urlFilter: "&popunder=" } });
});

test("a $popup line's options become the same conditions as network rules'", () => {
  assert.deepEqual(parsePopupLine("$popup,third-party,domain=a.example|~b.a.example").condition, {
    domainType: "thirdParty",
    initiatorDomains: ["a.example"],
    excludedInitiatorDomains: ["b.a.example"]
  });
  assert.deepEqual(parsePopupLine("/AdServer/*$popup,third-party").condition, { urlFilter: "/AdServer/*", domainType: "thirdParty" });
  assert.deepEqual(parsePopupLine("||ads.example^$popup,match-case").condition, {
    urlFilter: "||ads.example^",
    isUrlFilterCaseSensitive: true
  });
});

test("regular expressions are kept for pop-ups, unless JavaScript rejects them", () => {
  assert.deepEqual(parsePopupLine("/^https?:\\/\\/146\\.59\\.211\\.(\\d){1,3}.*/$popup,third-party"), {
    kind: "rule",
    action: "block",
    condition: { regexFilter: "^https?:\\/\\/146\\.59\\.211\\.(\\d){1,3}.*", domainType: "thirdParty" }
  });
  assert.deepEqual(parsePopupLine("/(unclosed/$popup"), { kind: "skipped", reason: "regular expression JavaScript rejects" });
  // The network rules still skip them, and still skip every $popup line.
  assert.deepEqual(parseLine("/^https?:\\/\\/146\\.59/$popup"), { kind: "skipped", reason: "regular expression" });
  assert.deepEqual(parseLine("||ads.example^$popup"), { kind: "skipped", reason: "option $popup" });
});

test("a $popup line with nothing to narrow it, or an option the matcher lacks, is skipped", () => {
  assert.deepEqual(parsePopupLine("$popup"), { kind: "skipped", reason: "matches every request" });
  assert.deepEqual(parsePopupLine("||ads.example^$popup,important"), { kind: "skipped", reason: "option $important" });
  assert.throws(() => parsePopupLine("||ads.example^$popup,badfilter"), /badfilter/);
});

test("the conversion groups plain domains by options and keeps exceptions apart", () => {
  const text = [
    "||a.example^$popup",
    "||b.example^$popup",
    "||a.example^$popup",
    "||c.example^$popup,third-party",
    "&popunder=$popup",
    "@@||ok.example^$popup",
    "@@||ok.example/path$popup",
    "||script.example^$script",
    "$popup"
  ].join("\n");
  const { block, allow, report } = convertPopupList(text);

  assert.deepEqual(block, [
    { requestDomains: ["a.example", "b.example"] },
    { requestDomains: ["c.example"], domainType: "thirdParty" },
    { urlFilter: "&popunder=" }
  ]);
  assert.deepEqual(allow, [{ requestDomains: ["ok.example"] }, { urlFilter: "||ok.example/path" }]);
  assert.deepEqual(report, {
    lines: 8,
    converted: 6,
    groupedDomains: 4,
    duplicates: 1,
    skipped: { "matches every request": 1 },
    blockConditions: 3,
    allowConditions: 2
  });
});

test("the committed pop-up rules are exactly the converter's output for the committed sources", () => {
  for (const list of LISTS) {
    const { block, allow, report } = convertPopupList(read(`tools/filter-lists/sources/${list.source}`));

    assert.deepEqual(committed[list.id], { block, allow }, `${list.id}: rerun node tools/filter-lists/convert.js`);
    assert.deepEqual(committedReport.popup[list.id], report);
  }
  assert.deepEqual(Object.keys(committed).sort(), LISTS.map(({ id }) => id).sort());
});

// --- The matcher ---------------------------------------------------------

test("urlFilter follows Chrome's documented special characters", () => {
  const matches = (filter, url, caseSensitive) => urlFilterRegex(filter, caseSensitive).test(url);

  // "||": the start of a (sub-)domain.
  assert.ok(matches("||ads.example^", "https://ads.example/x"));
  assert.ok(matches("||ads.example^", "https://cdn.ads.example/x"));
  assert.ok(!matches("||ads.example^", "https://notads.example/x"));
  assert.ok(!matches("||ads.example^", "https://ads.example.com/x"));
  // "^": a separator, or the end of the URL.
  assert.ok(matches("/pop^", "https://x.example/pop?a"));
  assert.ok(matches("/pop^", "https://x.example/pop"));
  assert.ok(!matches("/pop^", "https://x.example/popup"));
  assert.ok(!matches("/pop^", "https://x.example/pop_up"));
  // "|" at either end anchors; elsewhere it's an ordinary character.
  assert.ok(matches("|javascript:*setTimeout", "javascript:void(setTimeout(f))"));
  assert.ok(!matches("|javascript:*setTimeout", "https://x.example/?javascript:setTimeout"));
  assert.ok(matches(".html|", "https://x.example/a.html"));
  assert.ok(!matches(".html|", "https://x.example/a.html?q"));
  assert.ok(matches("/a|b", "https://x.example/a|b"));
  assert.ok(!matches("/a|b", "https://x.example/a"));
  // "*" matches any run of characters; nothing else is special.
  assert.ok(matches("&zoneid=*&direct=", "https://x.example/?a=1&zoneid=9&direct=1"));
  assert.ok(!matches("/ad.php?zone", "https://x.example/adXphp?zone"));
  // Case-insensitive unless the rule says otherwise.
  assert.ok(matches("/AdServer/", "https://x.example/adserver/"));
  assert.ok(!matches("/AdServer/", "https://x.example/adserver/", true));
});

test("the party approximation errs toward the same party", () => {
  assert.equal(partyOf("cdn.ads.example.com"), "example.com");
  assert.equal(partyOf("127.0.0.1"), "127.0.0.1");
  assert.equal(partyOf("[::1]"), "[::1]");
  assert.equal(isThirdParty("127.0.0.1", "localhost"), true);
  assert.equal(isThirdParty("localhost", "localhost"), false);
  assert.equal(isThirdParty("a.example.com", "b.example.com"), false);
  assert.equal(isThirdParty("ads.other.example", "www.site.example"), true);
  // Chrome would call these different sites; this counts them as one, and
  // so leaves the tab open.
  assert.equal(isThirdParty("example.co.uk", "other.co.uk"), false);
  // No host: neither.
  assert.equal(isThirdParty("", "site.example"), null);
});

const rules = (block, allow = []) => compilePopupRules({ easylist: { block, allow } });
const OPENER = "https://www.site.example/watch";

test("each condition is matched against the new tab's address and its opener", () => {
  const listed = rules([{ requestDomains: ["ads.example"] }]);
  assert.equal(popupListFor(listed, "https://ads.example/go?x=1", OPENER), "easylist");
  assert.equal(popupListFor(listed, "https://a.b.ads.example/", OPENER), "easylist");
  assert.equal(popupListFor(listed, "https://ads.example.evil/", OPENER), null);
  assert.equal(popupListFor(listed, "about:blank", OPENER), null);
  // A trailing dot doesn't get past requestDomains, as in Chrome.
  assert.equal(popupListFor(listed, "https://ads.example./go", OPENER), "easylist");
  assert.equal(popupListFor(rules([{ urlFilter: "||ads.example^" }]), "https://ads.example./go", OPENER), null);

  const fromSite = rules([{ initiatorDomains: ["site.example"], excludedInitiatorDomains: ["safe.site.example"] }]);
  assert.equal(popupListFor(fromSite, "https://anything.example/", OPENER), "easylist");
  assert.equal(popupListFor(fromSite, "https://anything.example/", "https://safe.site.example/"), null);
  assert.equal(popupListFor(fromSite, "https://anything.example/", "https://elsewhere.example/"), null);

  const thirdParty = rules([{ domainType: "thirdParty", initiatorDomains: ["site.example"] }]);
  assert.equal(popupListFor(thirdParty, "https://ads.other.example/", OPENER), "easylist");
  assert.equal(popupListFor(thirdParty, "https://player.site.example/", OPENER), null);
  assert.equal(popupListFor(thirdParty, "about:blank", OPENER), null);

  const firstParty = rules([{ urlFilter: "/promo", domainType: "firstParty" }]);
  assert.equal(popupListFor(firstParty, "https://www.site.example/promo", OPENER), "easylist");
  assert.equal(popupListFor(firstParty, "https://other.example/promo", OPENER), null);

  const regex = rules([{ regexFilter: "about:blank.*", initiatorDomains: ["site.example"] }]);
  assert.equal(popupListFor(regex, "about:blank", OPENER), "easylist");
  assert.equal(popupListFor(rules([{ regexFilter: "^https://ADS\\." }]), "https://ads.example/", OPENER), "easylist");
  assert.equal(popupListFor(rules([{ regexFilter: "^https://ADS\\.", isUrlFilterCaseSensitive: true }]), "https://ads.example/", OPENER), null);
});

test("an exception from any list beats a block", () => {
  const compiled = compilePopupRules({
    easylist: { block: [{ requestDomains: ["example.com"] }], allow: [] },
    easyprivacy: { block: [], allow: [{ urlFilter: "||accounts.example.com^" }] }
  });

  assert.equal(popupListFor(compiled, "https://ads.example.com/", OPENER), "easylist");
  assert.equal(popupListFor(compiled, "https://accounts.example.com/signin", OPENER), null);
});

test("addresses that don't parse match nothing", () => {
  const compiled = rules([{ urlFilter: "*" }]);
  assert.equal(popupListFor(compiled, "not a url", OPENER), null);
  assert.equal(popupListFor(compiled, "https://ads.example/", ""), null);
  assert.equal(popupListFor(compiled, undefined, OPENER), null);
});

test("the committed rules close what the decision says, and leave the rest", () => {
  const compiled = compilePopupRules(committed);
  const cases = [
    // The fixture's cases (tests/fixtures/popup-cases.js), on the fixture server.
    ["http://localhost:8000/popup-landing.html?case=listed&popunder=1", "http://localhost:8000/popup-page.html", "easylist"],
    ["http://localhost:8000/popup-landing.html?case=control", "http://localhost:8000/popup-page.html", null],
    ["http://127.0.0.1:8000/AdServer/landing.html", "http://localhost:8000/popup-page.html", "easylist"],
    ["http://localhost:8000/AdServer/landing.html", "http://localhost:8000/popup-page.html", null],
    // A listed domain, and an exception the list makes for sign-in.
    ["https://vaitotoo.net/", "https://www.site.example/", "easylist"],
    ["https://accounts.google.com/o/oauth2/auth", "https://www.site.example/", null],
    // The empty-pattern rule: every third-party pop-up from these sites.
    ["https://ads.unlisted.example/", "https://dood.to/e/abc", "easylist"],
    ["https://www.dood.to/d/abc", "https://dood.to/e/abc", null]
  ];

  for (const [url, opener, expected] of cases) {
    assert.equal(popupListFor(compiled, url, opener), expected, `${url} from ${opener}`);
  }
});

test("closures are counted since the page started, by list", () => {
  const closures = [
    { at: 100, list: "easylist" },
    { at: 200, list: "easylist" },
    { at: 300, list: "easyprivacy" },
    { at: "400", list: "easylist" },
    { at: 500 },
    null
  ];

  assert.deepEqual(countClosures(closures, 150), { total: 2, byList: { easylist: 1, easyprivacy: 1 } });
  assert.deepEqual(countClosures(closures, 0), { total: 3, byList: { easylist: 2, easyprivacy: 1 } });
  assert.deepEqual(countClosures(undefined, 0), { total: 0, byList: {} });
});
