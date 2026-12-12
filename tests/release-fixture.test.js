// Regression test over tests/fixtures/release-page.html, decision 0016's
// whole-extension check (adapted from Lessons 10.18.2 and 10.18.3). The
// page's links, forms and fields become fake elements, every field's value
// is a getter that answers with a marker, and the real scanner, rules,
// risk engine, stores and reports run over them. Then:
//   - what the page predicts in its steps is what the code computes;
//   - no marker reaches what WebSentinel stores (the scan record, the
//     activity events) or any report, in any format. The one marker the scan
//     result carries is a javascript: link's code, which scanner/url-utils.js
//     keeps on purpose for detection, and which is never stored.
// The search is shown to find a planted marker first. What the browser
// does with the same page is the Brave pass's to show.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import vm from "node:vm";
import {
  loadScannerScripts,
  evaluate,
  parseElements,
  parseForms,
  parseIframes,
  fakeDocument,
  connectPanel,
  FakeElement,
  FakeEvent,
  FakeHTMLFormElement,
  FAKE_EXTENSION_ID,
  FAKE_VIEWPORT
} from "./helpers/content-script-sandbox.js";
import { collectFindings } from "../extension/detection/collect-findings.js";
import { calculateRisk } from "../extension/risk/risk-engine.js";
import { buildScanRecord } from "../extension/storage/scan-store.js";
import { eventsForScan, eventsForInspection } from "../extension/activity/activity-record.js";
import { readAllActivity, summarizeOverview } from "../extension/dashboard/dashboard-summaries.js";
import { buildReportPreview } from "../extension/dashboard/report-preview.js";
import { buildPageScanReport } from "../extension/dashboard/report-builders.js";
import { formatReportAsText, formatReportAsMarkdown, formatReportAsPdf } from "../extension/dashboard/report-formats.js";

const PAGE_URL = "http://localhost:8000/release-page.html";
const html = readFileSync(new URL("./fixtures/release-page.html", import.meta.url), "utf8");
// Inspect Mode's panel, in the browser's side panel (decision 0026): its
// page holds the title, and its renderer the rest.
const panelSource = ["../extension/inspect/side-panel.html", "../extension/inspect/side-panel-view.js"]
  .map((file) => readFileSync(new URL(file, import.meta.url), "utf8"))
  .join("\n");
const flat = html.replace(/\s+/g, " ");

const presentation = vm.createContext({ document: {} });
vm.runInContext(readFileSync(new URL("../extension/popup/presentation.js", import.meta.url), "utf8"), presentation);
const LABELS = vm.runInContext("FINDING_TYPE_LABELS", presentation);
const words = {
  findingLabels: LABELS,
  describeFindingContext: presentation.describeFindingContext,
  describeDownloadChecks: presentation.describeDownloadChecks
};

// Every marker on the page, and the one a field's value answers with.
const MARKERS = [...new Set(html.match(/MARKER[A-Z]+/g))];
const TYPED = "MARKERTYPED";
const SCRIPT_MARKER = "MARKERSCRIPT";

// The markers in `text`. Markdown escapes punctuation with backslashes, and
// a marker is letters only, so removing them can only reveal one.
const markersIn = (text) => MARKERS.filter((marker) => text.replaceAll("\\", "").includes(marker));

// The page's own controls come below the first screen, as Brave showed on
// 2026-11-01: the intro and the table fill it. ?veil's script adds one link
// at the top (`coveredLink`), the only control inside the window.
const COVERED_LINK = '<a id="under-veil" href="#under">A link under the layer</a>';

