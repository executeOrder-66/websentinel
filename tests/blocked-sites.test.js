// Tests for extension/blocking/blocked-sites.js and blocked-sites-store.js
// (decision 0010): what a blocked site is, the rules made from the list,
// what the warning page is told, and the list's storage.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  BLOCKED_SITES_KEY,
  BLOCKED_SITE_ACTION_KEY,
  MAX_BLOCKED_SITES,
  BLOCKED_SITE_RULE_IDS,
  BLOCKED_SITE_PRIORITY,
  CREDENTIALS_PRIORITY,
  CREDENTIALS_FILTER,
  CREDENTIALS_LEFT_OUT_PARAM,
  OPEN_ONCE_PRIORITY,
  normaliseHostname,
  cleanSiteList,
  parseBlockedSiteAction,
  findListedSite,
  buildBlockedSiteRules,
  isBlockedSiteRuleId,
  rulesDiffer,
  blockedAddressState,
  describeBlockedAddress,
  addressWithoutCredentials
} from "../extension/blocking/blocked-sites.js";
import { SITE_ALLOW_PRIORITY } from "../extension/blocking/site-switch.js";

// --- What a blocked site is ------------------------------------------------

test("a hostname is trimmed, lowercased and stripped of one trailing dot", () => {
  for (const input of ["Example.COM", " example.com\n", "example.com.", "EXAMPLE.com."]) {
    assert.equal(normaliseHostname(input), "example.com", JSON.stringify(input));
  }
  assert.equal(normaliseHostname("münchen.de"), "xn--mnchen-3ya.de");
  assert.equal(normaliseHostname("sub.blocked.localhost"), "sub.blocked.localhost");
});

test("anything more or less than a hostname is refused", () => {
  const refused = [
    "https://example.com",
    "example.com/path",
    "example.com:8080",
    "user@example.com",
    "*.example.com",
    "example.com#x",
    "example.com?x",
    "exa mple.com",
    "example.com..",
    "example_site.com",
    "-a.com",
    "a-.com",
    "1.2.3.4",
    "127.1",
    "[::1]",
    "com",
    "localhost",
    "",
    "   ",
    `${"a".repeat(250)}.com`,
    null,
    42,
    ["example.com"]
  ];
  for (const input of refused) {
    assert.equal(normaliseHostname(input), null, JSON.stringify(input));
  }
});

test("a stored list is rebuilt clean: valid, unique, at most the limit", () => {
  assert.deepEqual(cleanSiteList(["Example.com", "example.com", "bad/path", "other.example", 7]), ["example.com", "other.example"]);
  assert.deepEqual(cleanSiteList("example.com"), []);
  assert.deepEqual(cleanSiteList(undefined), []);
  const many = Array.from({ length: MAX_BLOCKED_SITES + 5 }, (_, i) => `site${i}.example`);
  assert.equal(cleanSiteList(many).length, MAX_BLOCKED_SITES);
});

test("the setting falls back to showing a warning", () => {
  assert.equal(parseBlockedSiteAction("stop"), "stop");
  assert.equal(parseBlockedSiteAction("warn"), "warn");
  for (const odd of [undefined, "STOP", "block", "constructor", {}, 1]) {
    assert.equal(parseBlockedSiteAction(odd), "warn", String(odd));
  }
});

test("a listed site covers its subdomains, and the most specific entry wins", () => {
  const sites = ["example.com", "mail.example.com"];
  assert.equal(findListedSite("example.com", sites), "example.com");
  assert.equal(findListedSite("www.example.com", sites), "example.com");
  assert.equal(findListedSite("inbox.mail.example.com", sites), "mail.example.com");
  assert.equal(findListedSite("EXAMPLE.com.", sites), "example.com");
  assert.equal(findListedSite("notexample.com", sites), null);
  assert.equal(findListedSite("example.com.evil", sites), null);
});

// --- The rules -------------------------------------------------------------

