// Unit tests for extension/scanner/ -- the observation layer, which had no
// automated coverage before this file. Uses the same sandbox as
// smoke-page.test.js: the real scanner files, loaded as classic scripts in
// manifest order, over a minimal fake DOM.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { detectSuspiciousUrlStructure } from "../extension/detection/url-structure-rule.js";
import {
  loadScannerScripts,
  evaluate,
  parseElements,
  parseForms,
  parseIframes,
  fakeDocument,
  FakeHTMLFormElement
} from "./helpers/content-script-sandbox.js";

const PAGE_URL = "https://site.example/articles/index.html";

function scanLinksIn(html, pageUrl = PAGE_URL) {
  const anchors = parseElements(html, "a");
  const sandbox = loadScannerScripts({
    location: new URL(pageUrl),
    document: {
      baseURI: pageUrl,
      URL: pageUrl,
      querySelectorAll: (selector) => (selector === "a" ? anchors : [])
    }
  });

  return evaluate(sandbox, "scanLinks()");
}

test("relative hrefs resolve against the page and classify as same-origin", () => {
  const [link] = scanLinksIn('<a href="../about">  About us  </a>');

  assert.equal(link.text, "About us");
  assert.equal(link.url.href, "https://site.example/about");
  assert.equal(link.destination.category, "same-origin");
  assert.deepEqual(link.signals, []);
});

test("an anchor with no href yields a null url instead of an invented one", () => {
  const [link] = scanLinksIn("<a>Placeholder</a>");

  assert.equal(link.url, null);
  assert.equal(link.destination.category, "invalid");
  assert.deepEqual(link.signals, []);
});

test("the download attribute is recorded as authored", () => {
  const [bare, named, absent] = scanLinksIn(
    '<a href="/r.pdf" download>a</a><a href="/r" download="report.pdf">b</a><a href="/r">c</a>'
  );

  assert.deepEqual([bare.hasDownloadAttribute, bare.downloadFilename], [true, null]);
  assert.deepEqual([named.hasDownloadAttribute, named.downloadFilename], [true, "report.pdf"]);
  assert.deepEqual([absent.hasDownloadAttribute, absent.downloadFilename], [false, null]);
});

test("target is recorded raw and rel is split into lowercase tokens", () => {
  const [withBoth, without] = scanLinksIn(
    '<a href="https://x.example/" target="_blank" rel="  NoOpener   OPENER ">a</a><a href="/">b</a>'
  );

  assert.equal(withBoth.target, "_blank");
  assert.deepEqual(withBoth.rel, ["noopener", "opener"]);
  assert.equal(without.target, null);
  assert.deepEqual(without.rel, []);
});

// Decision 0028: HTML's "get an element's target" (WHATWG, "The base
// element"), recorded as effectiveTarget beside the raw target.
function scanAnchorsUnderBase(anchors, baseTarget) {
  const bases = baseTarget === undefined ? [] : [{ getAttribute: (name) => (name === "target" ? baseTarget : null) }];
  const sandbox = loadScannerScripts({
    location: new URL(PAGE_URL),
    document: {
      baseURI: PAGE_URL,
      URL: PAGE_URL,
      querySelectorAll: (selector) => (selector === "a" ? anchors : selector === "base[target]" ? bases : [])
    }
  });
  return evaluate(sandbox, "scanLinks()");
}

test("the effective target is the link's own target, even an empty one, else the first base element's, else null", () => {
  const anchors = parseElements('<a href="/" target="other-window">a</a><a href="/" target="">b</a><a href="/">c</a>', "a");
  const [own, empty, none] = scanAnchorsUnderBase(anchors, "_blank");
  assert.deepEqual([own.target, own.effectiveTarget], ["other-window", "other-window"]);
  assert.deepEqual([empty.target, empty.effectiveTarget], ["", ""]);
  assert.deepEqual([none.target, none.effectiveTarget], [null, "_blank"]);

  const [alone] = scanAnchorsUnderBase(parseElements('<a href="/">d</a>', "a"));
  assert.deepEqual([alone.target, alone.effectiveTarget], [null, null]);
});

test("a target holding an ASCII tab or newline and a \"<\" becomes _blank", () => {
  const [tab, lf, cr] = [9, 10, 13].map((code) => String.fromCodePoint(code));
  const anchor = (target) => ({
    getAttribute: (name) => ({ href: "/", target })[name] ?? null,
    hasAttribute: (name) => name === "href" || name === "target",
    textContent: "x"
  });
  const values = [`w${tab}<x`, `w${lf}<x`, `w${cr}<x`, `w${lf}x`, "w<x"];
  const links = scanAnchorsUnderBase(values.map(anchor));
  assert.deepEqual(
    links.map((link) => link.effectiveTarget),
    ["_blank", "_blank", "_blank", `w${lf}x`, "w<x"]
  );
  assert.deepEqual(links.map((link) => link.target), values, "the raw target is kept");
});

test("observations carry facts, never verdicts", () => {
  const [link] = scanLinksIn('<a href="http://192.0.2.1:8080/x">x</a>');

  for (const key of ["suspicious", "malicious", "risky", "safe", "score", "severity"]) {
    assert.equal(key in link, false, `link observation has a verdict-like field: ${key}`);
  }
  assert.deepEqual(
    link.signals.map((signal) => signal.type),
    ["ip-address-hostname", "explicit-port"]
  );
});

// Hard boundary #1: the page line in the popup needs a host, and nothing
// more -- a URL's path and query string can carry session tokens.
test("scanPage identifies the page by host and protocol only", () => {
  const pageUrl = "https://bank.example/account?session=SECRET-TOKEN#frag";
  const sandbox = loadScannerScripts({
    location: new URL(pageUrl),
    document: { baseURI: pageUrl, URL: pageUrl, querySelectorAll: () => [] }
  });

  const result = evaluate(sandbox, "scanPage()");

  assert.deepEqual(result.page, { host: "bank.example", protocol: "https:" });
  assert.equal(JSON.stringify(result).includes("SECRET-TOKEN"), false);
});

// Decision 0011 §3, §5: the request log and the site's permission join the
// scan. Nothing asked yet, and the sandbox has no Notification.
test("scanPage includes the notification request log and the site's permission", () => {
  const pageUrl = "https://site.example/";
  const sandbox = loadScannerScripts({
    location: new URL(pageUrl),
    document: { baseURI: pageUrl, URL: pageUrl, querySelectorAll: () => [] }
  });

  const result = evaluate(sandbox, "scanPage()");

  assert.deepEqual(result.notificationRequests, []);
  assert.equal(result.notificationPermission, null);
});

