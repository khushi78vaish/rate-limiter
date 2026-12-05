// The API gateway.
// Every request: client -> rate limit check -> proxy to backend.

const express = require("express");
const { createProxyMiddleware } = require("http-proxy-middleware");
const { RateLimiter } = require("./algorithms/tokenBucket");
const { rateLimit } = require("./middleware/rateLimit");

// createApp is a function (not top-level code) so tests can build
// a gateway with their own settings and without opening a real port.
function createApp({
  backendUrl = "http://localhost:4000",
  capacity = 10,
  refillRate = 5,
} = {}) {
  const app = express();
  const limiter = new RateLimiter(capacity, refillRate);

  // The gateway's own health check is NOT rate limited,
  // so monitoring tools can always reach it.
  app.get("/health", (req, res) => res.json({ status: "ok" }));

  // Everything else: check the limit first, then forward to the backend.
  app.use(rateLimit(limiter, { limit: capacity }));
  app.use(createProxyMiddleware({ target: backendUrl, changeOrigin: true }));

  return app;
}

module.exports = { createApp };

// ---------- Run with `npm start` ----------
if (require.main === module) {
  const port = process.env.PORT || 3000;
  const backendUrl = process.env.BACKEND_URL || "http://localhost:4000";

  createApp({ backendUrl }).listen(port, () => {
    console.log(`Gateway listening on http://localhost:${port}`);
    console.log(`Forwarding to backend at ${backendUrl}`);
  });
}