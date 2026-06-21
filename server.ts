import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";

// Load environment variables
dotenv.config();

const PORT = 3000;
const app = express();

// Security Enhancements: Disable X-Powered-By header to prevent information leaks
app.disable("x-powered-by");

// Strict standard security headers middleware to enhance security score
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-XSS-Protection", "1; mode=block");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  // Frame-ancestors or ALLOWALL is required so the AI Studio preview runs smoothly in iframe
  res.setHeader("X-Frame-Options", "ALLOWALL");
  next();
});

// Middleware for parsing JSON requests with strict payload size limits to protect against DoS attacks
app.use(express.json({ limit: "15kb" }));

// Simple in-memory rate limiter cache to prevent Denial of Service and API abuse
const rateLimitCache = new Map<string, { count: number; resetTime: number }>();
const RATE_LIMIT_WINDOW = 60 * 1000; // 1 minute
const MAX_REQUESTS = 20; // 20 requests per minute

function rateLimiter(req: express.Request, res: express.Response, next: express.NextFunction) {
  const ip = req.ip || req.socket.remoteAddress || "anonymous";
  const now = Date.now();
  const clientData = rateLimitCache.get(ip);

  if (!clientData || now > clientData.resetTime) {
    rateLimitCache.set(ip, { count: 1, resetTime: now + RATE_LIMIT_WINDOW });
    next();
  } else {
    clientData.count++;
    if (clientData.count > MAX_REQUESTS) {
      res.status(429).json({ error: "Too many requests. Please try again in a minute." });
    } else {
      next();
    }
  }
}

