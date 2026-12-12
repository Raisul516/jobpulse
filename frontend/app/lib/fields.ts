// Career fields (software, accounting, teaching...), see backend/src/lib/fields.ts
import { api } from "./api";

export type CareerField = { id: string; label: string };

export type FieldsResponse = {
  all: CareerField[];
  detected: (CareerField & { score: number; evidence: string[] })[]; // found in your confirmed CV
  chosen: string[] | null; // null = following your CV
  active: string[]; // what matching uses now
};

export const getFields = () => api<FieldsResponse>("/api/fields");

// null = follow the CV again
export const saveFields = (fields: string[] | null) =>
  api<FieldsResponse>("/api/fields", { method: "PUT", body: { fields } });
