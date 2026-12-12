// Skill gap: what your target jobs ask for vs. what's on your CV.
//   GET  /api/skills/gap   -> SkillGap
//   GET  /api/skills/simulate/options?years=0 -> which missing skills raise your match scores most
//   GET  /api/skills/simulate?skills=A&skills=B&years=1 -> what changes if you had these skills and 1 more year of experience
//   POST /api/skills/plan  -> { text, model, cached }  (AI learning plan, needs the LLM)
import { Router } from "express";
import { AiServiceError } from "../lib/aiService";
import { currentUserId } from "../lib/currentUser";
import { learningPlanFor, skillGapFor } from "../lib/skillGap";
import { MAX_SKILLS, MAX_YEARS, simulateFor, simulatorOptionsFor } from "../lib/skillSimulator";

export const skillsRouter = Router();

skillsRouter.get("/gap", async (_req, res) => {
  res.json(await skillGapFor(await currentUserId()));
});

// Extra years of experience: missing = 0, null = not valid
function extraYears(value: unknown): number | null {
  if (value === undefined) return 0;
  const years = Number(value);
  return typeof value === "string" && value.trim() && Number.isInteger(years) && years >= 0 && years <= MAX_YEARS ? years : null;
}

skillsRouter.get("/simulate/options", async (req, res) => {
  const years = extraYears(req.query.years);
  if (years === null) {
    res.status(400).json({ error: `Extra experience must be 0 to ${MAX_YEARS} years.` });
    return;
  }
  res.json(await simulatorOptionsFor(await currentUserId(), years));
});

skillsRouter.get("/simulate", async (req, res) => {
  const given = Array.isArray(req.query.skills) ? req.query.skills : [req.query.skills];
  const skills = [...new Set(given.filter((s): s is string => typeof s === "string").map((s) => s.trim()).filter(Boolean))];
  const years = extraYears(req.query.years);
  if (skills.length > MAX_SKILLS || skills.some((s) => s.length > 60)) {
    res.status(400).json({ error: `Choose at most ${MAX_SKILLS} skills.` });
    return;
  }
  if (years === null) {
    res.status(400).json({ error: `Extra experience must be 0 to ${MAX_YEARS} years.` });
    return;
  }
  if (!skills.length && !years) {
    res.status(400).json({ error: "Choose a skill or some experience first." });
    return;
  }
  res.json(await simulateFor(await currentUserId(), { skills, years }));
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
