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

async function openSetting({ granted = false, grants = true, failing = false } = {}) {
  const page = fakePage({ "downloads-state": "p", "downloads-toggle": "button" });
  const calls = [];
  const listeners = { added: [], removed: [] };
  const permissions = {
    contains: async (asked) => {
      assert.deepEqual(asked, PERMISSIONS);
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

test("off by default; turning it on asks the browser, inside the click", async () => {
  const setting = await openSetting();
  assert.equal(setting.state(), "Off.");
  assert.equal(setting.button(), "Turn on download checks");

  await setting.click();
  assert.deepEqual(setting.calls, [["request", PERMISSIONS]]);
  assert.equal(setting.state(), "On. WebSentinel checks each download when it finishes.");
  assert.equal(setting.button(), "Turn off download checks");
});

test("turning it off gives the permission back", async () => {
  const setting = await openSetting({ granted: true });
  await setting.click();
  assert.deepEqual(setting.calls, [["remove", PERMISSIONS]]);
  assert.equal(setting.state(), "Off.");
});

test("a declined prompt, or a failed request, says so", async () => {
  const declined = await openSetting({ grants: false });
  await declined.click();
  assert.equal(declined.state(), "Off. The browser didn't grant the permission.");
  assert.equal(declined.button(), "Turn on download checks");

  const failing = await openSetting({ failing: true });
  await failing.click();
  assert.equal(failing.state(), "WebSentinel couldn't change this. Try again.");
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
