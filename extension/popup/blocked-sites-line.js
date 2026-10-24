// The popup's blocked-sites line (decision 0010): how many sites the person
// has listed, a button to the settings page where they're managed, and,
// since the 2026-10-24 amendment, "Block <site>" for the page in this tab.
//
// The site is the page's hostname exactly as the blocking panel shows it,
// from the same worker reply (blocking-panel.js's blockingPanelShown), so
// the popup doesn't ask twice. Pressing the button adds it to the list as
// the settings page would, under the same Web Lock; the worker's rules
// follow the list (storage.onChanged). The page itself stays as it is, and
// Undo takes the entry off again until the popup closes. The button isn't
// offered in a private window, as the blocking switch isn't, or where the
// page has no site name the list accepts; the line says why.

import { readBlockedSites, addBlockedSite, removeBlockedSite } from "../blocking/blocked-sites-store.js";
import { normaliseHostname, findListedSite, MAX_BLOCKED_SITES } from "../blocking/blocked-sites.js";

const count = document.getElementById("blocked-sites-count");
const note = document.getElementById("block-site-note");
const blockButton = document.getElementById("block-site-button");
const undoButton = document.getElementById("block-site-undo");

export const BLOCK_SITE_TEXT = Object.freeze({
  privateWindow: "Sites can't be added from a private window here. Manage can add one.",
  noSite: "WebSentinel can't tell which site this page is on.",
  unusable: "This page's address can't be added to the list.",
  listed: "This site is on your list.",
  full: `The list holds at most ${MAX_BLOCKED_SITES} sites.`,
  failed: "WebSentinel couldn't save that. Try again."
});

export function describeBlockedSiteCount(n) {
  return n === 0 ? "None yet. Add sites you never want to open." : `${n} ${n === 1 ? "site" : "sites"} on your list.`;
}

export function describeBlocked(site) {
  return `Blocked ${site}. Opening it again, from a link on this page too, shows WebSentinel's warning page first.`;
}

export function describeUnblocked(site) {
  return `Removed ${site} from your list.`;
}

// What the line offers for this page: { site } to offer "Block <site>", or
// { text } saying why not. `reply` is the worker's blocking-state reply.
export function blockSiteOffer(reply, sites) {
  if (reply?.type === "blocking-unavailable" && reply.reason === "private-window") {
    return { text: BLOCK_SITE_TEXT.privateWindow };
  }
  if (reply?.type !== "blocking-state") {
    return { text: BLOCK_SITE_TEXT.noSite };
  }

  const site = normaliseHostname(reply.host);
  if (site === null) {
    return { text: BLOCK_SITE_TEXT.unusable };
  }
  if (findListedSite(site, sites) !== null) {
    return { text: BLOCK_SITE_TEXT.listed };
  }
  if (sites.length >= MAX_BLOCKED_SITES) {
    return { text: BLOCK_SITE_TEXT.full };
  }
  return { site };
}

// The site the button adds, once it's offered, and the one Undo removes.
let offered = null;
let added = null;

function say(text) {
  note.textContent = text ?? "";
  note.hidden = !text;
}

function show({ sites, offer, text }) {
  count.textContent = describeBlockedSiteCount(sites.length);
  offered = offer?.site ?? null;
  blockButton.textContent = offered ? `Block ${offered}` : "";
  blockButton.hidden = !offered;
  undoButton.hidden = true;
  added = null;
  say(text ?? offer?.text);
}

document.getElementById("blocked-sites-button").addEventListener("click", () => chrome.runtime.openOptionsPage());

blockButton.addEventListener("click", async () => {
  const site = offered;
  if (!site) return;

  try {
    const sites = await addBlockedSite(site);
    if (!sites.includes(site)) {
      show({ sites, offer: blockSiteOffer({ type: "blocking-state", host: site }, sites) });
      return;
    }
    count.textContent = describeBlockedSiteCount(sites.length);
    blockButton.hidden = true;
    undoButton.hidden = false;
    added = site;
    say(describeBlocked(site));
  } catch {
    say(BLOCK_SITE_TEXT.failed);
  }
});

undoButton.addEventListener("click", async () => {
  const site = added;
  if (!site) return;

  try {
    const sites = await removeBlockedSite(site);
    show({ sites, offer: blockSiteOffer({ type: "blocking-state", host: site }, sites), text: describeUnblocked(site) });
  } catch {
    say(BLOCK_SITE_TEXT.failed);
  }
});

// blocking-panel.js is a classic script loaded before this module; without
// it (in a test, say) there's no page to offer.
const pageReply = typeof blockingPanelShown === "undefined" ? Promise.resolve(null) : blockingPanelShown;

export const blockedSitesLineShown = Promise.all([readBlockedSites(), pageReply]).then(
  ([{ sites }, reply]) => show({ sites, offer: blockSiteOffer(reply, sites) }),
  () => {
    count.textContent = "WebSentinel couldn't read your blocked sites.";
    blockButton.hidden = true;
    undoButton.hidden = true;
  }
);