const WARNING_URL = "chrome-extension://abcdefghijklmnopabcdefghijklmnop/warning/warning.html";
const EXTENSION_ID = "abcdefghijklmnopabcdefghijklmnop";
const rules = (sites, action) => buildBlockedSiteRules({ sites, action, warningPageUrl: WARNING_URL, extensionId: EXTENSION_ID });

test("with a warning: a redirect for pages, one without a user name or password, a block for frames, and the open-once allow", () => {
  assert.deepEqual(rules(["blocked.localhost", "Example.com"], "warn"), [
    {
      id: BLOCKED_SITE_RULE_IDS.redirect,
      priority: BLOCKED_SITE_PRIORITY,
      action: { type: "redirect", redirect: { regexSubstitution: `${WARNING_URL}#\\0` } },
      condition: { regexFilter: "^https?://.*", requestDomains: ["blocked.localhost", "example.com"], resourceTypes: ["main_frame"] }
    },
    {
      id: BLOCKED_SITE_RULE_IDS.credentials,
      priority: CREDENTIALS_PRIORITY,
      action: { type: "redirect", redirect: { regexSubstitution: `${WARNING_URL}?credentials#\\1\\2` } },
      condition: { regexFilter: "^(https?://)[^/?#]*@(.*)$", requestDomains: ["blocked.localhost", "example.com"], resourceTypes: ["main_frame"] }
    },
    {
      id: BLOCKED_SITE_RULE_IDS.frames,
      priority: BLOCKED_SITE_PRIORITY,
      action: { type: "block" },
      condition: {
        requestDomains: ["blocked.localhost", "example.com"],
        excludedInitiatorDomains: ["blocked.localhost", "example.com"],
        resourceTypes: ["sub_frame"]
      }
    },
    {
      id: BLOCKED_SITE_RULE_IDS.openOnce,
      priority: OPEN_ONCE_PRIORITY,
      action: { type: "allow" },
      condition: { requestDomains: ["blocked.localhost", "example.com"], initiatorDomains: [EXTENSION_ID], resourceTypes: ["main_frame"] }
    }
  ]);
});

test("with \"stop it\" there's no open-once rule, and with no sites there are no rules", () => {
  assert.deepEqual(
    rules(["example.com"], "stop").map((rule) => rule.id),
    [BLOCKED_SITE_RULE_IDS.redirect, BLOCKED_SITE_RULE_IDS.credentials, BLOCKED_SITE_RULE_IDS.frames]
  );
  assert.deepEqual(rules([], "warn"), []);
  assert.deepEqual(rules(["not a site"], "warn"), []);
});

test("the rules sit above the per-site switch and the lists, and open-once above them", () => {
  assert.ok(BLOCKED_SITE_PRIORITY > SITE_ALLOW_PRIORITY);
  assert.ok(BLOCKED_SITE_PRIORITY > 1);
  assert.ok(OPEN_ONCE_PRIORITY > BLOCKED_SITE_PRIORITY);
  // Two redirects of equal priority have no agreed order (decision 0053
  // §2.1), and open-once must still win over both.
  assert.ok(CREDENTIALS_PRIORITY > BLOCKED_SITE_PRIORITY);
  assert.ok(OPEN_ONCE_PRIORITY > CREDENTIALS_PRIORITY);
  assert.ok(isBlockedSiteRuleId(BLOCKED_SITE_RULE_IDS.credentials));
  for (const rule of rules(["example.com"], "warn")) {
    assert.ok(isBlockedSiteRuleId(rule.id), rule.id);
    // requestDomains, never urlFilter (Lesson 10.15.2 §6).
    assert.equal("urlFilter" in rule.condition, false);
  }
  assert.equal(isBlockedSiteRuleId(1), false);
  assert.equal(isBlockedSiteRuleId(901000), false);
});

test("installed and wanted rules compare regardless of key order", () => {
  const wanted = rules(["example.com"], "warn");
  const reordered = wanted.map((rule) => ({ condition: rule.condition, action: rule.action, priority: rule.priority, id: rule.id })).reverse();
  assert.equal(rulesDiffer(reordered, wanted), false);
  assert.equal(rulesDiffer(rules(["example.com"], "stop"), wanted), true);
  assert.equal(rulesDiffer([], wanted), true);
});

