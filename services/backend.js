// A dummy backend service for the gateway to protect.
// It has no rate limiting of its own: that's the gateway's job.

const express = require("express");

function createBackend() {
  const app = express();

  app.get("/api/hello", (req, res) => {
    res.json({ message: "Hello from the backend!", time: new Date().toISOString() });
  });

  app.get("/api/users/:id", (req, res) => {
    res.json({ id: req.params.id, name: `User ${req.params.id}` });
  });

  return app;
}

module.exports = { createBackend };

// ---------- Run with `npm run backend` ----------
if (require.main === module) {
  const port = process.env.PORT || 4000;
  createBackend().listen(port, () => {
    console.log(`Backend listening on http://localhost:${port}`);
  });
}