// Which element a press inspects (decision 0007; Lesson 10.7.3 §4). The
// raw target is what the press landed on; the selected target is its
// nearest interactive ancestor, or the raw target when there's none. Both
// are kept, so normalising doesn't lose what was actually under the
// pointer.
//
// "Interactive" is the overlay scanner's INTERACTIVE_SELECTOR, reused so
// selection and the hit tests agree on what a control is (Lesson 10.8.2 §3
// reuses selection's constant the same way). closest() is called through
// Element.prototype: a <form> can replace its own closest() with a control
// of that name (Lesson 10.7.3 §6).
//
// Selection decides nothing about the element, and never activates it:
// the press that chose it has already been cancelled (inspect/press-guard.js).
//
// Classic script; uses scanner/overlay-scanner.js's INTERACTIVE_SELECTOR.

// An element's text as the browser draws it (decision 0022): innerText,
// which leaves out what the page doesn't show and puts a line break between
// blocks, with each run of whitespace made one space. Read through
// HTMLElement.prototype: a <form>'s controls can replace its own members.
// An element that isn't HTML (an SVG one has no innerText) gives its
// textContent instead. Used for the panel's element text and for each
// layer's label.
const visibleTextOf = (() => {
  const readInnerText = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "innerText").get;
  const readText = Object.getOwnPropertyDescriptor(Node.prototype, "textContent").get;

  return function visibleTextOf(element) {
    const raw = element instanceof HTMLElement ? readInnerText.call(element) : readText.call(element);
    return (raw ?? "").replace(/[\t\n\f\r ]+/g, " ").trim();
  };
})();

function selectForInspection(rawTarget) {
  if (!(rawTarget instanceof Element)) {
    return null;
  }

  const interactive = Element.prototype.closest.call(rawTarget, INTERACTIVE_SELECTOR);
  return { rawTarget, selectedTarget: interactive ?? rawTarget };
}

// The separate layers under a point (decision 0007's 2026-10-18 amendment):
// the elements the browser would hit there, top first
// (Document.prototype.elementsFromPoint), keeping one per layer. An element
// that contains one already kept is that layer's ancestor, not a layer of
// its own, so it's dropped: under a covering <div> and a cover image, the
// image's link, card and the page's <body> all go. WebSentinel's own UI is
// left out. Each layer is described by the element a selection would
// inspect (its nearest link, button or field): its tag and the first 40
// characters of its visible text (decision 0022).
const MAX_LAYER_TEXT_LENGTH = 40;

const layersAt = (() => {
  const elementsAt = Document.prototype.elementsFromPoint;
  const contains = Node.prototype.contains;
  const readTag = Object.getOwnPropertyDescriptor(Element.prototype, "tagName").get;

  return function layersAt(point) {
    if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) {
      return [];
    }

    const kept = [];
    for (const element of elementsAt.call(document, point.x, point.y)) {
      if (isExtensionElement(element) || kept.some((layer) => contains.call(element, layer))) {
        continue;
      }
      kept.push(element);
    }

    return kept.map((element) => {
      const target = selectForInspection(element).selectedTarget;
      return {
        element,
        tagName: readTag.call(target).toLowerCase(),
        text: visibleTextOf(target).slice(0, MAX_LAYER_TEXT_LENGTH)
      };
    });
  };
})();