function scanFormsIn(html, pageUrl = PAGE_URL) {
  const { forms, controls } = parseForms(html, { baseURI: pageUrl, documentURL: pageUrl });
  const sandbox = loadScannerScripts({
    HTMLFormElement: FakeHTMLFormElement,
    location: new URL(pageUrl),
    document: fakeDocument({ url: pageUrl, forms, controls })
  });

  return evaluate(sandbox, "scanForms()");
}

// Decision 0032 (F30): where each submission opens. A <base target> and the
// page's frames come from the fake page.
function scanFormsWith(html, { baseTarget } = {}) {
  const { forms, controls } = parseForms(html, { baseURI: PAGE_URL, documentURL: PAGE_URL });
  const iframes = parseIframes(html, { baseURI: PAGE_URL });
  const bases = baseTarget === undefined ? [] : [{ getAttribute: (name) => (name === "target" ? baseTarget : null) }];
  const sandbox = loadScannerScripts({
    HTMLFormElement: FakeHTMLFormElement,
    location: new URL(PAGE_URL),
    document: fakeDocument({ url: PAGE_URL, forms, controls, iframes, bases })
  });
  return evaluate(sandbox, "scanForms()");
}
const opening = (entry) => [entry.viaSubmitButton, entry.action, entry.method, entry.effectiveTarget, entry.targetsFrame];

test("a form's rel and where its own submission opens are recorded", () => {
  const [form] = scanFormsWith('<form action="https://other.example/s" target="pay-window" rel=" NoOpener  OPENER"><input name="q"></form>');
  assert.deepEqual(form.rel, ["noopener", "opener"]);
  assert.deepEqual(form.submissionTargets.map(opening), [[false, "https://other.example/s", "get", "pay-window", false]]);
  assert.equal(form.submissionTargets[0].destination.category, "cross-origin");

  const [plain] = scanFormsWith('<form action="https://other.example/s"><input name="q"></form>');
  assert.deepEqual(plain.rel, []);
  assert.deepEqual(plain.submissionTargets.map(opening), [[false, "https://other.example/s", "get", null, false]]);
});

test("a form with no target takes the page's <base target>; its own target, even empty, wins", () => {
  const [none, own, empty] = scanFormsWith(
    '<form action="/a"><input name="q"></form><form action="/b" target="pay-window"><input name="q"></form><form action="/c" target=""><input name="q"></form>',
    { baseTarget: "_blank" }
  );
  assert.equal(none.submissionTargets[0].effectiveTarget, "_blank");
  assert.equal(own.submissionTargets[0].effectiveTarget, "pay-window");
  assert.equal(empty.submissionTargets[0].effectiveTarget, "");
});

test("a button's formtarget is a submission of its own, with the form's action, and a button changing nothing isn't", () => {
  const [form] = scanFormsWith(
    '<form action="https://other.example/s" target="_self"><input name="q">' +
      '<button type="submit">Plain</button>' +
      '<button type="submit" formtarget="pay-window">To a window</button>' +
      '<button type="submit" formtarget="pay-window">Same again</button>' +
      '<button type="submit" formaction="https://collector.example/p">Elsewhere</button></form>'
  );
  assert.deepEqual(form.submissionTargets.map(opening), [
    [false, "https://other.example/s", "get", "_self", false],
    [true, "https://other.example/s", "get", "pay-window", false],
    [true, "https://collector.example/p", "get", "_self", false]
  ]);
  // The two form rules' list is as before: only the formaction button.
  assert.deepEqual(form.submitters.map((entry) => entry.action), ["https://collector.example/p"]);
});

test("a target naming a frame on this page is marked, compared exactly", () => {
  const [framed, other] = scanFormsWith(
    '<iframe name="pay-frame" src="about:blank"></iframe>' +
      '<form action="https://other.example/s" target="pay-frame"><input name="q"></form>' +
      '<form action="https://other.example/s" target="Pay-Frame"><input name="q"><button formtarget="pay-frame">Into the frame</button></form>'
  );
  assert.equal(framed.submissionTargets[0].targetsFrame, true);
  assert.deepEqual(other.submissionTargets.map((entry) => entry.targetsFrame), [false, true]);
});

test("controls named rel or target don't hide the form's own attributes", () => {
  const [form] = scanFormsWith('<form action="https://other.example/s" target="pay-window" rel="opener"><input name="rel"><input name="target"></form>');
  assert.deepEqual(form.rel, ["opener"]);
  assert.equal(form.submissionTargets[0].effectiveTarget, "pay-window");
});

test("a link's target naming a frame on this page is marked", () => {
  const anchors = parseElements('<a href="https://x.example/" target="pay-frame">a</a><a href="https://x.example/" target="pay-window">b</a><a href="/">c</a>', "a");
  const frames = [{ __attributes: new Map([["name", "pay-frame"]]) }];
  const sandbox = loadScannerScripts({
    location: new URL(PAGE_URL),
    document: {
      baseURI: PAGE_URL,
      URL: PAGE_URL,
      querySelectorAll: (selector) => (selector === "a" ? anchors : selector === "iframe[name], frame[name]" ? frames : [])
    }
  });
  const links = evaluate(sandbox, "scanLinks()");
  assert.deepEqual(links.map((link) => link.targetsFrame), [true, false, false]);
});

test("a form's action, method, and target are recorded and classified", () => {
  const [form] = scanFormsIn(
    '<form action="https://other.example/submit" method="POST" target="_blank"><input name="q"></form>'
  );

  assert.equal(form.action, "https://other.example/submit");
  assert.equal(form.method, "post");
  assert.equal(form.target, "_blank");
  assert.equal(form.controlCount, 1);
  assert.equal(form.hasPasswordField, false);
  assert.equal(form.destination.category, "cross-origin");
});

test("a form with no action submits to the page itself", () => {
  const [form] = scanFormsIn('<form><input name="q"></form>');

  assert.equal(form.action, PAGE_URL);
  assert.equal(form.method, "get");
  assert.equal(form.destination.category, "same-origin");
});

