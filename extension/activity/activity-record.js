// What the activity record keeps from a scan or an inspection (decision
// 0013 §4). Pure: it turns a result the worker already computed into
// events, and stores nothing. The service worker records them, so there is
// no message a page could forge (decision 0013 §3, against Lesson 10.10.3's
// content-script forwarder).
//
// Each value is read by name from the result, and nothing beside it: no
// page address, element text, id, class, field value or finding reason
// reaches an event (Lesson 10.10.2 §4, "Details are read field by field").
// A count the result doesn't hold is left out, not recorded as 0, because a
// zero states a fact nobody read (Lesson 10.10.2 §3). An event the factory
// refuses is left out too.

import { createActivityEvent } from "../models/activity-event.js";

const isCount = (value) => Number.isSafeInteger(value) && value >= 0;

// Only the keys whose values are counts.
function counts(values) {
  return Object.fromEntries(Object.entries(values).filter(([, value]) => isCount(value)));
}

function findingEvents(findings, source, now) {
  return (Array.isArray(findings) ? findings : []).map((finding) =>
    createActivityEvent("finding-created", { findingType: finding?.type, findingSeverity: finding?.severity, source }, now)
  );
}

// A scan's record (storage/scan-store.js's buildScanRecord()): one
// scan-completed, then one finding-created per finding the scan returned.
// The findings are the scan's aggregated ones, one per type.
export function eventsForScan(record, now = Date.now()) {
  const scan = createActivityEvent(
    "scan-completed",
    counts({
      elementCount: record?.counts?.elements,
      linkCount: record?.counts?.links,
      buttonCount: record?.counts?.buttons,
      formCount: record?.counts?.forms,
      iframeCount: record?.counts?.iframes,
      riskScore: record?.risk?.score
    }),
    now
  );
  return [scan, ...findingEvents(record?.findings, "scan", now)].filter(Boolean);
}

// An inspection: the element's tag and destination category (labels the
// content script sends with its observations), its link's URL signals, and
// the findings the worker's rules returned for it.
export function eventsForInspection(element, observation, findings, now = Date.now()) {
  const details = {};
  if (typeof element?.tagName === "string") details.tagName = element.tagName;
  if (typeof element?.destinationCategory === "string") details.destinationCategory = element.destinationCategory;
  const signals = observation?.links?.[0]?.signals;
  if (Array.isArray(signals)) details.urlSignalCount = signals.length;
  if (Array.isArray(findings)) details.findingCount = findings.length;

  return [createActivityEvent("element-inspected", details, now), ...findingEvents(findings, "inspect", now)].filter(Boolean);
}
