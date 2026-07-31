import express from "express";
import { GoogleGenAI, Type } from "@google/genai";

const DEFAULT_GOOGLE_CHAT_WEBHOOK_URL = "https://chat.googleapis.com/v1/spaces/AAQAkJ1wo54/messages?key=AIzaSyDdI0hCZtE6vySjMm-WEfRq3CPzqKqqsHI&token=ilUMo15kYUs0WqZZruUUyi-uo_chTWNfv3ar9kipxFM";
const DEFAULT_SUPERVISOR_WEBHOOK = "https://chat.googleapis.com/v1/spaces/AAQAZWpi318/messages?key=AIzaSyDdI0hCZtE6vySjMm-WEfRq3CPzqKqqsHI&token=40vCLoUW2NTop_xoNLXlk6zE66Ey3NW3tMn7Rq2QrBs";
const DEFAULT_CS_ESCALATION_WEBHOOK_URL = "https://chat.googleapis.com/v1/spaces/AAQAvbdi2qE/messages?key=AIzaSyDdI0hCZtE6vySjMm-WEfRq3CPzqKqqsHI&token=p_LfkkDkz0whsfrHPTpuDKyjPwDqh87yqqC2pgVag40";

const app = express();

// Let Express parse JSON payloads up to 50mb (for attachments and signature images)
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ extended: true, limit: "50mb" }));

// CORS configuration for local-to-Vercel and iframe requests
app.use((req, res, next) => {
  res.header("Access-Control-Allow-Origin", "*");
  res.header("Access-Control-Allow-Headers", "Origin, X-Requested-With, Content-Type, Accept");
  res.header("Access-Control-Allow-Methods", "POST, GET, OPTIONS, PUT, DELETE");
  if (req.method === "OPTIONS") {
    return res.sendStatus(200);
  }
  next();
});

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

// API Route: Send Supervisor Alert (accepts singular and plural endpoint variants for maximum safety)
const handleSupervisorWebhook = async (req: express.Request, res: express.Response) => {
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
};

app.post("/api/supervisor-webhook", handleSupervisorWebhook);
app.post("/api/supervisor-webhooks", handleSupervisorWebhook);

// API Route: CS Rep Escalation Webhook Proxy
app.post("/api/cs-escalation-webhook", async (req, res) => {
  try {
    const { text } = req.body;
    if (!text) {
      return res.status(400).json({ success: false, error: "Text content is required" });
    }

    const webhookUrl = process.env.CS_ESCALATION_WEBHOOK_URL || DEFAULT_CS_ESCALATION_WEBHOOK_URL;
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
    console.error("Error forwarding to CS Escalation Google Chat:", error);
    res.status(500).json({ success: false, error: error.toString() });
  }
});

// API Route: Gmail Proxy to bypass browser CORS limits on Gmail REST API
app.post("/api/gmail-proxy", async (req, res) => {
  try {
    const { endpoint, method, body } = req.body;
    const authHeader = req.headers.authorization;

    if (!endpoint) {
      return res.status(400).json({ success: false, error: "Endpoint is required" });
    }

    if (!endpoint.startsWith("https://gmail.googleapis.com/")) {
      return res.status(400).json({ success: false, error: "Only gmail.googleapis.com requests can be proxied." });
    }

    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (authHeader) {
      headers["Authorization"] = authHeader;
    }

    const response = await fetch(endpoint, {
      method: method || "POST",
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });

    const responseStatus = response.status;
    const responseText = await response.text();

    if (responseStatus === 204 || !responseText) {
      return res.status(responseStatus).end();
    }

    try {
      const json = JSON.parse(responseText);
      res.status(responseStatus).json(json);
    } catch {
      res.status(responseStatus).send(responseText);
    }
  } catch (error: any) {
    console.error("Error in Gmail API proxy:", error);
    res.status(500).json({ success: false, error: error.toString() });
  }
});

