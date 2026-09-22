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

export function scanForms() {
  const forms = Array.from(document.querySelectorAll("form"));

  return forms.map((form) => ({
    action: form.action,
    method: form.method,
    target: form.target,
    controlCount: form.elements.length
  }));
}
