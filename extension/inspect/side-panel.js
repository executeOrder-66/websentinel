// Inspect Mode's panel, in the browser's side panel (decision 0026): an
// extension page beside the page, so it covers nothing, and the page can't
// cover, remove or read it. The popup opens it for one tab, whose id is in
// this page's own address (`?tab=`), set by the service worker.
//
// It opens a port to that tab's top frame (chrome.tabs.connect), where
// inspect/panel-link.js answers. Results come to this page only, over the
// port: never through runtime messages, which the worker would also hear,
// so the element's text stays out of the worker (decision 0011 §7).
//
//   from the page:  { type: "view", view }   drawn by inspect/side-panel-view.js
//   to the page:    { type: "stop" }          "Stop inspecting", or Esc here
//                   { type: "layer", index }  a pick under "Under this spot"
//
// When the page says Inspect Mode is off, or the port closes (the page was
// left, or its content script is gone), this page says so and asks the
// worker to close the panel (inspect-panel-closed). Switching the tab's
// panel off closes it at once; close() alone was measured leaving it
// mid-animation (decision 0026 §2).
//
// A port the browser closes, as when the page goes into the back/forward
// cache, comes with an error in chrome.runtime.lastError. The close
// listener reads it even when the panel has already closed, since an
// unread one shows as "Errors" on the extensions page (decision 0052).
//
// Classic script; uses popup/presentation.js and inspect/side-panel-view.js.

(() => {
  const PORT_NAME = "websentinel-inspect-panel";
  const body = document.getElementById("body");
  const stopButton = document.getElementById("stop");
  // Digits only: Number() would read a missing or empty value as tab 0.
  const tabParam = new URLSearchParams(location.search).get("tab") ?? "";
  const tabId = /^\d+$/.test(tabParam) ? Number(tabParam) : null;

  let port = null;
  let closed = false;

  // Inspect Mode is off here: say so, and ask the worker to close the panel.
  function close() {
    port = null;
    if (closed) {
      return;
    }
    closed = true;
    inspectView.render(body, { status: "stopped" });
    Promise.resolve()
      .then(() => chrome.runtime.sendMessage({ type: "inspect-panel-closed" }))
      .catch(() => {});
  }

  function send(message) {
    if (port === null) {
      close();
      return;
    }
    try {
      port.postMessage(message);
    } catch {
      close();
    }
  }

  stopButton.addEventListener("click", () => send({ type: "stop" }));

  body.addEventListener("click", (event) => {
    const button = event.target?.closest?.("[data-action='layer']");
    if (button) {
      send({ type: "layer", index: Number(button.dataset.index) });
    }
  });

  // Focus moves into this panel when it opens (decision 0026 §2), so Esc
  // here stops Inspect Mode as it does on the page.
  addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      send({ type: "stop" });
    }
  });

  if (tabId === null || !Number.isSafeInteger(tabId)) {
    close();
    return;
  }

  // Until the page answers: the opening instructions.
  inspectView.render(body, null);
  port = chrome.tabs.connect(tabId, { name: PORT_NAME, frameId: 0 });
  port.onMessage.addListener((message) => {
    if (closed || message?.type !== "view") {
      return;
    }
    if (message.view?.status === "stopped") {
      close();
      return;
    }
    inspectView.render(body, message.view ?? null);
  });
  port.onDisconnect.addListener(() => {
    // A page going into the back/forward cache closes the port with an
    // error. Reading it keeps the browser from reporting it (decision 0052).
    void chrome.runtime.lastError;
    close();
  });
})();
