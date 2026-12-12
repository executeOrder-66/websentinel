// Tests for extension/warning/: the blocked-site warning page (decision
// 0010 §4) and its sentences. The page runs on a fake DOM
// (tests/helpers/fake-page.js) with a fake worker; the real page, the real
// redirect and Brave's behaviour are what the fixture's Brave check tests.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { fakePage, loadPage } from "./helpers/fake-page.js";
import { ALL_WARNING_SENTENCES, WARNING_STATES, buildWarningView } from "../extension/warning/warning-view.js";
import { askWorkerGlobals, limitClock } from "./helpers/ask-worker.js";

const PAGE_IDS = { heading: "h1", lines: "div", facts: "dl", notes: "ul", actions: "div", status: "p", settings: "button" };
const ADDRESS = "http://user:pw@blocked.localhost:8000/secret/path?token=abc";
// The same address as the redirect now gives it (decision 0053): the user
// name and password left out, and "?credentials" on the page's address.
const REDIRECTED = "http://blocked.localhost:8000/secret/path?token=abc";
const CREDENTIALS_NOTE =
  "The address had a username or password. WebSentinel left them out, so this page doesn't show them and opening the site won't send them.";

// Opens the page with the worker answering `reply(message)`.
async function openWarning({ reply = () => ({ ok: true, state: "warn" }), framed = false, hash = `#${ADDRESS}`, search = "", clock } = {}) {
  const page = fakePage(PAGE_IDS);
  const sent = [];
  const replaced = [];
  let optionsOpened = 0;
  const self = {};
  const chrome = {
    runtime: {
      sendMessage: async (message) => {
        sent.push(message);
        return reply(message);
      },
      openOptionsPage: () => {
        optionsOpened += 1;
      }
    }
  };
  const module = await loadPage(new URL("../extension/warning/warning.js", import.meta.url).href, {
    document: page.document,
    window: { self, top: framed ? {} : self },
    location: { hash, search, replace: (url) => replaced.push(url) },
    chrome,
    // ask-worker.js, which warning.html loads first (decision 0035).
    ...askWorkerGlobals(chrome, clock)
  });
  if (clock?.onStart) clock.onStart(page);
  await module.warningPageShown;

  const button = (id) => page.byId.actions.querySelectorAll("button").find((candidate) => candidate.id === `action-${id}`);
  return {
    page,
    sent,
    replaced,
    optionsOpened: () => optionsOpened,
    text: () => page.root.text,
    buttons: () => page.byId.actions.querySelectorAll("button").map((candidate) => candidate.textContent),
    press: (id, fields) => button(id).dispatch("click", fields)
  };
}

test("with a warning: the heading, the site's host, protocol and port, notes, and three choices", async () => {
  const shown = await openWarning();

  assert.deepEqual(shown.sent, [{ type: "blocked-site-warning", request: "open" }]);
  assert.equal(shown.page.byId.heading.textContent, "This site is on your blocked list");
  assert.deepEqual(
    shown.page.byId.facts.children.map((child) => child.textContent),
    ["Site", "blocked.localhost", "Protocol", "http:", "Port", "8000"]
  );
  assert.deepEqual(shown.page.byId.notes.children.map((child) => child.textContent), [
    "The address had a query string. It isn't shown.",
    CREDENTIALS_NOTE
  ]);
  assert.deepEqual(shown.buttons(), ["Go back", "Open it once", "Stop blocking this site"]);
  assert.equal(shown.page.focused.id, "action-go-back");
});

test("the path, query and credentials are never shown", async () => {
  const shown = await openWarning();
  // Standalone words: the credentials note itself says "username".
  for (const part of [/secret/, /\/path/, /token/, /\babc\b/, /\buser\b/, /\bpw\b/]) {
    assert.doesNotMatch(shown.text(), part);
  }
});

