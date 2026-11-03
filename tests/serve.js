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
//     charset added to text types.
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

// "name:port", the port this listener's, the name this machine's.
export function hostAllowed(header, port) {
  const match = typeof header === "string" ? /^([a-z0-9.-]+):([0-9]{1,5})$/i.exec(header) : null;
  if (match === null || Number(match[2]) !== port) return false;
  const name = match[1].toLowerCase().replace(/\.$/, "");
  return name === "localhost" || name === "127.0.0.1" || name.endsWith(".localhost");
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

export function createHandler(root, port, { quiet = false } = {}) {
  return async (request, response) => {
    let status;
    if (!hostAllowed(request.headers.host, port)) {
      status = 403;
      answer(response, status, { "Content-Type": "text/plain; charset=utf-8" }, "Host not allowed\n");
    } else if (request.method !== "GET" && request.method !== "HEAD") {
      status = 405;
      answer(response, status, { Allow: "GET, HEAD", "Content-Type": "text/plain; charset=utf-8" }, "Method not allowed\n");
    } else {
      // A file can go between the check and the read; an error answers 500
      // rather than stopping the server.
      try {
        const file = await resolveFile(root, request.url);
        if (file === null) {
          status = 404;
          answer(response, status, { "Content-Type": "text/plain; charset=utf-8" }, "Not found\n");
        } else {
          const body = await readFile(file);
          const type = TYPES.get(path.extname(file).toLowerCase()) ?? UNKNOWN_TYPE;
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
// handler is told the port actually bound.
export function startServer({ root = FIXTURES, port, quiet = false }) {
  return new Promise((resolve, reject) => {
    const server = http.createServer();
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => {
      server.on("request", createHandler(root, server.address().port, { quiet }));
      resolve(server);
    });
  });
}

async function main() {
  try {
    await Promise.all(PORTS.map((port) => startServer({ port })));
  } catch (error) {
    process.stderr.write(`Couldn't start: ${error.message}. Is another server using port ${PORTS.join(" or ")}?\n`);
    process.exit(1);
  }
  process.stdout.write(
    `Serving tests/fixtures/ on http://localhost:${PORTS[0]}/ and http://localhost:${PORTS[1]}/, to this machine only. Ctrl+C to stop.\n`
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