// --- What the warning page is told -----------------------------------------

test("the warning page's state comes from its address and the current list and setting", () => {
  const settings = (action) => ({ sites: ["blocked.localhost"], action });

  assert.deepEqual(blockedAddressState("http://blocked.localhost:8000/a?b", settings("warn")), { state: "warn", site: "blocked.localhost" });
  assert.deepEqual(blockedAddressState("https://sub.blocked.localhost/", settings("stop")), { state: "stop", site: "blocked.localhost" });
  assert.deepEqual(blockedAddressState("http://other.localhost/", settings("warn")), { state: "not-listed", site: null });
  for (const odd of ["", "javascript:alert(1)", "data:text/html,x", "not a url", `http://blocked.localhost/${"a".repeat(4100)}`, undefined]) {
    assert.deepEqual(blockedAddressState(odd, settings("warn")), { state: "invalid", site: null }, String(odd).slice(0, 30));
  }
});

test("the page is given the host, protocol and port of an address, never its path or credentials", () => {
  assert.deepEqual(describeBlockedAddress("http://user:pw@blocked.localhost:8000/secret/path?token=1"), {
    hostname: "blocked.localhost",
    protocol: "http:",
    port: "8000",
    hasQuery: true,
    hasHash: false,
    hasCredentials: true
  });
  assert.equal(describeBlockedAddress("https://example.com/").port, "");
  assert.equal(describeBlockedAddress("javascript:alert(1)"), null);
  assert.equal(describeBlockedAddress("nonsense"), null);
});

// --- A user name and password (decision 0053) ------------------------------

// What the browser does with the two redirect rules, in JavaScript: the
// credentials rule, at the higher priority, wherever its pattern matches,
// else the general one. RE2 and JavaScript read this pattern alike. The
// addresses are parsed first, as the browser has them; headed Brave and
// Chrome are the build's measurement (decision 0053 §5).
function redirectFor(address) {
  const href = new URL(address).href;
  const match = new RegExp(CREDENTIALS_FILTER).exec(href);
  return match ? `${WARNING_URL}?${CREDENTIALS_LEFT_OUT_PARAM}#${match[1]}${match[2]}` : `${WARNING_URL}#${href}`;
}

test("an address with a user name or password is redirected without them, and marked", () => {
  const cases = [
    ["http://user:pass@blocked.localhost:8000/p?q=1#f", "?credentials#http://blocked.localhost:8000/p?q=1#f"],
    ["https://user@blocked.localhost/", "?credentials#https://blocked.localhost/"],
    ["http://:pass@blocked.localhost/", "?credentials#http://blocked.localhost/"],
    // Parsed first: a second "@" in the user name becomes %40.
    ["http://a@b:c@blocked.localhost/x", "?credentials#http://blocked.localhost/x"],
    ["http://us%2Fer:p%40ss@blocked.localhost/", "?credentials#http://blocked.localhost/"],
    // An "@" after the host is the address's own, not a user name.
    ["http://blocked.localhost/a@b?c@d#e@f", "#http://blocked.localhost/a@b?c@d#e@f"],
    ["http://blocked.localhost/", "#http://blocked.localhost/"]
  ];
  for (const [address, expected] of cases) {
    const target = redirectFor(address);
    assert.equal(target, `${WARNING_URL}${expected}`, address);
    const fragment = target.slice(target.indexOf("#") + 1);
    const url = new URL(fragment);
    assert.equal(url.username + url.password, "", address);
    assert.equal(url.hostname, "blocked.localhost", address);
  }
});

