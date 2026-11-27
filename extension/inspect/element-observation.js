// What Inspect Mode observes about one selected element (decision 0007 §4;
// Lessons 10.8.1–10.8.2). It returns plain data in two parts:
//
//   - for the panel: `profile` (what the element is) and `destination`
//     (where a press on it would lead);
//   - for the rules: `links`, `forms`, `overlays`, `hitTests` and `iframes`,
//     in exactly the shapes the page scan produces, from the scanners' own
//     per-element functions (observeLink, observeForm, observeOverlay,
//     hitTestsAgainst, observeIframe).
//     The service worker runs the page scan's rule lists on them, so Inspect
//     Mode and the page scan can't disagree about an element (Lesson 10.7.1
//     §6);
//   - `allowControls`, the one observation only Inspect makes: an Allow-type
//     control's pretext labels (observeAllowControl) and how soon the page
//     asked to show notifications after it was pressed, with the site's
//     notification permission (decision 0011 §5-§6). The page scan doesn't
//     run that text check on every button (§6, "Inspect Mode only").
//
// It reads no field's value (CLAUDE.md hard boundary #1), keeps at most 200
// characters of text (Lesson 10.8.1 §4): the text the browser draws, and,
// apart, the text it holds and doesn't draw (decision 0022). It holds
// destinations in
// parseUrl()'s sanitized form, without credentials, query or fragment.
// Every property of the selected element is read through its prototype: it
// may be a <form> whose controls replace its members (Lesson 10.8.1 §4).
// It observes; it doesn't judge (Lesson 10.8.1 §7).
//
// Classic script; uses the scanner files and inspect/selection.js.

const MAX_INSPECTED_TEXT_LENGTH = 200;