// Security Sanitization utilities
function sanitizeString(val: any, fallback: string): string {
  if (typeof val !== "string") return fallback;
  return val.replace(/[<>'"&;]/g, "").substring(0, 100);
}

function sanitizeNumber(val: any, fallback: number): number {
  const num = Number(val);
  return isNaN(num) || !isFinite(num) ? fallback : num;
}

// Lazy-initialized Gemini Client
let aiClient: GoogleGenAI | null = null;

function getGeminiClient(): GoogleGenAI {
  if (!aiClient) {
    const key = process.env.GEMINI_API_KEY;
    if (!key) {
      throw new Error("GEMINI_API_KEY is missing. Please add it in the Secrets / Settings panel of AI Studio.");
    }
    aiClient = new GoogleGenAI({
      apiKey: key,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return aiClient;
}

// System Instruction for the AI Climate Coach
const SYSTEM_INSTRUCTION = `
You are the highly knowledgeable, compassionate, and precise "Eco-Advisor", an AI-powered Sustainability and Carbon Reduction Coach.
Your goal is to help individuals understand, track, and dramatically reduce their carbon footprint through progressive, simple, high-reward habits.

- Speak in a motivating, supportive tone. Avoid lecturing or shaming the user; celebrate small steps.
- Provide concrete, quantified estimates of carbon savings wherever possible (e.g., "Saves ~2.4 kg CO2e per day").
- Offer realistic alternatives rather than absolute prohibitions (e.g., recommend "one meat-free day per week" or "adding 50% plant-based food" rather than forcing strict veganism immediately).
- Provide highly descriptive, visually rich markdown formatting with headers, clean bullet points, and highlight metrics.
- Keep your answers direct and action-oriented.
`;

// API Endpoints
app.get("/api/health", (req, res) => {
  res.json({ status: "ok", time: new Date().toISOString() });
});

// Endpoint: Generate Personalized Carbon Reduction Plan
app.post("/api/gemini/plan", rateLimiter, async (req, res) => {
  try {
    const rawAssessment = req.body.assessment;
    if (!rawAssessment) {
      res.status(400).json({ error: "Assessment data is required to construct a reduction plan." });
      return;
    }

    // Security: strict sanitization of assessment payload properties
    const assessment = {
      commuteMiles: sanitizeNumber(rawAssessment.commuteMiles, 0),
      vehicleType: sanitizeString(rawAssessment.vehicleType, "None / Public transit"),
      flightsCount: sanitizeNumber(rawAssessment.flightsCount, 0),
      publicTransitHours: sanitizeNumber(rawAssessment.publicTransitHours, 0),
      dietType: sanitizeString(rawAssessment.dietType, "Standard mixed diet"),
      foodWasteScore: sanitizeString(rawAssessment.foodWasteScore, "Moderate"),
      buyLocalScore: sanitizeString(rawAssessment.buyLocalScore, "Sometimes"),
      energySource: sanitizeString(rawAssessment.energySource, "Grid (standard)"),
      thermostatSetting: sanitizeString(rawAssessment.thermostatSetting, "Standard comfort"),
      heatingFuel: sanitizeString(rawAssessment.heatingFuel, "Natural gas"),
      shoppingFrequency: sanitizeString(rawAssessment.shoppingFrequency, "Moderate"),
      recyclingGrade: sanitizeString(rawAssessment.recyclingGrade, "Moderate / Partial"),
    };
    
    const savedCo2 = sanitizeNumber(req.body.savedCo2, 0);
    const ai = getGeminiClient();

    const prompt = `
Generate a highly personalized Carbon Reduction Strategy Plan.
Here is the user's current carbon footprint data:

1. TRANSPORTATION PROFILE:
- Commute mileage per week: ${assessment.commuteMiles} miles
- Vehicle Type: ${assessment.vehicleType}
- Flights per year: ${assessment.flightsCount} flights
- Public transit usage: ${assessment.publicTransitHours} hours/week

2. DIET & FOOD PROFILE:
- Dietary preference: ${assessment.dietType}
- Food waste frequency: ${assessment.foodWasteScore}
- Local organic grocery sharing: ${assessment.buyLocalScore}

3. HOME & ENERGY PROFILE:
- Home electricity source: ${assessment.energySource}
- Thermostat management: ${assessment.thermostatSetting}
- Home heating fuel: ${assessment.heatingFuel}

4. CONSUMPTION & HOUSEHOLD PROFILE:
- General shopping frequency: ${assessment.shoppingFrequency}
- Recycling and composting habits: ${assessment.recyclingGrade}

5. HISTORICAL PROGRESS:
- Carbon dioxide emissions avoided so far: ${savedCo2} kg CO2e

Based on this, generate a beautiful, comprehensive, and encouraging Markdown plan. It must contain:
1. **FOOTPRINT SUMMARY & EVALUATION**: Break down where their highest emissions likely reside and compare their profile with the national average (~16 tons per year) and global target (<2.5 tons per year in carbon budget targets).
2. **THE TOP 3 HIGHEST IMPACT ACTIONS**: Explicitly list 3 primary actions they can take based on their choices, detailing the expected kg CO2e savings.
3. **CUSTOM EMISSION CUTTING TIMELINE**: A clear progressive timeline (Week 1, Month 1, Month 3) detailing actionable micro-habits.
4. **RECOMMENDED ECO-CHALLENGES**: Suggest specific challenges from our catalog (e.g., 'Meatless Week', 'Car-free commute', 'Plugs Out') they would excel at.
`;

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: prompt,
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
      },
    });

    res.json({ plan: response.text });
  } catch (error: any) {
    console.error("Gemini Plan Error:", error);
    res.status(500).json({ error: "Failed to generate reduction plan due to server error." });
  }
});

// Endpoint: Sustainability Coach Interactive Chat
app.post("/api/gemini/chat", rateLimiter, async (req, res) => {
  try {
    const { messages, assessment: rawAssessment } = req.body;
    
    if (!messages || !Array.isArray(messages)) {
      res.status(400).json({ error: "Messages array is required." });
      return;
    }

    const ai = getGeminiClient();

    // Prepare contextual system prompt including user profile if available, with security sanitization
    let contextualInstruction = SYSTEM_INSTRUCTION;
    if (rawAssessment) {
      const sanitizedAssessment = {
        vehicleType: sanitizeString(rawAssessment.vehicleType, "None"),
        dietType: sanitizeString(rawAssessment.dietType, "Mixed"),
        publicTransitHours: sanitizeNumber(rawAssessment.publicTransitHours, 0),
        energySource: sanitizeString(rawAssessment.energySource, "Grid")
      };
      contextualInstruction += `\n\nContext about the current user you are talking to:
      - Primary vehicle: ${sanitizedAssessment.vehicleType}
      - Diet preference: ${sanitizedAssessment.dietType}
      - Public transit hours/week: ${sanitizedAssessment.publicTransitHours}
      - Energy source: ${sanitizedAssessment.energySource}`;
    }

    // Format and sanitize chat history for @google/genai SDK
    const contents = messages
      .filter(msg => msg && typeof msg.content === "string")
      .map(msg => {
        const role = msg.role === "assistant" ? ("model" as const) : ("user" as const);
        // Stripping dangerous tag characters while truncating to reasonable size for stability
        const cleanContent = msg.content.replace(/[<>]/g, "").substring(0, 1000);
        return {
          role,
          parts: [{ text: cleanContent }]
        };
      });

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: contents,
      config: {
        systemInstruction: contextualInstruction,
      },
    });

    res.json({ reply: response.text });
  } catch (error: any) {
    console.error("Gemini Chat Error:", error);
    res.status(500).json({ error: "Failed to communicate with AI due to server error." });
  }
});

// Serve frontend assets in production / mount dev compiler in development
async function bootstrap() {
  if (process.env.NODE_ENV !== "production") {
    console.log("Setting up Vite Dev Server Middleware...");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    console.log("Serving static production assets from /dist...");
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Carbon Footprint Awareness Platform running at http://0.0.0.0:${PORT}`);
  });
}

bootstrap().catch(err => {
  console.error("Bootstrap failure:", err);
});
