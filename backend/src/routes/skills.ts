// Skill gap: what your target jobs ask for vs. what's on your CV.
//   GET  /api/skills/gap   -> SkillGap
//   POST /api/skills/plan  -> { text, model, cached }  (AI learning plan, needs the LLM)
import { Router } from "express";
import { AiServiceError } from "../lib/aiService";
import { currentUserId } from "../lib/currentUser";
import { learningPlanFor, skillGapFor } from "../lib/skillGap";

export const skillsRouter = Router();

skillsRouter.get("/gap", async (_req, res) => {
  res.json(await skillGapFor(await currentUserId()));
});

skillsRouter.post("/plan", async (_req, res) => {
  try {
    res.json(await learningPlanFor(await currentUserId()));
  } catch (err) {
    if (err instanceof AiServiceError) {
      res.status(err.status).json({ error: err.message });
      return;
    }
    throw err;
  }
});
