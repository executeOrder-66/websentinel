// Tests for extension/settings/download-setting.js, the settings page's
// download checks switch (decision 0012 §4), with a fake
// chrome.permissions. The real prompt, and what a grant does to a running
// worker, are the Brave check's.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fakePage, loadPage } from "./helpers/fake-page.js";

const SETTINGS_HTML = readFileSync(new URL("../extension/settings/settings.html", import.meta.url), "utf8");
const MANIFEST = JSON.parse(readFileSync(new URL("../extension/manifest.json", import.meta.url), "utf8"));
const PERMISSIONS = { permissions: ["downloads"] };

async function openSetting({ granted = false, grants = true, failing = false, unreadable = false } = {}) {
  const page = fakePage({ "downloads-state": "p", "downloads-toggle": "button", "downloads-note": "p" });
  const calls = [];
  const listeners = { added: [], removed: [] };
  const permissions = {
    contains: async (asked) => {
      assert.deepEqual(asked, PERMISSIONS);
      if (unreadable) throw new Error("no permissions API here");
      return granted;
    },
    request: async (asked) => {
      calls.push(["request", asked]);
      if (failing) throw new Error("not in a gesture");
      granted = grants;
      return grants;
    },
    remove: async (asked) => {
      calls.push(["remove", asked]);
      granted = false;
      return true;
    },
    onAdded: { addListener: (listener) => listeners.added.push(listener) },
    onRemoved: { addListener: (listener) => listeners.removed.push(listener) }
  };
  const module = await loadPage(new URL("../extension/settings/download-setting.js", import.meta.url).href, {
    document: page.document,
    chrome: { permissions }
  });
  await module.downloadSettingShown;
  const button = page.byId["downloads-toggle"];
  return {
    calls,
    listeners,
    setGranted: (value) => (granted = value),
    state: () => page.byId["downloads-state"].textContent,
    // The pill's colour (decision 0042 §2a), and whether it's shown.
    kind: () => (page.byId["downloads-state"].hidden ? "hidden" : page.byId["downloads-state"].dataset.state),
    note: () => page.byId["downloads-note"].textContent,
    text: module.DOWNLOAD_SETTING_TEXT,
    button: () => (button.hidden ? null : button.textContent),
    click: () => button.dispatch("click")
  };
}

test("the manifest asks for downloads only as an optional permission, and the page has the switch", () => {
  assert.deepEqual(MANIFEST.optional_permissions, ["downloads"]);
  assert.ok(!MANIFEST.permissions.includes("downloads"));
  assert.ok(SETTINGS_HTML.includes('id="downloads-toggle"'));
  assert.ok(SETTINGS_HTML.includes('<script type="module" src="download-setting.js"></script>'));
  assert.ok(SETTINGS_HTML.includes('"Manage your downloads"'));
  assert.match(SETTINGS_HTML, /never opens, cancels or\s+deletes a download/);
});

// Decision 0050 (flag F39): no browser's name, and no promise of a prompt,
// since the browser doesn't ask again after a turn-off (§2.2).
test("the sentence above the switch names no browser and says the browser may ask", () => {
  const text = SETTINGS_HTML.replace(/\s+/g, " ");
  assert.ok(
    text.includes(
      'Turning this on asks your browser to let WebSentinel "Manage your downloads". Your browser may ask you to allow it. ' +
        "WebSentinel only reads each finished download's address and file name, once, to compare their file types. " +
        "It never opens, cancels or deletes a download."
    )
  );
  assert.doesNotMatch(text, /will ask/);
});

// Decision 0042 §2a: the state is a word, "On" or "Off", with no period;
// the rest is the note under the button.
test("off by default; turning it on asks the browser, inside the click", async () => {
  const setting = await openSetting();
  assert.deepEqual([setting.state(), setting.kind(), setting.note()], ["Off", "off", ""]);
  assert.equal(setting.button(), "Turn on download checks");

  await setting.click();
  assert.deepEqual(setting.calls, [["request", PERMISSIONS]]);
  assert.deepEqual([setting.state(), setting.kind(), setting.note()], ["On", "on", "WebSentinel checks each download when it finishes."]);
  assert.equal(setting.button(), "Turn off download checks");
});

test("turning it off gives the permission back", async () => {
  const setting = await openSetting({ granted: true });
  assert.deepEqual([setting.state(), setting.kind()], ["On", "on"]);
  await setting.click();
  assert.deepEqual(setting.calls, [["remove", PERMISSIONS]]);
  assert.deepEqual([setting.state(), setting.kind(), setting.note()], ["Off", "off", ""]);
});

test("a declined prompt, or a failed request, says so in the note; a failed one leaves the state as it was", async () => {
  const declined = await openSetting({ grants: false });
  await declined.click();
  assert.deepEqual([declined.state(), declined.kind(), declined.note()], ["Off", "off", "The browser didn't grant the permission."]);
  assert.equal(declined.button(), "Turn on download checks");

  const failing = await openSetting({ failing: true });
  await failing.click();
  assert.deepEqual([failing.state(), failing.kind(), failing.note()], ["Off", "off", "WebSentinel couldn't change this. Try again."]);
});

test("a state that can't be read hides the pill and says so in the note", async () => {
  const setting = await openSetting({ unreadable: true });
  assert.equal(setting.kind(), "hidden");
  assert.equal(setting.note(), "WebSentinel couldn't change this. Try again.");
});

test("no state word ends with a period", async () => {
  const { text } = await openSetting();
  for (const word of [text.on, text.off]) assert.doesNotMatch(word, /\.$/, word);
});

test("a change made elsewhere is shown", async () => {
  const setting = await openSetting();
  setting.setGranted(true);
  for (const listener of setting.listeners.added) await listener(PERMISSIONS);
  assert.equal(setting.button(), "Turn off download checks");
  setting.setGranted(false);
  for (const listener of setting.listeners.removed) await listener(PERMISSIONS);
  assert.equal(setting.button(), "Turn on download checks");
});
