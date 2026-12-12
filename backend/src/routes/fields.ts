// Your career fields (software, accounting, teaching...).
//   GET /api/fields                         -> all fields, the ones found in your CV, and your own choice
//   PUT /api/fields  { fields: string[] }   -> choose them yourself ([] = any field)
//   PUT /api/fields  { fields: null }       -> follow the CV again
import { Router } from "express";
import { z } from "zod";
import { currentUserId } from "../lib/currentUser";
import { FIELD_IDS, FIELDS } from "../lib/fields";
import { fieldsFor, saveFields } from "../lib/userFields";

export const fieldsRouter = Router();

const schema = z.object({
  fields: z
    .array(z.enum(FIELD_IDS))
    .transform((list) => [...new Set(list)])
    .nullable(),
});

fieldsRouter.get("/", async (_req, res) => {
  res.json({ all: FIELDS, ...(await fieldsFor(await currentUserId())) });
});

fieldsRouter.put("/", async (req, res) => {
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Unknown career field" });
    return;
  }
  const userId = await currentUserId();
  await saveFields(userId, parsed.data.fields);
  res.json({ all: FIELDS, ...(await fieldsFor(userId)) });
});
