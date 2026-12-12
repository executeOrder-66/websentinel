// Tests for extension/settings/ (the blocked-sites settings page) and
// extension/popup/blocked-sites-line.js (the popup's count), decision 0010.
// Both run on a fake DOM with a fake chrome.storage.local; the worker's
// side, rewriting the rules when the list changes, is in
// tests/service-worker.test.js.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fakePage, loadPage, FakeElement } from "./helpers/fake-page.js";
import { MAX_BLOCKED_SITES } from "../extension/blocking/blocked-sites.js";

const SETTINGS_HTML = readFileSync(new URL("../extension/settings/settings.html", import.meta.url), "utf8");
const POPUP_HTML = readFileSync(new URL("../extension/popup/popup.html", import.meta.url), "utf8");
const MANIFEST = JSON.parse(readFileSync(new URL("../extension/manifest.json", import.meta.url), "utf8"));

// chrome.storage.local, its change listeners, and Web Locks.
function fakeChrome(data) {
  const listeners = [];
  let optionsOpened = 0;
  const chrome = {
    storage: {
      local: {
        get: async (keys) => {
          const wanted = Array.isArray(keys) ? keys : [keys];
          return Object.fromEntries(wanted.filter((key) => key in data).map((key) => [key, structuredClone(data[key])]));
        },
        set: async (items) => {
          Object.assign(data, structuredClone(items));
        }
      },
      onChanged: { addListener: (listener) => listeners.push(listener) }
    },
    runtime: {
      openOptionsPage: () => {
        optionsOpened += 1;
      }
    }
  };
  let queue = Promise.resolve();
  const navigator = {
    locks: {
      request: (name, callback) => {
        const run = queue.then(callback);
        queue = run.catch(() => {});
        return run;
      }
    }
  };
  return { chrome, navigator, listeners, optionsOpened: () => optionsOpened };
}

async function openSettings(data = {}) {
  const page = fakePage({ "add-form": "form", "site-input": "input", message: "p", "site-list": "ul", empty: "p" });
  const radios = ["warn", "stop"].map((value) => {
    const radio = new FakeElement("input", page);
    radio.setAttribute("name", "action");
    radio.value = value;
    page.root.append(radio);
    return radio;
  });
  const fake = fakeChrome(data);
  const module = await loadPage(new URL("../extension/settings/settings.js", import.meta.url).href, {
    document: page.document,
    chrome: fake.chrome,
    navigator: fake.navigator
  });
  await module.settingsPageShown;

  const settle = () => new Promise((resolve) => setTimeout(resolve, 5));
  return {
    page,
    data,
    fake,
    radios,
    settle,
    listed: () => page.byId["site-list"].children.map((item) => item.children[0].textContent),
    message: () => page.byId.message.textContent,
    add: async (text) => {
      page.byId["site-input"].value = text;
      const event = await page.byId["add-form"].dispatch("submit");
      assert.equal(event.defaultPrevented, true);
      await settle();
    }
  };
}

test("the page loads its module and has the list, the form and the setting", () => {
  assert.ok(SETTINGS_HTML.includes('<script type="module" src="settings.js"></script>'));
  for (const id of ["add-form", "site-input", "message", "site-list", "empty"]) {
    assert.ok(SETTINGS_HTML.includes(`id="${id}"`), id);
  }
  assert.ok(SETTINGS_HTML.includes('name="action" value="warn"'));
  assert.ok(SETTINGS_HTML.includes('name="action" value="stop"'));
  assert.deepEqual(MANIFEST.options_ui, { page: "settings/settings.html", open_in_tab: true });
});

test("it shows the stored list and setting, cleaned", async () => {
  const shown = await openSettings({ blockedSites: ["Blocked.localhost", "bad/path", "other.example"], blockedSiteAction: "stop" });

  assert.deepEqual(shown.listed(), ["blocked.localhost", "other.example"]);
  assert.equal(shown.page.byId.empty.hidden, true);
  assert.deepEqual(shown.radios.map((radio) => radio.checked), [false, true]);

  const empty = await openSettings();
  assert.deepEqual(empty.listed(), []);
  assert.equal(empty.page.byId.empty.hidden, false);
  assert.deepEqual(empty.radios.map((radio) => radio.checked), [true, false]);
});

test("adding a site stores its hostname and clears the field", async () => {
  const shown = await openSettings();
  await shown.add("  Blocked.LOCALHOST. ");

  assert.deepEqual(shown.data.blockedSites, ["blocked.localhost"]);
  assert.deepEqual(shown.listed(), ["blocked.localhost"]);
  assert.equal(shown.page.byId["site-input"].value, "");
  // Decision 0042 §2b: the message names the site.
  assert.equal(shown.message(), "Added blocked.localhost to block list.");
});

