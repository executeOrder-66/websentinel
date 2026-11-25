// Tests for tests/serve.js, the fixtures' server (decision 0018 §3; Lesson
// 11.1.1 §4). Each test starts it on a free port and talks to it over the
// network, as a browser would.
//
// Run with: node --test "tests/**/*.test.js"

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { mkdtempSync, writeFileSync, chmodSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startServer, hostAllowed, ROUTES, routeProblems, redirectAllowed, LAB_FILES, labFileProblems } from "./serve.js";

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

// Decision 0018 §4, step 1 (Lesson 11.2.1 §5): the short-looking routes.
test("each short-looking route redirects to its fixed address, whatever the request asks", async () => {
  const host = `go.localhost:${port}`;
  for (const [route, { redirect }] of Object.entries(ROUTES).filter(([, entry]) => entry.redirect)) {
    const reply = await ask(route, host);
    assert.equal(reply.status, 302, route);
    assert.equal(reply.headers.location, redirect, route);
    assert.equal(reply.headers["cache-control"], "no-store", route);
    assert.equal(reply.body, "", route);
  }
  assert.equal((await ask("/s/a1?next=http://evil.test/", host)).headers.location, ROUTES["/s/a1"].redirect, "a query changes nothing");
  assert.equal((await ask("/s/a3", host)).headers.location, "/s/a4", "the first of two hops stays on the short host");
  assert.equal((await ask("/s/a1", host, "HEAD")).status, 302);
  assert.equal((await ask("/s/a1", `localhost:${port}`)).status, 302, "a route answers on this page's own host too (s5)");
});

test("the direct route serves the landing page, and routes keep the Host and method checks", async () => {
  const direct = await ask("/s/a5", `go.localhost:${port}`);
  assert.equal(direct.status, 200);
  assert.equal(direct.headers["content-type"], "text/html; charset=utf-8");
  assert.match(direct.body, /<h1>Link landing page<\/h1>/);
  assert.equal((await ask("/s/a1", `evil.test:${port}`)).status, 403);
  assert.equal((await ask("/s/a1", `go.localhost:${port}`, "POST")).status, 405);
  for (const notRoute of ["/s/a1/", "/s/A1", "/s/%61%31", "/s/a6"]) {
    assert.equal((await ask(notRoute, `go.localhost:${port}`)).status, 404, notRoute);
  }
});

