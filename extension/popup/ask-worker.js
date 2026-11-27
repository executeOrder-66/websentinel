// Every request an extension page makes to the service worker goes through
// requestFromWorker() (decision 0035, flag F32). The pages had no time
// limit: tried in Brave (F7, 2026-11-27), a worker that failed to load left
// the popup on "Sending scan request..." and the dashboard and warning page
// blank for good, and a worker that never answered was cut off by the
// browser after 10 to 45 seconds, after which three pages blamed the wrong
// thing. Lesson 10.18.2 §4 ("Testing the Popup"): "A person cannot tell
// 'slow' from 'broken'."
//
// The limit: the slowest healthy answer measured in headed Brave was 480 ms
// (Scan Page on a page of about 26,000 elements; bbc.com 43 ms), so 15
// seconds is about 30 times it (decision 0035's build notes).
//
// Resolves { answered: true, reply } when the worker answers in time, and
// { answered: false } when the request fails, the worker gives no reply, or
// the limit passes first. It never rejects. A failure is logged as an
// error: it's a fault in WebSentinel, not in the page.
//
// Classic script, loaded first by popup.html, dashboard.html and
// warning.html; its two constants and the function are globals on those
// pages, as presentation.js's are.

const WORKER_TIME_LIMIT_MS = 15000;
const WORKER_NO_ANSWER_TEXT = "WebSentinel didn't answer. Reloading it from the browser's extensions page may help.";

function requestFromWorker(message, timeLimit = WORKER_TIME_LIMIT_MS) {
  return new Promise((resolve) => {
    let settled = false;
    let timer = null;
    const finish = (result) => {
      if (settled) {
        return;
      }
      settled = true;
      clearTimeout(timer);
      resolve(result);
    };
    const noAnswer = (why) => {
      console.error(`WebSentinel's worker didn't answer "${message?.type}": ${why}`);
      finish({ answered: false });
    };

    timer = setTimeout(() => noAnswer(`no reply within ${timeLimit} ms`), timeLimit);
    let request;
    try {
      request = chrome.runtime.sendMessage(message);
    } catch (error) {
      noAnswer(error?.message ?? "the request failed");
      return;
    }
    Promise.resolve(request).then(
      (reply) => (reply === undefined ? noAnswer("no reply") : finish({ answered: true, reply })),
      (error) => noAnswer(error?.message ?? "the request failed")
    );
  });
}
