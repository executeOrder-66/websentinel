// The blocked-sites test cases (decision 0010 §6). Shared by
// blocked-sites-page.html, which builds a control for each, and
// tests/blocked-sites-page.test.js, which checks each against the rules
// buildBlockedSiteRules() makes for BLOCKED_SITES. Change them here and
// both follow.
//
// Every address is on the fixture server. Chromium resolves any
// *.localhost name to this computer (Lesson 10.15.3 §2), so
// blocked.localhost:8000 is the same server under another name, which the
// person adds on WebSentinel's settings page.
//
// `how`: link (a plain link), new-tab (target="_blank"), script (a button
// that sets location.href) or frame (an <iframe> on this page).
// `expect`: warned (the warning page, and no request in the server's log),
// loads, frame-blocked (no frame: Chromium collapses a frame a
// declarativeNetRequest rule blocked, and no request), or frame-loads.

const BLOCKED_SITES = ["blocked.localhost"];

const landing = (host, id) => `http://${host}:8000/blocked-landing.html?case=${id}`;

const BLOCKED_SITES_CASES = [
  { id: "link", title: "A link to the blocked site", how: "link", address: landing("blocked.localhost", "link"), expect: "warned" },
  {
    id: "uppercase",
    title: "The same site in capitals",
    how: "link",
    address: landing("BLOCKED.localhost", "uppercase"),
    expect: "warned"
  },
  {
    id: "trailing-dot",
    title: "The same site with a trailing dot",
    how: "link",
    address: landing("blocked.localhost.", "trailing-dot"),
    expect: "warned",
    note: "A urlFilter rule missed this; requestDomains doesn't (Lesson 10.15.2 §6)."
  },
  { id: "subdomain", title: "A subdomain of the blocked site", how: "link", address: landing("sub.blocked.localhost", "subdomain"), expect: "warned" },
  {
    id: "credentials",
    title: "A link with a user name and password",
    how: "link",
    address: landing("fixture-user:fixture-pass@blocked.localhost", "credentials"),
    expect: "warned",
    note:
      "The warning page says the address had a username or password and that WebSentinel left them out. " +
      "Neither fixture-user nor fixture-pass is in the tab's address, or in its entry in the browser's history " +
      "(decision 0053). Open it once loads the landing page."
  },
  { id: "unlisted", title: "A site that isn't on the list (control)", how: "link", address: landing("notblocked.localhost", "unlisted"), expect: "loads" },
  { id: "new-tab", title: "A link that opens in a new tab", how: "new-tab", address: landing("blocked.localhost", "new-tab"), expect: "warned" },
  { id: "script", title: "A button whose script sets location.href", how: "script", address: landing("blocked.localhost", "script"), expect: "warned" },
  { id: "frame", title: "The blocked site in a frame on this page", how: "frame", address: landing("blocked.localhost", "frame"), expect: "frame-blocked" },
  {
    id: "unlisted-frame",
    title: "A site that isn't on the list, in a frame (control)",
    how: "frame",
    address: landing("notblocked.localhost", "unlisted-frame"),
    expect: "frame-loads"
  }
];

// The warning page opened by hand, with odd addresses in its fragment
// (Lesson 10.15.3 §5, "Hostile pages"). Each must show the state named.
const WARNING_PAGE_CASES = [
  { id: "no-address", fragment: "", expect: "invalid" },
  { id: "script-address", fragment: "javascript:alert(1)", expect: "invalid" },
  { id: "not-listed", fragment: "http://notblocked.localhost:8000/", expect: "not-listed" },
  { id: "listed", fragment: "http://blocked.localhost:8000/blocked-landing.html?case=opened-by-hand", expect: "warn" }
];
