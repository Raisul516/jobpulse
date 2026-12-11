// Retrieval for RAG: three ways to find the open jobs that fit a question, best first (job ids only).
//   vector  - closest in MEANING (pgvector, multilingual embeddings): "work from home" finds "Remote".
//   keyword - shares WORDS (Postgres full-text search, stemmed): exact names like "Kubernetes" or "Chattogram".
//   hybrid  - both lists fused with Reciprocal Rank Fusion, so a job high in either list ranks high.
// `npm run eval:rag` measures which works best on a labeled test set (see src/eval/).
import { and, eq, gte, isNotNull, isNull, or, sql } from "drizzle-orm";
import { db } from "../db/client";
import { jobs } from "../db/schema";
import { keywordTerms } from "./queryExpansion";
import { todayInDhaka } from "./today";

const openJobs = () => and(eq(jobs.status, "open"), or(isNull(jobs.deadline), gte(jobs.deadline, todayInDhaka)));

// Must stay identical to the jobs_search_idx expression in db/schema.ts, or the index isn't used.
// Title counts most (A), then company and location (B), then the description (D).
export const searchVector = sql`(
  setweight(to_tsvector('english', ${jobs.title}), 'A') ||
  setweight(to_tsvector('english', ${jobs.company} || ' ' || ${jobs.location}), 'B') ||
  setweight(to_tsvector('english', coalesce(${jobs.description}, '')), 'D')
)`;

// "Dhakay fresher der jonno kon software job ache?" -> "dhakay | fresher | der | ... | ache"
// Any word may match (OR); words in many places rank higher. Only letters/digits survive, so it's safe in to_tsquery.
export function toOrQuery(text: string): string {
  const words = text.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
  return [...new Set(words.filter((w) => w.length >= 2))].slice(0, 20).join(" | ");
}

export async function vectorSearch(vector: number[], limit: number): Promise<number[]> {
  const rows = await db
    .select({ id: jobs.id })
    .from(jobs)
    .where(and(openJobs(), isNotNull(jobs.embedding)))
    .orderBy(sql`${jobs.embedding} <=> ${JSON.stringify(vector)}::vector`)
    .limit(limit);
  return rows.map((r) => r.id);
}

// expand = drop generic words and add English equivalents of Bangla/Banglish words (see queryExpansion.ts)
export async function keywordSearch(text: string, limit: number, expand = false): Promise<number[]> {
  const query = expand ? toOrQuery(keywordTerms(text).join(" ")) : toOrQuery(text);
  if (!query) return [];
  const tsquery = sql`to_tsquery('english', ${query})`;
  const rows = await db
    .select({ id: jobs.id })
    .from(jobs)
    .where(and(openJobs(), sql`${searchVector} @@ ${tsquery}`))
    .orderBy(sql`ts_rank(${searchVector}, ${tsquery}) DESC`, jobs.id)
    .limit(limit);
  return rows.map((r) => r.id);
}

// Reciprocal Rank Fusion: score = sum of 1 / (k + position) over the lists. k = 60 is the usual choice;
// it stops the very first places from dominating.
export function reciprocalRankFusion(lists: number[][], limit: number, k = 60): number[] {
  const scores = new Map<number, number>();
  for (const list of lists) {
    list.forEach((id, index) => scores.set(id, (scores.get(id) ?? 0) + 1 / (k + index + 1)));
  }
  return [...scores.entries()]
    .sort((a, b) => b[1] - a[1] || a[0] - b[0])
    .slice(0, limit)
    .map(([id]) => id);
}

const CANDIDATES = 30; // how deep to look in each list before fusing

export async function hybridSearch(text: string, vector: number[], limit: number, expand = false): Promise<number[]> {
  const [byMeaning, byWords] = await Promise.all([vectorSearch(vector, CANDIDATES), keywordSearch(text, CANDIDATES, expand)]);
  return reciprocalRankFusion([byMeaning, byWords], limit);
}
