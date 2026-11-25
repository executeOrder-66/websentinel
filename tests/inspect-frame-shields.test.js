// Tests for Inspect Mode's layers over frames (decision 0025, flag F28):
// inspect/frame-shields.js, with the controller and the press guard, loaded
// in manifest order in the content-script sandbox.
//
// The page here is modelled as the browser hit-tests it: WebSentinel's
// layers that take clicks lie on top (their z-index is above any page
// element's in these pages), then the page's elements. A press goes to the
// element on top; if that is a frame, it goes into the frame's page and no
// listener of this document hears it, as in a browser. Animation frames
// wait in a queue the test runs by hand.
//
// What Brave does with a real press is the headless check's and the Brave
// check's (decision 0025 §2 and §7).
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { loadScannerScripts, fakeDocument, FakeElement, FakeEvent, FAKE_EXTENSION_ID } from "./helpers/content-script-sandbox.js";

const FRAME_TAGS = ["IFRAME", "FRAME", "OBJECT", "EMBED"];
const LAYER_CLASS = "websentinel-frame-shield";

function element(tagName, rect, fields = {}) {
  return Object.assign(new FakeElement(), {
    __tagName: tagName.toUpperCase(),
    __rect: { ...rect },
    __parent: null,
    __style: {},
    __z: 0,
    textContent: "",
    getAttribute: () => null,
    hasAttribute: () => false,
    ...fields
  });
}

function page({ frames = [], others = [], animationFrames = true } = {}) {
  const listeners = [];
  const queue = [];
  const pageHeard = [];
  const byTag = { iframe: [], frame: [], object: [], embed: [] };
  for (const frame of frames) byTag[frame.__tagName.toLowerCase()].push(frame);
  const pageElements = [...others, ...frames];
  const holds = (rect, x, y) => x >= rect.left && x < rect.left + rect.width && y >= rect.top && y < rect.top + rect.height;
  let document = null;

  const layers = () => document.documentElement.__children.filter((child) => child.className === LAYER_CLASS);
  const takesClicks = (layer) => layer.style.declarations["pointer-events"]?.value !== "none";
  // The browser's hit test, topmost first.
  const stackAt = (x, y) => [
    ...layers().filter((layer) => takesClicks(layer) && holds(layer.__rect, x, y)),
    ...pageElements.filter((node) => node.__connected !== false && holds(node.__rect, x, y)).sort((a, b) => b.__z - a.__z)
  ];

  document = fakeDocument({
    url: "https://site.example/",
    iframes: byTag.iframe,
    elementFromPoint: (x, y) => stackAt(x, y)[0] ?? null,
    elementsFromPoint: stackAt
  });
  document.__byTag = byTag;

  const sandbox = loadScannerScripts({
    location: new URL("https://site.example/"),
    prefixes: ["scanner/", "inspect/", "popup/"],
    console: { ...console, warn() {} },
    window: { addEventListener: (type, listener) => listeners.push({ type, listener }) },
    chrome: { runtime: { id: FAKE_EXTENSION_ID, onMessage: { addListener() {} }, sendMessage: () => new Promise(() => {}) } },
    setTimeout: () => {},
    ...(animationFrames ? { requestAnimationFrame: (callback) => queue.push(callback) } : {}),
    document
  });
  // The page's own handler, registered after WebSentinel's, as any page's is.
  for (const type of ["pointerdown", "mousedown", "click", "mouseover"]) {
    listeners.push({ type, listener: (event) => pageHeard.push(event.type) });
  }

  const pathOf = (node) => {
    const path = [];
    for (let at = node; at; at = at.__parent ?? null) path.push(at);
    return [...path, { nodeName: "#document" }, { window: true }];
  };
  function send(type, x, y) {
    const target = stackAt(x, y)[0] ?? null;
    if (target === null || FRAME_TAGS.includes(target.__tagName)) {
      return { reached: "frame", target };
    }
    const event = Object.assign(new FakeEvent(), {
      type,
      isTrusted: true,
      button: 0,
      clientX: x,
      clientY: y,
      __path: pathOf(target),
      defaultPrevented: false,
      stopped: false,
      preventDefault() {
        this.defaultPrevented = true;
      },
      stopImmediatePropagation() {
        this.stopped = true;
      }
    });
    for (const { type: listened, listener } of listeners) {
      if (listened === type && !event.stopped) listener(event);
    }
    return { reached: "document", target, event };
  }

  return {
    document,
    byTag,
    pageHeard,
    queue,
    layers,
    run: (code) => vm.runInContext(code, sandbox),
    start: () => vm.runInContext("inspectController.start()", sandbox),
    stop: () => vm.runInContext("inspectController.stop()", sandbox),
    // Runs the animation frames queued so far (each may queue the next).
    nextFrame() {
      for (const callback of queue.splice(0)) callback();
    },
    pressAt: (x, y) => send("pointerdown", x, y),
    hoverAt: (x, y) => send("mouseover", x, y),
    boxOf: (layer) => ({ ...layer.__rect }),
    declared: (layer, name) => layer.style.declarations[name]
  };
}

