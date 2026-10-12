// The scanners' reads of `document`, made through the prototypes so a page
// can't replace them.
//
// The HTML Standard declares Document's named property getter
// [LegacyOverrideBuiltIns] (checked 2026-10-12): an <embed>, <form>,
// <iframe>, <img> or <object> with a matching name becomes a property of
// `document` that shadows even its built-in members. So one
// <img name="querySelectorAll"> makes document.querySelectorAll an element,
// and every scanner that called it would throw, ending the scan. A
// <form name="baseURI"> would replace the base URL that relative links
// resolve against. It is the form clobbering form-scanner.js already guards
// against (Lesson 10.11.1 §6, "Form Properties Can Be Clobbered"), one level
// up. The named properties live on the document itself, never on its
// prototypes, so the prototypes' own methods and getters still answer.
//
// Lesson 10.4.1 §7 gives readDomProperty() for forms, but its own scanners
// still call document.querySelectorAll and read document.baseURI directly.
//
// `document` itself and `location` are safe: both are [LegacyUnforgeable]
// on Window, so nothing can shadow them, and window's named properties sit
// below its own members.
//
// Loaded first in manifest.json's main content-script entry. Classic
// script, not an ES module -- see link-scanner.js.

const documentQueryAll = Document.prototype.querySelectorAll;
const documentHitTest = Document.prototype.elementFromPoint;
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
