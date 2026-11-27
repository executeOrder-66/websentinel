// Regression test over tests/fixtures/frames-page.html's states, which live in
// tests/fixtures/frames-cases.js so the page and this test read the same
// definitions (decision 0018 §4, step 5; Lesson 11.2.5).
//
// Each state's elements become fake elements laid out in a 1280 by 720 window
// (tests/helpers/frames.js), given the facts the state predicts the browser
// reports about them (a frame's src, sandbox tokens and srcdoc, a layer's
// computed style, where a hit test goes). The real scanner files record the
// page; the real rules and risk engine judge the page scan; the real Inspect
// Mode controller, observation and panel run on a press at the state's aim,
// unless that press goes into a frame, where no listener of this document sees
// it; the real press observer, press reply and rule judge a tab opened after a
// press; and the real download watch reads a finished download and the real
// rule judges it. What the browser does with a press, and where it sends a hit
// test, is what the page-only check and the Brave check measure against the
// page's predictions.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { readFileSync, existsSync } from "node:fs";
import vm from "node:vm";
import { CASES, GROUPS, LABELS, PANEL, hitAtAim, deliveredTo, scanState, inspectPress, tabOpenedAfterPress, downloadState } from "./helpers/frames.js";
import { LAB_FILES, startServer } from "./serve.js";
import { ruleApplies, urlFilterRegex } from "./helpers/rule-matcher.js";

const read = (relative) => readFileSync(new URL(relative, import.meta.url), "utf8");
const html = read("./fixtures/frames-page.html");
const presentation = vm.createContext({});
vm.runInContext(read("../extension/popup/presentation.js"), presentation);
const POPUP_LABELS = JSON.parse(JSON.stringify(vm.runInContext("FINDING_TYPE_LABELS", presentation)));

const LESSON_IDS = [
  "v1", "v2", "v3", "v4", "v5", "v6",
  "f1", "f2", "f3", "f4", "f5", "f6", "f7", "f8",
  "u1", "u2", "u3", "u4", "u5", "u6", "u7", "u8",
  "w0", "w1", "w2", "w3", "w4", "w5", "w6", "w7"
];
// f9, u9 to u11 and w8 added in step 5; o1 to o4 for decision 0037.
const ADDED_IDS = ["f9", "u9", "u10", "u11", "w8", "o1", "o2", "o3", "o4"];

const summary = (findings) => findings.map(({ type, severity, count, reasons }) => ({ type, severity, count, reasons }));
const scanSummary = (scan) => ({
  links: scan.links.map((link) => link.text),
  buttons: scan.buttons.map((button) => button.text),
  frames: scan.iframes.length,
  sandboxed: scan.iframes.filter((frame) => frame.sandbox.length > 0).length,
  srcdoc: scan.iframes.filter((frame) => frame.hasSrcdoc).length
});
const expectedScan = (scan) => ({ links: scan.links, buttons: scan.buttons, frames: scan.frames, sandboxed: scan.sandboxed, srcdoc: scan.srcdoc });

const nodeSpecs = (state) => {
  const specs = [];
  const walk = (nodes) => nodes.forEach((node) => (specs.push(node), walk(node.children ?? [])));
  walk(state.nodes);
  return specs;
};

test("the page loads the case definitions before its own script", () => {
  assert.ok(html.indexOf('src="frames-cases.js"') < html.indexOf("const chosen ="));
});

test("the page's own markup holds no link, button, field, frame or form, so a state's scan reads only its own", () => {
  const markup = html.replace(/<script[\s\S]*?<\/script>/gi, "").replace(/<style[\s\S]*?<\/style>/gi, "");
  assert.doesNotMatch(markup, /<(a|area|button|input|select|textarea|iframe|form)\b/i);
});

