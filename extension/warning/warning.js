// The page the browser's redirect rule opens for a blocked site (decision
// 0010), with the requested address in its fragment. It shows fixed
// sentences (warning-view.js) and the address's hostname, protocol and
// port, all with textContent, and never the path, query or credentials. It
// writes nothing and decides nothing: the service worker says which state
// it's in and whether a button may act (background/service-worker.js).
//
// From Lesson 10.15.3 §5–§7:
//   - Inside another page's frame it shows nothing clickable and asks the
//     worker nothing. Any site can frame it, because it's web accessible.
//   - A click the page makes for itself (isTrusted false) is ignored.
//   - "Go back" has the focus, so the safe choice is the default.
//   - "Open it once" and "Stop blocking" end with location.replace(), so
//     Back from the site doesn't return here.

import { describeBlockedAddress } from "../blocking/blocked-sites.js";
import { buildWarningView, buildAddressFacts } from "./warning-view.js";

const MESSAGE_TYPE = "blocked-site-warning";
const UNAVAILABLE_TEXT = "That option isn't available now. Reload this page.";
const FAILED_TEXT = "WebSentinel couldn't do that. Reload this page.";

const address = location.hash.slice(1);
const byId = (id) => document.getElementById(id);

function say(text) {
  byId("status").textContent = text;
}

function element(tag, text) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  return node;
}

function render(view, described) {
  byId("heading").textContent = view.heading;
  byId("lines").replaceChildren(...view.lines.map((line) => element("p", line)));

  const facts = buildAddressFacts(described);
  byId("facts").replaceChildren(...facts.rows.flatMap((row) => [element("dt", row.label), element("dd", row.value)]));
  byId("notes").replaceChildren(...facts.notes.map((note) => element("li", note)));

  byId("actions").replaceChildren(
    ...view.actions.map((action) => {
      const wrapper = element("div");
      wrapper.className = "action";
      const button = element("button", action.label);
      button.type = "button";
      button.id = `action-${action.id}`;
      button.addEventListener("click", (event) => act(event, action.id));
      wrapper.append(button, element("p", action.note));
      return wrapper;
    })
  );

  byId("action-go-back")?.focus();
}

async function act(event, request) {
  if (!event.isTrusted) {
    return;
  }

  const buttons = [...byId("actions").querySelectorAll("button")];
  buttons.forEach((button) => {
    button.disabled = true;
  });

  try {
    const reply = await chrome.runtime.sendMessage({ type: MESSAGE_TYPE, request });
    if (reply?.ok !== true) {
      say(UNAVAILABLE_TEXT);
      return;
    }
    // Go back is done by the worker; the other two end by opening the site.
    if (request === "open-once" || request === "stop-blocking") {
      location.replace(address);
    }
  } catch {
    say(FAILED_TEXT);
  }
}

async function start() {
  if (window.top !== window.self) {
    byId("settings").hidden = true;
    render(buildWarningView("framed"), null);
    return;
  }

  let state = "invalid";
  try {
    const reply = await chrome.runtime.sendMessage({ type: MESSAGE_TYPE, request: "open" });
    if (reply?.ok === true) state = reply.state;
  } catch {
    state = "invalid";
  }
  const view = buildWarningView(state);
  render(view, view.state === "invalid" ? null : describeBlockedAddress(address));
}

byId("settings").addEventListener("click", () => chrome.runtime.openOptionsPage());

export const warningPageShown = start();
