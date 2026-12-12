// What the warning page says and offers (decision 0010 §4). Plain data:
// every sentence is a fixed string chosen by a state, in decision 0008's
// plain style. The only text from outside is the blocked address's
// hostname, protocol and port, which the page shows separately with
// textContent. No sentence says why a site is on the list or what it does:
// only what the person set up and what the browser did (CLAUDE.md hard
// boundary #4). tests/warning-view.test.js checks every sentence for
// banned words and host names.

// "no-answer" is the page's own, when the worker didn't answer in time
// (decision 0035); the worker never sends it.
export const WARNING_STATES = Object.freeze(["warn", "stop", "not-listed", "invalid", "framed", "no-answer"]);

const ACTIONS = Object.freeze({
  "go-back": {
    label: "Go back",
    note: "Returns to the page you came from, or to a new tab if there isn't one."
  },
  "open-once": {
    label: "Open it once",
    note: "Opens this page this one time. It's stopped again next time."
  },
  "stop-blocking": {
    label: "Stop blocking this site",
    note: "Removes it from your blocked list. You can add it again in settings."
  }
});

const LISTED = "You added it to WebSentinel's blocked sites, so the browser didn't open it.";

const VIEWS = Object.freeze({
  warn: {
    heading: "This site is on your blocked list",
    lines: [LISTED],
    actions: ["go-back", "open-once", "stop-blocking"]
  },
  stop: {
    heading: "This site is on your blocked list",
    lines: [
      LISTED,
      "Your settings say to stop blocked sites without asking. To open it, remove it from the list in settings."
    ],
    actions: ["go-back"]
  },
  "not-listed": {
    heading: "This site isn't on your blocked list",
    lines: ["WebSentinel isn't blocking it. If you've just removed it, go back and open it again."],
    actions: ["go-back"]
  },
  invalid: {
    heading: "This page was opened without a site to show",
    lines: ["WebSentinel shows this page only for a site it blocked."],
    actions: ["go-back"]
  },
  framed: {
    heading: "This page doesn't work inside another page",
    lines: ["Open it in its own tab to use it."],
    actions: []
  },
  "no-answer": {
    heading: "WebSentinel didn't answer",
    lines: ["Reloading it from the browser's extensions page may help."],
    actions: ["go-back"]
  }
});

export const FACT_LABELS = Object.freeze({ hostname: "Site", protocol: "Protocol", port: "Port" });

const FACT_NOTES = Object.freeze({
  query: "The address had a query string. It isn't shown.",
  hash: "The address had a fragment. It isn't shown.",
  // What WebSentinel did, not what the browser keeps: its own session files
  // hold any address's user name and password (decision 0053 §2.2).
  credentials: "The address had a username or password. WebSentinel left them out, so this page doesn't show them and opening the site won't send them."
});

// { state, heading, lines, actions: [{ id, label, note }] }. An unknown
// state shows "invalid", the one with the fewest options.
export function buildWarningView(state) {
  const key = WARNING_STATES.includes(state) ? state : "invalid";
  const view = VIEWS[key];
  return {
    state: key,
    heading: view.heading,
    lines: [...view.lines],
    actions: view.actions.map((id) => ({ id, ...ACTIONS[id] }))
  };
}

// describeBlockedAddress()'s shape -> { rows: [{ label, value }], notes }.
export function buildAddressFacts(described) {
  if (!described) {
    return { rows: [], notes: [] };
  }

  const rows = [
    { label: FACT_LABELS.hostname, value: described.hostname },
    { label: FACT_LABELS.protocol, value: described.protocol }
  ];
  if (described.port) rows.push({ label: FACT_LABELS.port, value: described.port });

  const notes = [];
  if (described.hasQuery) notes.push(FACT_NOTES.query);
  if (described.hasHash) notes.push(FACT_NOTES.hash);
  if (described.hasCredentials) notes.push(FACT_NOTES.credentials);
  return { rows, notes };
}

// Every sentence the page can show, for the wording test.
export const ALL_WARNING_SENTENCES = Object.freeze([
  ...Object.values(VIEWS).flatMap((view) => [view.heading, ...view.lines]),
  ...Object.values(ACTIONS).flatMap((action) => [action.label, action.note]),
  ...Object.values(FACT_NOTES),
  ...Object.values(FACT_LABELS)
]);