const AD = { left: 100, top: 50, width: 300, height: 250 };
const centre = (rect) => ({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });

test("when Inspect Mode starts, each iframe, frame, object and embed gets a clear layer of WebSentinel's own over its box", () => {
  const frames = FRAME_TAGS.map((tag, index) => element(tag, { left: 10 + index * 320, top: 40, width: 300, height: 200 }));
  const p = page({ frames });

  p.start();
  const layers = p.layers();
  assert.equal(layers.length, 4);
  frames.forEach((frame, index) => {
    const layer = layers[index];
    assert.deepEqual(p.boxOf(layer), frame.__rect, frame.__tagName);
    assert.deepEqual(p.declared(layer, "pointer-events"), { value: "auto", priority: "important" });
    assert.deepEqual(p.declared(layer, "z-index"), { value: "2147483646", priority: "important" });
    assert.deepEqual(p.declared(layer, "background"), { value: "transparent", priority: "important" });
    assert.equal(p.declared(layer, "position").value, "absolute");
    assert.equal(p.run("isExtensionElement")(layer), true);
  });
});

test("the layers sit one below the highlights and the panel", () => {
  const p = page({ frames: [element("iframe", AD)] });
  p.start();

  const layerZ = Number(p.declared(p.layers()[0], "z-index").value);
  assert.ok(layerZ < 2147483647);
});

test("outside Inspect Mode there are no layers; stopping removes them and ends the redraws", () => {
  const p = page({ frames: [element("iframe", AD)] });
  assert.equal(p.layers().length, 0);
  assert.equal(p.queue.length, 0);

  p.start();
  assert.equal(p.layers().length, 1);
  p.stop();
  assert.equal(p.layers().length, 0);

  p.nextFrame();
  assert.equal(p.queue.length, 0, "no further redraw is queued");
  assert.equal(p.layers().length, 0);
});

test("every animation frame, a moved frame's layer follows it, and an unmoved one isn't written again", () => {
  const moving = element("iframe", AD);
  const still = element("iframe", { left: 500, top: 50, width: 200, height: 100 });
  const p = page({ frames: [moving, still] });
  p.start();
  const [movingLayer, stillLayer] = p.layers();
  const writes = new Map();
  for (const layer of [movingLayer, stillLayer]) {
    const original = layer.style.setProperty;
    layer.style.setProperty = function (...args) {
      writes.set(layer, (writes.get(layer) ?? 0) + 1);
      return original.apply(this, args);
    };
  }

  moving.__rect = { left: 620, top: 90, width: 300, height: 250 };
  p.nextFrame();
  assert.deepEqual(p.boxOf(movingLayer), moving.__rect);
  assert.ok(writes.get(movingLayer) > 0);
  assert.equal(writes.get(stillLayer), undefined, "the unmoved frame's layer isn't rewritten");
  assert.equal(p.queue.length, 1, "the next redraw is queued");
});

