import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";

const DEFAULT_GOOGLE_CHAT_WEBHOOK_URL = "https://chat.googleapis.com/v1/spaces/AAQAkJ1wo54/messages?key=AIzaSyDdI0hCZtE6vySjMm-WEfRq3CPzqKqqsHI&token=ilUMo15kYUs0WqZZruUUyi-uo_chTWNfv3ar9kipxFM";
const DEFAULT_SUPERVISOR_WEBHOOK = "https://chat.googleapis.com/v1/spaces/AAQAZWpi318/messages?key=AIzaSyDdI0hCZtE6vySjMm-WEfRq3CPzqKqqsHI&token=40vCLoUW2NTop_xoNLXlk6zE66Ey3NW3tMn7Rq2QrBs";

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Let Express parse JSON payloads up to 30mb (for attachments and signature images)
  app.use(express.json({ limit: "30mb" }));
  app.use(express.urlencoded({ extended: true, limit: "30mb" }));

  // API Route: Send to Google Chat
  app.post("/api/chat-webhook", async (req, res) => {
    try {
      const { text } = req.body;
      if (!text) {
        return res.status(400).json({ success: false, error: "Text content is required" });
      }

      const webhookUrl = process.env.GOOGLE_CHAT_WEBHOOK_URL || DEFAULT_GOOGLE_CHAT_WEBHOOK_URL;
      const response = await fetch(webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });

      const responseCode = response.status;
      const responseText = await response.text();

      if (response.ok) {
        res.json({ success: true, response: responseText });
      } else {
        res.status(responseCode).json({ success: false, error: `HTTP ${responseCode}: ${responseText}` });
      }
    } catch (error: any) {
      console.error("Error forwarding to Google Chat:", error);
      res.status(500).json({ success: false, error: error.toString() });
    }
  });

  // API Route: Send Supervisor Alert
  app.post("/api/supervisor-webhook", async (req, res) => {
    try {
      const { text } = req.body;
      if (!text) {
        return res.status(400).json({ success: false, error: "Text content is required" });
      }

      const webhookUrl = process.env.SUPERVISOR_WEBHOOK || DEFAULT_SUPERVISOR_WEBHOOK;
      const response = await fetch(webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });

      const responseCode = response.status;
      const responseText = await response.text();

      if (response.ok) {
        res.json({ success: true, response: responseText });
      } else {
        res.status(responseCode).json({ success: false, error: `HTTP ${responseCode}: ${responseText}` });
      }
    } catch (error: any) {
      console.error("Error forwarding to Supervisor Webhook:", error);
      res.status(500).json({ success: false, error: error.toString() });
    }
  });

  // Health check endpoint
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok" });
  });

  // Vite integration for development or static file serving for production
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