// The bug this phase fixed. MDN: "a form with an input named action will
// have its action property return that input instead of the form's action
// HTML attribute." WordPress forms carry <input name="action"> routinely.
test("controls named action, method, target, or elements don't hijack the form's properties", () => {
  const [form] = scanFormsIn(
    '<form action="https://accounts.example/login" method="post" target="_self">' +
      '<input type="hidden" name="action" value="login">' +
      '<input type="hidden" name="method" value="x">' +
      '<input type="hidden" name="target" value="y">' +
      '<input type="hidden" name="elements" value="z">' +
      "</form>"
  );

  assert.equal(form.action, "https://accounts.example/login");
  assert.equal(form.method, "post");
  assert.equal(form.target, "_self");
  assert.equal(form.controlCount, 4);
  assert.equal(form.destination.category, "cross-origin");
});

test("a password field is detected whatever the attribute's casing", () => {
  const [lower, upper, none] = scanFormsIn(
    '<form><input type="password" name="p"></form>' +
      '<form><input type="PASSWORD" name="p"></form>' +
      '<form><input type="text" name="u"><button>Go</button></form>'
  );

  assert.equal(lower.hasPasswordField, true);
  assert.equal(upper.hasPasswordField, true);
  assert.equal(none.hasPasswordField, false);
});

// Lesson 10.11.2 §5: a "show password" toggle switches the field to
// type="text"; its autocomplete still declares what it is.
test("a field whose autocomplete declares a password counts as a password field", () => {
  const forms = scanFormsIn(
    '<form><input type="text" autocomplete="current-password" name="p"></form>' +
      '<form><input autocomplete="NEW-PASSWORD" name="p"></form>' +
      '<form><input autocomplete="section-login current-password" name="p"></form>' +
      '<form><textarea autocomplete="new-password" name="p"></textarea></form>'
  );

  assert.deepEqual(forms.map((form) => form.hasPasswordField), [true, true, true, true]);
});

// Lesson 10.11.2 §5: payment-card and one-time-code fields are known only by
// what their autocomplete declares.
test("payment-card and one-time-code fields are recognised by their declared purpose", () => {
  const [card, expiry, code, both, neither] = scanFormsIn(
    '<form><input autocomplete="cc-number" name="n"></form>' +
      '<form><select autocomplete="billing cc-exp-month" name="m"></select></form>' +
      '<form><input autocomplete="one-time-code" inputmode="numeric" name="c"></form>' +
      '<form><input autocomplete="CC-CSC" name="s"><input autocomplete="one-time-code" name="c"></form>' +
      '<form><input name="cardnumber" placeholder="Card number"><input inputmode="numeric" maxlength="6" name="otp"></form>'
  );

  assert.deepEqual([card.hasPaymentCardField, card.hasOneTimeCodeField], [true, false]);
  assert.deepEqual([expiry.hasPaymentCardField, expiry.hasOneTimeCodeField], [true, false]);
  assert.deepEqual([code.hasPaymentCardField, code.hasOneTimeCodeField], [false, true]);
  assert.deepEqual([both.hasPaymentCardField, both.hasOneTimeCodeField], [true, true]);
  assert.deepEqual([neither.hasPaymentCardField, neither.hasOneTimeCodeField], [false, false]);
  assert.equal(card.hasPasswordField, false);
});

test("hidden and button-like inputs don't declare payment or code fields", () => {
  const forms = scanFormsIn(
    '<form><input type="hidden" autocomplete="cc-number" name="n"></form>' +
      '<form><input type="hidden" autocomplete="one-time-code" name="c"></form>' +
      '<form><button autocomplete="cc-number">Pay</button></form>'
  );

  assert.deepEqual(
    forms.map((form) => [form.hasPaymentCardField, form.hasOneTimeCodeField]),
    [[false, false], [false, false], [false, false]]
  );
});

test("names, hidden inputs and other autocomplete values don't make a password field", () => {
  const forms = scanFormsIn(
    '<form><input type="text" name="password"></form>' +
      '<form><input type="passwrd" name="p"></form>' +
      '<form><input type="hidden" autocomplete="current-password" name="p"></form>' +
      '<form><input type="text" autocomplete="username" name="u"></form>' +
      '<form><input type="text" autocomplete="off" name="q"></form>' +
      '<form><input type="text" autocomplete="current-password new-password" name="p"></form>'
  );

  assert.deepEqual(forms.map((form) => form.hasPasswordField), [false, false, false, false, false, false]);
});

// Hard boundary #1. Every fake control's `value` throws when read, so if the
// scanner touched one this test would error rather than pass.
test("scanning a form never reads what is typed into it", () => {
  assert.doesNotThrow(() =>
    scanFormsIn('<form action="/login"><input type="text" name="user"><input type="password" name="pass"></form>')
  );

  const [form] = scanFormsIn('<form><input type="password" name="pass"></form>');
  assert.deepEqual(Object.keys(form).sort(), [
    "action",
    "controlCount",
    "destination",
    "hasOneTimeCodeField",
    "hasPasswordField",
    "hasPaymentCardField",
    "method",
    "rel",
    "submissionTargets",
    "submitters",
    "target"
  ]);
});

// MDN (<button>): formaction "Overrides the action attribute of the button's
// form owner". Without this, a form with a harmless action could hide its
// real destination on a button.
test("a submit button's formaction is recorded with its effective destination", () => {
  const [form] = scanFormsIn(
    '<form action="/login" method="post"><input type="password" name="p">' +
      '<button formaction="https://collector.example/post">Sign in</button></form>'
  );

  assert.equal(form.destination.category, "same-origin");
  assert.deepEqual(form.submitters, [
    {
      action: "https://collector.example/post",
      method: "post",
      destination: { category: "cross-origin", isHttp: true, sameOrigin: false }
    }
  ]);
});

test("a formmethod override keeps the form's action and records the new method", () => {
  const [form] = scanFormsIn(
    '<form action="https://site.example/x" method="dialog"><button formmethod="post">Send</button></form>'
  );

  assert.deepEqual(
    form.submitters.map(({ action, method }) => ({ action, method })),
    [{ action: "https://site.example/x", method: "post" }]
  );
});

test("buttons without overrides, and non-submit buttons, are not recorded", () => {
  const [form] = scanFormsIn(
    '<form action="/x"><button>Plain submit</button>' +
      '<button type="button" formaction="https://collector.example/">Script button</button>' +
      '<button type="reset" formaction="https://collector.example/">Reset</button></form>'
  );

  assert.deepEqual(form.submitters, []);
});

test("a button with an invalid type is a submit button, as MDN specifies", () => {
  const [form] = scanFormsIn('<form action="/x"><button type="bogus" formaction="https://collector.example/">Go</button></form>');

  assert.equal(form.submitters.length, 1);
});

