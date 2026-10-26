// The dashboard's shell (decision 0013 §5; Lessons 10.16.1 §5-§6 and
// 10.16.2 §6). It builds the navigation, shows the section the address
// names, loads one snapshot, and draws again when stored data changes. It
// stores nothing and writes nothing.
//
// The route is the address fragment, "#/activity". A web page can't load
// this page (it isn't web accessible), so the route comes from a person or
// from WebSentinel's own links. It's matched by pattern and then searched
// in an array: an object lookup would answer for "constructor" (Lesson
// 10.16.1 §5). An unknown route shows the first section.
//
// A route change moves focus to the new heading. A refresh doesn't: the
// element that had focus is found again by its focus key, since the old
// one is replaced (Lesson 10.16.1 §4 measured focus falling to <body>).

import { DASHBOARD_SECTIONS } from "./dashboard-sections.js";
import { loadStoredData, isDashboardChange, createRefreshScheduler } from "./dashboard-data.js";
import { requestDownloadChecks } from "./dashboard-actions.js";
import { captureFocusKey, restoreFocusKey } from "./dashboard-view.js";

const SECTION_ID = /^[a-z][a-z0-9-]{0,31}$/;
const REFRESH_DELAY_MS = 250;

const shell = {
  nav: document.getElementById("nav"),
  main: document.getElementById("main"),
  view: document.getElementById("view"),
  status: document.getElementById("status"),
  loadError: document.getElementById("load-error"),
  snapshot: null,
  stale: false
};

export function resolveSection(hash) {
  const id = typeof hash === "string" && hash.startsWith("#/") ? hash.slice(2) : null;
  const found = id !== null && SECTION_ID.test(id) ? DASHBOARD_SECTIONS.find((section) => section.id === id) : undefined;
  return found ?? DASHBOARD_SECTIONS[0];
}

function buildNavigation() {
  const list = document.createElement("ul");
  for (const section of DASHBOARD_SECTIONS) {
    const item = document.createElement("li");
    const link = document.createElement("a");
    link.href = `#/${section.id}`;
    link.textContent = section.title;
    link.dataset.section = section.id;
    item.appendChild(link);
    list.appendChild(item);
  }
  shell.nav.replaceChildren(list);
}

// Draws the section the address names. A section that throws is replaced by
// a fixed sentence, so one broken section can't take the page with it.
function showSection(moveFocus, focusKey) {
  const section = resolveSection(location.hash);
  const kept = moveFocus ? null : focusKey ?? captureFocusKey(shell.view);

  const heading = document.createElement("h1");
  heading.tabIndex = -1;
  heading.textContent = section.title;
  const body = document.createElement("div");

  if (shell.snapshot === null) {
    body.textContent = "Loading…";
  } else {
    try {
      section.render(body, shell.snapshot, { redraw: (key) => showSection(false, key) });
    } catch (error) {
      console.warn("WebSentinel couldn't draw a dashboard section:", error?.name);
      body.replaceChildren();
      body.textContent = "This section couldn't be shown.";
    }
  }

  shell.view.replaceChildren(heading, body);
  for (const link of shell.nav.querySelectorAll("a")) {
    if (link.dataset.section === section.id) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  document.title = `${section.title} - WebSentinel`;

  if (moveFocus) heading.focus();
  else restoreFocusKey(shell.view, kept);
}

async function refresh() {
  try {
    const snapshot = await loadStoredData();
    snapshot.downloads = await requestDownloadChecks();
    shell.snapshot = snapshot;
    shell.loadError.textContent = "";
    shell.status.textContent = `Loaded at ${new Date(snapshot.loadedAt).toLocaleTimeString()}.`;
    shell.stale = false;
    showSection(false);
  } catch (error) {
    console.warn("WebSentinel's dashboard couldn't read its data:", error?.name);
    shell.loadError.textContent = "WebSentinel couldn't read what it has kept.";
  }
}

const refresher = createRefreshScheduler(refresh, REFRESH_DELAY_MS);

// A hidden tab isn't redrawn; it's marked stale and redrawn when shown.
function onChange() {
  if (document.hidden) shell.stale = true;
  else refresher.request();
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (isDashboardChange(changes, area)) onChange();
});
chrome.permissions?.onAdded?.addListener(onChange);
chrome.permissions?.onRemoved?.addListener(onChange);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && shell.stale) refresher.request();
});
window.addEventListener("hashchange", () => showSection(true));

// A button, not a link to "#main": a link would change the route.
document.getElementById("skip-link").addEventListener("click", () => shell.main.focus());

buildNavigation();
export const dashboardShown = refresh();