const observeSelection = (() => {
  const readTag = Object.getOwnPropertyDescriptor(Element.prototype, "tagName").get;
  const readConnected = Object.getOwnPropertyDescriptor(Node.prototype, "isConnected").get;
  const readParent = Object.getOwnPropertyDescriptor(Node.prototype, "parentElement").get;
  const readData = Object.getOwnPropertyDescriptor(CharacterData.prototype, "data").get;
  const checkVisibility = Element.prototype.checkVisibility;
  const createTreeWalker = Document.prototype.createTreeWalker;
  const createRange = Document.prototype.createRange;
  const selectNodeContents = Range.prototype.selectNodeContents;
  const readClientRects = Range.prototype.getClientRects;
  const readRect = Element.prototype.getBoundingClientRect;
  const getAttribute = Element.prototype.getAttribute;
  const hasAttribute = Element.prototype.hasAttribute;
  const closest = Element.prototype.closest;
  const querySelector = Element.prototype.querySelector;

  const tagOf = (element) => readTag.call(element).toLowerCase();

  // Text the element holds and the browser doesn't draw (decision 0022 §3).
  // A piece of text is drawn when it has boxes on the page and the nearest
  // element above it with a box of its own (stepping past display:
  // contents) passes checkVisibility(), visibility included. Boxes alone
  // miss content-visibility: hidden and a closed <details>; the check alone
  // calls display: contents text hidden (both measured in Brave). Code and
  // a field's text aren't page text here, and the walk stops after
  // MAX_HIDDEN_TEXT_NODES pieces of text, the Allow check's own limit.
  const MAX_HIDDEN_TEXT_NODES = 2000;
  const NOT_PAGE_TEXT = "script, style, noscript, template, textarea, select";
  const collapse = (text) => text.replace(/[\t\n\f\r ]+/g, " ").trim();

  function isDrawn(textNode, parent) {
    const range = createRange.call(document);
    selectNodeContents.call(range, textNode);
    if (readClientRects.call(range).length === 0) {
      return false;
    }
    let box = parent;
    while (box !== null && getComputedStyle(box).display === "contents") {
      box = readParent.call(box);
    }
    return box !== null && (typeof checkVisibility !== "function" || checkVisibility.call(box, { visibilityProperty: true }));
  }

  // { text, limitReached }: the hidden pieces in document order, joined by
  // spaces, with enough kept to fill the panel's 200 characters.
  function hiddenTextOf(element) {
    const walker = createTreeWalker.call(document, element, NodeFilter.SHOW_TEXT);
    const pieces = [];
    let length = 0;
    let seen = 0;

    while (walker.nextNode()) {
      seen += 1;
      if (seen > MAX_HIDDEN_TEXT_NODES) {
        return { text: pieces.join(" "), limitReached: true };
      }
      const textNode = walker.currentNode;
      const piece = collapse(readData.call(textNode));
      const parent = readParent.call(textNode);
      if (piece === "" || parent === null || closest.call(parent, NOT_PAGE_TEXT) !== null || isDrawn(textNode, parent)) {
        continue;
      }
      pieces.push(piece);
      length += piece.length + 1;
      if (length > MAX_INSPECTED_TEXT_LENGTH) {
        break;
      }
    }
    return { text: pieces.join(" "), limitReached: false };
  }

  function profileOf(element) {
    const text = visibleTextOf(element);
    const hidden = hiddenTextOf(element);
    const rect = readRect.call(element);
    const styles = getComputedStyle(element);
    const tagName = tagOf(element);

    return {
      tagName,
      // The input's type, never its value. An <input> has no named
      // children, so its type property can be read directly.
      inputType: tagName === "input" ? element.type : null,
      text: text.slice(0, MAX_INSPECTED_TEXT_LENGTH),
      isTruncated: text.length > MAX_INSPECTED_TEXT_LENGTH,
      hiddenText: hidden.text.slice(0, MAX_INSPECTED_TEXT_LENGTH),
      isHiddenTextTruncated: hidden.text.length > MAX_INSPECTED_TEXT_LENGTH,
      hiddenTextLimitReached: hidden.limitReached,
      rect: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
      opacity: styles.opacity,
      display: styles.display,
      visibility: styles.visibility,
      position: styles.position,
      zIndex: styles.zIndex,
      pointerEvents: styles.pointerEvents
    };
  }

  // The element that carries the destination: the selected element itself
  // (a link, a form, an iframe), the form a submit control sends (Lesson
  // 10.8.2's stretch exercise), or the link around it (Lesson 10.8.2 §2).
  // Only links are looked for among ancestors: an input doesn't go anywhere
  // by itself. null when there is none.
  function carrierOf(element) {
    const tag = tagOf(element);
    const form = formOf(element);

    if (form !== null && form !== element) {
      return { element: form, submitter: element, relation: "submits", kind: "form" };
    }

    if ((tag === "a" || tag === "area") && getAttribute.call(element, "href") !== null) {
      return { element, relation: "self", kind: "link" };
    }
    if (tag === "form") {
      return { element, relation: "self", kind: "form" };
    }
    if (tag === "iframe") {
      return { element, relation: "self", kind: "iframe" };
    }

    const link = closest.call(element, "a[href]");
    return link ? { element: link, relation: "ancestor", kind: "link" } : null;
  }

  // The path's extension, for http(s) only: a mailto: "path" would yield
  // ".com" (Lesson 10.8.2 §4). Not a file type; a shape hint.
  function pathExtension(url) {
    const lastSegment = url.pathname.split("/").pop();
    const dot = lastSegment.lastIndexOf(".");
    return dot <= 0 || dot === lastSegment.length - 1 ? null : lastSegment.slice(dot + 1).toLowerCase();
  }

  function describeDestination(carrier, currentUrl) {
    if (carrier === null) {
      return null;
    }

    const { element, relation, kind, submitter } = carrier;
    // A submitter's own formaction overrides its form's action. Its
    // formAction property is read only when the attribute is there: without
    // it the property returns the page's own address (HTML), which would
    // misreport every plain submit button.
    const value =
      kind === "link"
        ? getAttribute.call(element, "href")
        : kind === "form"
          ? submitter && hasAttribute.call(submitter, "formaction")
            ? submitter.formAction
            : readFormProperty(element, "action")
          : element.src || null;
    const url = toUrl(value, documentBaseURI());
    const destination = classifyDestination(currentUrl, url);

    return {
      kind,
      relation,
      carrierTagName: tagOf(element),
      url: parseUrl(value, documentBaseURI()),
      destination,
      // Lesson 10.8.2 §3: markup that nests controls inside a link; recorded,
      // not interpreted. querySelector on an <a> is safe: links have no
      // named children.
      linkContainsInteractiveContent: kind === "link" && querySelector.call(element, INTERACTIVE_SELECTOR) !== null,
      hasDownloadAttribute: kind === "link" && hasAttribute.call(element, "download"),
      pathExtension: destination.isHttp && url ? pathExtension(url) : null
    };
  }

  // The form a selected form, or a submit control in one, belongs to. A
  // button or input has no named children, so its own `form` and `type`
  // can be read directly.
  function formOf(element) {
    const tag = tagOf(element);
    if (tag === "form") {
      return element;
    }
    const isSubmit =
      (tag === "button" && element.type === "submit") ||
      (tag === "input" && (element.type === "submit" || element.type === "image"));
    return isSubmit ? element.form : null;
  }

  return function observe(selection) {
    const element = selection?.selectedTarget;
    if (!(element instanceof Element) || !readConnected.call(element)) {
      return null;
    }

    const currentUrl = toUrl(location.href);
    const carrier = carrierOf(element);
    const form = formOf(element);
    const overlay = observeOverlay(element);
    const allowControl = observeAllowControl(element);

    return {
      page: { host: location.host, protocol: location.protocol },
      viewport: { width: window.innerWidth, height: window.innerHeight },
      profile: profileOf(element),
      destination: describeDestination(carrier, currentUrl),
      links: carrier?.kind === "link" ? [observeLink(carrier.element, currentUrl)] : [],
      forms: form ? [observeForm(form, currentUrl, submitControlsOnPage())] : [],
      ...(() => {
        const hitTests = overlay ? hitTestsAgainst(element) : [];
        return {
          overlays: overlay ? withPaint([overlay], [element], hitTests) : [],
          hitTests,
          // A selected frame, with the controls its own hit tests send to it
          // (decision 0037 §3d): the page scan's frame rule runs on it.
          iframes: tagOf(element) === "iframe" ? [observeIframe(element, controlsCoveredBy(0, hitTests))] : []
        };
      })(),
      allowControls: allowControl
        ? [{ ...allowControl, requestAfterPressMs: notificationRequestAfterPressOn(element) }]
        : [],
      notificationPermission: allowControl ? notificationPermissionHere() : null
    };
  };
})();
