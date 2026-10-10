// Overlay observation, for the click-interception rule (decision 0003;
// Lessons 10.6.1-10.6.4). For every element with a non-zero box it records
// what the rule needs and nothing else: the tag name, the computed opacity
// and pointer-events, and the box from getBoundingClientRect(). It decides
// nothing: "nearly transparent" and "covers most of the viewport" are
// signals, and computing them here would collapse the scanner/analyzer
// boundary (Lesson 10.6.2 §6, "Building a signal directly in the scanner").
//
// Scope, from Lesson 10.6.3 §2 ("The Overlay Scanner"):
//
//   - Only opacity, pointer-events, visibility and geometry. Not position,
//     z-index or display, which the rule doesn't use. Visibility was added
//     2026-10-10 (decision 0003 §5): the lesson leaves it out, but in Brave a
//     full-viewport layer with visibility: hidden let a click through to
//     the button underneath (docs/phases.md), so without it the rule
//     reports layers that can't catch anything.
//   - Zero-area elements are skipped: they can't cover anything.
//   - Computed style, never element.style, which holds only inline
//     declarations.
//   - Every other element is kept, however many there are. A cap ahead of
//     detection lets a page hide the entry that matters (decision 0003 §5,
//     after the 2026-10-09 submitter-cap test).
//
// Reads go through Element.prototype, as form-scanner.js does for forms. A
// <form> exposes its named controls as properties, so one containing
// <input name="getBoundingClientRect"> would make element.getBoundingClientRect()
// throw, ending a page-wide scan and hiding any overlay on the page (Lesson
// 10.6.3 §2, "Why two reads go through helpers"). getComputedStyle() is a
// function of window that takes the element, so it needs no helper.
//
// Classic script, not an ES module -- see link-scanner.js. The rect values
// are viewport-relative, as getBoundingClientRect() returns them.

const readTagName = Object.getOwnPropertyDescriptor(Element.prototype, "tagName").get;
const readBoundingBox = Element.prototype.getBoundingClientRect;

function scanOverlayCandidates(elements) {
  const observations = [];

  for (const element of elements) {
    const box = readBoundingBox.call(element);

    if (!(box.width > 0 && box.height > 0)) {
      continue;
    }

    const styles = getComputedStyle(element);

    observations.push({
      tagName: readTagName.call(element).toLowerCase(),
      opacity: styles.opacity,
      pointerEvents: styles.pointerEvents,
      visibility: styles.visibility,
      rect: { left: box.left, top: box.top, width: box.width, height: box.height }
    });
  }

  return observations;
}
