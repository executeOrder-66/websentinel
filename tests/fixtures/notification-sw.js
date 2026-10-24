// The notification fixture's service worker (decision 0011 §8). A push
// subscription needs an active one; this one handles nothing. It's
// registered with a scope no fixture page uses, so it never sits between a
// page and the server.
self.addEventListener("install", () => self.skipWaiting());