test("each other state shows its own sentences, with Go back only", async () => {
  for (const state of ["stop", "not-listed", "invalid"]) {
    const shown = await openWarning({ reply: () => ({ ok: true, state }) });
    assert.equal(shown.page.byId.heading.textContent, buildWarningView(state).heading, state);
    assert.deepEqual(shown.buttons(), ["Go back"], state);
  }
  // No address facts unless there's a site to describe.
  assert.deepEqual((await openWarning({ reply: () => ({ ok: true, state: "invalid" }) })).page.byId.facts.children, []);
});

test("if the worker refuses, the page shows the state with the fewest options", async () => {
  for (const reply of [() => ({ ok: false, reason: "sender" }), () => ({ ok: true, state: "constructor" }), () => ({ ok: true, state: "no-answer" })]) {
    const shown = await openWarning({ reply });
    // "no-answer" is the page's own state; from the worker it isn't one.
    const expected = reply().state === "no-answer" ? "WebSentinel didn't answer" : "This page was opened without a site to show";
    assert.equal(shown.page.byId.heading.textContent, expected);
    assert.deepEqual(shown.buttons(), ["Go back"]);
  }
});

// Decision 0035: no answer, or a failed request, says so, and shows no
// address, since nothing confirmed it's blocked.
test("if the worker can't be asked, or gives no reply, the page says WebSentinel didn't answer", async () => {
  for (const reply of [
    () => undefined,
    () => {
      throw new Error("Could not establish connection.");
    }
  ]) {
    const shown = await openWarning({ reply });
    assert.equal(shown.page.byId.heading.textContent, "WebSentinel didn't answer");
    assert.equal(shown.page.byId.lines.text, "Reloading it from the browser's extensions page may help.");
    assert.deepEqual(shown.buttons(), ["Go back"]);
    assert.equal(shown.page.byId.facts.children.length, 0);
  }
});

test("inside another page's frame it offers nothing and asks the worker nothing", async () => {
  const shown = await openWarning({ framed: true });

  assert.deepEqual(shown.sent, []);
  assert.equal(shown.page.byId.heading.textContent, "This page doesn't work inside another page");
  assert.deepEqual(shown.buttons(), []);
  assert.equal(shown.page.byId.settings.hidden, true);
  assert.deepEqual(shown.page.byId.facts.children, []);
});

test("a click the page makes for itself is ignored", async () => {
  const shown = await openWarning();
  await shown.press("open-once", { isTrusted: false });
  await shown.press("stop-blocking", { isTrusted: false });

  assert.equal(shown.sent.length, 1);
  assert.deepEqual(shown.replaced, []);
});

test("Open it once and Stop blocking ask the worker, then replace the page with the site", async () => {
  for (const request of ["open-once", "stop-blocking"]) {
    const shown = await openWarning({ reply: (message) => (message.request === "open" ? { ok: true, state: "warn" } : { ok: true }) });
    await shown.press(request);

    assert.deepEqual(shown.sent.at(-1), { type: "blocked-site-warning", request });
    // Opened by another page with a user name and password in its fragment,
    // the page still doesn't pass them on (decision 0053 §3.1).
    assert.deepEqual(shown.replaced, [REDIRECTED]);
    assert.ok(shown.page.byId.actions.querySelectorAll("button").every((button) => button.disabled));
  }
});

test("after the redirect left a user name or password out, the page says so, and opens the address as given", async () => {
  const reply = (message) => (message.request === "open" ? { ok: true, state: "warn" } : { ok: true });
  const shown = await openWarning({ reply, hash: `#${REDIRECTED}`, search: "?credentials" });
  assert.deepEqual(shown.page.byId.notes.children.map((child) => child.textContent), ["The address had a query string. It isn't shown.", CREDENTIALS_NOTE]);
  await shown.press("open-once");
  assert.deepEqual(shown.replaced, [REDIRECTED]);

  // Without the mark, and without them in the address, there's no such note.
  const plain = await openWarning({ reply, hash: `#${REDIRECTED}` });
  assert.deepEqual(plain.page.byId.notes.children.map((child) => child.textContent), ["The address had a query string. It isn't shown."]);
});