// MDN (HTMLFormElement.elements): image inputs "are omitted for historical
// reasons" -- so they are found through the document, not `elements`.
test("an image submit input is found even though elements omits it", () => {
  const [form] = scanFormsIn(
    '<form action="/x"><input type="image" src="go.png" alt="Go" formaction="https://images.example/in"></form>'
  );

  assert.equal(form.controlCount, 0);
  assert.equal(form.submitters[0].action, "https://images.example/in");
});

test("a button outside the form but linked with form= is attributed to it", () => {
  const [linked, other] = scanFormsIn(
    '<form id="login" action="/x"><input type="password" name="p"></form>' +
      '<form id="other" action="/y"></form>' +
      '<button form="login" formaction="https://detached.example/in">Sign in</button>'
  );

  assert.equal(linked.submitters[0].action, "https://detached.example/in");
  assert.deepEqual(other.submitters, []);
});

test("duplicate overrides are recorded once", () => {
  const [form] = scanFormsIn(
    '<form action="/x"><button formaction="https://c.example/">A</button><button formaction="https://c.example/">B</button></form>'
  );

  assert.equal(form.submitters.length, 1);
});

// Lesson 10.4.1 §3: "`url.href` contains *all* of it -- the credentials, the
// query, and the fragment." Stored hrefs keep the location and record only
// whether those parts existed (§6's describeUrl() approach).
test("a link's stored href drops credentials, query string, and fragment", () => {
  const [link] = scanLinksIn(
    '<a href="https://user:pass@site.example:8443/reset?token=SECRET#frag">Reset</a>'
  );

  assert.equal(link.url.href, "https://site.example:8443/reset");
  assert.equal(link.url.pathname, "/reset");
  assert.deepEqual(
    [link.url.hasQuery, link.url.hasHash, link.url.hasUrlCredentials],
    [true, true, true]
  );
});

test("a link without those parts records them as absent", () => {
  const [link] = scanLinksIn('<a href="/about">About</a>');

  assert.deepEqual(
    [link.url.hasQuery, link.url.hasHash, link.url.hasUrlCredentials],
    [false, false, false]
  );
});

test("non-http schemes lose their query too, without breaking", () => {
  const [mail, script] = scanLinksIn(
    '<a href="mailto:help@site.example?subject=SECRET&amp;body=SECRET">Mail</a>' +
      '<a href="javascript:void(0)">Menu</a>'
  );

  assert.equal(mail.url.href, "mailto:help@site.example");
  assert.equal(mail.url.hasQuery, true);
  assert.equal(script.url.href, "javascript:void(0)");
});

test("form actions and submit-button overrides are stored without their query", () => {
  const [form] = scanFormsIn(
    '<form action="https://site.example/submit?csrf=SECRET#x" method="post">' +
      '<button formaction="https://collector.example/post?sid=SECRET">Go</button></form>'
  );

  assert.equal(form.action, "https://site.example/submit");
  assert.equal(form.submitters[0].action, "https://collector.example/post");
});

function scanIframesIn(html, pageUrl = PAGE_URL) {
  const iframes = parseIframes(html, { baseURI: pageUrl });
  const sandbox = loadScannerScripts({
    location: new URL(pageUrl),
    document: fakeDocument({ url: pageUrl, iframes })
  });

  return evaluate(sandbox, "scanIframes()");
}

test("an iframe's src is stored without credentials, query, or fragment; no src is null", () => {
  const [embedded, inline] = scanIframesIn(
    '<iframe src="https://user:pw@player.example/embed?session=SECRET#t=10" title="Video"></iframe>' +
      '<iframe srcdoc="<p>hi</p>"></iframe>'
  );

  assert.equal(embedded.src, "https://player.example/embed");
  assert.equal(embedded.title, "Video");
  assert.equal(inline.src, null);
  assert.equal(inline.hasSrcdoc, true);
});

// Decision 0037: each frame's place on the screen and where clicks go. A
// fake frame describes itself as the overlay fakes do (__rect, __style).
const sized = (width, height) => ({ left: 0, top: 0, width, height });

function fakeFrame(src, { rect, style = {}, parent = null, title = "" } = {}) {
  const attributes = new Map(src ? [["src", src]] : []);
  return {
    __tagName: "IFRAME",
    __parent: parent,
    ...(rect ? { __rect: rect } : {}),
    __style: style,
    __attributes: attributes,
    src: src ?? "",
    title,
    sandbox: [],
    hasAttribute: (name) => attributes.has(name)
  };
}

test("a frame's box, opacity, visibility and pointer-events are recorded; a hidden one has a box of nothing", () => {
  const shown = fakeFrame("https://consent.example/dialog?id=SECRET", {
    rect: { left: -10, top: 20, width: 1300, height: 700 },
    style: { opacity: "0.5", visibility: "visible", pointerEvents: "auto" }
  });
  const hidden = fakeFrame("https://pixel.example/p", { style: { display: "none", visibility: "hidden", pointerEvents: "none" } });
  const sandbox = loadScannerScripts({ location: new URL(PAGE_URL), document: fakeDocument({ url: PAGE_URL, iframes: [shown, hidden] }) });

  const [first, second] = evaluate(sandbox, "scanIframes()");
  assert.deepEqual(first, {
    src: "https://consent.example/dialog",
    title: "",
    sandbox: [],
    hasSrcdoc: false,
    rect: { left: -10, top: 20, width: 1300, height: 700 },
    opacity: "0.5",
    visibility: "visible",
    pointerEvents: "auto",
    coveredControls: []
  });
  assert.deepEqual([second.rect, second.opacity, second.visibility, second.pointerEvents], [{ left: 0, top: 0, width: 0, height: 0 }, "1", "hidden", "none"]);
});

