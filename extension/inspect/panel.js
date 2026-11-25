// Inspect Mode's panel (decision 0007 §5–§6; Lessons 10.9.1–10.9.2): a side
// panel on the page that shows what WebSentinel observed about the selected
// element and which of its checks matched.
//
// The shadow root is closed. Lesson 10.9.1 §2 chooses "open", reasoning
// that the page is never a party whose access to the panel needs hiding.
// But the page being inspected is the party the panel reports on, and with
// an open root its scripts could rewrite what WebSentinel says. With
// "closed", the host's shadowRoot is null (MDN), and the root is reachable
// only through the reference attachShadow() returned, which is called here
// in the isolated world, beyond the page's scripts' reach. The page can
// still remove the host, which is re-attached at the next render, or cover
// it with its own drawing. Only the extension's popup is out of the page's
// reach.
//
// Kept from Lesson 10.9.1: position and size as inline styles on the host
// (here !important, so page rules can't move it), an explicit typography
// baseline (inheritance still crosses the shadow boundary), nodes built
// with createElement and textContent, never innerHTML.
//
// The panel's one button is "Stop inspecting". A press on it is cancelled
// by the press guard before it reaches the page or the button, as every
// press is while inspecting. The controller hands the click here
// (onOwnUiClick), and the button is found under the pointer with the shadow
// root's own elementFromPoint, or as the focused element for a keyboard
// click.
//
// Wording (decision 0008): finding labels, the severity badge and each kind
// of finding's context line come from popup/presentation.js, so the panel
// and the popup show a finding identically. There is no risk
// score (decision 0007 §6). A destination's address is shown only for
// http(s), host and path; any other scheme shows only the scheme, so a
// javascript: or data: payload never appears (Lesson 10.9.2 §5). The
// page's own text, in reasons and in the element and layer lines, goes
// through presentation.js's showReason() and showElementText() (decision
// 0019), so a direction override or a hidden character shows as a code.
//
// Classic script; uses popup/presentation.js, scanner/extension-ui.js,
// inspect/inspect-controller.js and inspect/inspect-analysis.js.

