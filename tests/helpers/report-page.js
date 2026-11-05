// The full report page (report/report.html) in a node:vm sandbox:
// presentation.js, then report.js, the way the page loads them, over a fake
// document and a fake session store. Shared by tests/report.test.js and
// tests/scan-report-fixture.test.js.

import { readFileSync } from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { EXTENSION_ROOT } from "./content-script-sandbox.js";

export const REPORT_SOURCES = ["popup/presentation.js", "report/report.js"].map((file) =>
  readFileSync(path.join(EXTENSION_ROOT, file), "utf8")
);

export function fakeElement(tag) {
  const declarations = {};
  return {
    tag,
    textContent: "",
    className: "",
    children: [],
    style: { declarations, setProperty: (name, value) => (declarations[name] = value) },
    appendChild(child) { this.children.push(child); },
    append(...children) { this.children.push(...children); },
    replaceChildren(...children) { this.children = children; }
  };
}

// Every piece of text on the rendered page, in document order. A string
// child (a text node appended by append()) counts as its own text.
export function texts(node) {
  if (typeof node === "string") {
    return node.trim() === "" ? [] : [node.trim()];
  }
  return [node.textContent, ...node.children.flatMap(texts)].filter((text) => text !== "");
}

export function findAll(node, className) {
  if (typeof node === "string") {
    return [];
  }
  return [
    ...(node.className === className ? [node] : []),
    ...node.children.flatMap((child) => findAll(child, className))
  ];
}

// Loads the report page for `search` ("?tab=7") over a fake session store.
export async function openReport(search, stored = {}, { getFails = false } = {}) {
  const root = fakeElement("main");
  const document = {
    title: "WebSentinel report",
    getElementById: (id) => (id === "report" ? root : null),
    createElement: fakeElement
  };
  const reads = [];
  const context = vm.createContext({
    console: { ...console, error() {} },
    URLSearchParams,
    location: { search },
    document,
    chrome: {
      storage: {
        session: {
          get: async (key) => {
            reads.push(key);
            if (getFails) {
              throw new Error("storage unavailable");
            }
            return key in stored ? { [key]: stored[key] } : {};
          }
        }
      }
    }
  });

  for (const source of REPORT_SOURCES) {
    vm.runInContext(source, context);
  }
  await vm.runInContext("reportShown", context);

  return { root, document, reads };
}