test("the page is told a user name or password was left out, and opens the address without them", () => {
  assert.equal(describeBlockedAddress("http://blocked.localhost/", { credentialsLeftOut: true }).hasCredentials, true);
  assert.equal(describeBlockedAddress("http://blocked.localhost/").hasCredentials, false);

  assert.equal(addressWithoutCredentials("http://user:pw@blocked.localhost:8000/p?q=1#f"), "http://blocked.localhost:8000/p?q=1#f");
  assert.equal(addressWithoutCredentials("https://user@blocked.localhost/"), "https://blocked.localhost/");
  // Without them, the address is kept as given.
  assert.equal(addressWithoutCredentials("http://blocked.localhost/p?q=1#f"), "http://blocked.localhost/p?q=1#f");
  assert.equal(addressWithoutCredentials("javascript:alert(1)"), null);
  assert.equal(addressWithoutCredentials("nonsense"), null);
});

// --- Storage -----------------------------------------------------------------

// A fake chrome.storage.local and navigator.locks: the lock runs callbacks
// one at a time, as Web Locks do; `interleave` lets two edits read the same
// snapshot when the lock is bypassed.
function fakeStorage() {
  const data = {};
  const calls = [];
  const local = {
    get: async (keys) => {
      await new Promise((resolve) => setTimeout(resolve, 1));
      const wanted = Array.isArray(keys) ? keys : [keys];
      return Object.fromEntries(wanted.filter((key) => key in data).map((key) => [key, structuredClone(data[key])]));
    },
    set: async (items) => {
      await new Promise((resolve) => setTimeout(resolve, 1));
      Object.assign(data, structuredClone(items));
    },
    setAccessLevel: async (options) => calls.push(["setAccessLevel", options])
  };
  let queue = Promise.resolve();
  const locks = {
    request: (name, callback) => {
      calls.push(["lock", name]);
      const run = queue.then(callback);
      queue = run.catch(() => {});
      return run;
    }
  };
  return { data, calls, local, locks };
}

async function withStore(fake, fn) {
  globalThis.chrome = { storage: { local: fake.local } };
  Object.defineProperty(globalThis, "navigator", { value: { locks: fake.locks }, configurable: true });
  const store = await import(`../extension/blocking/blocked-sites-store.js?case=${Math.random()}`);
  try {
    return await fn(store);
  } finally {
    delete globalThis.chrome;
  }
}

test("the store reads a clean list and setting, and locks the area to trusted contexts", async () => {
  const fake = fakeStorage();
  fake.data[BLOCKED_SITES_KEY] = ["Example.com", "bad/path"];
  fake.data[BLOCKED_SITE_ACTION_KEY] = "odd";

  await withStore(fake, async (store) => {
    assert.deepEqual(await store.readBlockedSites(), { sites: ["example.com"], action: "warn" });
    await store.lockBlockedSitesStorage();
    assert.deepEqual(fake.calls.at(-1), ["setAccessLevel", { accessLevel: "TRUSTED_CONTEXTS" }]);
    await store.writeBlockedSiteAction("stop");
    assert.equal(fake.data[BLOCKED_SITE_ACTION_KEY], "stop");
    await store.writeBlockedSiteAction("block");
    assert.equal(fake.data[BLOCKED_SITE_ACTION_KEY], "warn");
  });
});

test("concurrent adds and removes are all kept, each under the lock", async () => {
  const fake = fakeStorage();

  await withStore(fake, async (store) => {
    const adds = Array.from({ length: 20 }, (_, i) => store.addBlockedSite(`site${i}.example`));
    await Promise.all(adds);
    assert.equal(fake.data[BLOCKED_SITES_KEY].length, 20);

    await Promise.all([store.removeBlockedSite("site3.example"), store.addBlockedSite("Site3.Example"), store.removeBlockedSite("site4.example")]);
    assert.equal(fake.data[BLOCKED_SITES_KEY].length, 19);
    assert.ok(fake.data[BLOCKED_SITES_KEY].includes("site3.example"));
    assert.ok(!fake.data[BLOCKED_SITES_KEY].includes("site4.example"));
    assert.ok(fake.calls.filter(([kind]) => kind === "lock").every(([, name]) => name === store.BLOCKED_SITES_LOCK));
  });
});