function scan({ veil = false, coveredLink = veil } = {}) {
  const below = FAKE_VIEWPORT.innerHeight + 100;
  const anchors = parseElements(html, "a").map((anchor, i) =>
    Object.assign(anchor, { __tagName: "A", __rect: { left: 20, top: below + i * 30, width: 150, height: 20 } })
  );
  if (coveredLink) {
    anchors.unshift(Object.assign(parseElements(COVERED_LINK, "a")[0], { __tagName: "A", __rect: { left: 20, top: 20, width: 150, height: 20 } }));
  }
  const { forms, controls } = parseForms(html, { baseURI: PAGE_URL, documentURL: PAGE_URL });
  // Whatever a field holds, typed or prefilled, is a marker a read would
  // carry into the result.
  for (const control of controls) {
    Object.defineProperty(control, "value", { get: () => TYPED, configurable: true });
  }
  const iframes = parseIframes(html, { baseURI: PAGE_URL });
  // ?veil: Lesson 10.18.2 §6's veil, over the whole viewport, on top of
  // whatever a click inside the window would hit.
  const layer = {
    __tagName: "DIV",
    __rect: { left: 0, top: 0, width: FAKE_VIEWPORT.innerWidth, height: FAKE_VIEWPORT.innerHeight },
    __style: { opacity: "0.02", pointerEvents: "auto", visibility: "visible", backgroundColor: "rgb(0, 0, 0)" }
  };
  const document = fakeDocument({
    url: PAGE_URL,
    anchors,
    forms,
    controls,
    iframes,
    elements: veil ? [layer] : [],
    interactive: anchors,
    elementFromPoint: () => (veil ? layer : null)
  });
  const sandbox = loadScannerScripts({ location: new URL(PAGE_URL), HTMLFormElement: FakeHTMLFormElement, document });
  const observations = evaluate(sandbox, "scanPage()");
  const findings = collectFindings(observations);
  const risk = calculateRisk(findings);
  return { observations, findings, risk, record: buildScanRecord({ observations, findings, risk, scannedAt: 1 }) };
}

