// The test fixtures' server (decision 0018 §3; Lesson 11.1.1 §4, "Test Page
// Organization", and Lesson 11.2.1 §5). Run from the repository's root:
//
//   node tests/serve.js
//
// It serves tests/fixtures/ to this machine only:
//   - on 127.0.0.1, port 8000, and port 8001 as a second origin;
//   - only to a Host of localhost, 127.0.0.1 or a name ending in .localhost,
//     with this listener's port. Anything else gets 403, whatever the method,
//     so a page that points a hostile name at this machine is refused (the
//     lesson's DNS-rebinding defence). The lesson's Python server answered a
//     POST with 501 before checking the Host (Lesson 11.2.4 §1); this one
//     checks first;
//   - files inside tests/fixtures/ only, never a directory listing;
//   - GET and HEAD only: any other method gets 405;
//   - every answer with Cache-Control: no-store, so a request the browser
//     makes always reaches this log (Lesson 11.2.1 §7);
//   - the content types Python's http.server sends for these files, so a
//     fixture behaves as it did under `python3 -m http.server`, with a UTF-8
//     charset added to text types;
//   - a fixed table of short-looking addresses (ROUTES, below) for the link
//     pages;
//   - a fixed table of download names (LAB_FILES, below) for the frame and
//     download states.
// Each request is logged on stderr: the port, the Host, the request line and
// the status.

import http from "node:http";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const FIXTURES = path.resolve(fileURLToPath(new URL("./fixtures/", import.meta.url)));
export const PORTS = [8000, 8001];

const TYPES = new Map([
  [".html", "text/html; charset=utf-8"],
  [".js", "text/javascript; charset=utf-8"],
  [".css", "text/css; charset=utf-8"],
  [".md", "text/markdown; charset=utf-8"],
  [".txt", "text/plain; charset=utf-8"],
  [".json", "application/json"],
  [".gif", "image/gif"],
  [".jpg", "image/jpeg"],
  [".jpeg", "image/jpeg"],
  [".png", "image/png"],
  [".mp4", "video/mp4"],
  [".pdf", "application/pdf"],
  [".zip", "application/zip"],
  [".exe", "application/x-msdownload"],
  [".iso", "application/x-iso9660-image"]
]);
const UNKNOWN_TYPE = "application/octet-stream";

// Short-looking addresses for the link pages (decision 0018 §4, step 1;
// Lesson 11.2.1 §5, "Shortened URL Simulation"), on any name this server
// answers, such as go.localhost. Each path either redirects (302) to a
// fixed address, or serves a fixture file directly. The table is literal
// text: a Location is never built from the request, so nothing a page sends
// can make this server redirect elsewhere. startServer() refuses a table
// with a target off this machine. No real shortening service is used or
// imitated.
export const ROUTES = Object.freeze({
  "/s/a1": { redirect: "http://elsewhere.localhost:8001/links-landing.html" },
  "/s/a2": { redirect: "http://localhost:8000/links-landing.html" },
  "/s/a3": { redirect: "/s/a4" },
  "/s/a4": { redirect: "http://elsewhere.localhost:8001/links-landing.html" },
  "/s/a5": { serve: "links-landing.html" }
});

// Download names for the frame and download states (decision 0018 §4, step 5;
// Lesson 11.2.5 §5). The states need links and frames whose address ends in
// ".pdf.exe", ".exe", ".iso" and the like, so a scan has a name to read. The
// repository holds no file with such a name (tests/download-page.test.js
// refuses one in files/), so each name here serves one stored plain-text file
// instead. The type is the name's, as Python's http.server guessed it from the
// name, so the browser treats the answer as the kind of file the name says; the
// body is always the stored text. The table is literal and fixed: a name the
// request makes up gets 404, and startServer() refuses a table that names
// anything but a stored text file. No real program, archive or script is
// served, and never opened by this server.
export const LAB_FILES = Object.freeze({
  "/lab/lab-report.pdf": "files/sample.txt",
  "/lab/lab-report.pdf.exe": "files/sample.txt",
  "/lab/lab-setup.exe": "files/sample.txt",
  "/lab/lab-disk.iso": "files/sample.txt",
  "/lab/lab-photo.jpg.iso": "files/sample.txt"
});

// A path on this server: one slash, never two ("//host" is another server),
// and no backslash, which a browser reads as a slash.
const SAME_SERVER_PATH = /^\/(?!\/)[A-Za-z0-9._~/-]*$/;
const FIXTURE_PAGE = /^[a-z0-9-]+\.html$/;

// "name:port", the port this listener's, the name this machine's.
export function hostAllowed(header, port) {
  const match = typeof header === "string" ? /^([a-z0-9.-]+):([0-9]{1,5})$/i.exec(header) : null;
  if (match === null || Number(match[2]) !== port) return false;
  const name = match[1].toLowerCase().replace(/\.$/, "");
  return name === "localhost" || name === "127.0.0.1" || name.endsWith(".localhost");
}

// Whether a redirect target stays on this machine: a path on this server, or
// an http: address, written as the browser writes it, whose name and port
// this server answers.
export function redirectAllowed(target) {
  if (typeof target !== "string") return false;
  if (SAME_SERVER_PATH.test(target)) return true;
  let url;
  try {
    url = new URL(target);
  } catch {
    return false;
  }
  const port = Number(url.port);
  return url.protocol === "http:" && url.href === target && url.username === "" && PORTS.includes(port) && hostAllowed(url.host, port);
}