// API Route: Proxy Call Recording Audio Streams to bypass Browser CORS blocks
app.get("/api/proxy-recording", async (req, res) => {
  try {
    const { url } = req.query;
    if (!url || typeof url !== "string") {
      return res.status(400).json({ success: false, error: "Recording URL is required" });
    }

    // Sanitize any spaces, commas, or control characters appended by spreadsheet column parser
    const cleanedUrl = url.trim()
      .replace(/[.,;:!?)\]}"']+$/, "")
      .replace(/\s+/g, "")
      .replace(/\u00A0/g, "");

    if (!cleanedUrl.startsWith("http://") && !cleanedUrl.startsWith("https://")) {
      return res.status(400).json({ success: false, error: "Invalid protocol. Only HTTP/HTTPS URLs are supported." });
    }

    console.log(`[Audio Proxy] Streaming recording: ${cleanedUrl}`);

    const response = await fetch(cleanedUrl, {
      headers: {
        "User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.0 Mobile/15E148 Safari/604.1",
        "Accept": "audio/mpeg, audio/*, */*"
      }
    });

    if (!response.ok) {
      throw new Error(`Failed to fetch audio stream: ${response.status} ${response.statusText}`);
    }

    const contentType = response.headers.get("content-type") || "audio/mpeg";
    res.setHeader("Content-Type", contentType);
    res.setHeader("Cache-Control", "public, max-age=86450");

    const arrayBuffer = await response.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    res.send(buffer);
  } catch (error: any) {
    console.error("[Audio Proxy] Error processing streaming request:", error);
    res.status(500).json({ success: false, error: error.message || String(error) });
  }
});

// API Route: AI AOO Performance Classification & Comparison Analysis
app.post("/api/ai-aoo-analysis", async (req, res) => {
  try {
    const { currentWeekFeedbacks, previousWeekFeedbacks, repName, department } = req.body;
    
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(400).json({
        success: false,
        error: "GEMINI_API_KEY environment variable is not configured. Please add the secret key in the Secrets / Settings panel of AI Studio."
      });
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });

    const formatFeedbacks = (list: any[]) => {
      if (!Array.isArray(list)) return [];
      return list.map(f => ({
        date: f.date || "N/A",
        tab: f.tabName || f.sheetName || "N/A",
        score: f.score || f.qaPassed || "N/A",
        leadId: f.leadId || "N/A",
        aoo: f.aoo || "N/A",
        comments: (f.feedbackText || f.qaFeedback || f.comments || "").substring(0, 150)
      }));
    };

    const currentFormatted = formatFeedbacks(currentWeekFeedbacks);
    const previousFormatted = formatFeedbacks(previousWeekFeedbacks);

    const prompt = `
You are an expert AI Performance and Quality Assurance (QA) Analyst. Analyze the Agent Order Outcome (AOO) records for representative ${repName || "Agent"} in the ${department || "Customer Retention"} department.
We have QA data from two periods:
1) Current Week (Searched/Selected Period):
${JSON.stringify(currentFormatted, null, 2)}

2) Previous Week (The preceding week):
${JSON.stringify(previousFormatted, null, 2)}

Identify all instances of Agent Order Outcomes (AOOs) in both weeks. Group and categorize them into clean, standardized categories of negative behaviors or indicators (e.g., Call Avoidance, Dead Air, Disposition Error, Compliance Failure, Lack of Pitch/Effort, Standard Saves Flow Deviation, Tone/De-escalation issue, etc.). If there are positive/satisfactory outcomes, you can also have a category like "Successful Save / Good Disposition" if appropriate, but focusing primarily on why calls failed or needed coaching (AOO issues).

For each standardized category, provide:
- Standardized Category Name (e.g. Call Avoidance)
- The Count of occurrences in the Current Week.
- The Count of occurrences in the Previous Week.
- Explanation: bulleted trends, behaviors, or improvements observed between the weeks.
- Examples: 2-3 specific short examples (with Lead ID if available).

Also provide a brief high-level summary paragraph of their performance trend, comparing the two weeks (e.g., "improvement in Call Avoidance, but regression on Dead Air..."), and 3-4 bulleted Coaching Directives for the Supervisor to action for this representative.

You MUST return a JSON response matching the following schema.
`;

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            categories: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  currentCount: { type: Type.INTEGER },
                  previousCount: { type: Type.INTEGER },
                  explanation: { type: Type.STRING },
                  examples: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING }
                  }
                },
                required: ["name", "currentCount", "previousCount", "explanation", "examples"]
              }
            },
            summary: { type: Type.STRING },
            coachingDirectives: {
              type: Type.ARRAY,
              items: { type: Type.STRING }
            }
          },
          required: ["categories", "summary", "coachingDirectives"]
        }
      }
    });

    const resultText = response.text;
    if (!resultText) {
      throw new Error("Empty response returned from Gemini.");
    }

    const data = JSON.parse(resultText);
    res.json({ success: true, analysis: data });
  } catch (error: any) {
    console.error("[AOO AI Analysis Error]:", error);
    res.status(500).json({ success: false, error: error.message || String(error) });
  }
});

// Health check endpoint
app.get("/api/health", (req, res) => {
  res.json({ status: "ok" });
});

export default app;
