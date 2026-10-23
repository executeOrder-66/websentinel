// The Allow-button check (decision 0011 §6; Lesson 10.12.2 §2-§4). Looks
// at one control and the text around it, and says only whether the
// control is labelled like an Allow button and which fixed vocabularies
// the nearby text matched. It reads visible text in order to match it, and
// the text is dropped inside this file: nothing returned holds a character
// of it (Lesson 10.12.2 §8, "Privacy Protections").
//
// Matching here, in a scanner, is deliberate (decision 0011 §6, "Matching
// in the scanner"). "This label reads like Allow" and "this text has
// download words" are facts about text, like the link scanner's
// destination classes. Whether the pair is worth reporting is decided in
// detection/allow-pretext-rule.js and detection/notification-request-rule.js.
// Returning the text instead would carry page text across a function
// boundary, and on into the service worker.
//
// What it reads (Lesson 10.12.2 §2-§3):
//   - innerText, not textContent, because innerText follows rendering and
//     drops display:none text and script data. It doesn't follow
//     perception: opacity 0, font size 0 and white on white still count;
//   - only a <button> or an <a>, whose whole label, at most 40 characters,
//     matches ALLOW_LABEL. An <input type="button"> is left out: its label
//     is its value, which is never read (CLAUDE.md hard boundary #1);
//   - then the control's parent and at most two more ancestors, nearest
//     first, stopping at <body>. Before a container's text is read, its
//     nodes and raw text are counted, and a container over 2,000 nodes or
//     6,000 characters isn't read at all; one whose visible text is over
//     600 characters stops the walk. Each is a page region, not a prompt.
//
// Every read goes through a prototype, as the other scanners' do: a lure's
// container is often a <form>, whose named controls replace its members
// (Lesson 10.12.2 §3, "Form clobbering"). The getters are looked up when
// used, not when this file loads, as new-tab-observer.js does.
//
// Loaded at document_start, so the request observer can check a pressed
// control the moment the page asks (decision 0011 §3). Inspect Mode uses it
// later (inspect/element-observation.js). Defines one name,
// observeAllowControl(); the rest is inside the function below, because
// every content script shares one global scope. Classic script, not an ES
// module -- see link-scanner.js. Uses scanner/extension-ui.js.

