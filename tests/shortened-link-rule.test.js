// Unit tests for extension/detection/shortened-link-rule.js (decision 0038,
// MVP line 6). The hosts are real entries of the bundled list,
// PeterDaveHello/url-shorteners: these are strings in a test, never opened,
// and no fixture page names them (decision 0018 §3).
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { detectShortenedLink, listedShortenerDomain } from "../extension/detection/shortened-link-rule.js";
import { SHORTENER_HOSTS } from "../extension/detection/shortener-hosts.js";
import { collectFindings, LINK_RULES } from "../extension/detection/collect-findings.js";
import { calculateRisk } from "../extension/risk/risk-engine.js";

const CONTEXT = { page: { host: "news.example", protocol: "https:" } };

function link(href, text = "Read more") {
  const url = new URL(href);
  return {
    text,
    url: { href: `${url.origin}${url.pathname}`, protocol: url.protocol, hostname: url.hostname, port: url.port, pathname: url.pathname, hasQuery: url.search !== "", hasHash: url.hash !== "" },
    destination: { category: "cross-origin", isHttp: /^https?:$/.test(url.protocol), sameOrigin: false },
    signals: []
  };
}

const detect = (href, context = CONTEXT) => detectShortenedLink(link(href), context);
const reasonFor = (host) => `The link goes to ${host}, which is on a public list of link-shortening services. Its address doesn't name the page it leads to.`;

test("a link to a listed service is a low finding naming the host", () => {
  assert.deepEqual(detect("https://bit.ly/3AbCdEf"), {
    type: "shortened-link",
    severity: "low",
    score: 10,
    count: 1,
    reasons: [reasonFor("bit.ly")]
  });
});

test("the rule is one of the page scan's link rules, so Inspect Mode runs it too", () => {
  assert.ok(LINK_RULES.includes(detectShortenedLink));
  const findings = collectFindings({ ...CONTEXT, links: [link("https://tinyurl.com/abc"), link("https://cnn.it/xyz"), link("https://news.example/story")] });
  assert.deepEqual(findings.map(({ type, severity, count, reasons }) => [type, severity, count, reasons]), [
    ["shortened-link", "low", 2, [reasonFor("tinyurl.com"), reasonFor("cnn.it")]]
  ]);
  assert.equal(calculateRisk(findings).score, 10);
});

test("a subdomain of a listed domain counts, at a dot; a name that only ends the same way doesn't", () => {
  assert.equal(detect("https://www.bit.ly/abc").reasons[0], reasonFor("www.bit.ly"));
  assert.equal(detect("https://a.b.bit.ly/abc").reasons[0], reasonFor("a.b.bit.ly"));
  assert.equal(detect("https://notbit.ly/abc"), null);
  assert.equal(detect("https://bit.ly.news.example/abc"), null, "the listed name in front of another site's");
  assert.equal(listedShortenerDomain("WWW.BIT.LY."), "bit.ly", "case and a final dot");
  assert.equal(listedShortenerDomain("ly"), null, "a lone top-level label is never looked up");
  assert.equal(listedShortenerDomain(""), null);
  assert.equal(listedShortenerDomain(undefined), null);
});

test("a link to a service's own home page isn't a short link", () => {
  assert.equal(detect("https://bit.ly/"), null);
  assert.equal(detect("https://bit.ly"), null);
  assert.ok(detect("https://bit.ly/a"), "one character after the slash is a path");
});

test("only http(s) addresses are read", () => {
  const ftp = link("https://bit.ly/abc");
  ftp.url.protocol = "ftp:";
  assert.equal(detectShortenedLink(ftp, CONTEXT), null);
  assert.equal(detectShortenedLink({ url: { href: "mailto:a@bit.ly", protocol: "mailto:", hostname: "", pathname: "a@bit.ly" } }, CONTEXT), null);
  assert.equal(detectShortenedLink({ url: null }, CONTEXT), null);
  assert.equal(detectShortenedLink(null, CONTEXT), null);
  assert.equal(detectShortenedLink({ url: { protocol: "https:", hostname: "bit.ly" } }, CONTEXT), null, "no path");
  assert.ok(detect("http://bit.ly/abc"));
});

test("a port, or a name and password before the host, doesn't change the host", () => {
  assert.equal(detect("https://bit.ly:8443/abc").reasons[0], reasonFor("bit.ly"));
  assert.equal(detect("https://visitor:secret@bit.ly/abc").reasons[0], reasonFor("bit.ly"));
});

test("a service's links on its own site, or its parent's or a subdomain's, aren't reported", () => {
  assert.equal(detect("https://bit.ly/abc", { page: { host: "bit.ly", protocol: "https:" } }), null);
  assert.equal(detect("https://bit.ly/abc", { page: { host: "www.bit.ly", protocol: "https:" } }), null);
  assert.equal(detect("https://www.bit.ly/abc", { page: { host: "bit.ly", protocol: "https:" } }), null);
  // Without the public suffix list, a company's site and its short domain
  // aren't related (§3b): CNN's cnn.it on cnn.com is reported.
  assert.equal(detect("https://cnn.it/abc", { page: { host: "edition.cnn.com", protocol: "https:" } }).reasons[0], reasonFor("cnn.it"));
});

test("without a page, or on a page with no host, the link is still read", () => {
  assert.ok(detect("https://bit.ly/abc", {}));
  assert.ok(detect("https://bit.ly/abc", undefined));
  assert.ok(detect("https://bit.ly/abc", { page: { host: "", protocol: "file:" } }));
});

// §3b: companies' own short domains and chat links are on the list, and
// reported like any other.
test("companies' short domains and chat links on the list are reported", () => {
  for (const href of ["https://amzn.to/x", "https://youtu.be/x", "https://t.co/x", "https://wa.me/15550100", "https://t.me/lab", "https://discord.gg/lab"]) {
    assert.equal(detect(href)?.reasons[0], reasonFor(new URL(href).hostname), href);
  }
});

test("every bundled host is matched, and none of the lab's or a reserved name is", () => {
  assert.equal(SHORTENER_HOSTS.length, 1454);
  assert.ok(Object.isFrozen(SHORTENER_HOSTS));
  for (const host of SHORTENER_HOSTS) {
    assert.equal(listedShortenerDomain(host), host, host);
  }
  for (const host of ["go.localhost", "localhost", "elsewhere.localhost", "127.0.0.1", "consent.example", "lab.test"]) {
    assert.equal(listedShortenerDomain(host), null, host);
  }
});

// Hard boundary #4: the reason says what the list and the address show.
test("the reason doesn't say where the link goes or what it is", () => {
  const [reason] = detect("https://bit.ly/abc").reasons;
  assert.doesNotMatch(reason, /\b(safe|malicious|phishing|scam|dangerous|redirects to|leads to [a-z])/i);
});
