// WebSentinel's own on-page UI (decision 0007; Lesson 10.9.3 §2): the
// Inspect Mode highlight and the panel's host. One definition, so the
// scans, hover and selection all leave out the same elements.
//
// Recognised by identity, not by class. Lesson 10.9.3 §2 tests
// closest(".websentinel-ui, ..."), but a page can put that class on its own
// elements, for instance on a transparent overlay to keep it out of the
// overlay scan. Here every element WebSentinel creates is added to a
// WeakSet held in the extension's isolated world, which page scripts can't
// reach, and isExtensionElement() asks whether an element or one of its
// ancestors is in it. The classes stay, for naming only.
//
// Ancestors are read through Node.prototype, as the overlay scanner does:
// the walk can pass through a <form>, whose named controls can replace
// parentElement (Lesson 10.11.1 §6).
//
// Classic script, first among the scanner files that use it.

const [markExtensionElement, isExtensionElement] = (() => {
  const elements = new WeakSet();
  const parentOf = Object.getOwnPropertyDescriptor(Node.prototype, "parentElement").get;

  function mark(element) {
    elements.add(element);
    return element;
  }

  function isOwn(element) {
    for (let node = element; node !== null; node = parentOf.call(node)) {
      if (elements.has(node)) {
        return true;
      }
    }
    return false;
  }

  return [mark, isOwn];
})();
