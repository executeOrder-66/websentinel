// The Inspect Mode highlights (decision 0007; Lesson 10.7.2): two
// extension-owned boxes, a dashed one over the hovered element and a solid
// one over the selected element, so moving the pointer to choose another
// element doesn't lose sight of the one the panel describes. The page's
// own elements are never restyled.
//
// - pointer-events: none keeps it out of the browser's hit test, so the
//   pointer still resolves to the page element beneath (Lesson 10.7.2 §4).
// - Styles are inline and !important. An inline !important declaration
//   outranks the page's own !important rules, so a page stylesheet such as
//   `div { display: none !important }` can't hide it.
// - Geometry is read with Element.prototype.getBoundingClientRect, since the
//   target may be a form whose controls replace that method (Lesson 10.7.2
//   §7).
// - It's appended to the document element, read through Document.prototype;
//   document's own members can be shadowed by named elements
//   (scanner/document-reads.js).
// - It's registered with markExtensionElement(), so scans and selection
//   leave it out.
//
// Classic script; uses scanner/extension-ui.js.

const inspectHighlights = (() => {
  const readRect = Element.prototype.getBoundingClientRect;
  const readRoot = Object.getOwnPropertyDescriptor(Document.prototype, "documentElement").get;
  const BASE_STYLE = {
    position: "fixed",
    "pointer-events": "none",
    "z-index": "2147483647",
    "box-sizing": "border-box",
    margin: "0",
    padding: "0",
    background: "rgba(47, 111, 235, 0.08)",
    display: "block"
  };

  function setStyle(element, styles) {
    for (const [property, value] of Object.entries(styles)) {
      element.style.setProperty(property, value, "important");
    }
  }

  function create() {
    const element = markExtensionElement(Document.prototype.createElement.call(document, "div"));
    element.className = "websentinel-inspect-highlight";
    setStyle(element, BASE_STYLE);
    readRoot.call(document).appendChild(element);
    return element;
  }

  function highlight(border) {
    let box = null;

    return {
      show(target) {
        if (box === null || !box.isConnected) {
          box = create();
        }

        const rect = readRect.call(target);
        setStyle(box, {
          left: `${rect.left}px`,
          top: `${rect.top}px`,
          width: `${rect.width}px`,
          height: `${rect.height}px`,
          border
        });
      },
      hide() {
        if (box !== null) {
          box.remove();
          box = null;
        }
      }
    };
  }

  return {
    hover: highlight("2px dashed #2f6feb"),
    selected: highlight("3px solid #2f6feb")
  };
})();
