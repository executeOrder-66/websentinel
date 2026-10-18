// Unit tests for extension/analyzer/overlay-analyzer.js: pure arithmetic,
// tested with plain numbers (Lesson 10.6.4 §6, "Testing Pure Logic Without
// a Browser").
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { analyzeOverlaySignals, OVERLAY_THRESHOLDS } from "../extension/analyzer/overlay-analyzer.js";

const VIEWPORT = { width: 1000, height: 1000 };

function observation({ opacity = "0.02", pointerEvents = "auto", width = 1000, height = 1000 } = {}) {
  return { tagName: "div", opacity, pointerEvents, rect: { left: 0, top: 0, width, height } };
}

test("the thresholds are the lesson's starting values", () => {
  assert.deepEqual(OVERLAY_THRESHOLDS, { nearlyTransparentOpacity: 0.1, coversMostViewportRatio: 0.7 });
});

test("a full-viewport transparent clickable element sets all three signals", () => {
  const signals = analyzeOverlaySignals(observation(), VIEWPORT);

  assert.deepEqual(signals, {
    opacity: 0.02,
    coverageRatio: 1,
    nearlyTransparent: true,
    drawsNothing: false,
    acceptsPointerEvents: true,
    notHiddenByVisibility: true,
    coversMostViewport: true,
    interceptedControls: [],
    hitTestMismatch: false
  });
});

// Decision 0003 §5, settled 2026-10-10: in Brave a visibility: hidden layer
// let the click reach the button beneath. "collapse" wasn't measured, and a
// missing value counts as visible.
test("only visibility: hidden marks an element as hidden", () => {
  const at = (visibility) =>
    analyzeOverlaySignals({ ...observation(), visibility }, VIEWPORT).notHiddenByVisibility;

  assert.deepEqual([at("hidden"), at("visible"), at("collapse"), at(undefined)], [false, true, true, true]);
});

// Lesson 10.6.4 §4: test the values either side of each threshold, and the
// threshold itself. Both comparisons are strict.
test("opacity boundary: 0.09 is nearly transparent, 0.10 and 0.11 are not", () => {
  const at = (opacity) => analyzeOverlaySignals(observation({ opacity }), VIEWPORT).nearlyTransparent;

  assert.deepEqual([at("0.09"), at("0.1"), at("0.11")], [true, false, false]);
});

test("coverage boundary: 0.69 and 0.70 don't cover most of the viewport, 0.71 does", () => {
  const at = (height) => analyzeOverlaySignals(observation({ height }), VIEWPORT).coversMostViewport;

  assert.deepEqual([at(690), at(700), at(710)], [false, false, true]);
});

// Lesson 10.6.4 §9: the ratio is normalised, so it behaves the same on a
// small screen and a large one.
test("coverage is the same fraction on an 800x600 and a 1920x1080 viewport", () => {
  const small = analyzeOverlaySignals(observation({ width: 800, height: 450 }), { width: 800, height: 600 });
  const large = analyzeOverlaySignals(observation({ width: 1920, height: 810 }), { width: 1920, height: 1080 });

  assert.equal(small.coverageRatio, 0.75);
  assert.equal(large.coverageRatio, 0.75);
  assert.equal(small.coversMostViewport, large.coversMostViewport);
});

test("only pointer-events none opts out of clicks", () => {
  const at = (pointerEvents) => analyzeOverlaySignals(observation({ pointerEvents }), VIEWPORT).acceptsPointerEvents;

  assert.deepEqual([at("none"), at("auto"), at("all"), at("visiblePainted")], [false, true, true, true]);
});

// Decision 0003 §5, pinned until it's settled: the lesson's ratio uses the
// whole box, so a box larger than the viewport has a ratio above 1.
test("a box larger than the viewport has a ratio above 1", () => {
  assert.equal(analyzeOverlaySignals(observation({ height: 2400 }), VIEWPORT).coverageRatio, 2.4);
});