test("the page no longer says the user name and password aren't kept", () => {
  assert.ok(ALL_WARNING_SENTENCES.includes(CREDENTIALS_NOTE));
  assert.ok(!ALL_WARNING_SENTENCES.some((sentence) => /kept/.test(sentence)));
});

test("Go back is left to the worker, and a refusal or failure is said, not acted on", async () => {
  const back = await openWarning({ reply: (message) => (message.request === "open" ? { ok: true, state: "warn" } : { ok: true }) });
  await back.press("go-back");
  assert.deepEqual(back.sent.at(-1), { type: "blocked-site-warning", request: "go-back" });
  assert.deepEqual(back.replaced, []);

  const refused = await openWarning({ reply: (message) => (message.request === "open" ? { ok: true, state: "warn" } : { ok: false, reason: "state" }) });
  await refused.press("open-once");
  assert.deepEqual(refused.replaced, []);
  assert.equal(refused.page.byId.status.textContent, "That option isn't available now. Reload this page.");

  const failed = await openWarning({
    reply: (message) => {
      if (message.request === "open") return { ok: true, state: "warn" };
      throw new Error("The message port closed.");
    }
  });
  await failed.press("stop-blocking");
  assert.deepEqual(failed.replaced, []);
  assert.equal(failed.page.byId.status.textContent, "WebSentinel didn't answer. Reloading it from the browser's extensions page may help.");
});

test("Open settings opens the settings page", async () => {
  const shown = await openWarning();
  await shown.page.byId.settings.dispatch("click");
  assert.equal(shown.optionsOpened(), 1);
});

// --- The sentences (CLAUDE.md hard boundary #4, decision 0008) ------------

const BANNED = /\b(malicious|dangerous|danger|unsafe|safe|harmful|threat|attack|phish\w*|scam\w*|trying|attempt\w*|suspicious|risky|protect\w*|infected|virus)\b/i;
const NAMES_A_HOST = /\b[a-z0-9-]+\.(com|net|org|localhost|example|io)\b/i;

function lint(sentence) {
  return !BANNED.test(sentence) && !NAMES_A_HOST.test(sentence) && sentence.split(/\s+/).length <= 30;
}

test("no sentence the page can show judges the site, names a host, or runs long", () => {
  // Controls the lint must reject, so it can fail.
  assert.equal(lint("This site is dangerous."), false);
  assert.equal(lint("You were protected from example.com."), false);
  assert.equal(lint(Array(31).fill("word").join(" ")), false);

  assert.ok(ALL_WARNING_SENTENCES.length >= 15);
  for (const sentence of ALL_WARNING_SENTENCES) {
    assert.ok(lint(sentence), sentence);
  }
});

test("every state has a view, and only the warning offers more than Go back", () => {
  for (const state of WARNING_STATES) {
    const ids = buildWarningView(state).actions.map((action) => action.id);
    if (state === "warn") assert.deepEqual(ids, ["go-back", "open-once", "stop-blocking"]);
    else if (state === "framed") assert.deepEqual(ids, []);
    else assert.deepEqual(ids, ["go-back"], state);
  }
  assert.equal(buildWarningView("__proto__").state, "invalid");
});

// Decision 0035: a worker that never answers.
test("with no answer, after 15 seconds and not before, the page says WebSentinel didn't answer", async () => {
  const clock = limitClock((page) => page.byId.heading.textContent);
  const shown = await openWarning({ reply: () => new Promise(() => {}), clock });
  await clock.done;
  assert.deepEqual(clock.seen, { ms: [15000], before: "" });
  assert.equal(shown.page.byId.heading.textContent, "WebSentinel didn't answer");
  assert.deepEqual(shown.buttons(), ["Go back"]);
});
