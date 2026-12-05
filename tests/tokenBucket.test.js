// Tests for the in-memory token bucket.
// Uses Node's built-in test runner (no extra packages needed).
// We fake the clock so tests are instant and never flaky.

const { test, beforeEach, afterEach, mock } = require("node:test");
const assert = require("node:assert");
const { TokenBucket, RateLimiter } = require("../src/algorithms/tokenBucket");

beforeEach(() => {
  mock.timers.enable({ apis: ["Date"], now: 0 });
});

afterEach(() => {
  mock.timers.reset();
});

test("allows a burst up to capacity, then rejects", () => {
  const bucket = new TokenBucket(10, 5);
  const results = Array.from({ length: 20 }, () => bucket.allowRequest());

  assert.strictEqual(results.filter(Boolean).length, 10);
  assert.strictEqual(results.filter((r) => !r).length, 10);
});

test("refills tokens based on elapsed time", () => {
  const bucket = new TokenBucket(10, 5);
  for (let i = 0; i < 10; i++) bucket.allowRequest(); // empty it

  mock.timers.tick(1000); // 1 second later -> 5 tokens back

  let allowed = 0;
  for (let i = 0; i < 10; i++) if (bucket.allowRequest()) allowed++;
  assert.strictEqual(allowed, 5);
});

test("never refills beyond capacity", () => {
  const bucket = new TokenBucket(10, 5);
  mock.timers.tick(60_000); // a whole minute idle

  let allowed = 0;
  for (let i = 0; i < 20; i++) if (bucket.allowRequest()) allowed++;
  assert.strictEqual(allowed, 10);
});

test("partial refill: 0.5s at 5 tokens/sec gives 2 whole tokens", () => {
  const bucket = new TokenBucket(10, 5);
  for (let i = 0; i < 10; i++) bucket.allowRequest();

  mock.timers.tick(500); // 2.5 tokens -> only 2 usable

  let allowed = 0;
  for (let i = 0; i < 5; i++) if (bucket.allowRequest()) allowed++;
  assert.strictEqual(allowed, 2);
});

test("each user gets an independent bucket", () => {
  const limiter = new RateLimiter(3, 1);
  for (let i = 0; i < 3; i++) limiter.allowRequest("user-A");

  assert.strictEqual(limiter.allowRequest("user-A"), false);
  assert.strictEqual(limiter.allowRequest("user-B"), true);
});