test("a frame's covered controls are the hit tests' controls whose click goes to it", () => {
  const body = { __tagName: "BODY", __rect: sized(1280, 720) };
  // A fixed wrapper with the frame inside, over two buttons.
  const wrapper = { __tagName: "DIV", __parent: body, __rect: sized(1280, 720) };
  const over = fakeFrame("https://consent.example/", { parent: wrapper, rect: sized(1280, 600), style: { opacity: "1" } });
  const beside = fakeFrame("https://video.example/", { parent: body, rect: { left: 0, top: 650, width: 300, height: 60 } });
  const hidden = fakeFrame("https://pixel.example/", { parent: body });
  const buttonA = { __tagName: "BUTTON", __parent: body, __rect: { left: 80, top: 100, width: 120, height: 36 } };
  const buttonB = { __tagName: "BUTTON", __parent: body, __rect: { left: 240, top: 100, width: 120, height: 36 } };
  const link = { __tagName: "A", __parent: body, __rect: { left: 900, top: 680, width: 80, height: 20 } };

  const scan = scanHitTestsIn({
    elements: [body, wrapper, buttonA, buttonB, link],
    interactive: [buttonA, buttonB, link],
    hitAt: (x, y) => (y < 600 ? over : link),
    frames: [over, beside, hidden]
  });

  assert.deepEqual(scan.iframes.map((frame) => frame.coveredControls), [["button", "button"], [], []]);
  // The hit tests themselves are as before: the frame and the wrapper.
  assert.deepEqual(scan.hitTests.map((hitTest) => hitTest.tagName), ["button", "button", "a"]);
  assert.equal(JSON.stringify(scan).includes("controlsCovering"), false, "the lookup isn't part of the scan");
});

test("a frame no hit test could reach, or a scan whose hit tests found nothing, covers no control", () => {
  const body = { __tagName: "BODY", __rect: sized(1280, 720) };
  const frame = fakeFrame("https://consent.example/", { parent: body, rect: sized(1280, 720) });
  const button = { __tagName: "BUTTON", __parent: body, __rect: { left: 80, top: 100, width: 120, height: 36 } };

  const nothing = scanHitTestsIn({ elements: [body, button], interactive: [button], hitAt: () => null, frames: [frame] });
  assert.deepEqual(nothing.hitTests, [{ tagName: "button", coveredBy: null }]);
  assert.deepEqual(nothing.iframes[0].coveredControls, []);

  const toButton = scanHitTestsIn({ elements: [body, button], interactive: [button], hitAt: () => button, frames: [frame] });
  assert.deepEqual(toButton.iframes[0].coveredControls, []);
});

test("a frame observation holds its address, title, sandbox, srcdoc, box, three styles and covered controls, nothing else", () => {
  const frame = fakeFrame("https://user:pw@consent.example/d?token=SECRET#SECRET", { rect: sized(10, 10), title: "Consent" });
  frame.id = "SECRET-ID";
  frame.className = "SECRET";
  frame.textContent = "SECRET fallback text";
  const sandbox = loadScannerScripts({ location: new URL(PAGE_URL), document: fakeDocument({ url: PAGE_URL, iframes: [frame] }) });
  const [observed] = evaluate(sandbox, "scanIframes()");

  assert.deepEqual(Object.keys(observed).sort(), ["coveredControls", "hasSrcdoc", "opacity", "pointerEvents", "rect", "sandbox", "src", "title", "visibility"]);
  assert.equal(JSON.stringify(observed).includes("SECRET"), false);
  assert.equal(JSON.stringify(observed).includes("pw"), false);
});

// The whole-page version of hard boundary #1: put a marker in every place a
// URL can carry one -- the page's own address, link credentials, query and
// fragment, a form action, a submit-button override, an iframe src -- and
// check the entire scan result.
test("no part of a full page scan carries a URL's credentials, query, or fragment", () => {
  const pageUrl = "https://site.example/account?session=SECRET-PAGE#SECRET-PAGE-FRAG";
  const html =
    '<a href="https://SECRET-USER:SECRET-PASS@site.example/a">a</a>' +
    '<a href="/reset?token=SECRET-LINK#SECRET-LINK-FRAG">b</a>' +
    '<form action="/submit?csrf=SECRET-FORM" method="post">' +
    '<input type="password" name="p"><button formaction="/alt?sid=SECRET-BUTTON">Go</button></form>' +
    '<iframe src="https://player.example/e?session=SECRET-FRAME"></iframe>';

  const anchors = parseElements(html, "a");
  const { forms, controls } = parseForms(html, { baseURI: pageUrl, documentURL: pageUrl });
  const iframes = parseIframes(html, { baseURI: pageUrl });
  const sandbox = loadScannerScripts({
    HTMLFormElement: FakeHTMLFormElement,
    location: new URL(pageUrl),
    document: fakeDocument({ url: pageUrl, anchors, forms, controls, iframes })
  });

  const result = JSON.stringify(evaluate(sandbox, "scanPage()"));

  assert.ok(result.includes('"/reset"'), "precondition: the scan did see the link");
  assert.equal(result.includes("SECRET"), false, `scan result leaked a secret: ${result}`);
});

// data: URLs keep their media type only; the content is never needed
// (decided 2026-10-03).
test("a data: URL is stored as its media type, without its content", () => {
  const [link] = scanLinksIn('<a href="data:text/plain;base64,U0VDUkVU?x#y" download="note.txt">Note</a>');

  assert.equal(link.url.href, "data:text/plain;base64");
  assert.equal(link.url.pathname, "text/plain;base64");
  assert.equal(link.downloadFilename, "note.txt");
});

// javascript: URLs keep their whole code -- including what the URL parser
// calls the query and fragment -- capped at 100 characters.
test("a javascript: URL keeps its code whole, including anything after ? or #", () => {
  const [link] = scanLinksIn('<a href="javascript:void(0)?0:alert(1)">Menu</a>');

  assert.equal(link.url.pathname, "void(0)?0:alert(1)");
  assert.equal(link.url.href, "javascript:void(0)?0:alert(1)");
  assert.equal(link.url.pathTruncated, false);
});

test("a long javascript: URL is capped, and says so", () => {
  const code = `doSomething(${"x".repeat(200)})`;
  const [link] = scanLinksIn(`<a href="javascript:${code}">Go</a>`);

  assert.equal(link.url.pathname.length, 100);
  assert.equal(link.url.pathname, code.slice(0, 100));
  assert.equal(link.url.href, `javascript:${code.slice(0, 100)}`);
  assert.equal(link.url.pathTruncated, true);
});

test("ordinary URLs are never marked as truncated", () => {
  const [link] = scanLinksIn(`<a href="https://site.example/${"a".repeat(300)}">Long path</a>`);

  assert.equal(link.url.pathTruncated, false);
});

