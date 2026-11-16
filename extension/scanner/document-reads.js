// The scanners' reads of `document`, made through the prototypes so a page
// can't replace them. Hardening, not a fix for a measured failure.
//
// The HTML Standard declares Document's named property getter
// [LegacyOverrideBuiltIns] (checked 2026-10-12): an <embed>, <form>,
// <iframe>, <img> or <object> with a matching name becomes a property of
// `document` that shadows even its built-in members. In the page's own
// world, <img name="querySelectorAll"> makes document.querySelectorAll an
// element, and <form name="baseURI"> replaces the base URL.
//
// Measured in Brave, 2026-10-12 (tests/fixtures/clobber-page.html): the
// extension's isolated world did NOT see them. There, typeof
// document.querySelectorAll was "function" and document.baseURI the page's
// real address, so direct reads would have worked. Why Chromium keeps them
// out wasn't checked, and no documentation of it was found; a form's named
// controls, by contrast, do reach content scripts (Lesson 10.11.1 §6, "Form
// Properties Can Be Clobbered"). These reads keep the scanners working if
// that ever changes. The named properties live on the document itself,
// never on its prototypes, so the prototypes' methods and getters answer
// either way.
//
// `document` itself and `location` are safe: both are [LegacyUnforgeable]
// on Window, so nothing can shadow them, and window's named properties sit
// below its own members.
//
// Loaded first in manifest.json's main content-script entry. Classic
// script, not an ES module -- see link-scanner.js.

const documentQueryAll = Document.prototype.querySelectorAll;
const documentHitTest = Document.prototype.elementFromPoint;
const documentHitStack = Document.prototype.elementsFromPoint;
const readBaseURI = Object.getOwnPropertyDescriptor(Node.prototype, "baseURI").get;

// document.querySelectorAll(selector), as an array.
function queryDocument(selector) {
  return Array.from(documentQueryAll.call(document, selector));
}

// document.baseURI: what relative URLs on the page resolve against.
function documentBaseURI() {
  return readBaseURI.call(document);
}

// document.elementFromPoint(x, y).
function documentElementAt(x, y) {
  return documentHitTest.call(document, x, y);
}

// document.elementsFromPoint(x, y), as an array: every element the browser
// would hit at the point, the topmost first.
function documentElementsAt(x, y) {
  return Array.from(documentHitStack.call(document, x, y));
}
