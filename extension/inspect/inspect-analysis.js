// Inspect Mode's analysis step (decision 0007 §4). When an element is
// selected it's observed (inspect/element-observation.js), and the
// observations the rules need go to the service worker, which runs the page
// scan's rule lists on them and replies with the findings. Nothing is
// stored.
//
// Results, in order, for each selection:
//   { status: "analysing", observation }
//   { status: "done", observation, findings, fileKind }
//   { status: "failed", observation }   (the worker didn't answer usably,
//                                        or observing threw: observation null)
//   { status: "gone" }                  (the element left the page first)
// A reply that arrives after another selection, or after Inspect Mode
// stopped, is dropped, so the panel never shows one element's findings
// under another's name.
//
// Classic script; uses inspect/inspect-controller.js and
// inspect/element-observation.js.

const inspectAnalysis = (() => {
  // What the worker reads, and nothing more: the rules' inputs, the
  // destination's path extension, for the panel's file-type note, and the
  // two labels the activity record keeps. The profile, which holds up to 200
  // characters of the element's text, stays here for the panel (decision
  // 0011 §7).
  function forWorker(observation) {
    const { page, viewport, profile, destination, links, forms, overlays, hitTests, iframes, allowControls, notificationPermission } = observation;
    return {
      page,
      viewport,
      // Two labels for the activity record (decision 0013 §4): the
      // element's tag and its destination's category. Never its text.
      element: { tagName: profile?.tagName ?? null, destinationCategory: destination?.destination?.category ?? null },
      destination: destination && { pathExtension: destination.pathExtension },
      links,
      forms,
      overlays,
      hitTests,
      // The frame rule's inputs only (decision 0037): not the frame's title,
      // which is the page's text, nor its sandbox tokens.
      iframes: iframes.map(({ src, hasSrcdoc, rect, opacity, visibility, pointerEvents, coveredControls }) => ({
        src,
        hasSrcdoc,
        rect,
        opacity,
        visibility,
        pointerEvents,
        coveredControls
      })),
      allowControls,
      notificationPermission
    };
  }

  let sequence = 0;
  let last = null;
  const listeners = [];

  function publish(result) {
    last = result;
    for (const listener of listeners) {
      listener(result);
    }
  }

  async function analyse(selection) {
    const id = ++sequence;
    let observation;
    try {
      observation = observeSelection(selection);
    } catch (error) {
      console.warn("WebSentinel couldn't observe the selected element:", error?.message);
      publish({ status: "failed", observation: null });
      return;
    }

    if (observation === null) {
      publish({ status: "gone" });
      return;
    }

    publish({ status: "analysing", observation });

    let reply = null;
    try {
      reply = await chrome.runtime.sendMessage({ type: "inspect-element", observation: forWorker(observation) });
    } catch {
      // The extension was reloaded, or the worker failed: reported below.
    }

    if (id !== sequence || !inspectController.active) {
      return;
    }

    publish(
      reply?.type === "inspect-result" && Array.isArray(reply.findings)
        ? {
            status: "done",
            observation,
            findings: reply.findings,
            fileKind: typeof reply.fileKind === "string" ? reply.fileKind : null
          }
        : { status: "failed", observation }
    );
  }

  inspectController.on("onSelected", (selection) => {
    analyse(selection);
  });
  inspectController.on("onStopped", () => {
    sequence += 1;
    last = null;
  });

  return {
    get last() {
      return last;
    },
    onResult(listener) {
      listeners.push(listener);
    }
  };
})();
