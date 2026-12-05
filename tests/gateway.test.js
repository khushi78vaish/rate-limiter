// Integration tests: start a real backend and a real gateway on random
// free ports, send real HTTP requests, check what comes back.

const { test, before, after } = require("node:test");
const assert = require("node:assert");
const { createBackend } = require("../services/backend");
const { createApp } = require("../src/server");

let backendServer, gatewayServer, base;

before(async () => {
  backendServer = createBackend().listen(0); // port 0 = pick any free port
  const backendUrl = `http://localhost:${backendServer.address().port}`;

  // Small bucket and slow refill so the tests are predictable.
  gatewayServer = createApp({ backendUrl, capacity: 3, refillRate: 0.5 }).listen(0);
  base = `http://localhost:${gatewayServer.address().port}`;
});

after(() => {
  gatewayServer.close();
  backendServer.close();
});

const get = (path, user) =>
  fetch(base + path, { headers: user ? { "x-user-id": user } : {} });

test("forwards allowed requests to the backend", async () => {
  const res = await get("/api/hello", "forward-user");
  assert.strictEqual(res.status, 200);
  const body = await res.json();
  assert.strictEqual(body.message, "Hello from the backend!");
});

test("returns 429 with Retry-After once the bucket is empty", async () => {
  const statuses = [];
  let last;
  for (let i = 0; i < 5; i++) {
    last = await get("/api/hello", "burst-user");
    statuses.push(last.status);
  }

  assert.deepStrictEqual(statuses, [200, 200, 200, 429, 429]);
  // Refill is 0.5 tokens/sec, so the next token is about 2 seconds away.
  assert.strictEqual(last.headers.get("retry-after"), "2");
  assert.strictEqual(last.headers.get("x-ratelimit-remaining"), "0");
  assert.strictEqual((await last.json()).error, "Too Many Requests");
});

test("one user being blocked does not affect another", async () => {
  for (let i = 0; i < 5; i++) await get("/api/hello", "heavy-user");

  const blocked = await get("/api/hello", "heavy-user");
  const other = await get("/api/hello", "light-user");

  assert.strictEqual(blocked.status, 429);
  assert.strictEqual(other.status, 200);
});

test("health check is never rate limited", async () => {
  for (let i = 0; i < 10; i++) {
    const res = await get("/health", "health-user");
    assert.strictEqual(res.status, 200);
  }
});