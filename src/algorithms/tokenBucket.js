// Token Bucket rate limiter (in-memory version)
// Each bucket holds up to `capacity` tokens and refills at `refillRate` tokens/second.
// Every request consumes one token. No tokens left = request rejected.

class TokenBucket {
  constructor(capacity, refillRate) {
    this.capacity = capacity;       // max tokens the bucket can hold (max burst size)
    this.refillRate = refillRate;   // tokens added per second
    this.tokens = capacity;         // start full
    this.lastRefillTime = Date.now();
  }

  // Lazy refill: instead of a timer adding tokens every second,
  // we calculate how many tokens *should* have been added since the last check.
  refill() {
    const now = Date.now();
    const elapsedSeconds = (now - this.lastRefillTime) / 1000;
    const tokensToAdd = elapsedSeconds * this.refillRate;

    this.tokens = Math.min(this.capacity, this.tokens + tokensToAdd);
    this.lastRefillTime = now;
  }

  // Like allowRequest(), but also tells the caller how many tokens are left
  // and, when rejected, how many seconds until one token is available.
  // The gateway needs this for the Retry-After header.
  consume() {
    this.refill();

    if (this.tokens >= 1) {
      this.tokens -= 1;
      return { allowed: true, remaining: Math.floor(this.tokens), retryAfter: 0 };
    }

    const secondsUntilNextToken = (1 - this.tokens) / this.refillRate;
    return { allowed: false, remaining: 0, retryAfter: secondsUntilNextToken };
  }

  allowRequest() {
    return this.consume().allowed;
  }
}

// One bucket per user, so one heavy user can't use up everyone's limit.
class RateLimiter {
  constructor(capacity, refillRate) {
    this.capacity = capacity;
    this.refillRate = refillRate;
    this.buckets = new Map(); // userId -> TokenBucket
  }

  check(userId) {
    if (!this.buckets.has(userId)) {
      this.buckets.set(userId, new TokenBucket(this.capacity, this.refillRate));
    }
    return this.buckets.get(userId).consume();
  }

  allowRequest(userId) {
    return this.check(userId).allowed;
  }
}

module.exports = { TokenBucket, RateLimiter };

// ---------- Demo: run with `node tokenBucket.js` ----------
if (require.main === module) {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  (async () => {
    const limiter = new RateLimiter(10, 5); // burst of 10, refills 5 tokens/sec

    console.log("Test 1: 20 instant requests from user-A (capacity 10)");
    let allowed = 0, rejected = 0;
    for (let i = 0; i < 20; i++) {
      limiter.allowRequest("user-A") ? allowed++ : rejected++;
    }
    console.log(`  Allowed: ${allowed}, Rejected: ${rejected}`);

    console.log("\nTest 2: wait 1 second (5 tokens should refill), send 10 more");
    await sleep(1000);
    allowed = 0; rejected = 0;
    for (let i = 0; i < 10; i++) {
      limiter.allowRequest("user-A") ? allowed++ : rejected++;
    }
    console.log(`  Allowed: ${allowed}, Rejected: ${rejected}`);

    console.log("\nTest 3: user-B is unaffected by user-A's usage");
    allowed = 0;
    for (let i = 0; i < 10; i++) {
      if (limiter.allowRequest("user-B")) allowed++;
    }
    console.log(`  user-B allowed: ${allowed} of 10`);
  })();
}