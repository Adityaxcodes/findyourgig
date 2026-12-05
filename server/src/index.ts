import "dotenv/config";
import express from "express";
import cors from "cors";
import authRouter from "./routes/auth.js";
import usersRouter from "./routes/users.js";
import gigsRouter from "./routes/gigs.js";
import conversationsRouter from "./routes/conversations.js";
import locationsRouter from "./routes/locations.js";
import reviewsRouter from "./routes/reviews.js";
import safetyRouter from "./routes/safety.js";
import { expirePastGigs } from "./controllers/gigsController.js";

const app = express();
const PORT = process.env.PORT || 5001;

// Middleware
app.use(
  cors({
    origin: process.env.CLIENT_URL || "http://localhost:3000",
    credentials: true,
  })
);

app.use(express.json({ limit: "16kb" }));

// Health check
app.get("/api/health", (_req, res) => {
  res.status(200).json({
    success: true,
    message: "FindYourGig API is running!",
  });
});

// Auth & Profile routes
app.use("/api/auth", authRouter);

// User profile routes
app.use("/api/users", usersRouter);

// Gig routes
app.use("/api/gigs", gigsRouter);

// Conversation & chat routes
app.use("/api/conversations", conversationsRouter);

// Location autocomplete & reverse-geocode routes
app.use("/api/locations", locationsRouter);

// Mutual ratings & reviews routes
app.use("/api/reviews", reviewsRouter);

// Basic safety (block & report) routes
app.use("/api/safety", safetyRouter);

// 404 handler
app.use((_req, res) => {
  res.status(404).json({
    success: false,
    error: "Endpoint not found.",
  });
});

// Global error handler
app.use(
  (
    err: Error,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction
  ) => {
    console.error("Unhandled server error:", err);
    res.status(500).json({
      success: false,
      error: "Internal server error.",
    });
  }
);

// Start server
const server = app.listen(PORT, () => {
  console.log(`FindYourGig API running on http://localhost:${PORT}`);
});

// Scheduled expiry task: transition OPEN gigs past their work-date expiry to EXPIRED
const EXPIRY_CHECK_INTERVAL_MS = 5 * 60 * 1000;
setInterval(() => {
  expirePastGigs().catch((err) => {
    console.error("Scheduled gig expiry task error:", err);
  });
}, EXPIRY_CHECK_INTERVAL_MS).unref();

server.on("error", (err: NodeJS.ErrnoException) => {
  if (err.code === "EADDRINUSE") {
    console.error(`\n❌ Error: Port ${PORT} is already in use.`);
    if (String(PORT) === "5000") {
      console.error(
        "💡 Note: macOS AirPlay Receiver occupies port 5000 by default.\n" +
          "   You can either change PORT in server/.env (e.g. PORT=5001)\n" +
          "   or disable AirPlay Receiver: System Settings -> General -> AirDrop & AirPlay -> AirPlay Receiver.\n"
      );
    }
  } else {
    console.error("Server error:", err);
  }
});
