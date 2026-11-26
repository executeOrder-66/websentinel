// Inspect Mode's link to its panel in the browser's side panel (decision
// 0026). The panel is an extension page beside the page
// (inspect/side-panel.html), not an element in it: the page isn't covered,
// and can't cover, remove or read the panel (flags F29, F22, F23). Nothing
// of the panel is put in the page; the highlights and the layers over
// frames stay.
//
// The panel opens a port to this tab's top frame. Only a port from
// WebSentinel's own side panel page is answered: its name, this extension's
// id and the page's address, compared by scheme, host and path. Over it
// goes a view: what the panel draws and nothing more (inspect/side-panel-
// view.js lists it), copied field by field from the observation, the
// selection's layers and the worker's findings. No element, no full
// address: an http(s) address's host and path, and whether it had a query,
// as the panel showed before; any other address's scheme alone. The element's text goes to the panel only, never to
// the worker (decision 0011 §7): a port reaches only the page that opened
// it.
//
// - from the panel: { type: "stop" } and { type: "layer", index };
// - the panel's port closing (the panel closed) stops Inspect Mode
//   (decision 0026 §4b);
// - when Inspect Mode stops, the panel is told and the worker is asked to
//   close it (inspect-stopped);
// - leaving the page stops Inspect Mode (pagehide), so a page kept by the
//   browser's back/forward cache comes back with it off: its port to the
//   panel is closed by the browser (measured, decision 0026 §2).
//
// Classic script; uses inspect/inspect-controller.js and
// inspect/inspect-analysis.js.

const inspectPanelLink = (() => {
  const PORT_NAME = "websentinel-inspect-panel";
  const PANEL_PAGE = new URL(chrome.runtime.getURL("inspect/side-panel.html"));

  let port = null;

  function isPanelPort(candidate) {
    const sender = candidate?.sender;
    if (candidate?.name !== PORT_NAME || sender?.id !== chrome.runtime.id || typeof sender.url !== "string") {
      return false;
    }
    try {
      const url = new URL(sender.url);
      return url.protocol === PANEL_PAGE.protocol && url.host === PANEL_PAGE.host && url.pathname === PANEL_PAGE.pathname;
    } catch {
      return false;
    }
  }

  function elementOf(profile) {
    return {
      tagName: profile.tagName,
      inputType: profile.inputType ?? null,
      text: profile.text,
      isTruncated: profile.isTruncated,
      hiddenText: profile.hiddenText,
      isHiddenTextTruncated: profile.isHiddenTextTruncated,
      hiddenTextLimitReached: profile.hiddenTextLimitReached,
      rect: { left: profile.rect.left, top: profile.rect.top, width: profile.rect.width, height: profile.rect.height },
      opacity: profile.opacity,
      visibility: profile.visibility,
      position: profile.position,
      zIndex: profile.zIndex,
      pointerEvents: profile.pointerEvents
    };
  }

  function layersOf(selection) {
    const layers = selection?.layers ?? [];
    if (layers.length < 2) {
      return null;
    }
    return {
      items: layers.map((layer) => ({ tagName: layer.tagName, text: layer.text })),
      index: selection.layerIndex
    };
  }

  function destinationOf(destination) {
    if (!destination) {
      return null;
    }
    const { url } = destination;
    const isHttp = destination.destination.isHttp === true;
    return {
      relation: destination.relation,
      destination: { category: destination.destination.category, isHttp },
      // The panel draws an http(s) address's host and path, and only the
      // scheme of any other: a javascript: link's path is its script, and a
      // mailto: link's is the address (decision 0030, flag F31).
      url:
        url &&
        (isHttp
          ? {
              protocol: url.protocol,
              hostname: url.hostname,
              port: url.port,
              pathname: url.pathname,
              hasQuery: url.hasQuery,
              hasHash: url.hasHash,
              hasUrlCredentials: url.hasUrlCredentials
            }
          : { protocol: url.protocol }),
      hasDownloadAttribute: destination.hasDownloadAttribute,
      pathExtension: destination.pathExtension,
      linkContainsInteractiveContent: destination.linkContainsInteractiveContent
    };
  }

  function findingsOf(findings) {
    return findings.map((finding) => ({ type: finding.type, severity: finding.severity, reasons: [...(finding.reasons ?? [])] }));
  }

  // inspect/inspect-analysis.js's result as the panel draws it.
  function viewOf(result, selection) {
    if (!result) {
      return null;
    }
    if (result.status === "gone") {
      return { status: "gone" };
    }
    const view = { status: result.status };
    if (result.observation) {
      view.element = elementOf(result.observation.profile);
      view.layers = layersOf(selection);
    }
    if (result.status === "done") {
      view.findings = findingsOf(result.findings);
      view.destination = destinationOf(result.observation.destination);
      view.fileKind = result.fileKind ?? null;
    }
    return view;
  }

  function post(view) {
    if (port === null) {
      return;
    }
    try {
      port.postMessage({ type: "view", view });
    } catch {
      port = null;
    }
  }

  function currentView() {
    return inspectController.active ? viewOf(inspectAnalysis.last, inspectController.selection) : { status: "stopped" };
  }

  function onPanelMessage(message) {
    if (message?.type === "stop") {
      inspectController.stop();
    } else if (message?.type === "layer" && Number.isInteger(message.index)) {
      inspectController.selectLayer(message.index);
    }
  }

  chrome.runtime.onConnect.addListener((candidate) => {
    if (!isPanelPort(candidate)) {
      return;
    }
    const previous = port;
    port = candidate;
    if (previous !== null) {
      try {
        previous.disconnect();
      } catch {
        // Already closed.
      }
    }
    candidate.onMessage.addListener(onPanelMessage);
    candidate.onDisconnect.addListener(() => {
      if (port === candidate) {
        port = null;
        inspectController.stop();
      }
    });
    post(currentView());
  });

  inspectController.on("onStarted", () => post(null));
  inspectAnalysis.onResult((result) => post(viewOf(result, inspectController.selection)));
  inspectController.on("onStopped", () => {
    post({ status: "stopped" });
    Promise.resolve()
      .then(() => chrome.runtime.sendMessage({ type: "inspect-stopped" }))
      .catch(() => {});
  });

  window.addEventListener("pagehide", () => inspectController.stop());

  return {
    get connected() {
      return port !== null;
    }
  };
})();
