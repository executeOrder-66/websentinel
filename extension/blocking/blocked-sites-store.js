// Where the blocked sites and their one setting live (decision 0010 §5):
// chrome.storage.local, so they survive a restart, and never sync, since a
// list chosen on one computer says nothing about another. Shared by the
// service worker and the settings page.
//
// The worker locks the area to extension pages and itself at install and
// at every start (lockBlockedSitesStorage), so a content script can
// neither read nor change the list (Lesson 10.15.1 §7, measured). No
// content script uses storage.local (checked 2026-10-20).
//
// The settings page and the worker (the warning page's "Stop blocking")
// both edit the list. A plain read-modify-write in each can lose the
// other's change, as Lesson 10.15.3 §8 measured (1 or 2 of 40 adds kept),
// so every edit runs inside a Web Lock, which all of one extension's
// contexts share.

import {
  BLOCKED_SITES_KEY,
  BLOCKED_SITE_ACTION_KEY,
  cleanSiteList,
  parseBlockedSiteAction
} from "./blocked-sites.js";

export const BLOCKED_SITES_LOCK = "websentinel-blocked-sites";

export function lockBlockedSitesStorage() {
  return chrome.storage.local.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" });
}

export async function readBlockedSites() {
  const stored = await chrome.storage.local.get([BLOCKED_SITES_KEY, BLOCKED_SITE_ACTION_KEY]);
  return {
    sites: cleanSiteList(stored[BLOCKED_SITES_KEY]),
    action: parseBlockedSiteAction(stored[BLOCKED_SITE_ACTION_KEY])
  };
}

// `change` gets the current clean list and returns the new one. Resolves to
// the list as stored.
export function updateBlockedSites(change) {
  return navigator.locks.request(BLOCKED_SITES_LOCK, async () => {
    const stored = await chrome.storage.local.get(BLOCKED_SITES_KEY);
    const next = cleanSiteList(change(cleanSiteList(stored[BLOCKED_SITES_KEY])));
    await chrome.storage.local.set({ [BLOCKED_SITES_KEY]: next });
    return next;
  });
}

export function addBlockedSite(hostname) {
  return updateBlockedSites((sites) => [...sites, hostname]);
}

export function removeBlockedSite(hostname) {
  return updateBlockedSites((sites) => sites.filter((site) => site !== hostname));
}

export function writeBlockedSiteAction(action) {
  return chrome.storage.local.set({ [BLOCKED_SITE_ACTION_KEY]: parseBlockedSiteAction(action) });
}
