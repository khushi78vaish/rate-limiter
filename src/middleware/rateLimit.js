// Express middleware that applies a rate limiter to every request.
// The limiter is passed in, so later we can swap the in-memory
// token bucket for the Redis version without touching this file.

// Who is making the request? Use the X-User-Id header if present
// (handy for testing), otherwise fall back to the client's IP address.
function identifyClient(req) {
  return req.get("x-user-id") || req.ip;
}

function rateLimit(limiter, { limit }) {
  return (req, res, next) => {
    const clientId = identifyClient(req);
    const result = limiter.check(clientId);

    // Standard-ish headers so clients can see their budget.
    res.set("X-RateLimit-Limit", String(limit));
    res.set("X-RateLimit-Remaining", String(result.remaining));

    if (!result.allowed) {
      // Retry-After is in whole seconds, so round up (never tell them too early).
      const retryAfter = Math.ceil(result.retryAfter);
      res.set("Retry-After", String(retryAfter));
      return res.status(429).json({
        error: "Too Many Requests",
        message: `Rate limit exceeded. Try again in ${retryAfter}s.`,
        retryAfter,
      });
    }

    next();
  };
}

module.exports = { rateLimit, identifyClient };