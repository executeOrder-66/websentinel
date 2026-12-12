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
//
// Decision 0053: the redirect leaves a user name or password out of the
// fragment and adds "?credentials" to this page's address instead, so the
// page can still say the address had them. The two buttons open the
// address without them, whoever opened this page.

import { describeBlockedAddress, addressWithoutCredentials, CREDENTIALS_LEFT_OUT_PARAM } from "../blocking/blocked-sites.js";
import { buildWarningView, buildAddressFacts } from "./warning-view.js";

// Requests go through ask-worker.js's requestFromWorker() (decision 0035),
// loaded first by warning.html: no answer in time is said as such, not as
// a page opened without a site.
const MESSAGE_TYPE = "blocked-site-warning";
const UNAVAILABLE_TEXT = "That option isn't available now. Reload this page.";

const address = location.hash.slice(1);
const credentialsLeftOut = new URLSearchParams(location.search ?? "").has(CREDENTIALS_LEFT_OUT_PARAM);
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

  const { answered, reply } = await requestFromWorker({ type: MESSAGE_TYPE, request });
  if (!answered) {
    say(WORKER_NO_ANSWER_TEXT);
    return;
  }
  if (reply?.ok !== true) {
    say(UNAVAILABLE_TEXT);
    return;
  }
  // Go back is done by the worker; the other two end by opening the site.
  if (request === "open-once" || request === "stop-blocking") {
    const target = addressWithoutCredentials(address);
    if (target === null) {
      say(UNAVAILABLE_TEXT);
      return;
    }
    location.replace(target);
  }
}

async function start() {
  if (window.top !== window.self) {
    byId("settings").hidden = true;
    render(buildWarningView("framed"), null);
    return;
  }

  const { answered, reply } = await requestFromWorker({ type: MESSAGE_TYPE, request: "open" });
  const state = !answered ? "no-answer" : reply?.ok === true ? reply.state : "invalid";
  const view = buildWarningView(state);
  // No answer: the address isn't shown, since nothing confirmed it's blocked.
  render(view, view.state === "invalid" || view.state === "no-answer" ? null : describeBlockedAddress(address, { credentialsLeftOut }));
}

byId("settings").addEventListener("click", () => chrome.runtime.openOptionsPage());

export const warningPageShown = start();
