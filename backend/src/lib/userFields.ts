// Which career fields count as YOURS: the ones you chose, or else the ones found in your CV.
// Your own choice is never overwritten by a new CV; "Use my CV" on the website sets it back to null.
import { db } from "../db/client";
import { userPreferences } from "../db/schema";
import { CvField, detectCvFields, FieldId, isFieldId } from "./fields";
import { getPreferences } from "./preferences";
import { getProfileForMatching } from "./profile";

type CvInput = Parameters<typeof detectCvFields>[0];

export function activeFields(chosen: string[] | null, cv: CvInput | null): { ids: FieldId[]; fromCv: boolean } {
  // ids of fields that no longer exist are dropped
  if (chosen) return { ids: chosen.filter(isFieldId), fromCv: false };
  return { ids: cv ? detectCvFields(cv).map((f) => f.id) : [], fromCv: true };
}

export type UserFields = {
  detected: CvField[]; // from your confirmed CV profile
  chosen: FieldId[] | null; // null = following the CV
  active: FieldId[]; // what matching uses
};

export async function fieldsFor(userId: number): Promise<UserFields> {
  const [prefs, profile] = await Promise.all([getPreferences(userId), getProfileForMatching(userId)]);
  return {
    detected: profile ? detectCvFields(profile) : [],
    chosen: prefs?.fields ? prefs.fields.filter(isFieldId) : null,
    active: activeFields(prefs?.fields ?? null, profile).ids,
  };
}

// Only touches the fields: everything else on the Preferences page stays as it is.
export async function saveFields(userId: number, fields: FieldId[] | null): Promise<void> {
  const set = { fields, updatedAt: new Date() };
  await db.insert(userPreferences).values({ userId, ...set }).onConflictDoUpdate({ target: userPreferences.userId, set });
}
