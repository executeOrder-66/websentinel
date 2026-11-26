// What Inspect Mode's panel shows (decision 0007 §5–§6; Lessons
// 10.9.1–10.9.2), drawn in the browser's side panel (decision 0026):
// inspect/side-panel.html, an extension page beside the page, not in it.
// The content script (inspect/panel-link.js) sends a view, a plain object
// holding only what is drawn here, and this file draws it with
// createElement and textContent, never innerHTML.
//
// A view:
//   null                                  the opening instructions
//   { status: "stopped" }                 Inspect Mode is off
//   { status: "gone" }                    the element left the page first
//   { status: "failed", element?, layers? }
//   { status: "analysing", element, layers }
//   { status: "done", element, layers, findings, destination, fileKind }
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
// Classic script; uses popup/presentation.js.

const inspectView = (() => {
  const TEXT = {
    // Decision 0025 §4: a press on a frame selects the frame
    // (inspect/frame-shields.js). Decision 0026 §4c: the page narrows
    // while the side panel is open.
    instructions:
      "Click an element to inspect it. Press Esc to stop. A click on a frame (a page shown within this page) inspects the frame, not the page inside it. While this panel is open, the page is narrower, so its layout may change.",
    stopped: "Inspect mode is off.",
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

  const createElement = (tag) => document.createElement(tag);

  function node(tag, className, text) {
    const element = createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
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
  // A pick sends the layer's position back to the page (side-panel.js).
  function layersSection(layers) {
    if (!layers || layers.items.length < 2) {
      return null;
    }

    const element = section("Under this spot");
    element.appendChild(node("div", "note", TEXT.layers));
    const list = node("ol", "layers");
    let coded = false;
    layers.items.forEach((layer, index) => {
      const item = node("li");
      const shown = layer.text ? showElementText(layer.text) : null;
      coded ||= shown?.coded === true;
      const button = node("button", "layer", `<${layer.tagName}>${shown?.text ? ` ${shown.text}` : ""}`);
      button.type = "button";
      button.dataset.action = "layer";
      button.dataset.index = String(index);
      if (index === layers.index) {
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

  function render(body, view) {
    body.replaceChildren();

    if (view === null || view === undefined) {
      body.appendChild(node("div", "empty", TEXT.instructions));
      return;
    }

    const { status } = view;
    if (status === "stopped") {
      body.appendChild(node("div", "empty", TEXT.stopped));
      return;
    }
    if (status === "gone") {
      body.appendChild(node("div", "empty", TEXT.gone));
      return;
    }
    if (view.element) {
      body.appendChild(elementSection(view.element));
      const layers = layersSection(view.layers);
      if (layers) {
        body.appendChild(layers);
      }
    }
    if (status === "analysing") {
      body.appendChild(node("div", "empty", TEXT.analysing));
      return;
    }
    if (status !== "done" || !view.element) {
      body.appendChild(node("div", "empty", TEXT.failed));
      return;
    }

    body.append(
      findingsSection(view.findings ?? []),
      destinationSection(view.destination ?? null, view.fileKind ?? null),
      observationsSection(view.element)
    );
  }

  return { render, TEXT };
})();
