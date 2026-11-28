// The settings page (decision 0010): the blocked sites and what happens
// when one is opened. It writes chrome.storage.local itself, which only
// extension pages and the worker can do once the worker has locked the
// area, and the worker's storage.onChanged listener then rewrites the
// rules. Every hostname is shown with textContent.
//
// It refreshes when the list changes elsewhere: the warning page's "Stop
// blocking" edits it from the worker, and an open settings page showed a
// stale list until this was added (Lesson 10.15.3 §11).

import { MAX_BLOCKED_SITES, normaliseHostname } from "../blocking/blocked-sites.js";
import {
  readBlockedSites,
  addBlockedSite,
  removeBlockedSite,
  writeBlockedSiteAction
} from "../blocking/blocked-sites-store.js";

const TEXT = Object.freeze({
  invalid: "That isn't a site name WebSentinel can use. Enter a name such as example.com, without https://, a path or a port.",
  duplicate: "That site is already on the list.",
  full: `The list holds at most ${MAX_BLOCKED_SITES} sites.`,
  // Naming the site (decision 0042 §2b).
  added: (site) => `Added ${site} to block list.`,
  removed: (site) => `Removed ${site} from block list.`,
  // One word, with no period, as the download state's "On" and "Off"
  // (decision 0042 §2b); the sentences keep theirs.
  saved: "Saved",
  failed: "WebSentinel couldn't save that. Try again."
});

const byId = (id) => document.getElementById(id);

function say(text) {
  byId("message").textContent = text;
}

function renderSites(sites) {
  byId("site-list").replaceChildren(
    ...sites.map((site) => {
      const item = document.createElement("li");
      const name = document.createElement("span");
      name.textContent = site;
      const remove = document.createElement("button");
      remove.type = "button";
      remove.textContent = "Remove";
      remove.setAttribute("aria-label", `Remove ${site}`);
      remove.addEventListener("click", () => save(() => removeBlockedSite(site), TEXT.removed(site)));
      item.append(name, remove);
      return item;
    })
  );
  byId("empty").hidden = sites.length > 0;
}

async function refresh() {
  const { sites, action } = await readBlockedSites();
  renderSites(sites);
  for (const radio of document.querySelectorAll('input[name="action"]')) {
    radio.checked = radio.value === action;
  }
  return sites;
}

async function save(change, message) {
  try {
    await change();
    say(message);
  } catch {
    say(TEXT.failed);
  }
  await refresh();
}

byId("add-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const input = byId("site-input");
  const site = normaliseHostname(input.value);
  if (site === null) {
    say(TEXT.invalid);
    return;
  }

  const { sites } = await readBlockedSites();
  if (sites.includes(site)) {
    say(TEXT.duplicate);
    return;
  }
  if (sites.length >= MAX_BLOCKED_SITES) {
    say(TEXT.full);
    return;
  }

  input.value = "";
  await save(() => addBlockedSite(site), TEXT.added(site));
});

for (const radio of document.querySelectorAll('input[name="action"]')) {
  radio.addEventListener("change", () => save(() => writeBlockedSiteAction(radio.value), TEXT.saved));
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local") refresh();
});

export const settingsPageShown = refresh();
