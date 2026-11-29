import express from "express";
import cors from "cors";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(
    cors({
        origin: process.env.CLIENT_URL || "http://localhost:3000",
        credentials: true,
    })
);

app.use(express.json());

// Health check
app.get("/api/health", (req, res) => {
    res.status(200).json({
        success: true,
        message: "Maggie API is running!",
    });
});

// Start server
const server = app.listen(PORT, () => {
    console.log(`Maggie API running on http://localhost:${PORT}`);
});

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
