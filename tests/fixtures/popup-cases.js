// The pop-up blocking test cases (decision 0009 §7). Shared by
// popup-page.html, which builds a control for each, and
// tests/popup-page.test.js, which checks each address against the
// committed rules (extension/blocking/popup-rules.json). Change them here
// and both follow.
//
// Every address is on the fixture server. Each listed one matches a real
// EasyList rule that applies there:
//   &popunder=$popup                  -- any address with "&popunder="
//   /AdServer/*$popup,third-party     -- only from another party; 127.0.0.1
//                                        is another party to localhost
//
// `how` is what the page does:
//   button     -- window.open(address) in a button's click handler
//   window     -- the same, with the "popup" feature: a separate window
//   link       -- an <a target="_blank"> to the address
//   blank-then -- window.open("about:blank"), then sends it to the address
//   anywhere   -- a press on the shaded text opens the address from a
//                 document mousedown handler (the Pirate Bay pattern)
// `later`, if present, is where the landing page sends itself after it has
// loaded. `expect` is "closed" or "open".

const POPUP_CASES = [
  {
    id: "listed-open",
    title: "A button opens an address EasyList lists",
    how: "button",
    address: "popup-landing.html?case=listed-open&popunder=1",
    rule: "&popunder=$popup",
    expect: "closed"
  },
  {
    id: "control-open",
    title: "A button opens an address no rule lists (control)",
    how: "button",
    address: "popup-landing.html?case=control-open",
    rule: "none",
    expect: "open"
  },
  {
    id: "listed-link",
    title: "A _blank link to a listed address",
    how: "link",
    address: "popup-landing.html?case=listed-link&popunder=1",
    rule: "&popunder=$popup",
    expect: "closed",
    note: "The lists cover any tab a page opens, links included (decision 0009 §3)."
  },
  {
    id: "blank-then-listed",
    title: "A blank tab, then sent to a listed address",
    how: "blank-then",
    address: "popup-landing.html?case=blank-then-listed&popunder=1",
    rule: "&popunder=$popup",
    expect: "closed"
  },
  {
    id: "listed-window",
    title: "A separate pop-up window to a listed address",
    how: "window",
    address: "popup-landing.html?case=listed-window&popunder=1",
    rule: "&popunder=$popup",
    expect: "closed",
    note: "Whether a pop-up window has an opener is decision 0009 §8's question; record what happens."
  },
  {
    id: "third-party",
    title: "Another party's /AdServer/ address",
    how: "button",
    address: "http://127.0.0.1:8000/AdServer/landing.html?case=third-party",
    rule: "/AdServer/*$popup,third-party",
    expect: "closed"
  },
  {
    id: "first-party",
    title: "This site's own /AdServer/ address (same rule)",
    how: "button",
    address: "AdServer/landing.html?case=first-party",
    rule: "/AdServer/*$popup,third-party",
    expect: "open"
  },
  {
    id: "moves-after-load",
    title: "An unlisted page that moves to a listed address after loading",
    how: "button",
    address: "popup-landing.html?case=moves-after-load",
    later: "popup-landing.html?case=moves-after-load-arrived&popunder=1",
    rule: "&popunder=$popup, for the later address",
    expect: "open",
    note: "Past the watch: only a tab's first page load is checked (decision 0009 §3)."
  },
  {
    id: "anywhere-listed",
    title: "A press on plain text opens a listed address",
    how: "anywhere",
    address: "popup-landing.html?case=anywhere-listed&popunder=1",
    rule: "&popunder=$popup",
    expect: "closed",
    note: "A scan afterwards should show the new-tab finding, saying WebSentinel closed that tab."
  }
];