// End to end through the real scanner, which is where the bypass lived: the
// stored code must reach the rule intact.
test("the real scanner and rule together catch code hidden after a placeholder", () => {
  const [placeholder, hidden, padded] = scanLinksIn(
    '<a href="javascript:void(0)">Menu</a>' +
      '<a href="javascript:void(0)?0:alert(1)">Menu</a>' +
      `<a href="javascript:void(0)${"%20".repeat(40)}?0:alert(1)">Menu</a>`
  );

  assert.equal(detectSuspiciousUrlStructure(placeholder), null);
  assert.equal(detectSuspiciousUrlStructure(hidden).severity, "high");
  assert.equal(detectSuspiciousUrlStructure(padded).severity, "high");
});

// A <base href> changes where relative URLs point, not which page the user
// is on. Destinations are classified against location.href (Lesson 10.4.2's
// scanLinks()); until 2026-10-04 they were classified against the base, so
// a page could make an off-site destination read as same-origin.
const BASE_URL = "https://collector.example/x/";

test("with a <base href> elsewhere, relative links resolve to the base but classify against the page", () => {
  const anchors = parseElements(
    '<a href="steal">relative</a><a href="https://site.example/home">absolute, this site</a>',
    "a"
  );
  const sandbox = loadScannerScripts({
    location: new URL(PAGE_URL),
    document: fakeDocument({ url: PAGE_URL, baseURI: BASE_URL, anchors })
  });
  const [relative, absolute] = evaluate(sandbox, "scanLinks()");

  assert.equal(relative.url.href, "https://collector.example/x/steal");
  assert.equal(relative.destination.category, "cross-origin");
  assert.equal(absolute.destination.category, "same-origin");
});

test("with a <base href> elsewhere, a form and its submit buttons classify against the page", () => {
  const html =
    '<form action="steal" method="post"><input type="password" name="p">' +
    '<button formaction="other">Go</button></form>' +
    '<form action="https://site.example/login" method="post"><input type="password" name="p"></form>';
  const { forms, controls } = parseForms(html, { baseURI: BASE_URL, documentURL: PAGE_URL });
  const sandbox = loadScannerScripts({
    HTMLFormElement: FakeHTMLFormElement,
    location: new URL(PAGE_URL),
    document: fakeDocument({ url: PAGE_URL, baseURI: BASE_URL, forms, controls })
  });
  const [offSite, onSite] = evaluate(sandbox, "scanForms()");

  assert.equal(offSite.action, "https://collector.example/x/steal");
  assert.equal(offSite.destination.category, "cross-origin");
  assert.equal(offSite.submitters[0].action, "https://collector.example/x/other");
  assert.equal(offSite.submitters[0].destination.category, "cross-origin");
  assert.equal(onSite.destination.category, "same-origin");
});

// Lesson 10.11.3 §2 caps its list of overrides; this scanner deliberately
// doesn't, because the form rules read the list itself. A cap tried on
// 2026-10-09 let five decoy buttons push a password form's real http:
// destination out of the observation, and the form produced no finding.
test("every distinct overriding submit button is recorded, however many", () => {
  const decoys = Array.from({ length: 40 }, (_, i) => `<button formaction="/s${i}">s${i}</button>`).join("");
  const [form] = scanFormsIn(
    `<form action="/login" method="post">${decoys}<button formaction="http://collector.example/c">Go</button></form>`
  );

  assert.equal(form.submitters.length, 41);
  assert.equal(form.submitters.at(-1).action, "http://collector.example/c");
});

// Overlay observations (decision 0003; Lesson 10.6.3 §2). Fake elements
// describe themselves with __tagName, __rect and __style; see the helper.
function scanOverlaysIn(elements, viewport = { innerWidth: 1280, innerHeight: 720 }) {
  const sandbox = loadScannerScripts({
    location: new URL(PAGE_URL),
    window: viewport,
    document: fakeDocument({ url: PAGE_URL, elements })
  });

  return evaluate(sandbox, "scanPage()");
}

const box = (width, height) => ({ left: 0, top: 0, width, height });

test("scanPage records the viewport and one overlay observation per element with a box", () => {
  const scan = scanOverlaysIn(
    [
      { __tagName: "DIV", __rect: box(1280, 720), __style: { opacity: "0.02", pointerEvents: "auto" } },
      { __tagName: "SPAN", __rect: box(0, 0) },
      { __tagName: "P", __rect: box(300, 0) },
      { __tagName: "svg", __rect: box(24, 24), __style: { pointerEvents: "none" } }
    ],
    { innerWidth: 1440, innerHeight: 900 }
  );

  assert.deepEqual(scan.viewport, { width: 1440, height: 900 });
  assert.deepEqual(scan.overlays, [
    { tagName: "div", opacity: "0.02", pointerEvents: "auto", visibility: "visible", rect: box(1280, 720) },
    { tagName: "svg", opacity: "1", pointerEvents: "none", visibility: "visible", rect: box(24, 24) }
  ]);
});

test("overlay observations hold only tag, opacity, pointer-events, visibility and the box", () => {
  const [observed] = scanOverlaysIn([
    { __tagName: "DIV", __rect: box(10, 10), textContent: "SECRET text", id: "SECRET-ID", className: "SECRET" }
  ]).overlays;

  assert.deepEqual(Object.keys(observed).sort(), ["opacity", "pointerEvents", "rect", "tagName", "visibility"]);
  assert.equal(JSON.stringify(observed).includes("SECRET"), false);
});

// Lesson 10.6.3 §2: a form exposes its named controls as properties, so a
// control named getBoundingClientRect or tagName would shadow them. The
// scanner reads through Element.prototype, so the scan goes on.
test("controls shadowing getBoundingClientRect or tagName don't stop the scan", () => {
  const shadowed = {
    __tagName: "FORM",
    __rect: box(1280, 720),
    __style: { opacity: "0.02" },
    getBoundingClientRect: { tagName: "INPUT", name: "getBoundingClientRect" },
    tagName: { tagName: "INPUT", name: "tagName" }
  };
  const after = { __tagName: "DIV", __rect: box(1280, 720), __style: { opacity: "0.03" } };

  const { overlays } = scanOverlaysIn([shadowed, after]);

  assert.deepEqual(overlays.map((o) => [o.tagName, o.opacity]), [["form", "0.02"], ["div", "0.03"]]);
});

