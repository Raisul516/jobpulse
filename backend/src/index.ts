import "dotenv/config"; // loads backend/.env into process.env
import cors from "cors";
import express, { NextFunction, Request, Response } from "express";
import { importsRouter } from "./routes/imports";
import { jobsRouter } from "./routes/jobs";
import { savedRouter } from "./routes/saved";
import { sourcesRouter } from "./routes/sources";
import { preferencesRouter } from "./routes/preferences";
import { fieldsRouter } from "./routes/fields";
import { profileRouter } from "./routes/profile";
import { pushRouter } from "./routes/push";
import { duplicatesRouter } from "./routes/duplicates";
import { authRouter, requireAdmin, requireAuth } from "./routes/auth";
import { aiRouter } from "./routes/ai";
import { skillsRouter } from "./routes/skills";
import { deleteExpiredSessions } from "./lib/auth";
import { startNotifierTimer } from "./lib/notifier";
import { startEmbeddingTimer } from "./lib/jobEmbeddings";
import { startCollectorTimer } from "./collectors/run";
import { startExpiryTimer } from "./lib/expireJobs";

const app = express();
// 4000 matches the frontend's default NEXT_PUBLIC_API_URL.
const port = Number(process.env.PORT) || 4000;

// When deployed, requests pass through proxies (the website host, then the API host's load balancer).
// TRUST_PROXY = how many, so req.ip is the visitor's address (used by the login rate limit).
if (process.env.TRUST_PROXY) app.set("trust proxy", Number(process.env.TRUST_PROXY));

app.use(
  cors({
    // the website may be opened as localhost or 127.0.0.1 — both are this computer.
    // Deployed, the website forwards /api to here (same address), so no extra origin is needed.
    origin: ["http://localhost:3000", "http://localhost:3001", "http://127.0.0.1:3000", "http://127.0.0.1:3001"],
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
    credentials: true, // let the website send the login cookie
  })
);

app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});

app.use(express.json({ limit: "100kb" })); // read JSON request bodies

// Login routes are open; everything after requireAuth needs a logged-in session.
app.use("/api/auth", authRouter);
app.use("/api", requireAuth);

app.use("/api/jobs", jobsRouter);
// only the admin changes what everyone sees: sources, link imports, merging duplicates
app.use("/api/imports", requireAdmin, importsRouter);
app.use("/api/saved", savedRouter);
app.use("/api/sources", requireAdmin, sourcesRouter);
app.use("/api/preferences", preferencesRouter);
app.use("/api/profile", profileRouter);
app.use("/api/fields", fieldsRouter);
app.use("/api/push", pushRouter);
app.use("/api/duplicates", requireAdmin, duplicatesRouter);
app.use("/api/ai", aiRouter);
app.use("/api/skills", skillsRouter);

// Unknown routes -> 404 JSON instead of an HTML page.
app.use((_req, res) => {
  res.status(404).json({ error: "Not found" });
});

// Any error thrown in a route (e.g. database down) ends up here.
// Express 5 forwards errors from async handlers automatically.
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  // Broken JSON in the request body is the client's mistake, not a server error.
  if (typeof err === "object" && err !== null && "type" in err && err.type === "entity.parse.failed") {
    res.status(400).json({ error: "Request body is not valid JSON" });
    return;
  }
  console.error(err);
  res.status(500).json({ error: "Something went wrong on the server" });
});

app.listen(port, () => {
  startExpiryTimer();
  void deleteExpiredSessions().catch(() => {});
  startEmbeddingTimer(); // give jobs embeddings for CV matching (needs the ai-service running)
  startNotifierTimer(); // push notifications for new matches and close deadlines
  // Collect from company career pages every few hours. Set COLLECT_DISABLED=1 to turn off (e.g. while testing).
  if (!process.env.COLLECT_DISABLED) startCollectorTimer();
  console.log(`JobPulse API listening on port ${port}`);
});