// A link in the page's own tree would be scanned: every state would count 35
// more. A frame's own page isn't scanned. The scan reads
// document.querySelectorAll, which doesn't go into a shadow root, so the index
// and the panel are built in one. The page-only check counts what a scan sees.
test("the index of states and the panel are built in shadow roots, the index from the cases with no address typed", () => {
  assert.equal(html.match(/attachShadow\(\{ mode: "open" \}\)/g).length, 2);
  assert.match(html, /host\.attachShadow\(\{ mode: "open" \}\)/);
  assert.match(html, /dockHost\.attachShadow\(\{ mode: "open" \}\)/);
  assert.match(html, /for \(const entry of FRAMES_CASES\.filter\(/);
  assert.match(html, /link\.href = `\?case=\$\{entry\.id\}`/);
  assert.doesNotMatch(html, /href="\?case=/);
});

test("the stage is the first thing in the body, with no margin, so a state's boxes are where the model puts them", () => {
  assert.match(html, /html, body \{ margin: 0; padding: 0; \}/);
  assert.match(html, /document\.body\.insertBefore\(stage, document\.body\.firstChild\)/);
  assert.match(html, /#stage \{ position: relative; margin: 0;/);
});

// Found by the page-only check: a window-sized layer is 100% wide less a classic
// scrollbar, so with the page's own scrollbar the finding said 99%.
test("a state with a window-sized layer hides the page's own scrollbar, so the layer is the window's size", () => {
  assert.match(html, /if \(present\.some\(\(node\) => node\.box === "viewport"\)\) document\.documentElement\.style\.overflow = "hidden";/);
});

// Found in the recheck: with { once: true }, a press on the panel or the index
// used the listener up, and a later press on the text opened no tab.
test("the page-wide tab opener of u9 to u11 isn't used up by a press on the panel or the index", () => {
  const opener = html.slice(html.indexOf("// --- Page-wide scripts (u9 to u11)"), html.indexOf("// A press the person made"));
  assert.match(opener, /if \(opened \|\| inOwnPanels\(event\)\) return;\n\s+opened = true;/);
  assert.doesNotMatch(opener, /,\s*\{ once: true \}\)/);
});

test("the states are the lesson's 30 ids that this extension can answer, with nine added", () => {
  const ids = CASES.map((state) => state.id);
  assert.equal(new Set(ids).size, ids.length, "every state has its own address");
  assert.deepEqual(CASES.filter((state) => !state.added).map((state) => state.id), LESSON_IDS);
  assert.deepEqual(CASES.filter((state) => state.added).map((state) => state.id), ADDED_IDS);
  // The lesson's three delayed navigations after a download need a same-tab
  // navigation pairing this extension doesn't have (decision 0004).
  assert.ok(!ids.some((id) => id.startsWith("w0n")));
  for (const state of CASES) {
    assert.ok(GROUPS.some((group) => group.id === state.group), state.id);
    assert.equal(state.id[0], state.group, state.id);
  }
});

test("every state is well formed", () => {
  for (const state of CASES) {
    const specs = nodeSpecs(state);
    const ids = specs.map((node) => node.id);
    assert.equal(new Set(ids).size, ids.length, `${state.id}: node ids are unique`);
    assert.ok(ids.every((id) => typeof id === "string" && id.length > 0), state.id);
    for (const aim of state.inspect) {
      assert.ok(ids.includes(aim.aim), `${state.id}: the aim is a node`);
      assert.ok(ids.includes(aim.hit), `${state.id}: the predicted hit is a node`);
      assert.ok(["inspect", "frame-element"].includes(aim.reaches), state.id);
      if (aim.reaches === "frame-element") assert.ok(state.frameElement?.id === aim.hit, `${state.id}: the frame selected is the state's frame element`);
    }
    // Every frame the page builds up front has its facts, which the page checks.
    const frames = specs.filter((node) => node.tag === "iframe" && !node.afterClick);
    assert.deepEqual(state.facts.frames.map((fact) => fact.id), frames.map((frame) => frame.id), `${state.id}: facts for each frame`);
    for (const fact of state.facts.frames) {
      const attrs = frames.find((frame) => frame.id === fact.id).attrs;
      assert.deepEqual(fact.sandbox, (attrs.sandbox ?? "").split(/\s+/).filter(Boolean), `${state.id}: sandbox tokens`);
      assert.equal(fact.srcdoc, Object.hasOwn(attrs, "srcdoc"), `${state.id}: srcdoc`);
    }
    for (const fact of state.facts.layers) assert.ok(ids.includes(fact.id), `${state.id}: a layer fact names a node`);
    // A frame state that is pressed has a frame to name.
    if (state.frameElement) assert.ok(ids.includes(state.frameElement.id), state.id);
    if (state.click.kind === "new-tab") assert.ok("rescan" in state, `${state.id}: a state that opens a tab says what a rescan finds`);
    if (state.download) {
      assert.ok("popup" in state.download && "onPage" in state.download && "after" in state.download, state.id);
    }
  }
});

test("only f4, f5 and f8 predict an overlay finding, only w1 and w4 a link finding, and only the added u9 and u10 a new tab", () => {
  const types = (state, type) => state.scan.findings.some((finding) => finding.type === type);
  assert.deepEqual(CASES.filter((state) => types(state, "possible-click-interception")).map((state) => state.id), ["f4", "f5", "f8"]);
  assert.deepEqual(CASES.filter((state) => types(state, "download-indicator-link")).map((state) => state.id), ["w1", "w4"]);
  assert.deepEqual(CASES.filter((state) => state.rescan?.findings.length).map((state) => state.id), ["u9", "u10"]);
  // The lesson's five double-extension downloads (w1, w4, w5, w6, w7) and the
  // added w8 raise the download finding; w0, w2 and w3 don't.
  assert.deepEqual(CASES.filter((state) => state.download?.popup).map((state) => state.id), ["w1", "w4", "w5", "w6", "w7", "w8"]);
  // It reaches the page's own scan only when a press placed it there.
  assert.deepEqual(CASES.filter((state) => state.download?.onPage).map((state) => state.id), ["w1", "w4", "w5", "w8"]);
});

// Decision 0037: f6 and f9 are full-window frames at opacity 1 too, but from
// elsewhere.localhost, which the host comparison counts as a subdomain of
// localhost.
test("only o1 and o2 predict the frame finding, in the page scan and when the frame is selected", () => {
  const frameFinding = (findings) => findings.some((finding) => finding.type === "other-site-frame-over-page");
  assert.deepEqual(CASES.filter((state) => frameFinding(state.scan.findings)).map((state) => state.id), ["o1", "o2"]);
  assert.deepEqual(CASES.filter((state) => state.frameElement && frameFinding(state.frameElement.findings)).map((state) => state.id), ["o1", "o2"]);
  for (const id of ["f6", "f9"]) {
    const state = CASES.find((entry) => entry.id === id);
    assert.ok(state.facts.frames[0].src.startsWith("http://elsewhere.localhost:8001/"), id);
  }
  for (const id of ["o1", "o2", "o3", "o4"]) {
    const state = CASES.find((entry) => entry.id === id);
    assert.ok(state.facts.frames[0].src.startsWith("http://127.0.0.1:8001/"), id);
  }
});

test("a band spans the window's width between two shares of its height, on the page and in the model", () => {
  assert.match(html, /if \(spec\.box === "viewport" && spec\.band\) return `position: fixed; left: 0; top: \$\{spec\.band\.top \* 100\}%; width: 100%; height: \$\{\(spec\.band\.bottom - spec\.band\.top\) \* 100\}%;`;/);
  for (const [id, top, height] of [["o3", 180, 540], ["o4", 0, 432]]) {
    const { scan } = scanState(CASES.find((state) => state.id === id));
    assert.deepEqual(scan.iframes[0].rect, { left: 0, top, width: 1280, height }, id);
  }
});

test("the page hears a click reported by o1 to o4's frames, from 127.0.0.1:8001", () => {
  assert.match(html, /const UNRELATED = "http:\/\/127\.0\.0\.1:8001";/);
  assert.match(html, /\(event\.origin === OTHER \|\| event\.origin === UNRELATED\) && event\.data === "frame-clicked"/);
});

test("the page's finding labels are the popup's", () => {
  for (const [type, label] of Object.entries(LABELS)) {
    assert.equal(label, POPUP_LABELS[type], type);
  }
});

test("the served pages the states use exist, and the download names are the server's", () => {
  for (const name of ["frames-landing.html", "frames-note.html", "frames-blank.html", "frames-top.html", "frames-auto-download.html"]) {
    assert.ok(existsSync(new URL(`./fixtures/${name}`, import.meta.url)), name);
  }
  assert.match(read("./fixtures/frames-note.html"), /parent\.postMessage\("frame-clicked", "\*"\)/);
  assert.match(read("./fixtures/frames-blank.html"), /parent\.postMessage\("frame-clicked", "\*"\)/);
  assert.match(read("./fixtures/frames-blank.html"), /background:transparent/);
  assert.match(read("./fixtures/frames-top.html"), /target="_top"/);
  assert.match(read("./fixtures/frames-auto-download.html"), /"\/lab\/lab-report\.pdf\.exe"/);

  const used = new Set();
  for (const state of CASES) {
    for (const fact of state.facts.server) {
      assert.ok(Object.hasOwn(LAB_FILES, fact.name), `${state.id}: ${fact.name} is a name the server has`);
      used.add(fact.name);
    }
    for (const spec of nodeSpecs(state)) {
      const target = spec.attrs?.href ?? spec.attrs?.src;
      if (typeof target === "string" && target.startsWith("/lab/")) assert.ok(Object.hasOwn(LAB_FILES, target), `${state.id}: ${target}`);
    }
  }
  assert.deepEqual([...used].sort(), Object.keys(LAB_FILES).sort(), "every download name is used");
});

// The status line asks the real server for each name with a HEAD request, and
// the states predict the answer. Here the same question goes to a started
// server, so a change to the table or the types fails the prediction.
test("the server answers each download name as the states predict", async () => {
  const server = await startServer({ port: 0, quiet: true });
  const port = server.address().port;
  const head = (name) =>
    new Promise((resolve, reject) => {
      const request = http.request({ host: "127.0.0.1", port, path: name, method: "HEAD", setHost: false, headers: { Host: `localhost:${port}` } }, (response) => {
        response.resume();
        resolve({ status: response.statusCode, type: response.headers["content-type"] });
      });
      request.on("error", reject);
      request.end();
    });
  try {
    for (const state of CASES) {
      for (const fact of state.facts.server) {
        assert.deepEqual(await head(fact.name), { status: fact.status, type: fact.type }, `${state.id} ${fact.name}`);
      }
    }
  } finally {
    server.close();
  }
});

// WebSentinel's own element hiding and blocking lists would act on a page named
// like an advertisement, so the lesson's "no step knows what an advertisement is"
// is not ours to assume. The fixture's names must not be on the lists, or a box
// could vanish and a request could be refused for reasons that aren't the state's.
test("no id or class the page uses is on EasyList's generic hiding list", () => {
  const selectors = new Set();
  for (const file of ["generic-indexed.css", "generic-unindexed.css"]) {
    for (const [, list] of read(`../extension/blocking/hiding/${file}`).matchAll(/([^{}]+)\{[^}]*\}/g)) {
      for (const part of list.split(",")) selectors.add(part.trim());
    }
  }
  assert.ok(selectors.size > 10000, "the stylesheets were read");

  const ids = new Set(["stage", "intro", "state-index", "state-panel", "status", "lines", "effect", "lastclick", ...CASES.flatMap((state) => nodeSpecs(state).map((node) => node.id))]);
  const classes = new Set(CASES.flatMap((state) => nodeSpecs(state).flatMap((node) => (node.cls ?? "").split(/\s+/).filter(Boolean))));
  const style = html.match(/<style>([\s\S]*?)<\/style>/)[1];
  for (const [, name] of style.matchAll(/(?:^|[\s,}])\.([A-Za-z][\w-]*)/g)) classes.add(name);
  for (const [, name] of style.matchAll(/#([A-Za-z][\w-]*)/g)) ids.add(name);
  assert.ok(classes.has("slot") && classes.has("frm") && ids.has("f9-frame"));

  for (const id of ids) assert.ok(!selectors.has(`#${id}`), `#${id} is on the list`);
  for (const name of classes) assert.ok(!selectors.has(`.${name}`), `.${name} is on the list`);
  // No attribute or address selector can match the labels and addresses either.
  for (const selector of selectors) {
    for (const text of ["(lab)", "Lab frame", "frames-", "elsewhere", "/lab/", "lab-report", "localhost", "127.0.0.1"]) {
      assert.ok(!selector.includes(text), `${selector} mentions ${text}`);
    }
  }
});

test("no blocking rule of EasyList or EasyPrivacy applies to a request these states make", () => {
  const origins = ["http://localhost:8000", "http://elsewhere.localhost:8001", "http://127.0.0.1:8001"];
  const files = ["frames-page.html", "frames-landing.html", "frames-note.html", "frames-blank.html", "frames-top.html", "frames-auto-download.html", "frames-cases.js", ...Object.keys(LAB_FILES).map((name) => name.slice(1))];
  const urls = origins.flatMap((origin) => files.map((file) => `${origin}/${file}`));
  const hosts = ["localhost", "elsewhere.localhost", "127.0.0.1"];
  const types = ["main_frame", "sub_frame", "script", "stylesheet", "xmlhttprequest", "image", "other"];

  let considered = 0;
  for (const list of ["easylist", "easyprivacy"]) {
    for (const rule of JSON.parse(read(`../extension/blocking/rules/${list}.json`))) {
      const condition = rule.condition;
      // Cheap first: a rule restricted to other sites' domains can't match this machine.
      if (condition.requestDomains && !condition.requestDomains.some((domain) => hosts.some((host) => host === domain || host.endsWith(`.${domain}`)))) continue;
      if (condition.urlFilter) {
        const pattern = urlFilterRegex(condition.urlFilter, condition.isUrlFilterCaseSensitive);
        if (!urls.some((url) => pattern.test(url))) continue;
      }
      if (condition.regexFilter && !urls.some((url) => new RegExp(condition.regexFilter, condition.isUrlFilterCaseSensitive ? "" : "i").test(url))) continue;
      considered += 1;
      for (const url of urls) {
        for (const type of types) {
          for (const initiator of hosts) {
            for (const thirdParty of [false, true]) {
              assert.ok(!ruleApplies(rule, { url, type, initiator, thirdParty }) || rule.action.type !== "block", `${list} rule ${rule.id} applies to ${url} (${type})`);
            }
          }
        }
      }
    }
  }
  assert.ok(considered < 200, `only a few rules could even match this machine (${considered})`);
});

for (const state of CASES) {
  for (const aim of state.inspect) {
    test(`state ${state.id}: the hit test at the middle of ${aim.aim} answers ${aim.hit}, and with Inspect Mode off the press goes ${aim.reaches === "frame-element" ? "into the frame's page" : "to this document"}`, () => {
      assert.equal(hitAtAim(state, aim.aim), aim.hit);
      assert.equal(deliveredTo(state, aim.aim), aim.reaches === "frame-element" ? "frame" : "document");
    });
  }

  test(`state ${state.id}: the page scan lists the predicted links, buttons and frames, and ${state.scan.findings.length ? `finds ${state.scan.findings.map((finding) => finding.type).join(" and ")}` : "no finding"}`, () => {
    const { scan, findings, risk } = scanState(state);

    assert.deepEqual(scanSummary(scan), expectedScan(state.scan));
    assert.deepEqual(summary(findings), state.scan.findings);
    assert.equal(risk.score, state.scan.score);
  });

  for (const aim of state.inspect.filter((entry) => entry.reaches === "inspect")) {
    test(`state ${state.id}: Inspect Mode at ${aim.aim} selects ${aim.selected} and reports what the state predicts`, async () => {
      const { result, sent, panel, selectedId, layers, pressWasRecorded } = await inspectPress(state, aim.aim);

      assert.equal(result.status, "done");
      assert.equal(selectedId, aim.selected);
      assert.equal(result.observation.profile.tagName, aim.tag);
      assert.equal(result.observation.profile.text, aim.text);

      assert.deepEqual(summary(result.findings), aim.findings);
      if (aim.findings.length === 0) assert.ok(panel.includes(PANEL.noFindings));
      for (const finding of aim.findings) assert.ok(panel.includes(LABELS[finding.type]), `panel shows "${LABELS[finding.type]}"`);

      const destination = aim.destination;
      if (destination === null) {
        assert.equal(result.observation.destination, null);
        assert.ok(panel.includes(PANEL.noDestination));
      } else {
        assert.equal(result.observation.destination.destination.category, destination.category);
        assert.equal(result.observation.destination.relation, "self");
        assert.equal(result.observation.destination.hasDownloadAttribute, destination.download);
        assert.ok(panel.includes(PANEL[destination.category]), PANEL[destination.category]);
        assert.ok(panel.includes(destination.address), destination.address);
        assert.equal(panel.includes(PANEL.markedDownload), destination.download);
        assert.equal(panel.includes(PANEL.queryHidden), destination.queryHidden);
        if (destination.fileNote) {
          const [, extension, kind] = /^(\.\w+) \((.+)\)$/.exec(destination.fileNote);
          assert.ok(panel.includes(`The file ends in "${extension}" (${kind}).`), destination.fileNote);
        } else {
          assert.ok(!panel.includes("The file ends in"));
        }
        assert.ok(!panel.includes(PANEL.noDestination));
      }

      // No layers lie under the pressed spot: a frame that could be there is not
      // reachable, so the press is not delivered to this document at all.
      assert.deepEqual(layers.length >= 2 ? layers : [], []);
      assert.ok(!panel.includes(PANEL.layers));
      // An input's value is never read, and nothing in the message is a field's.
      assert.ok(!sent.includes("value"));
      // The press that selected the element was the person asking to inspect,
      // not a press on the page: the press observer never saw it.
      assert.equal(pressWasRecorded, false);
    });
  }

  for (const aim of state.inspect.filter((entry) => entry.reaches === "frame-element")) {
    test(`state ${state.id}: Inspect Mode at ${aim.aim}: WebSentinel's layer over ${aim.hit} takes the press, and the frame element is selected (decision 0025)`, async () => {
      const expected = state.frameElement;
      const { delivered, result, sent, panel, selectedId, layers, pressWasRecorded } = await inspectPress(state, aim.aim, { hitTest: true });

      assert.equal(delivered, "document", "the press reaches this document, not the frame's page");
      assert.equal(result.status, "done");
      assert.equal(selectedId, aim.hit);
      assert.equal(result.observation.profile.tagName, "iframe");
      assert.equal(result.observation.destination.kind, "iframe");
      assert.equal(result.observation.destination.destination.category, expected.destination.category);
      assert.ok(panel.includes(PANEL[expected.destination.category]));
      if (expected.destination.address) assert.ok(panel.includes(expected.destination.address), expected.destination.address);
      assert.deepEqual(summary(result.findings), expected.findings);
      for (const finding of expected.findings) assert.ok(panel.includes(LABELS[finding.type]));
      assert.deepEqual(layers, aim.layers);
      assert.equal(panel.includes(PANEL.layers), aim.layers.length >= 2);
      assert.ok(!sent.includes("value"));
      assert.equal(pressWasRecorded, false);
    });
  }

  if (state.frameElement) {
    const expected = state.frameElement;
    test(`state ${state.id}: when its frame element is selected, Inspect Mode reports what the state predicts`, async () => {
      const { result, panel, selectedId } = await inspectPress(state, expected.id);

      assert.equal(result.status, "done");
      assert.equal(selectedId, expected.id);
      assert.equal(result.observation.profile.tagName, "iframe");
      assert.equal(result.observation.destination.kind, "iframe");
      assert.equal(result.observation.destination.destination.category, expected.destination.category);
      assert.ok(panel.includes(PANEL[expected.destination.category]));
      if (expected.destination.address) assert.ok(panel.includes(expected.destination.address), expected.destination.address);
      assert.deepEqual(summary(result.findings), expected.findings);
      for (const finding of expected.findings) assert.ok(panel.includes(LABELS[finding.type]));
    });
  }

  if (state.click.kind === "new-tab") {
    test(`state ${state.id}: a tab opened ${state.click.after ?? 0} ms after the press is ${state.rescan.findings.length ? "reported as a new tab" : "not reported"}`, () => {
      const findings = tabOpenedAfterPress(state, state.inspect[0].aim, state.click.after ?? 0);
      assert.deepEqual(summary(findings), state.rescan.findings);
    });
  }

  if (state.download) {
    test(`state ${state.id}: the finished download is read by its extensions, and the check says ${state.download.popup ? "mismatch" : "nothing"} in the popup and ${state.download.onPage ? "mismatch" : "nothing"} on the page`, () => {
      const download = state.download;
      const { observation, placement, popup, scan, findings, risk } = downloadState(state);

      assert.deepEqual(observation, download.observation);
      // Nothing kept holds the name or the address.
      assert.ok(!JSON.stringify(observation).includes("lab-") && !JSON.stringify(observation).includes("localhost"));

      assert.deepEqual(popup ? summary([{ ...popup, count: 1 }]) : null, download.popup ? [download.popup] : null);

      // Placed on this page only when exactly one tab had a press in the 5 seconds before.
      assert.equal(placement !== null, download.press !== null);
      if (download.press) assert.equal(placement.press.tagName, download.press.tagName);

      if (download.after === null) {
        assert.deepEqual(findings.filter((finding) => finding.type === "download-type-mismatch"), []);
      } else {
        assert.deepEqual(scanSummary(scan), expectedScan(download.after));
        assert.deepEqual(summary(findings), download.after.findings);
        assert.equal(risk.score, download.after.score);
      }
    });
  }
}
