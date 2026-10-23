// The popup's blocked-sites line (decision 0010): how many sites the person
// has listed, and a button to the settings page where they're managed. It
// reads the list from storage, as the popup may, and presents it; it
// changes nothing.

import { readBlockedSites } from "../blocking/blocked-sites-store.js";

const count = document.getElementById("blocked-sites-count");

export function describeBlockedSiteCount(n) {
  return n === 0 ? "None yet. Add sites you never want to open." : `${n} ${n === 1 ? "site" : "sites"} on your list.`;
}

document.getElementById("blocked-sites-button").addEventListener("click", () => chrome.runtime.openOptionsPage());

export const blockedSitesLineShown = readBlockedSites().then(
  ({ sites }) => {
    count.textContent = describeBlockedSiteCount(sites.length);
  },
  () => {
    count.textContent = "WebSentinel couldn't read your blocked sites.";
  }
);