test("a frame added while inspecting is covered on the next animation frame, and a removed one takes its layer with it", () => {
  const first = element("iframe", AD);
  const p = page({ frames: [first] });
  p.start();
  assert.equal(p.layers().length, 1);

  const added = element("embed", { left: 600, top: 300, width: 200, height: 150 });
  p.byTag.embed.push(added);
  p.nextFrame();
  assert.equal(p.layers().length, 2);
  assert.deepEqual(p.boxOf(p.layers()[1]), added.__rect);

  first.__connected = false;
  p.byTag.iframe.splice(0, 1);
  p.nextFrame();
  assert.equal(p.layers().length, 1);
  assert.deepEqual(p.boxOf(p.layers()[0]), added.__rect);
});

test("a press on a layer selects the frame the hit test finds there, and the page hears nothing", () => {
  const frame = element("iframe", AD);
  const p = page({ frames: [frame] });
  p.start();

  const { reached, target, event } = p.pressAt(centre(AD).x, centre(AD).y);
  assert.equal(reached, "document", "the press reaches this document, not the frame's page");
  assert.equal(p.run("inspectFrameShields").isLayer(target), true);
  assert.equal(event.defaultPrevented, true);
  assert.deepEqual(p.pageHeard, []);
  assert.equal(p.run("inspectController.selection").selectedTarget, frame);
});

test("where the page puts a control over the frame, a press on the layer selects the control", () => {
  const frame = element("iframe", AD);
  const button = element("button", { left: 150, top: 100, width: 80, height: 30 }, { __z: 5 });
  const p = page({ frames: [frame], others: [button] });
  p.start();

  p.pressAt(160, 110);
  assert.equal(p.run("inspectController.selection").selectedTarget, button);
});

test("Under this spot lists the frame and what lies beneath it, never a layer", () => {
  const frame = element("iframe", { left: 0, top: 0, width: 1280, height: 720 }, { __z: 10 });
  const button = element("button", { left: 100, top: 100, width: 120, height: 40 }, { textContent: "Button A", __text: "Button A" });
  const p = page({ frames: [frame], others: [button] });
  p.start();

  p.pressAt(160, 120);
  const selection = p.run("inspectController.selection");
  assert.equal(selection.selectedTarget, frame);
  assert.deepEqual(Array.from(selection.layers, (layer) => layer.element), [frame, button]);
});

test("hover over a layer draws the dashed highlight on what the hit test finds there", () => {
  const frame = element("iframe", AD);
  const button = element("button", { left: 150, top: 100, width: 80, height: 30 }, { __z: 5 });
  const p = page({ frames: [frame], others: [button] });
  p.start();
  const highlight = () => p.document.documentElement.__children.find((child) => child.className === "websentinel-inspect-highlight");

  p.hoverAt(160, 110);
  assert.deepEqual({ ...highlight().__rect }, button.__rect, "the page's control, not the layer");
  p.hoverAt(350, 250);
  assert.deepEqual({ ...highlight().__rect }, AD, "the frame");
});

test("with Inspect Mode off, a press over a frame still goes to the frame's page", () => {
  const frame = element("iframe", AD);
  const p = page({ frames: [frame] });

  const { reached } = p.pressAt(centre(AD).x, centre(AD).y);
  assert.equal(reached, "frame");
  p.start();
  p.stop();
  assert.equal(p.pressAt(centre(AD).x, centre(AD).y).reached, "frame");
});

test("a frame in a fixed-position ancestor gets a fixed layer", () => {
  const holder = element("div", { left: 0, top: 0, width: 1280, height: 720 }, { __style: { position: "fixed" } });
  const frame = element("iframe", AD, { __parent: holder });
  const p = page({ frames: [frame] });
  p.start();

  assert.equal(p.declared(p.layers()[0], "position").value, "fixed");
  assert.deepEqual(p.boxOf(p.layers()[0]), AD);
});

test("with no animation frames, the layers are drawn once when Inspect Mode starts", () => {
  const frame = element("iframe", AD);
  const p = page({ frames: [frame], animationFrames: false });
  p.start();

  assert.equal(p.layers().length, 1);
  assert.deepEqual(p.boxOf(p.layers()[0]), AD);
});
