// Tests for tests/serve.js, the fixtures' server (decision 0018 §3; Lesson
// 11.1.1 §4). Each test starts it on a free port and talks to it over the
// network, as a browser would.
//
// Run with: node --test "tests/**/*.test.js"

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { mkdtempSync, writeFileSync, chmodSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startServer, hostAllowed } from "./serve.js";

let server;
let port;

before(async () => {
  server = await startServer({ port: 0, quiet: true });
  port = server.address().port;
});
after(() => server.close());

// { status, headers, body } for one request, with exactly the Host the test
// chose: setHost is off, so Node adds none of its own (null sends no Host).
function ask(path, host, method = "GET") {
  return new Promise((resolve, reject) => {
    const options = { host: "127.0.0.1", port, path, method, setHost: false, headers: host === null ? {} : { Host: host } };
    const request = http.request(options, (response) => {
      let body = "";
      response.setEncoding("latin1");
      response.on("data", (chunk) => (body += chunk));
      response.on("end", () => resolve({ status: response.statusCode, headers: response.headers, body }));
    });
    request.on("error", reject);
    request.end();
  });
}

test("it listens on 127.0.0.1 only", () => {
  assert.equal(server.address().address, "127.0.0.1");
});

test("this machine's names are answered, with this port", async () => {
  for (const host of [`localhost:${port}`, `127.0.0.1:${port}`, `blocked.localhost:${port}`, `BLOCKED.localhost.:${port}`, `elsewhere.localhost:${port}`]) {
    const reply = await ask("/smoke-page.html", host);
    assert.equal(reply.status, 200, host);
    assert.equal(reply.headers["content-type"], "text/html; charset=utf-8", host);
    assert.equal(reply.headers["cache-control"], "no-store", host);
  }
});

test("any other Host is refused, for GET and POST alike", async () => {
  const refused = [
    `evil.test:${port}`,
    `127.0.0.1.evil.test:${port}`,
    `localhost.evil.com:${port}`,
    `elsewhere.localhost.evil.test:${port}`,
    `notlocalhost:${port}`,
    `localhost:${port + 1}`,
    "localhost",
    ""
  ];
  for (const host of refused) {
    for (const method of ["GET", "POST"]) {
      const reply = await ask("/smoke-page.html", host, method);
      assert.equal(reply.status, 403, `${method} ${JSON.stringify(host)}`);
      assert.equal(reply.headers["cache-control"], "no-store");
    }
  }
  // With no Host at all, Node's own HTTP server refuses the request before
  // the handler sees it (HTTP/1.1 requires one; requireHostHeader is on).
  assert.equal((await ask("/smoke-page.html", null)).status, 400, "no Host at all");
});

test("only GET and HEAD are served; HEAD has no body", async () => {
  for (const method of ["POST", "PUT", "DELETE", "OPTIONS"]) {
    const reply = await ask("/smoke-page.html", `localhost:${port}`, method);
    assert.equal(reply.status, 405, method);
    assert.equal(reply.headers.allow, "GET, HEAD");
  }
  const head = await ask("/smoke-page.html", `localhost:${port}`, "HEAD");
  assert.equal(head.status, 200);
  assert.equal(head.body, "");
  assert.ok(Number(head.headers["content-length"]) > 1000);
});

test("nothing outside tests/fixtures/ is served, and no directory is listed", async () => {
  const host = `localhost:${port}`;
  // serve.js sits one level above tests/fixtures/.
  for (const path of ["/../serve.js", "/%2e%2e/serve.js", "/..%2fserve.js", "/%2e%2e%2fserve.js", "/files/../../serve.js", "/files/..%5c..%5cserve.js", "/", "/files/", "/%00smoke-page.html"]) {
    assert.equal((await ask(path, host)).status, 404, path);
  }
  // The control: a file inside is served.
  assert.equal((await ask("/files/setup", host)).status, 200);
});

test("each kind of fixture file gets the type Python's http.server gives it", async () => {
  const host = `localhost:${port}`;
  const expected = [
    ["/smoke-page.html", "text/html; charset=utf-8"],
    ["/scan-report-cases.js", "text/javascript; charset=utf-8"],
    ["/beacon-control.md", "text/markdown; charset=utf-8"],
    ["/blocking/control.gif", "image/gif"],
    ["/files/sample.jpg", "image/jpeg"],
    ["/files/sample.mp4", "video/mp4"],
    ["/files/setup", "application/octet-stream"]
  ];
  for (const [path, type] of expected) {
    const reply = await ask(path, host);
    assert.equal(reply.status, 200, path);
    assert.equal(reply.headers["content-type"], type, path);
  }
  assert.equal((await ask("/smoke-page.html?case=1#x", host)).status, 200, "a query is not part of the file name");
});

test("the Host check, on its own", () => {
  assert.equal(hostAllowed("localhost:8000", 8000), true);
  assert.equal(hostAllowed("a.b.localhost:8001", 8001), true);
  assert.equal(hostAllowed("localhost:8001", 8000), false, "another port");
  assert.equal(hostAllowed("localhost", 8000), false, "no port");
  assert.equal(hostAllowed("[::1]:8000", 8000), false);
  assert.equal(hostAllowed(undefined, 8000), false);
  assert.equal(hostAllowed("localhost:8000 ", 8000), false);
});

// A file that can't be read is answered with 500, and the server keeps
// serving: an error never stops it.
test("an unreadable file gets 500, and the next request is still served", async () => {
  const root = mkdtempSync(join(tmpdir(), "serve-test-"));
  writeFileSync(join(root, "locked.html"), "<p>locked</p>");
  writeFileSync(join(root, "open.html"), "<p>open</p>");
  chmodSync(join(root, "locked.html"), 0o000);
  const other = await startServer({ root, port: 0, quiet: true });
  const otherPort = other.address().port;
  const get = (path) =>
    new Promise((resolve, reject) => {
      http.get({ host: "127.0.0.1", port: otherPort, path, headers: { Host: `localhost:${otherPort}` } }, (response) => {
        response.resume();
        response.on("end", () => resolve(response.statusCode));
      }).on("error", reject);
    });
  try {
    assert.equal(await get("/locked.html"), 500);
    assert.equal(await get("/open.html"), 200);
  } finally {
    other.close();
    chmodSync(join(root, "locked.html"), 0o600);
    rmSync(root, { recursive: true, force: true });
  }
});
