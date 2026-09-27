// Form observation. Per docs/models.md's Observation contract and CLAUDE.md's
// scanner/detection separation rule: this collects structural facts about
// <form> elements and does not judge them. A cross-origin action or a large
// control count is not automatically suspicious -- that interpretation
// belongs to detection/ (Phase 6).
//
// Privacy (Lesson 10.3.4 Sec. 13, and CLAUDE.md hard boundary #1): this
// scanner NEVER reads form control values (no input.value, anywhere, for
// any field -- not just password). It reports structure only: where the
// form submits, how, and how many controls it has.
//
// Per Lesson 10.4.2 Sec. 27: `action` is resolved via toUrl() (form.action
// is read directly, not getAttribute() + a manual base -- unlike a link's
// href, a form with NO action attribute is well-defined by the HTML spec as
// submitting to the current page, so form.action already resolves that
// correctly; treating a missing attribute as "no destination" the way
// link-scanner does would misreport a normal, spec-defined default as
// absent). `destination` classifies that resolved action the same way link
// destinations are classified, via destination-classifier.js.

// Depends on url-utils.js (toUrl) and destination-classifier.js
// (classifyDestination), loaded earlier by manifest.json's content_scripts
// "js" array. Classic script, not an ES module -- see link-scanner.js.

function scanForms() {
  const forms = Array.from(document.querySelectorAll("form"));
  const currentUrl = toUrl(document.baseURI);

  return forms.map((form) => {
    const destinationUrl = toUrl(form.action, document.baseURI);

    return {
      action: destinationUrl ? destinationUrl.href : null,
      method: form.method,
      target: form.target,
      controlCount: form.elements.length,
      destination: classifyDestination(currentUrl, destinationUrl)
    };
  });
}