test("an address, a duplicate or a full list is refused with a reason", async () => {
  const shown = await openSettings({ blockedSites: ["blocked.localhost"] });

  await shown.add("https://example.com/page");
  assert.match(shown.message(), /isn't a site name WebSentinel can use/);
  await shown.add("BLOCKED.localhost");
  assert.equal(shown.message(), "That site is already on the list.");
  assert.deepEqual(shown.data.blockedSites, ["blocked.localhost"]);

  const full = await openSettings({ blockedSites: Array.from({ length: MAX_BLOCKED_SITES }, (_, i) => `site${i}.example`) });
  await full.add("one-more.example");
  assert.equal(full.message(), `The list holds at most ${MAX_BLOCKED_SITES} sites.`);
  assert.equal(full.data.blockedSites.length, MAX_BLOCKED_SITES);
});

test("Remove takes a site off the list", async () => {
  const shown = await openSettings({ blockedSites: ["blocked.localhost", "other.example"] });
  const remove = shown.page.byId["site-list"].children[0].children[1];

  assert.equal(remove.attributes["aria-label"], "Remove blocked.localhost");
  await remove.dispatch("click");
  await shown.settle();
  assert.deepEqual(shown.data.blockedSites, ["other.example"]);
  assert.deepEqual(shown.listed(), ["other.example"]);
  assert.equal(shown.message(), "Removed blocked.localhost from block list.");
});

test("choosing what happens is saved", async () => {
  const shown = await openSettings();
  await shown.radios[1].dispatch("change");
  await shown.settle();
  assert.equal(shown.data.blockedSiteAction, "stop");
  assert.equal(shown.message(), "Saved");
});

test("a change made elsewhere, such as the warning page's Stop blocking, is shown", async () => {
  const shown = await openSettings({ blockedSites: ["blocked.localhost"] });
  shown.data.blockedSites = [];
  for (const listener of shown.fake.listeners) listener({ blockedSites: { newValue: [] } }, "local");
  await shown.settle();
  assert.deepEqual(shown.listed(), []);
});

// --- The popup's line ------------------------------------------------------

// `reply` is what the blocking panel's blockingPanelShown resolves to: the
// worker's blocking-state reply, or null.
async function openPopupLine(data, { failing = false, reply = null } = {}) {
  const page = fakePage({
    "blocked-sites-count": "p",
    "block-site-note": "p",
    "block-site-button": "button",
    "block-site-undo": "button"
  });
  const fake = fakeChrome(data);
  if (failing) {
    fake.chrome.storage.local.get = async () => {
      throw new Error("storage unavailable");
    };
  }
  const module = await loadPage(new URL("../extension/popup/blocked-sites-line.js", import.meta.url).href, {
    document: page.document,
    chrome: fake.chrome,
    navigator: fake.navigator,
    blockingPanelShown: Promise.resolve(reply)
  });
  await module.blockedSitesLineShown;
  const byId = (id) => page.byId[id];
  return {
    page,
    fake,
    module,
    data,
    note: () => (byId("block-site-note").hidden ? null : byId("block-site-note").textContent),
    blockButton: () => (byId("block-site-button").hidden ? null : byId("block-site-button").textContent),
    undoShown: () => !byId("block-site-undo").hidden,
    count: () => byId("blocked-sites-count").textContent
  };
}

const onSite = (host) => ({ type: "blocking-state", host, blocking: true });

test("the popup counts the listed sites", async () => {
  assert.ok(POPUP_HTML.includes('<script type="module" src="blocked-sites-line.js"></script>'));

  const none = await openPopupLine({});
  assert.equal(none.page.byId["blocked-sites-count"].textContent, "None yet. Add sites you never want to open.");
  assert.equal((await openPopupLine({ blockedSites: ["a.example"] })).page.byId["blocked-sites-count"].textContent, "1 site on your list.");
  assert.equal(
    (await openPopupLine({ blockedSites: ["a.example", "b.example", "bad/one"] })).page.byId["blocked-sites-count"].textContent,
    "2 sites on your list."
  );
  assert.equal((await openPopupLine({}, { failing: true })).page.byId["blocked-sites-count"].textContent, "WebSentinel couldn't read your blocked sites.");
});

// Decision 0010's 2026-10-24 amendment: "Block <site>" for the page in this
// tab, with Undo, and a reason wherever it isn't offered.
test("the popup offers to block this page's site, and Undo takes it off again", async () => {
  const line = await openPopupLine({ blockedSites: ["other.example"] }, { reply: onSite("www.example.com") });
  assert.equal(line.blockButton(), "Block www.example.com");
  assert.equal(line.note(), null);

  await line.page.byId["block-site-button"].dispatch("click");
  assert.deepEqual(line.data.blockedSites, ["other.example", "www.example.com"]);
  assert.equal(line.count(), "2 sites on your list.");
  assert.equal(line.blockButton(), null);
  assert.ok(line.undoShown());
  assert.equal(
    line.note(),
    "Blocked www.example.com. Opening it again, from a link on this page too, shows WebSentinel's warning page first."
  );

  await line.page.byId["block-site-undo"].dispatch("click");
  assert.deepEqual(line.data.blockedSites, ["other.example"]);
  assert.equal(line.count(), "1 site on your list.");
  assert.equal(line.note(), "Removed www.example.com from your list.");
  assert.equal(line.blockButton(), "Block www.example.com", "offered again");
  assert.equal(line.undoShown(), false);
});

test("where the site can't be offered, the line says why", async () => {
  const cases = [
    [{ type: "blocking-unavailable", reason: "private-window" }, {}, "Sites can't be added from a private window here. Settings can add one."],
    [{ type: "blocking-unavailable", reason: "unreachable" }, {}, "WebSentinel can't tell which site this page is on."],
    [null, {}, "WebSentinel can't tell which site this page is on."],
    [{ type: "blocking-error" }, {}, "WebSentinel can't tell which site this page is on."],
    [onSite("localhost"), {}, "This page's address can't be added to the list."],
    [onSite("192.0.2.10"), {}, "This page's address can't be added to the list."],
    [onSite("www.example.com"), { blockedSites: ["www.example.com"] }, "This site is on your list."],
    [onSite("www.example.com"), { blockedSites: ["example.com"] }, "This site is on your list."],
    [
      onSite("www.example.com"),
      { blockedSites: Array.from({ length: MAX_BLOCKED_SITES }, (_, i) => `s${i}.example`) },
      `The list holds at most ${MAX_BLOCKED_SITES} sites.`
    ]
  ];
  for (const [reply, data, text] of cases) {
    const line = await openPopupLine(data, { reply });
    assert.equal(line.blockButton(), null, JSON.stringify(reply));
    assert.equal(line.note(), text, JSON.stringify(reply));
  }
});

// Decision 0051 §3.1: one Settings button, beside "Open dashboard", in
// place of the Blocked sites section's "Manage" and the Downloads section's
// "Settings".
test("the popup has one Settings button, beside Open dashboard, and it opens the settings page", async () => {
  assert.match(
    POPUP_HTML,
    /<div class="popup-pages">\s*<button id="dashboard-button" type="button">Open dashboard<\/button>\s*<button id="settings-button" type="button">Settings<\/button>\s*<\/div>/
  );
  assert.equal(POPUP_HTML.match(/>Settings<\/button>/g).length, 1);
  assert.doesNotMatch(POPUP_HTML, /Manage|blocked-sites-button|downloads-settings/);
  assert.ok(POPUP_HTML.includes('<script type="module" src="settings-button.js"></script>'));

  const page = fakePage({ "settings-button": "button" });
  const fake = fakeChrome({});
  await loadPage(new URL("../extension/popup/settings-button.js", import.meta.url).href, { document: page.document, chrome: fake.chrome });
  await page.byId["settings-button"].dispatch("click");
  assert.equal(fake.optionsOpened(), 1);
});

test("only the Settings button opens the settings page from the popup", () => {
  const popupDir = new URL("../extension/popup/", import.meta.url);
  for (const file of ["blocked-sites-line.js", "downloads-line.js", "blocking-panel.js", "popup.js", "dashboard-button.js", "inspect-button.js"]) {
    assert.doesNotMatch(readFileSync(new URL(file, popupDir), "utf8"), /openOptionsPage/, file);
  }
  assert.match(readFileSync(new URL("settings-button.js", popupDir), "utf8"), /openOptionsPage/);
});

test("blocking from the popup goes through the list's Web Lock, and a failed save says so", async () => {
  const line = await openPopupLine({}, { reply: onSite("a.example") });
  let locked = 0;
  const request = line.fake.navigator.locks.request;
  line.fake.navigator.locks.request = (name, callback) => {
    locked += name === "websentinel-blocked-sites" ? 1 : 0;
    return request(name, callback);
  };
  await line.page.byId["block-site-button"].dispatch("click");
  assert.equal(locked, 1);

  const failing = await openPopupLine({}, { reply: onSite("b.example") });
  failing.fake.chrome.storage.local.set = async () => {
    throw new Error("quota");
  };
  await failing.page.byId["block-site-button"].dispatch("click");
  assert.equal(failing.note(), "WebSentinel couldn't save that. Try again.");
  assert.equal(failing.undoShown(), false);
});
