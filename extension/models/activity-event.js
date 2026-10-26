// One entry in WebSentinel's activity record (decision 0013; Lesson 10.10.1,
// "Activity Events"). The one place that says which kinds of event exist,
// what each may carry, and how an event object is built. It never records,
// stores or reads anything.
//
// An event is { type, level, timestamp, details }:
//   - `type` is one of ACTIVITY_EVENT_TYPES;
//   - `level` is "routine" or "notable", stamped from the type table, never
//     passed in (Lesson 10.10.1 §4). It is not a finding's `severity`: an
//     object with a `severity` is scoreable by the risk engine, and two
//     ordinary events would score 20;
//   - `timestamp` is Date.now() when the event is built. It doesn't give an
//     order: events in one millisecond share it. Order is the position in
//     the stored list;
//   - `details` holds only the keys the type allows: counts (non-negative
//     integers) and labels (strings, cut to 64 characters).
//
// There is no message, address, page text, id or class name, and no way to
// add one: the factory returns null for an unknown type, an unknown detail
// key or a value of the wrong kind (Lesson 10.10.1 §5, "Details"). An
// over-long label is cut rather than refused, since a page chooses its own
// tag names.
//
// Three types, not the lesson's five (decision 0013 §3): page loads aren't
// recorded, and a scan is recorded when it completes.

export const ACTIVITY_EVENT_TYPES = Object.freeze({
  "scan-completed": Object.freeze({
    level: "routine",
    details: Object.freeze({
      elementCount: "count",
      linkCount: "count",
      buttonCount: "count",
      formCount: "count",
      iframeCount: "count",
      riskScore: "count"
    })
  }),
  "element-inspected": Object.freeze({
    level: "routine",
    details: Object.freeze({
      tagName: "label",
      destinationCategory: "label",
      urlSignalCount: "count",
      findingCount: "count"
    })
  }),
  "finding-created": Object.freeze({
    level: "notable",
    details: Object.freeze({
      findingType: "label",
      findingSeverity: "label",
      source: "label"
    })
  })
});

export const MAX_ACTIVITY_LABEL_LENGTH = 64;

const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);

// A fresh object holding only allowed keys, or null.
function cleanDetails(allowed, details) {
  if (details === null || typeof details !== "object" || Array.isArray(details)) {
    return null;
  }

  const clean = {};
  for (const key of Object.keys(details)) {
    if (!own(allowed, key)) return null;

    const value = details[key];
    if (allowed[key] === "count" && Number.isSafeInteger(value) && value >= 0) {
      clean[key] = value;
    } else if (allowed[key] === "label" && typeof value === "string") {
      clean[key] = value.slice(0, MAX_ACTIVITY_LABEL_LENGTH);
    } else {
      return null;
    }
  }
  return clean;
}

// A frozen event, or null when the type or a detail isn't allowed.
export function createActivityEvent(type, details = {}, now = Date.now()) {
  if (typeof type !== "string" || !own(ACTIVITY_EVENT_TYPES, type)) {
    return null;
  }

  const definition = ACTIVITY_EVENT_TYPES[type];
  const clean = cleanDetails(definition.details, details);
  if (clean === null) {
    return null;
  }

  return Object.freeze({ type, level: definition.level, timestamp: now, details: Object.freeze(clean) });
}