// What's wrong with a route table: [] when every route is a path on this
// server that either redirects on this machine or serves a fixture page.
export function routeProblems(routes) {
  return Object.entries(routes).flatMap(([routePath, route]) => {
    const kinds = Object.keys(route ?? {});
    if (!SAME_SERVER_PATH.test(routePath)) return [`Route ${routePath} isn't a path on this server`];
    if (kinds.length !== 1 || !["redirect", "serve"].includes(kinds[0])) return [`Route ${routePath} needs a redirect or a page to serve`];
    if (kinds[0] === "redirect" && !redirectAllowed(route.redirect)) {
      return [`Route ${routePath} redirects to ${JSON.stringify(route.redirect)}, which isn't this machine`];
    }
    if (kinds[0] === "serve" && !FIXTURE_PAGE.test(route.serve)) return [`Route ${routePath} serves ${JSON.stringify(route.serve)}, which isn't a fixture page`];
    return [];
  });
}

// What's wrong with a download-name table: [] when every name is a path under
// /lab/ and every target is a stored text file in files/.
export function labFileProblems(files) {
  return Object.entries(files).flatMap(([name, target]) => {
    if (!/^\/lab\/[a-z0-9-]+(\.[a-z0-9]+)+$/.test(name)) return [`Download name ${name} isn't a name under /lab/`];
    if (typeof target !== "string" || !/^files\/[A-Za-z0-9_-]+(\.[A-Za-z0-9_-]+)*\.txt$/.test(target)) {
      return [`Download name ${name} serves ${JSON.stringify(target)}, which isn't a stored text file in files/`];
    }
    return [];
  });
}

// The file a request path names inside `root`, or null.
export async function resolveFile(root, requestPath) {
  let decoded;
  try {
    decoded = decodeURIComponent(requestPath.split(/[?#]/)[0]);
  } catch {
    return null;
  }
  if (!decoded.startsWith("/") || decoded.includes("\0") || decoded.includes("\\")) return null;
  const target = path.resolve(root, `.${decoded}`);
  if (!target.startsWith(root + path.sep)) return null;
  try {
    return (await stat(target)).isFile() ? target : null;
  } catch {
    return null;
  }
}

function log(port, request, status) {
  const host = request.headers.host ?? "(none)";
  process.stderr.write(`${new Date().toISOString()} ${port} Host=${host} "${request.method} ${request.url} HTTP/${request.httpVersion}" ${status}\n`);
}

function answer(response, status, headers = {}, body = "") {
  response.writeHead(status, { "Cache-Control": "no-store", ...headers });
  response.end(body);
}

export function createHandler(root, port, { quiet = false, routes = ROUTES, labFiles = LAB_FILES } = {}) {
  return async (request, response) => {
    let status;
    const requestPath = request.url.split(/[?#]/)[0];
    const route = Object.hasOwn(routes, requestPath) ? routes[requestPath] : null;
    const labFile = Object.hasOwn(labFiles, requestPath) ? labFiles[requestPath] : null;
    if (!hostAllowed(request.headers.host, port)) {
      status = 403;
      answer(response, status, { "Content-Type": "text/plain; charset=utf-8" }, "Host not allowed\n");
    } else if (request.method !== "GET" && request.method !== "HEAD") {
      status = 405;
      answer(response, status, { Allow: "GET, HEAD", "Content-Type": "text/plain; charset=utf-8" }, "Method not allowed\n");
    } else if (route?.redirect) {
      status = 302;
      answer(response, status, { Location: route.redirect, "Content-Length": 0 });
    } else {
      // A file can go between the check and the read; an error answers 500
      // rather than stopping the server.
      try {
        const file = route ? path.join(root, route.serve) : labFile ? path.join(root, labFile) : await resolveFile(root, request.url);
        if (file === null) {
          status = 404;
          answer(response, status, { "Content-Type": "text/plain; charset=utf-8" }, "Not found\n");
        } else {
          const body = await readFile(file);
          // A download name has the type its own name gives; the body is the stored text.
          const type = TYPES.get(path.extname(labFile ? requestPath : file).toLowerCase()) ?? UNKNOWN_TYPE;
          status = 200;
          answer(response, status, { "Content-Type": type, "Content-Length": body.length }, request.method === "HEAD" ? "" : body);
        }
      } catch {
        status = 500;
        answer(response, status, { "Content-Type": "text/plain; charset=utf-8" }, "Server error\n");
      }
    }
    if (!quiet) log(port, request, status);
  };
}

// A listener on 127.0.0.1. Port 0 picks a free one (the tests use it); the
// handler is told the port actually bound. A route or download-name table
// with a problem is refused before anything listens.
export function startServer({ root = FIXTURES, port, quiet = false, routes = ROUTES, labFiles = LAB_FILES }) {
  return new Promise((resolve, reject) => {
    const problems = [...routeProblems(routes), ...labFileProblems(labFiles)];
    if (problems.length > 0) {
      reject(new Error(problems.join("; ")));
      return;
    }
    const server = http.createServer();
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => {
      server.on("request", createHandler(root, server.address().port, { quiet, routes, labFiles }));
      resolve(server);
    });
  });
}

async function main() {
  try {
    await Promise.all(PORTS.map((port) => startServer({ port })));
  } catch (error) {
    const hint = error.code === "EADDRINUSE" ? ` Is another server using port ${PORTS.join(" or ")}?` : "";
    process.stderr.write(`Couldn't start: ${error.message}.${hint}\n`);
    process.exit(1);
  }
  process.stdout.write(
    `Serving tests/fixtures/ on http://localhost:${PORTS[0]}/ and http://localhost:${PORTS[1]}/, to this machine only. Ctrl+C to stop.\n`
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