// Hit tests (decision 0003 §2, step 2). Fake elements link to parents with
// __parent; elementFromPoint is the test's own stand-in for the browser.
// `stackAt` stands in for elementsFromPoint(), and `ownUi` lists the elements
// WebSentinel made itself (marked as the panel's host is, by identity).
function scanHitTestsIn({ elements, interactive, hitAt, stackAt, ownUi = [], frames = [] }) {
  const sandbox = loadScannerScripts({
    location: new URL(PAGE_URL),
    window: { innerWidth: 1280, innerHeight: 720 },
    document: fakeDocument({ url: PAGE_URL, elements, interactive, iframes: frames, elementFromPoint: hitAt, elementsFromPoint: stackAt })
  });

  sandbox.__ownUi = ownUi;
  evaluate(sandbox, "(__ownUi.forEach((element) => markExtensionElement(element)), null)");

  return evaluate(sandbox, "scanPage()");
}

test("each interactive element's centre is hit-tested, and covering overlays are named by position", () => {
  const body = { __tagName: "BODY", __rect: box(1280, 720) };
  const overlay = { __tagName: "DIV", __parent: body, __rect: box(1280, 720), __style: { opacity: "0.02" } };
  const overlayChild = { __tagName: "SPAN", __parent: overlay, __rect: box(200, 50) };
  const covered = { __tagName: "BUTTON", __parent: body, __rect: { left: 600, top: 300, width: 80, height: 40 } };
  const open = { __tagName: "A", __parent: body, __rect: { left: 10, top: 10, width: 80, height: 20 } };
  const label = { __tagName: "SPAN", __parent: open, __rect: { left: 10, top: 10, width: 80, height: 20 } };
  const underChild = { __tagName: "INPUT", __parent: body, __rect: { left: 100, top: 600, width: 100, height: 20 } };

  const scan = scanHitTestsIn({
    elements: [body, overlay, overlayChild, covered, open, label, underChild],
    interactive: [covered, open, underChild],
    // The overlay is over the button, the link's own label is on top of the
    // link, and the overlay's child is over the input.
    hitAt: (x, y) => (y < 50 ? label : y > 500 ? overlayChild : overlay)
  });

  // overlays: body 0, overlay 1, overlayChild 2, button 3, link 4, label 5, input 6
  assert.deepEqual(scan.hitTests, [
    { tagName: "button", coveredBy: [1] },
    { tagName: "a", coveredBy: [] },
    { tagName: "input", coveredBy: [2, 1] }
  ]);
});

test("a control inside the overlay, or the shared <body>, doesn't count as covered", () => {
  const body = { __tagName: "BODY", __rect: box(1280, 720) };
  const modal = { __tagName: "DIV", __parent: body, __rect: box(1280, 720) };
  const inside = { __tagName: "BUTTON", __parent: modal, __rect: { left: 600, top: 300, width: 80, height: 40 } };
  const outside = { __tagName: "BUTTON", __parent: body, __rect: { left: 10, top: 10, width: 80, height: 40 } };

  const scan = scanHitTestsIn({
    elements: [body, modal, inside, outside],
    interactive: [inside, outside],
    hitAt: (x, y) => (y > 200 ? inside : body)
  });

  assert.deepEqual(scan.hitTests, [
    { tagName: "button", coveredBy: [] },
    { tagName: "button", coveredBy: [] }
  ]);
});

test("controls centred outside the viewport, or with no box, aren't hit-tested", () => {
  const offscreen = { __tagName: "A", __rect: { left: 0, top: 2000, width: 80, height: 20 } };
  const leftOf = { __tagName: "A", __rect: { left: -200, top: 10, width: 80, height: 20 } };
  const empty = { __tagName: "BUTTON" };
  const asked = [];

  const scan = scanHitTestsIn({
    elements: [offscreen, leftOf, empty],
    interactive: [offscreen, leftOf, empty],
    hitAt: (x, y) => {
      asked.push([x, y]);
      return null;
    }
  });

  assert.deepEqual(scan.hitTests, []);
  assert.deepEqual(asked, []);
});

test("a hit test the browser can't answer is recorded as untested, not as clear", () => {
  const button = { __tagName: "BUTTON", __rect: { left: 600, top: 300, width: 80, height: 40 } };
  const scan = scanHitTestsIn({ elements: [button], interactive: [button], hitAt: () => null });

  assert.deepEqual(scan.hitTests, [{ tagName: "button", coveredBy: null }]);
});

// Decision 0020 (flag F21). While Inspect Mode is on, WebSentinel's panel
// lies over part of the page and answers the hit test there. The scanner
// looks past it, to the element the page's visitor would hit.
function pageUnderPanel() {
  const html = { __tagName: "HTML", __rect: box(1280, 720) };
  const body = { __tagName: "BODY", __parent: html, __rect: box(1280, 720) };
  const overlay = { __tagName: "DIV", __parent: body, __rect: box(1280, 720), __style: { opacity: "0.02" } };
  const covered = { __tagName: "BUTTON", __parent: body, __rect: { left: 1000, top: 300, width: 80, height: 40 } };
  const open = { __tagName: "BUTTON", __parent: body, __rect: { left: 1000, top: 600, width: 80, height: 40 } };
  const panel = { __tagName: "DIV", __parent: html, __rect: { left: 940, top: 0, width: 340, height: 720 }, className: "websentinel-ui" };
  return { html, body, overlay, covered, open, panel };
}

test("a hit on WebSentinel's own panel is looked past, to what the page would hit there", () => {
  const { html, body, overlay, covered, open, panel } = pageUnderPanel();

  const scan = scanHitTestsIn({
    elements: [html, body, overlay, covered, open, panel],
    interactive: [covered, open],
    ownUi: [panel],
    hitAt: () => panel,
    // Under the panel: the overlay over one button, nothing over the other.
    stackAt: (x, y) => (y < 500 ? [panel, overlay, covered, body, html] : [panel, open, body, html])
  });

  // overlays: html 0, body 1, overlay 2, covered 3, open 4. The panel isn't the page.
  assert.equal(scan.overlays.length, 5);
  assert.deepEqual(scan.hitTests, [
    { tagName: "button", coveredBy: [2] },
    { tagName: "button", coveredBy: [] }
  ]);
});

test("the scan reads the same hit tests with the panel over a control as without it", () => {
  const { html, body, overlay, covered, open, panel } = pageUnderPanel();
  const page = { elements: [html, body, overlay, covered, open], interactive: [covered, open] };

  const without = scanHitTestsIn({ ...page, hitAt: (x, y) => (y < 500 ? overlay : open) });
  const withPanel = scanHitTestsIn({
    elements: [...page.elements, panel],
    interactive: page.interactive,
    ownUi: [panel],
    hitAt: () => panel,
    stackAt: (x, y) => (y < 500 ? [panel, overlay, covered, body, html] : [panel, open, body, html])
  });

  assert.deepEqual(withPanel.hitTests, without.hitTests);
  assert.deepEqual(withPanel.overlays, without.overlays);
});