const inspectPanel = (() => {
  const readRoot = Object.getOwnPropertyDescriptor(Document.prototype, "documentElement").get;
  const createElement = (tag) => Document.prototype.createElement.call(document, tag);

  const HOST_STYLE = {
    position: "fixed",
    top: "0",
    right: "0",
    width: "340px",
    height: "100vh",
    "z-index": "2147483647",
    display: "block",
    margin: "0",
    padding: "0",
    border: "0",
    opacity: "1",
    visibility: "visible",
    "pointer-events": "auto"
  };

  const PANEL_CSS = `
    :host { all: initial; }
    .panel {
      box-sizing: border-box; height: 100%; display: flex; flex-direction: column;
      font-family: -apple-system, "Segoe UI", Roboto, Arial, sans-serif; font-size: 13px;
      line-height: 1.4; color: #1f2328; background: #ffffff;
      border-left: 1px solid #d0d7de; box-shadow: -2px 0 8px rgba(0, 0, 0, 0.15);
    }
    .header {
      display: flex; align-items: center; justify-content: space-between; gap: 8px;
      padding: 10px 12px; border-bottom: 1px solid #d0d7de; flex-shrink: 0;
    }
    .title { font-weight: 600; }
    .stop {
      font: inherit; font-size: 12px; color: #1f2328; background: #f6f8fa;
      border: 1px solid #d0d7de; border-radius: 4px; padding: 3px 8px; cursor: pointer;
    }
    .body { flex: 1; overflow-y: auto; padding: 12px; }
    .section { margin-bottom: 14px; }
    .section-title { font-size: 11px; font-weight: 600; text-transform: uppercase; color: #57606a; margin-bottom: 4px; }
    .note, .empty { color: #57606a; }
    .tag { font-family: ui-monospace, Menlo, monospace; }
    .hidden-text { margin-top: 4px; padding-left: 6px; border-left: 2px solid #d0d7de; }
    .finding { margin: 6px 0 10px; }
    .finding-title { font-weight: 600; }
    .severity { margin-bottom: 2px; }
    .context { font-style: italic; color: #57606a; margin: 2px 0; }
    ul { margin: 4px 0 0; padding-left: 18px; }
    dl { display: grid; grid-template-columns: auto 1fr; gap: 2px 10px; margin: 0; }
    dt { color: #57606a; }
    dd { margin: 0; overflow-wrap: anywhere; }
    .address { font-family: ui-monospace, Menlo, monospace; overflow-wrap: anywhere; }
    ol.layers { margin: 6px 0 0; padding-left: 20px; }
    ol.layers li { margin: 3px 0; color: #57606a; }
    .layer {
      font: inherit; font-family: ui-monospace, Menlo, monospace; font-size: 12px; text-align: left;
      color: #0b57d0; background: #f6f8fa; border: 1px solid #d0d7de; border-radius: 4px;
      padding: 2px 6px; cursor: pointer; max-width: 100%; overflow-wrap: anywhere;
    }
    .layer.current { color: #1f2328; border-color: #2f6feb; }
  `;

  const TEXT = {
    // Decision 0025 §4: a press on a frame selects the frame (inspect/frame-shields.js).
    instructions: "Click an element to inspect it. Press Esc to stop. A click on a frame (a page shown within this page) inspects the frame, not the page inside it.",
    analysing: "Checking this element…",
    failed: "WebSentinel couldn't analyse this element. That's a bug in WebSentinel, not a sign of anything about the element.",
    gone: "This element left the page before it could be inspected.",
    noFindings: "WebSentinel didn't find anything it checks for on this element. That doesn't mean it's safe.",
    noDestination: "Clicking this doesn't lead anywhere WebSentinel can tell.",
    // Decision 0022: what the element holds and the page doesn't show.
    hiddenLabel: "Hidden on the page:",
    hiddenNote: "The page holds this text, but the browser doesn't show it.",
    hiddenLimit: "WebSentinel looked for hidden text in the first 2,000 pieces of text here only.",
    ancestor: "This is where the link around it goes.",
    submits: "This is where the button sends its form.",
    queryHidden: 'The part after "?" or "#" isn\'t shown: it can hold personal details.',
    credentials: "The address included a username or password, which WebSentinel doesn't show.",
    nestedControls: "This link has other buttons or links inside it, so it isn't clear which one a click would use.",
    markedDownload: "The link is marked as a download.",
    layers: "More than one thing lies under this spot. A click here lands on the first. Pick one to inspect it:"
  };

  // "Same site" is shorthand for the same origin: scheme, name and port
  // (decision 0008 §5).
  const CATEGORY_TEXT = {
    "same-origin": "This same site",
    "cross-origin": "A different site",
    "special-scheme": "Not an ordinary web address",
    invalid: "The address couldn't be read"
  };

  const PLACEMENT_TEXT = {
    static: "normal",
    relative: "normal",
    fixed: "fixed to the window",
    sticky: "sticks while scrolling",
    absolute: "placed over the page"
  };

  let host = null;
  let shadow = null;
  let body = null;

  function setStyle(element, styles) {
    for (const [property, value] of Object.entries(styles)) {
      element.style.setProperty(property, value, "important");
    }
  }

  function node(tag, className, text) {
    const element = createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  }

  function build() {
    host = markExtensionElement(createElement("div"));
    host.className = "websentinel-ui";
    setStyle(host, HOST_STYLE);
    shadow = host.attachShadow({ mode: "closed" });

    shadow.appendChild(node("style", null, PANEL_CSS));
    const panel = node("div", "panel");
    const header = node("div", "header");
    header.appendChild(node("span", "title", "WebSentinel Inspection"));
    const stop = node("button", "stop", "Stop inspecting");
    stop.type = "button";
    stop.dataset.action = "stop";
    header.appendChild(stop);
    body = node("div", "body");
    panel.append(header, body);
    shadow.appendChild(panel);
  }

  // Shown, or shown again if the page removed the host.
  function ensureShown() {
    if (host === null) {
      build();
    }
    if (!host.isConnected) {
      readRoot.call(document).appendChild(host);
    }
  }

  function section(title) {
    const element = node("div", "section");
    element.appendChild(node("div", "section-title", title));
    return element;
  }

  // The page's own text, with its hidden and direction characters written
  // as codes (showElementText(), decision 0019): the text the browser
  // draws, then, on a line of its own and marked, the text the element
  // holds and the browser doesn't draw (decision 0022).
  function elementSection(profile) {
    const element = section("Element");
    element.appendChild(node("div", "tag", `<${profile.tagName}>${profile.inputType ? ` type="${profile.inputType}"` : ""}`));
    let coded = false;
    if (profile.text) {
      const shown = showElementText(profile.text);
      element.appendChild(node("div", null, profile.isTruncated ? `${shown.text}…` : shown.text));
      coded ||= shown.coded;
    }
    if (profile.hiddenText) {
      const shown = showElementText(profile.hiddenText);
      element.appendChild(node("div", "hidden-text", `${TEXT.hiddenLabel} ${shown.text}${profile.isHiddenTextTruncated ? "…" : ""}`));
      element.appendChild(node("div", "note", TEXT.hiddenNote));
      coded ||= shown.coded;
    }
    if (profile.hiddenTextLimitReached) {
      element.appendChild(node("div", "note", TEXT.hiddenLimit));
    }
    if (coded) element.appendChild(node("div", "note", ELEMENT_CODES_NOTE));
    return element;
  }

  // The layers under the press point, when there's more than one (decision
  // 0007's 2026-10-18 amendment). Each is a button; the one shown is marked.
  function layersSection(selection) {
    const layers = selection?.layers ?? [];
    if (layers.length < 2) {
      return null;
    }

    const element = section("Under this spot");
    element.appendChild(node("div", "note", TEXT.layers));
    const list = node("ol", "layers");
    let coded = false;
    layers.forEach((layer, index) => {
      const item = node("li");
      const shown = layer.text ? showElementText(layer.text) : null;
      coded ||= shown?.coded === true;
      const button = node("button", "layer", `<${layer.tagName}>${shown?.text ? ` ${shown.text}` : ""}`);
      button.type = "button";
      button.dataset.action = "layer";
      button.dataset.index = String(index);
      if (index === selection.layerIndex) {
        button.className = "layer current";
        item.append(button, node("span", "note", " (inspecting)"));
      } else {
        item.appendChild(button);
      }
      list.appendChild(item);
    });
    element.appendChild(list);
    if (coded) element.appendChild(node("div", "note", ELEMENT_CODES_NOTE));
    return element;
  }

  function findingsSection(findings) {
    const element = section("What WebSentinel found");
    if (findings.length === 0) {
      element.appendChild(node("div", "empty", TEXT.noFindings));
      return element;
    }

    // A reason can quote the page's own file name: showReason() writes it as
    // the full report page does (decision 0019).
    let coded = false;
    for (const finding of bySeverity(findings)) {
      const item = node("div", "finding");
      const badgeLine = node("div", "severity");
      badgeLine.appendChild(createSeverityBadge(finding.severity, createElement));
      item.appendChild(badgeLine);
      item.appendChild(node("div", "finding-title", describeFindingType(finding.type)));
      const context = describeFindingContext(finding.type);
      if (context) {
        item.appendChild(node("div", "context", context));
      }
      const reasons = node("ul");
      for (const reason of finding.reasons ?? []) {
        const shown = showReason(reason);
        reasons.appendChild(node("li", null, shown.text));
        coded ||= shown.coded;
      }
      item.appendChild(reasons);
      element.appendChild(item);
    }
    if (coded) element.appendChild(node("div", "note", REASON_CODES_NOTE));
    return element;
  }

  function destinationSection(destination, fileKind) {
    const element = section("Destination");
    if (destination === null) {
      element.appendChild(node("div", "empty", TEXT.noDestination));
      return element;
    }

    const { destination: classification, url } = destination;
    element.appendChild(node("div", null, CATEGORY_TEXT[classification.category] ?? classification.category));
    if (destination.relation === "ancestor") {
      element.appendChild(node("div", "note", TEXT.ancestor));
    } else if (destination.relation === "submits") {
      element.appendChild(node("div", "note", TEXT.submits));
    }

    if (classification.isHttp && url) {
      element.appendChild(node("div", "address", `${url.hostname}${url.port ? `:${url.port}` : ""}${url.pathname}`));
      if (url.hasQuery || url.hasHash) element.appendChild(node("div", "note", TEXT.queryHidden));
      if (url.hasUrlCredentials) element.appendChild(node("div", "note", TEXT.credentials));
    } else if (url) {
      element.appendChild(node("div", "address", url.protocol));
    }

    // Download notes: the attribute, and the path's extension only when it
    // names a real kind of file (the worker's fileKind), so ".php" and
    // ".html" page addresses get none (decision 0008 §5).
    if (destination.hasDownloadAttribute) {
      element.appendChild(node("div", "note", TEXT.markedDownload));
    }
    if (destination.pathExtension && fileKind) {
      element.appendChild(node("div", "note", `The file ends in ".${destination.pathExtension}" (${fileKind}).`));
    }
    if (destination.linkContainsInteractiveContent) {
      element.appendChild(node("div", "note", TEXT.nestedControls));
    }
    return element;
  }

  function observationsSection(profile) {
    const element = section("Observations");
    // Plain labels, with the CSS term in brackets (decision 0008 §5).
    const rows = [
      ["Size", `${Math.round(profile.rect.width)} × ${Math.round(profile.rect.height)} px`],
      ["Position on screen", `(${Math.round(profile.rect.left)}, ${Math.round(profile.rect.top)})`],
      ["See-through (opacity)", `${profile.opacity} (1 = solid, 0 = invisible)`],
      ["Visible", profile.visibility === "visible" ? "yes" : "no"],
      ["Placement", PLACEMENT_TEXT[profile.position] ?? profile.position],
      ["Stacking order (z-index)", profile.zIndex],
      ["Receives clicks", profile.pointerEvents === "none" ? "no" : "yes"]
    ];
    const list = node("dl");
    for (const [label, value] of rows) {
      list.append(node("dt", null, label), node("dd", null, String(value)));
    }
    element.appendChild(list);
    return element;
  }

  function render(result) {
    ensureShown();
    body.replaceChildren();

    if (result === null) {
      body.appendChild(node("div", "empty", TEXT.instructions));
      return;
    }

    const { status, observation, findings } = result;
    if (status === "gone") {
      body.appendChild(node("div", "empty", TEXT.gone));
      return;
    }
    if (observation) {
      body.appendChild(elementSection(observation.profile));
      const layers = layersSection(inspectController.selection);
      if (layers) {
        body.appendChild(layers);
      }
    }
    if (status === "analysing") {
      body.appendChild(node("div", "empty", TEXT.analysing));
      return;
    }
    if (status !== "done") {
      body.appendChild(node("div", "empty", TEXT.failed));
      return;
    }

    body.append(
      findingsSection(findings),
      destinationSection(observation.destination, result.fileKind ?? null),
      observationsSection(observation.profile)
    );
  }

  function hide() {
    if (host !== null) {
      host.remove();
      host = null;
      shadow = null;
      body = null;
    }
  }

  // A click on the panel, handed over by the controller after the guard
  // cancelled it. A keyboard click (detail 0) acts on the focused element.
  function onOwnUiClick(event) {
    if (shadow === null) {
      return;
    }
    const target = event.detail === 0 ? shadow.activeElement : shadow.elementFromPoint(event.clientX, event.clientY);
    const button = target?.closest?.("[data-action]");
    const action = button?.dataset.action;
    if (action === "stop") {
      inspectController.stop();
    } else if (action === "layer") {
      inspectController.selectLayer(Number(button.dataset.index));
    }
  }

  inspectController.on("onStarted", () => render(null));
  inspectController.on("onStopped", hide);
  inspectController.on("onOwnUiClick", onOwnUiClick);
  inspectAnalysis.onResult(render);

  return {
    get shown() {
      return host !== null && host.isConnected;
    }
  };
})();