test("a route table is refused when a target leaves this machine", async () => {
  assert.deepEqual(routeProblems(ROUTES), []);
  const backslash = String.fromCharCode(92);
  const refused = [
    "https://example.com/",
    "//example.com/x",
    `/${backslash}example.com`,
    "http://127.0.0.1.example.com/",
    "javascript:void(0)",
    "http://localhost.evil.com/",
    "http://evil.test:8000/",
    "http://go.localhost.test/",
    "http://localhost/x",
    "http://localhost:9000/x",
    "http://user@localhost:8000/",
    "HTTP://LOCALHOST:8000/x",
    "https://localhost:8000/x",
    "",
    null
  ];
  for (const target of refused) assert.equal(redirectAllowed(target), false, String(target));
  for (const target of ["/s/a4", "/", "http://localhost:8000/links-landing.html", "http://elsewhere.localhost:8001/links-landing.html", "http://127.0.0.1:8001/x"]) {
    assert.equal(redirectAllowed(target), true, target);
  }
  for (const table of [
    { "/x": { serve: "../serve.js" } },
    { "/x": { serve: "files/setup" } },
    { x: { redirect: "/" } },
    { "//x": { redirect: "/" } },
    { "/x": {} },
    { "/x": { redirect: "/", serve: "links-landing.html" } }
  ]) {
    assert.equal(routeProblems(table).length, 1, JSON.stringify(table));
  }
  // A server that starts by mistake is closed, so the test fails rather than
  // hangs.
  const attempt = startServer({ port: 0, quiet: true, routes: { "/bad": { redirect: "https://example.com/" } } });
  await assert.rejects(attempt.then((started) => started.close()), /isn't this machine/);
});

// Decision 0018 §4, step 5 (Lesson 11.2.5 §5): download names for the frame
// and download states. The repository holds no file with a program's name, so
// each name serves the one stored text file.
const STORED_TEXT = readFileSync(new URL("./fixtures/files/sample.txt", import.meta.url), "latin1");

test("each download name serves the stored text, with the type its own name gives", async () => {
  const types = {
    "/lab/lab-report.pdf": "application/pdf",
    "/lab/lab-report.pdf.exe": "application/x-msdownload",
    "/lab/lab-setup.exe": "application/x-msdownload",
    "/lab/lab-disk.iso": "application/x-iso9660-image",
    "/lab/lab-photo.jpg.iso": "application/x-iso9660-image"
  };
  assert.deepEqual(Object.keys(LAB_FILES).sort(), Object.keys(types).sort());
  assert.match(STORED_TEXT, /^WebSentinel download fixture: /);

  for (const host of [`localhost:${port}`, `elsewhere.localhost:${port}`]) {
    for (const [name, type] of Object.entries(types)) {
      const reply = await ask(name, host);
      assert.equal(reply.status, 200, name);
      assert.equal(reply.headers["content-type"], type, name);
      assert.equal(reply.headers["cache-control"], "no-store", name);
      assert.equal(reply.body, STORED_TEXT, name);
      assert.equal(reply.headers["content-length"], String(STORED_TEXT.length), name);
    }
  }
  const head = await ask("/lab/lab-report.pdf.exe", `localhost:${port}`, "HEAD");
  assert.equal(head.status, 200);
  assert.equal(head.body, "");
  assert.equal(head.headers["content-type"], "application/x-msdownload");
  assert.equal((await ask("/lab/lab-report.pdf.exe?x=1#y", `localhost:${port}`)).body, STORED_TEXT, "a query changes nothing");
});

test("a download name keeps the Host and method checks, and no other name under /lab/ is served", async () => {
  assert.equal((await ask("/lab/lab-setup.exe", `evil.test:${port}`)).status, 403);
  assert.equal((await ask("/lab/lab-setup.exe", `localhost:${port}`, "POST")).status, 405);
  for (const notName of ["/lab/", "/lab/lab-setup.EXE", "/lab/lab-setup.exe/", "/lab/lab-setup", "/lab/%6Cab-setup.exe", "/lab/other.exe", "/lab/../lab/lab-setup.exe/x", "/files/lab-setup.exe"]) {
    assert.equal((await ask(notName, `localhost:${port}`)).status, 404, notName);
  }
});

test("a download-name table is refused unless every name is under /lab/ and every target is a stored text file", async () => {
  assert.deepEqual(labFileProblems(LAB_FILES), []);
  for (const target of Object.values(LAB_FILES)) {
    assert.match(readFileSync(new URL(`./fixtures/${target}`, import.meta.url), "utf8"), /^WebSentinel download fixture: [^\n]*\n$/, target);
  }
  for (const table of [
    { "/lab/x.exe": "../serve.js" },
    { "/lab/x.exe": "files/setup" },
    { "/lab/x.exe": "files/sample.mp4" },
    { "/lab/x.exe": "smoke-page.html" },
    { "/lab/x.exe": "files/../serve.txt" },
    { "/files/x.exe": "files/sample.txt" },
    { "//lab/x.exe": "files/sample.txt" },
    { "/lab/x": "files/sample.txt" },
    { "/lab/X.exe": "files/sample.txt" },
    { "/lab/a/x.exe": "files/sample.txt" },
    { "/lab/x.exe": 7 }
  ]) {
    assert.equal(labFileProblems(table).length, 1, JSON.stringify(table));
  }
  const attempt = startServer({ port: 0, quiet: true, labFiles: { "/lab/x.exe": "../serve.js" } });
  await assert.rejects(attempt.then((started) => started.close()), /isn't a stored text file/);
});