const observeAllowControl = (() => {
  const MAX_CONTAINER_DEPTH = 3;
  const MAX_CONTAINER_TEXT = 600;
  const MAX_LABEL_TEXT = 40;
  const MAX_SCANNED_NODES = 2000;
  const MAX_RAW_TEXT = 6000;

  // Cyrillic letters (both cases) that Unicode's confusables data lists as
  // looking like one Latin letter: Lesson 10.12.2 §2's 38, each checked
  // against confusables.txt dated 2026-08-06 (decision 0011 §2). Applied
  // before lowercasing, so a capital that looks like a Latin capital is
  // folded too. The capital I look-alikes U+0406, U+04C0 and U+04CF are
  // left out: I, l and 1 look alike.
  const CYRILLIC_LOOKALIKES = {
    "\u0405": "S", // CYRILLIC CAPITAL LETTER DZE
    "\u0408": "J", // CYRILLIC CAPITAL LETTER JE
    "\u0410": "A", // CYRILLIC CAPITAL LETTER A
    "\u0412": "B", // CYRILLIC CAPITAL LETTER VE
    "\u0415": "E", // CYRILLIC CAPITAL LETTER IE
    "\u041A": "K", // CYRILLIC CAPITAL LETTER KA
    "\u041C": "M", // CYRILLIC CAPITAL LETTER EM
    "\u041D": "H", // CYRILLIC CAPITAL LETTER EN
    "\u041E": "O", // CYRILLIC CAPITAL LETTER O
    "\u0420": "P", // CYRILLIC CAPITAL LETTER ER
    "\u0421": "C", // CYRILLIC CAPITAL LETTER ES
    "\u0422": "T", // CYRILLIC CAPITAL LETTER TE
    "\u0423": "Y", // CYRILLIC CAPITAL LETTER U
    "\u0425": "X", // CYRILLIC CAPITAL LETTER HA
    "\u042C": "b", // CYRILLIC CAPITAL LETTER SOFT SIGN
    "\u0430": "a", // CYRILLIC SMALL LETTER A
    "\u0433": "r", // CYRILLIC SMALL LETTER GHE
    "\u0435": "e", // CYRILLIC SMALL LETTER IE
    "\u043E": "o", // CYRILLIC SMALL LETTER O
    "\u0440": "p", // CYRILLIC SMALL LETTER ER
    "\u0441": "c", // CYRILLIC SMALL LETTER ES
    "\u0443": "y", // CYRILLIC SMALL LETTER U
    "\u0445": "x", // CYRILLIC SMALL LETTER HA
    "\u0455": "s", // CYRILLIC SMALL LETTER DZE
    "\u0456": "i", // CYRILLIC SMALL LETTER BYELORUSSIAN-UKRAINIAN I
    "\u0458": "j", // CYRILLIC SMALL LETTER JE
    "\u0461": "w", // CYRILLIC SMALL LETTER OMEGA
    "\u0474": "V", // CYRILLIC CAPITAL LETTER IZHITSA
    "\u0475": "v", // CYRILLIC SMALL LETTER IZHITSA
    "\u04AE": "Y", // CYRILLIC CAPITAL LETTER STRAIGHT U
    "\u04AF": "y", // CYRILLIC SMALL LETTER STRAIGHT U
    "\u04BB": "h", // CYRILLIC SMALL LETTER SHHA
    "\u04BD": "e", // CYRILLIC SMALL LETTER ABKHASIAN CHE
    "\u0501": "d", // CYRILLIC SMALL LETTER KOMI DE
    "\u050C": "G", // CYRILLIC CAPITAL LETTER KOMI SJE
    "\u051B": "q", // CYRILLIC SMALL LETTER QA
    "\u051C": "W", // CYRILLIC CAPITAL LETTER WE
    "\u051D": "w" // CYRILLIC SMALL LETTER WE
  };

  // Whole-label match, so "Allow" counts and "Allow to download" and
  // "Allow all cookies" don't.
  const ALLOW_LABEL = /^(?:yes,?\s*)?(?:(?:allow|enable)(?:\s*notifications)?|turn\s*on\s*notifications)[.!]?$/;

  // The fixed vocabularies, starting values like the URL thresholds
  // (Lesson 10.12.2 §2). \s* rather than \s+ where a page may draw the gap
  // with CSS margin, which leaves no space character in the text (§4).
  const PRETEXT_PATTERNS = [
    ["download", /\bdownload(?:s|ing)?\b/],
    ["verification", /\b(?:not\s*a\s*robot|are\s*you\s*(?:a\s*)?human|verify\s*(?:that\s*)?you|prove\s*you|human\s*verification|captcha)\b/],
    ["continue-gate", /\bto\s*(?:continue|proceed|watch|view|access|see|play|unlock)\b/]
  ];

  const getter = (prototype, name) => Object.getOwnPropertyDescriptor(prototype, name).get;
  const readTag = (element) => getter(Element.prototype, "tagName").call(element);
  const readParent = (node) => getter(Node.prototype, "parentElement").call(node);
  const readNodeType = (node) => getter(Node.prototype, "nodeType").call(node);

  function foldLookalikes(text) {
    let folded = "";
    for (const character of text) folded += CYRILLIC_LOOKALIKES[character] ?? character;
    return folded;
  }

  // NFKC folds fullwidth letters; zero-width characters are removed; then
  // the fold, before lowercasing (Lesson 10.12.2 §2, "Order").
  function normalizeForMatch(text) {
    const stripped = text.normalize("NFKC").replace(/[\u200B-\u200D\u2060\uFEFF]/g, "");
    return foldLookalikes(stripped).toLowerCase().replace(/\s+/g, " ").trim();
  }

  // Stops counting as soon as either limit is passed, so its cost is bounded
  // by the limits and not by the size of the container. Counts raw text,
  // hidden text and script data included, because that's what it can count
  // without layout. Reads only Text nodes' lengths.
  function exceedsReadBudget(node) {
    const walker = Document.prototype.createTreeWalker.call(document, node, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    const readData = getter(CharacterData.prototype, "data");
    let nodes = 0;
    let characters = 0;

    while (walker.nextNode()) {
      nodes += 1;
      if (nodes > MAX_SCANNED_NODES) return true;

      if (readNodeType(walker.currentNode) === Node.TEXT_NODE) {
        characters += readData.call(walker.currentNode).length;
        if (characters > MAX_RAW_TEXT) return true;
      }
    }

    return false;
  }

  // Normalised visible text, or null when the node is over budget or its
  // text can't be read (innerText is HTMLElement's; an SVG ancestor has none).
  function readVisibleText(node) {
    try {
      if (exceedsReadBudget(node)) return null;
      const text = getter(HTMLElement.prototype, "innerText").call(node);
      return typeof text === "string" ? normalizeForMatch(text) : null;
    } catch {
      return null;
    }
  }

  // An HTML <button> or <a> (an SVG <a>'s tag is lowercase, and it has no
  // innerText), labelled like Allow. The lesson's 40-character cap is kept
  // as an early exit: once whitespace is collapsed, ALLOW_LABEL itself can't
  // match more than 27 characters, so no label passes one and not the other.
  function isAllowControl(element) {
    const tag = readTag(element);
    if (tag !== "BUTTON" && tag !== "A") return false;

    const label = readVisibleText(element);
    return label !== null && label.length > 0 && label.length <= MAX_LABEL_TEXT && ALLOW_LABEL.test(label);
  }

  function isPageRoot(node) {
    const tag = readTag(node);
    return tag === "BODY" || tag === "HTML";
  }

  function matchPretextLabels(text) {
    return PRETEXT_PATTERNS.filter(([, pattern]) => pattern.test(text)).map(([label]) => label);
  }

  // Nearest container first; the first one with any match decides. A
  // container over the budget, or with more visible text than the cap,
  // isn't a prompt, so the walk stops there instead of reading further out.
  function findPretextLabels(control) {
    let node = readParent(control);

    for (let depth = 0; node && depth < MAX_CONTAINER_DEPTH && !isPageRoot(node); depth++) {
      const text = readVisibleText(node);
      if (text === null || text.length > MAX_CONTAINER_TEXT) return [];

      const labels = matchPretextLabels(text);
      if (labels.length > 0) return labels;

      node = readParent(node);
    }

    return [];
  }

  // { tagName: "button" | "a", pretextLabels: [...] } for an Allow-type
  // control, else null. WebSentinel's own elements are never candidates.
  return function observeAllowControl(element) {
    if (!(element instanceof Element) || isExtensionElement(element) || !isAllowControl(element)) {
      return null;
    }

    return { tagName: readTag(element).toLowerCase(), pretextLabels: findPretextLabels(element) };
  };
})();