// Number("") is 0, so a blank value must not read as fully transparent.
test("unreadable opacity and a zero-size viewport set nothing", () => {
  // Built directly: observation()'s default parameter would replace undefined.
  for (const opacity of ["", "  ", "abc", undefined, null, 0]) {
    const unreadable = { ...observation(), opacity };
    assert.equal(analyzeOverlaySignals(unreadable, VIEWPORT).nearlyTransparent, false, String(opacity));
  }
  assert.equal(analyzeOverlaySignals(observation(), { width: 0, height: 0 }).coversMostViewport, false);
});

// Step 2 (decision 0003 §2): which controls' clicks the browser would send
// to this overlay, from the scan's hit tests, which name overlays by
// position.
test("hit tests that name this overlay's position are its intercepted controls", () => {
  const hitTests = [
    { tagName: "a", coveredBy: [3] },
    { tagName: "button", coveredBy: [5, 3] },
    { tagName: "input", coveredBy: [] },
    { tagName: "select", coveredBy: null },
    { tagName: "textarea", coveredBy: [4] }
  ];
  const signals = analyzeOverlaySignals(observation(), VIEWPORT, { index: 3, hitTests });

  assert.deepEqual(signals.interceptedControls, ["a", "button"]);
  assert.equal(signals.hitTestMismatch, true);
  assert.equal(analyzeOverlaySignals(observation(), VIEWPORT, { index: 9, hitTests }).hitTestMismatch, false);
});

test("without a position or hit tests, nothing counts as intercepted", () => {
  const hitTests = [{ tagName: "a", coveredBy: [0] }];

  for (const extra of [{}, { hitTests }, { index: 0 }, { index: "0", hitTests }, { index: 0, hitTests: "x" }]) {
    assert.equal(analyzeOverlaySignals(observation(), VIEWPORT, extra).hitTestMismatch, false, JSON.stringify(extra));
  }
});

// Decision 0003 §5a.
const EMPTY = {
  backgroundColor: "rgba(0, 0, 0, 0)",
  hasBackgroundImage: false,
  hasBorder: false,
  hasOutline: false,
  hasBoxShadow: false,
  hasBackdropFilter: false,
  hasPseudoContent: false,
  childElementCount: 0,
  hasText: false
};
const drawsNothing = (overrides = {}, tagName = "div") =>
  analyzeOverlaySignals({ ...observation({ opacity: "1" }), tagName, paint: { ...EMPTY, ...overrides } }, VIEWPORT).drawsNothing;

test("a plain container with nothing drawn draws nothing", () => {
  assert.equal(drawsNothing(), true);
  for (const background of ["transparent", "rgba(255, 0, 0, 0)", "rgb(0 0 0 / 0)", "rgb(0 0 0 / 0%)"]) {
    assert.equal(drawsNothing({ backgroundColor: background }), true, background);
  }
  for (const tag of ["a", "span", "section", "ins"]) {
    assert.equal(drawsNothing({}, tag), true, tag);
  }
});

test("anything drawn, any content, or a replaced element means it draws something", () => {
  const drawn = {
    "a fill": { backgroundColor: "rgba(0, 0, 0, 0.4)" },
    "a solid fill": { backgroundColor: "rgb(255, 255, 255)" },
    "a slash-form fill": { backgroundColor: "rgb(0 0 0 / 0.5)" },
    "an unknown colour form": { backgroundColor: "color(srgb 0 0 0 / 0)" },
    "an image": { hasBackgroundImage: true },
    "a border": { hasBorder: true },
    "an outline": { hasOutline: true },
    "a shadow": { hasBoxShadow: true },
    "a backdrop filter": { hasBackdropFilter: true },
    "pseudo content": { hasPseudoContent: true },
    "a child": { childElementCount: 1 },
    "text": { hasText: true }
  };
  for (const [name, overrides] of Object.entries(drawn)) {
    assert.equal(drawsNothing(overrides), false, name);
  }
  for (const tag of ["img", "video", "canvas", "iframe", "svg", "input", "button"]) {
    assert.equal(drawsNothing({}, tag), false, tag);
  }
  assert.equal(analyzeOverlaySignals({ ...observation({ opacity: "1" }), tagName: "div" }, VIEWPORT).drawsNothing, false, "no paint facts");
});