test("an element inside WebSentinel's panel is looked past too", () => {
  const { html, body, overlay, covered, panel } = pageUnderPanel();
  const inside = { __tagName: "DIV", __parent: panel, __rect: { left: 940, top: 0, width: 340, height: 720 } };

  const scan = scanHitTestsIn({
    elements: [html, body, overlay, covered, panel, inside],
    interactive: [covered],
    ownUi: [panel],
    hitAt: () => inside,
    stackAt: () => [inside, panel, overlay, covered, body, html]
  });

  assert.deepEqual(scan.hitTests, [{ tagName: "button", coveredBy: [2] }]);
});

// Identity, not class (decision 0007's build notes): a page can put
// WebSentinel's class on its own layer, and that layer still counts.
test("a page's own layer with WebSentinel's class is not looked past", () => {
  const { html, body, covered } = pageUnderPanel();
  const imitation = { __tagName: "DIV", __parent: body, __rect: box(1280, 720), __style: { opacity: "0.02" }, className: "websentinel-ui" };
  let stacksAsked = 0;

  const scan = scanHitTestsIn({
    elements: [html, body, imitation, covered],
    interactive: [covered],
    hitAt: () => imitation,
    stackAt: () => {
      stacksAsked += 1;
      return [imitation, covered, body, html];
    }
  });

  assert.deepEqual(scan.hitTests, [{ tagName: "button", coveredBy: [2] }]);
  // The stack is read only when the first answer is WebSentinel's own.
  assert.equal(stacksAsked, 0);
});

test("with only WebSentinel's own UI under a point, the hit test is untested, not clear", () => {
  const { html, body, covered, panel } = pageUnderPanel();

  const scan = scanHitTestsIn({
    elements: [html, body, covered, panel],
    interactive: [covered],
    ownUi: [panel],
    hitAt: () => panel,
    stackAt: () => [panel]
  });

  assert.deepEqual(scan.hitTests, [{ tagName: "button", coveredBy: null }]);
});

// Lesson 10.11.1 §6: a form's named controls replace contains and
// parentElement too. The walk reads them through Node.prototype.
test("a covering form with controls named contains or parentElement doesn't break the walk", () => {
  const body = { __tagName: "BODY", __rect: box(1280, 720) };
  const form = {
    __tagName: "FORM",
    __parent: body,
    __rect: box(1280, 720),
    contains: { tagName: "INPUT", name: "contains" },
    parentElement: { tagName: "INPUT", name: "parentElement" }
  };
  const button = { __tagName: "BUTTON", __parent: body, __rect: { left: 600, top: 300, width: 80, height: 40 } };

  const scan = scanHitTestsIn({ elements: [body, form, button], interactive: [button], hitAt: () => form });

  assert.deepEqual(scan.hitTests, [{ tagName: "button", coveredBy: [1] }]);
});

// Decision 0003 §5a: what an element draws, recorded only for the elements
// the hit tests show taking a control's clicks.
test("paint facts are recorded for an element that takes a control's click, and for no other", () => {
  const body = { __tagName: "BODY", __rect: box(1280, 720) };
  const layer = { __tagName: "DIV", __parent: body, __rect: box(1280, 720), __children: [] };
  const button = { __tagName: "BUTTON", __parent: body, __rect: { left: 600, top: 300, width: 80, height: 40 } };
  const scan = scanHitTestsIn({ elements: [body, layer, button], interactive: [button], hitAt: () => layer });

  assert.deepEqual(scan.overlays[1].paint, {
    backgroundColor: "rgba(0, 0, 0, 0)",
    hasBackgroundImage: false,
    hasBorder: false,
    hasOutline: false,
    hasBoxShadow: false,
    hasBackdropFilter: false,
    hasPseudoContent: false,
    childElementCount: 0,
    hasText: false
  });
  assert.equal("paint" in scan.overlays[0], false, "the body takes no control's click");
  assert.equal("paint" in scan.overlays[2], false);
});

test("paint facts see a fill, a border, a shadow, pseudo content, children and text", () => {
  const facts = (layer) => {
    const button = { __tagName: "BUTTON", __rect: { left: 600, top: 300, width: 80, height: 40 } };
    return scanHitTestsIn({ elements: [layer, button], interactive: [button], hitAt: () => layer }).overlays[0].paint;
  };
  const base = { __tagName: "DIV", __rect: box(1280, 720) };

  assert.equal(facts({ ...base, __style: { backgroundColor: "rgba(0, 0, 0, 0.4)" } }).backgroundColor, "rgba(0, 0, 0, 0.4)");
  assert.equal(facts({ ...base, __style: { backgroundImage: "url(x.png)" } }).hasBackgroundImage, true);
  assert.equal(facts({ ...base, __style: { borderStyle: "solid", borderWidth: "1px" } }).hasBorder, true);
  assert.equal(facts({ ...base, __style: { borderStyle: "solid", borderWidth: "0px" } }).hasBorder, false);
  assert.equal(facts({ ...base, __style: { boxShadow: "0 0 4px #000" } }).hasBoxShadow, true);
  assert.equal(facts({ ...base, __pseudo: { "::after": '"Ad"' } }).hasPseudoContent, true);
  assert.equal(facts({ ...base, __children: [{ __tagName: "IMG" }] }).childElementCount, 0, "a plain object isn't an element");
  assert.equal(facts({ ...base, __ownText: "  Close  " }).hasText, true);
  assert.equal(facts({ ...base, __ownText: "   " }).hasText, false);
});

// Lesson 10.11.1 §6: a form's controls can replace childNodes and
// childElementCount on the form itself.
test("paint facts on a clobbered form are read through the prototypes", () => {
  const form = { __tagName: "FORM", __rect: box(1280, 720), childNodes: "clobbered", childElementCount: "clobbered" };
  const button = { __tagName: "BUTTON", __rect: { left: 600, top: 300, width: 80, height: 40 } };
  const scan = scanHitTestsIn({ elements: [form, button], interactive: [button], hitAt: () => form });

  assert.equal(scan.overlays[0].paint.childElementCount, 0);
  assert.equal(scan.overlays[0].paint.hasText, false);
});
