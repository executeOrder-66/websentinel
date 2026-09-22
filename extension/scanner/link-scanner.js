// Link observation. Per docs/models.md's Observation contract and CLAUDE.md's
// scanner/detection separation: this collects facts about <a> elements and
// does not judge them. No risk score, no "external"/"suspicious" flags here --
// that interpretation belongs to detection/ (Phase 6), once URL/destination
// analysis (Phase 5) exists to inform it.

export function scanLinks() {
  const links = Array.from(document.querySelectorAll("a"));

  return links.map((link) => ({
    text: link.textContent.trim(),
    href: link.href
  }));
}
