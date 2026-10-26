// The helpers every dashboard section builds with (decision 0013 §5;
// Lessons 10.16.1 §5 and 10.16.2 §6). Every text goes in with textContent
// and nothing parses markup, so text from storage can't become an element.

export function appendElement(parent, tag, text) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  parent.appendChild(node);
  return node;
}

// A table inside its own scrolling region, so a narrow screen scrolls the
// table and not the page (Lesson 10.16.1 §6 measured the overflow at 320
// pixels). The region takes focus so a keyboard can scroll it, and carries
// a focus key so a refresh puts focus back. The first cell of each row is
// its heading.
export function appendDataTable(container, caption, headings, rows) {
  const region = appendElement(container, "div");
  region.className = "table-region";
  region.tabIndex = 0;
  region.setAttribute("role", "region");
  region.setAttribute("aria-label", caption);
  region.dataset.focusKey = `table:${caption}`;

  const table = appendElement(region, "table");
  appendElement(table, "caption", caption);
  const head = appendElement(appendElement(table, "thead"), "tr");
  for (const heading of headings) appendElement(head, "th", heading).setAttribute("scope", "col");

  const body = appendElement(table, "tbody");
  for (const cells of rows) {
    const row = appendElement(body, "tr");
    cells.forEach((cell, index) => {
      if (index === 0) appendElement(row, "th", cell).setAttribute("scope", "row");
      else appendElement(row, "td", cell);
    });
  }
  return table;
}

export function appendNote(container, text) {
  const note = appendElement(container, "p", text);
  note.className = "note";
  return note;
}

// A link to another section, by its route.
export function appendSectionLink(parent, id, text) {
  const link = appendElement(parent, "a", text);
  link.href = `#/${id}`;
  return link;
}

// A button that keeps its place across a refresh through its focus key.
export function appendActionButton(parent, text, focusKey, onClick) {
  const button = appendElement(parent, "button", text);
  button.type = "button";
  button.className = "action";
  button.dataset.focusKey = focusKey;
  button.addEventListener("click", onClick);
  return button;
}

// The focus key of the focused element inside `root`, or null.
export function captureFocusKey(root) {
  const active = document.activeElement;
  if (!active || active === root || !root.contains(active)) return null;
  const key = active.dataset?.focusKey;
  return typeof key === "string" ? key : null;
}

// Focuses the element inside `root` with that key. Compares keys in a loop
// and builds no selector, so a key is never read as selector syntax.
export function restoreFocusKey(root, key) {
  if (typeof key !== "string") return false;
  for (const node of root.querySelectorAll("[data-focus-key]")) {
    if (node.dataset.focusKey === key) {
      node.focus({ preventScroll: true });
      return true;
    }
  }
  return false;
}

// Tells a screen reader something without moving focus. The region sits
// outside the part a refresh replaces.
export function announce(text) {
  const region = document.getElementById("announce");
  if (region) region.textContent = text;
}