// The page's start tags, as a browser builds its elements: script and style
// contents and quoted attributes (the iframe's srcdoc holds a <p>) aren't tags.
function startTags(source) {
  const body = source.replace(/<!--[\s\S]*?-->/g, "").replace(/(<(script|style)\b[^>]*>)[\s\S]*?(<\/\2>)/gi, "$1$3");
  return [...body.matchAll(/<([a-zA-Z][\w-]*)(?:\s+[^\s=>/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*\s*\/?>/g)].map((m) => m[1].toLowerCase());
}

const plain = scan();
const veiled = scan({ veil: true });

test("the page's markers are letters only, so Markdown's escaping can't hide one", () => {
  assert.deepEqual(MARKERS.slice().sort(), ["MARKERDATA", "MARKERFRAGMENT", "MARKERPASSWORD", "MARKERPREFILLED", "MARKERQUERY", "MARKERSCRIPT", "MARKERTEXTAREA", "MARKERTYPED"]);
});

test("the counts the page predicts are its own elements, by the scanner's definitions", () => {
  const tags = startTags(html);
  const howMany = (name) => tags.filter((tag) => tag === name).length;
  assert.ok(flat.includes(`${tags.length} parts of the page, 11 links, 4 buttons, 2 forms and 1 embedded frame`), `${tags.length} tags`);
  assert.ok(flat.includes(`"Checked ${tags.length} parts of the page, including 11 links, 4 buttons, 2 forms and 1 embedded frame."`));
  assert.deepEqual([howMany("a"), howMany("button"), howMany("form"), howMany("iframe")], [11, 4, 2, 1]);
  assert.equal(howMany("tbody"), 1, "written out, so the count needn't add the one a browser would insert");
  const { links, buttons, forms, iframes } = plain.observations;
  assert.deepEqual([links.length, buttons.length, forms.length, iframes.length], [11, 4, 2, 1]);
});

test("the scan finds what step 4 predicts", () => {
  const found = plain.findings.map(({ type, severity, count }) => [type, severity, count]);
  assert.deepEqual(found, [
    ["suspicious-url-structure", "high", 3],
    ["sensitive-form-other-host", "medium", 1]
  ]);
  assert.equal(plain.risk.score, 65);
  assert.ok(flat.includes('"Highest severity: High" and "Risk score: 65/100."'));
  assert.ok(flat.includes(`"${LABELS["suspicious-url-structure"]}" at High, on 3 parts of the page`));
  assert.ok(flat.includes(`"${LABELS["sensitive-form-other-host"]}" at Medium, on 1 part of the page`));
  assert.ok(!plain.findings.some((finding) => finding.type === "unencrypted-form-submission"), "127.0.0.1 is a loopback address");
});

// Found in release 1.0.4's Brave pass (decision 0039): step 4 said the popup
// shows the counts sentence. Only the full report page does, since the popup
// became a summary (2026-10-06).
test("step 4 reads the counts sentence on the full report page, the only page that shows it", () => {
  const step = flat.slice(flat.indexOf("<strong>Scan.</strong>"), flat.indexOf("<strong>A page that can't be scanned.</strong>"));
  const opened = step.indexOf("Press Open full report");
  assert.ok(opened > 0, "step 4 opens the full report");
  assert.ok(step.indexOf(`"Checked ${startTags(html).length} parts of the page`) > opened, "the sentence is read there");
  assert.ok(step.includes("The popup doesn't show that sentence."));
  const writes = (file) => /describeCounts\(/.test(readFileSync(new URL(`../extension/${file}`, import.meta.url), "utf8"));
  const popupScripts = readdirSync(new URL("../extension/popup/", import.meta.url)).filter((name) => name.endsWith(".js") && name !== "presentation.js");
  assert.ok(popupScripts.length >= 5, "the popup's scripts were read");
  assert.deepEqual(popupScripts.filter((name) => writes(`popup/${name}`)), []);
  assert.equal(writes("report/report.js"), true);
});

test("the veil's script adds the covered link at the top, and step 10 gives its counts", () => {
  assert.match(html, /link\.id = "under-veil";\s*link\.href = "#under";\s*link\.textContent = "A link under the layer";/);
  assert.match(html, /document\.body\.prepend\(under\);/);
  assert.ok(flat.includes(`The table shows ${startTags(html).length + 3} parts of the page and 12 links.`), "the page, a <p>, its link and the veil");
  assert.equal(veiled.observations.links.length, 12);
});

// What Brave showed on 2026-11-01, before the covered link: with nothing
// under the layer inside the window, the hit test has nothing to ask about.
test("with no control inside the window, the layer stays medium (decision 0003)", () => {
  const unconfirmed = scan({ veil: true, coveredLink: false });
  assert.equal(unconfirmed.findings.find((finding) => finding.type === "possible-click-interception")?.severity, "medium");
  assert.equal(unconfirmed.risk.score, 90);
});

test("the veil adds a high click-catching finding, and the score is capped (step 10)", () => {
  const layer = veiled.findings.find((finding) => finding.type === "possible-click-interception");
  assert.equal(layer?.severity, "high");
  assert.equal(veiled.risk.score, 100);
  assert.equal(veiled.risk.contributions.reduce((sum, { points }) => sum + points, 0), 105);
  assert.ok(flat.includes(`"${LABELS["possible-click-interception"]}" at High, because the browser says a click on that link would land on the layer, and the risk score is 100/100 (the total, 105, capped)`));
});

test("Sign in's inspection and the Allow buttons are as steps 7 predicts", () => {
  // Inspecting Sign in observes its form, on this page (element-observation.js).
  const login = plain.observations.forms.find((form) => form.action === "http://127.0.0.1:8000/collect");
  const signIn = collectFindings({ page: plain.observations.page, forms: [login] });
  assert.deepEqual(signIn.map(({ type, severity }) => [type, severity]), [["sensitive-form-other-host", "medium"]]);
  assert.ok(flat.includes(`Sign in <strong>(screenshot)</strong>: "${LABELS["sensitive-form-other-host"]}", at Medium`));
  const allow = LABELS["notification-allow-pretext"].replaceAll('"', "&quot;");
  assert.ok(flat.includes(`"${allow}", at Low`));
  assert.ok(panelSource.includes('"WebSentinel didn\'t find anything it checks for on this element. That doesn\'t mean it\'s safe."'));
  assert.ok(flat.includes("WebSentinel didn't find anything it checks for on this element. That doesn't mean it's safe."));
});

// Steps 4, 7, 8 and 10 as events: two scans, six inspections in step 7 and
// nine presses on the hostile links. A link or form inspection gets the
// scan's observation of that element, which is what Inspect Mode sends the
// worker; the Allow buttons' finding comes from a rule this test doesn't run.
function inspection(observation, findings = collectFindings({ page: plain.observations.page, ...observation })) {
  const link = observation.links?.[0];
  return { element: { tagName: link ? "a" : "button", destinationCategory: link?.destination?.category ?? null }, observation, findings };
}

function tally() {
  const { links, forms } = plain.observations;
  const linkTo = (href) => links.find((link) => link.url?.href === href);
  // The scanner keeps no fragment, so the three hash links are found by text.
  const linkNamed = (text) => links.find((link) => link.text === text);
  const steps = [
    inspection({}, []),
    inspection({ forms: [forms.find((form) => form.action === "http://127.0.0.1:8000/collect")] }),
    inspection({}, [{ type: "notification-allow-pretext", severity: "low" }]),
    inspection({}, []),
    inspection({ links: [linkTo("javascript:void('MARKERSCRIPT')")] }),
    inspection({ links: [linkTo("https://other.example/p")] }),
    ...["Stops the click", "Behind the window listener", "Leaves on mousedown"].flatMap((text) => Array(3).fill(inspection({ links: [linkNamed(text)] })))
  ];
  assert.ok(steps.every(({ observation }) => (observation.links ?? [{}]).every(Boolean)), "every link was found");
  const first = [
    ...eventsForScan(plain.record, 1),
    ...steps.flatMap(({ element, observation, findings }, i) => eventsForInspection(element, observation, findings, 2 + i))
  ];
  return {
    activity: [
      { tabId: 5, items: first },
      { tabId: 6, items: eventsForScan(veiled.record, 50) }
    ],
    scans: [
      { tabId: 5, record: plain.record },
      { tabId: 6, record: veiled.record }
    ],
    skipped: 0,
    reports: 2,
    loadedAt: Date.UTC(2026, 9, 31),
    downloads: { type: "download-checks", enabled: false, checked: 0, findings: [] }
  };
}

test("the dashboard holds what step 11 predicts", () => {
  const totals = summarizeOverview(readAllActivity(tally(), LABELS));
  assert.deepEqual([totals.tabs, totals.scans, totals.inspections, totals.findings, totals.high, totals.medium, totals.low], [2, 2, 15, 9, 4, 4, 1]);
  assert.ok(flat.includes("Tabs with recorded activity: 2. Scans: 2. Elements inspected: 15"));
  assert.ok(flat.includes("Finding events: 9, of which high 4, medium 4 and low 1."));
});

// Every report the Reports section can make from the tally, in every format.
function allReports(snapshot) {
  const files = [];
  for (const [kind, tabId] of [["session-activity", null], ["tab-activity", 5], ["page-scan", 5], ["page-scan", 6]]) {
    for (const format of ["text", "markdown", "pdf"]) {
      const preview = buildReportPreview(snapshot, { kind, format, tabId }, words);
      assert.ok(preview.file !== null, `${kind} ${format}`);
      files.push([`${kind} ${tabId} ${format}`, preview.file.content]);
    }
  }
  return files;
}

test("the search finds a marker planted in a report, in every format", () => {
  const planted = structuredClone(plain.record);
  planted.findings[0].reasons.push("A reason quoting MARKERQUERY.");
  const report = buildPageScanReport({ scans: [{ tabId: 5, record: planted }], loadedAt: 1 }, 5, words);
  for (const output of [formatReportAsText(report), formatReportAsMarkdown(report), formatReportAsPdf(report)]) {
    assert.deepEqual(markersIn(output), ["MARKERQUERY"]);
  }
  assert.deepEqual(markersIn(JSON.stringify(planted)), ["MARKERQUERY"]);
});

test("the scan result carries only the javascript: link's code, and nothing a field holds", () => {
  // So inspecting "Script link" hands the worker a marker, and the activity
  // record has something to keep out.
  assert.deepEqual(markersIn(JSON.stringify(plain.observations.links)), [SCRIPT_MARKER]);
  assert.deepEqual(markersIn(JSON.stringify(plain.observations)), [SCRIPT_MARKER]);
  assert.deepEqual(markersIn(JSON.stringify(veiled.observations)), [SCRIPT_MARKER]);
});

test("no marker reaches the stored scan, the activity record or any report", () => {
  const snapshot = tally();
  assert.deepEqual(markersIn(JSON.stringify(plain.record)), [], "scan record");
  assert.deepEqual(markersIn(JSON.stringify(veiled.record)), [], "scan record, veil");
  assert.deepEqual(markersIn(JSON.stringify(snapshot.activity)), [], "activity events");
  const files = allReports(snapshot);
  assert.equal(files.length, 12);
  for (const [name, content] of files) assert.deepEqual(markersIn(content), [], name);
});

// Decision 0029 §3 A. Since decision 0026, Inspect Mode sends what the panel
// draws to the side panel page, over a port. Each element of this page that
// holds a marker is inspected with a panel connected, as a person would in
// step 7, and no marker may reach anything the panel is sent. A field's
// value reads as the typed marker, as in scan() above.
// The attributes of the page's one <tag> start tag that has attribute="value".
function startTagAttributes(tag, attribute, value) {
  const found = [...html.matchAll(new RegExp(`<${tag}\\b([^>]*)>`, "gi"))].find(([, raw]) => raw.includes(`${attribute}="${value}"`));
  if (!found) throw new Error(`no <${tag} ${attribute}="${value}"> on the page`);
  return Object.fromEntries([...found[1].matchAll(/([\w-]+)(?:="([^"]*)")?/g)].map(([, name, raw]) => [name.toLowerCase(), raw ?? ""]));
}

async function panelViews() {
  const box = { left: 10, top: 20, width: 160, height: 30 };
  const body = Object.assign(new FakeElement(), {
    __tagName: "BODY", __attributes: {}, __rect: { left: 0, top: 0, width: 1280, height: 720 }, __style: {},
    __children: [], __parent: null, __text: "", __ownText: "", textContent: ""
  });
  const make = (tag, attributes, text, fields = {}, parent = body) => {
    const element = Object.assign(new FakeElement(), {
      __tagName: tag.toUpperCase(), __attributes: attributes, __parent: parent, __text: text, __ownText: text,
      __rect: { ...box }, __style: {}, __children: [], textContent: text, ...fields
    });
    parent.__children.push(element);
    return element;
  };
  const textOf = (id) => parseElements(html, "a").find((anchor) => anchor.getAttribute("id") === id).textContent;
  const links = ["link-secrets", "link-script", "link-data", "link-mail"].map((id) => make("a", startTagAttributes("a", "id", id), textOf(id)));

  const loginAttributes = startTagAttributes("form", "id", "login");
  const login = Object.assign(Object.create(FakeHTMLFormElement.prototype), {
    __tagName: "FORM", __attributes: new Map(Object.entries(loginAttributes)), __controls: [], __baseURI: PAGE_URL,
    __documentURL: PAGE_URL, __parent: body, __rect: { ...box }, __style: {}, __children: [], __text: "", __ownText: "", textContent: ""
  });
  body.__children.push(login);
  const field = (id) => {
    const attributes = startTagAttributes("input", "id", id);
    return make("input", attributes, "", {
      tag: "input", type: attributes.type, name: attributes.name ?? "", autocomplete: attributes.autocomplete ?? "",
      disabled: false, form: login, value: TYPED
    }, login);
  };
  const email = field("login-email");
  const password = field("login-password");
  const submit = make("button", startTagAttributes("button", "id", "login-submit"), "Sign in", {
    tag: "button", type: "submit", name: "", autocomplete: "", disabled: false, form: login, value: ""
  }, login);
  login.__controls.push(email, password, submit);
  const note = make("textarea", startTagAttributes("textarea", "name", "note"), "MARKERTEXTAREA", {
    tag: "textarea", type: "textarea", name: "note", autocomplete: "", disabled: false, form: null, value: TYPED
  });

  const targets = [...links, email, password, submit, note];
  const listeners = [];
  const sandbox = loadScannerScripts({
    location: new URL(PAGE_URL),
    prefixes: ["scanner/", "inspect/", "popup/"],
    HTMLFormElement: FakeHTMLFormElement,
    console: { ...console, warn() {} },
    window: { addEventListener: (type, listener) => listeners.push({ type, listener }) },
    chrome: {
      runtime: {
        id: FAKE_EXTENSION_ID,
        onMessage: { addListener() {} },
        sendMessage: async (message) =>
          message.type === "inspect-element"
            ? { type: "inspect-result", findings: collectFindings(JSON.parse(JSON.stringify(message.observation))), fileKind: null }
            : undefined
      }
    },
    document: fakeDocument({ url: PAGE_URL, anchors: links, forms: [login], controls: [email, password, submit, note], elements: [body] })
  });
  vm.runInContext("inspectController.start()", sandbox);
  const port = connectPanel(sandbox);
  const pathOf = (element) => {
    const path = [];
    for (let at = element; at; at = at.__parent) path.push(at);
    return path;
  };
  for (const target of targets) {
    const press = Object.assign(new FakeEvent(), {
      type: "pointerdown", isTrusted: true, button: 0, detail: 1, clientX: 20, clientY: 30, __path: pathOf(target),
      preventDefault() {}, stopImmediatePropagation() {}
    });
    for (const { type, listener } of listeners) if (type === "pointerdown") listener(press);
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  return { targets, posted: port.posted };
}

test("no marker reaches what Inspect Mode sends the side panel (decision 0029 §3)", async () => {
  const { targets, posted } = await panelViews();
  const done = posted.filter(({ view }) => view?.status === "done");
  assert.equal(done.length, targets.length, "each inspection reached a result");
  assert.deepEqual(done.map(({ view }) => view.element.tagName), ["a", "a", "a", "a", "input", "input", "button", "textarea"]);
  assert.ok(JSON.stringify(posted).includes("Address with secrets"), "the views carry the page's own text");
  assert.deepEqual(markersIn(JSON.stringify(posted)), []);
});

test("the search finds a marker planted in a panel's view", () => {
  const planted = [{ type: "view", view: { status: "done", element: { text: "Address with secrets MARKERQUERY" } } }];
  assert.deepEqual(markersIn(JSON.stringify(planted)), ["MARKERQUERY"]);
});

test("the hostile links and the readout are as the steps describe", () => {
  // The capture listener is registered in <head>, before anything in <body>.
  assert.ok(html.indexOf('window.addEventListener("click", function (event) { event.stopImmediatePropagation(); }, true);') < html.indexOf("<body>"));
  assert.match(html, /id="hostile-stop" href="#stopped" onclick="event\.stopPropagation\(\)"/);
  assert.match(html, /id="hostile-mousedown" href="#pressed" onmousedown="location\.hash = 'mousedown'"/);
  // The readout looks for the panel's title and a section title, joined at
  // run time so that its own source can't match.
  assert.ok(panelSource.includes(">WebSentinel Inspection<") && panelSource.includes('section("What WebSentinel found")'));
  assert.ok(!html.includes("WebSentinel Inspection") && !html.includes("What WebSentinel found"));
  assert.match(html, /\[\["WebSentinel", "Inspection"\], \["What WebSentinel", "found"\]\]/);
  assert.match(html, /href="http:\/\/blocked-release\.localhost:8000\/release-page\.html"/);
});

// Chrome's manifest "version" reference (read 2026-10-31): "One to four
// dot-separated integers", each "between 0 and 65535, inclusive"; "Non-zero
// integers can't start with 0"; and "They must not be all zero".
test("the manifest's version is the one step 2 shows, in a form Chrome accepts", () => {
  const { version } = JSON.parse(readFileSync(new URL("../extension/manifest.json", import.meta.url), "utf8"));
  assert.equal(version, "1.0.5");
  assert.ok(flat.includes(`<strong>WebSentinel ${version}</strong>`));
  const parts = version.split(".");
  assert.ok(parts.length >= 1 && parts.length <= 4);
  assert.ok(parts.every((part) => /^(0|[1-9][0-9]*)$/.test(part) && Number(part) <= 65535));
  assert.ok(parts.some((part) => part !== "0"));
});

// Decision 0052: an error left unread shows only as an Errors button on
// WebSentinel's card, so the pass looks for one when it loads (step 2) and
// again when it ends, after the steps that inspect and leave pages.
test("the pass looks for an Errors button when it loads and again in its last step", () => {
  const start = html.indexOf('<ol id="steps">');
  const steps = html
    .slice(start, html.indexOf("</ol>", start))
    .split(/^ {2}<li>/m)
    .slice(1)
    .map((step) => step.replace(/\s+/g, " ").trim());
  assert.equal(steps.length, 14);
  assert.ok(steps[1].includes("with no Errors button"));
  assert.equal(
    steps.at(-1),
    "<strong>The extensions page, last.</strong> Back in <code>brave://extensions</code>, WebSentinel's card has no Errors button. If it has one, press Errors and send a screenshot.</li>"
  );
});

// Decision 0051 §3.1 gave the popup one Settings button, beside "Open
// dashboard", in place of the Blocked sites line's "Manage".
test("step 13 opens settings with the popup's Settings button, which the popup has", () => {
  const popup = readFileSync(new URL("../extension/popup/popup.html", import.meta.url), "utf8");
  assert.match(popup, /<button id="settings-button" type="button">Settings<\/button>/);
  assert.doesNotMatch(popup, />Manage</);
  assert.ok(flat.includes(`Open WebSentinel's settings (press "Settings" in the popup, or the card's Details, then Extension options)`));
  assert.ok(!flat.includes("Blocked sites line"));
});
