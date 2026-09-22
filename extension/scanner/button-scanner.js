// Button observation. Per docs/models.md's Observation contract and CLAUDE.md's
// scanner/detection separation rule: this collects facts about native <button>
// elements and does not judge them. No risk score, no "suspicious" flag, no
// maliciousness judgment -- that interpretation belongs to detection/ (Phase 6).
//
// Scope note (Lesson 10.3.3): only native <button> elements are observed here.
// Elements with role="button" (divs/spans styled as buttons) are a real pattern
// but are deferred as a future enhancement, not part of this pass.

export function scanButtons() {
  const buttons = Array.from(document.querySelectorAll("button"));

  return buttons.map((button) => ({
    text: button.textContent.trim(),
    type: button.type,
    disabled: button.disabled
  }));
}
