// RAG retrieval evaluation:  npm run eval:rag   (needs Docker Postgres + the AI service running)
//
// 1. Makes a FRESH database "jobpulse_eval" (your real database is never touched).
// 2. Loads the 40 labeled test jobs and gives them embeddings, exactly like real jobs.
// 3. Runs every test question through each retrieval method and scores the results.
// 4. Prints a table and writes src/eval/RESULTS.md.   Add --keep to keep the database afterwards.
import "dotenv/config";
import { writeFileSync } from "node:fs";
import path from "node:path";
import { Client } from "pg";
import { EVAL_JOBS, EVAL_QUERIES, EvalQuery } from "./dataset";
import { mean, ndcgAtK, precisionAtK, recallAtK, reciprocalRank } from "./metrics";

const K = 8; // Ask JobPulse sends the top 8 jobs for a question to the LLM

function evalDatabaseUrl(): string {
  if (process.env.EVAL_DATABASE_URL) return process.env.EVAL_DATABASE_URL;
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is missing (backend/.env).");
  const url = new URL(process.env.DATABASE_URL);
  url.pathname = "/jobpulse_eval";
  return url.toString();
}

type Scores = { recall5: number; recallK: number; precision3: number; mrr: number; ndcg: number };

function score(ranked: number[], relevant: Set<number>): Scores {
  return {
    recall5: recallAtK(ranked, relevant, 5),
    recallK: recallAtK(ranked, relevant, K),
    precision3: precisionAtK(ranked, relevant, 3),
    mrr: reciprocalRank(ranked, relevant),
    ndcg: ndcgAtK(ranked, relevant, K),
  };
}

function average(list: Scores[]): Scores {
  return {
    recall5: mean(list.map((s) => s.recall5)),
    recallK: mean(list.map((s) => s.recallK)),
    precision3: mean(list.map((s) => s.precision3)),
    mrr: mean(list.map((s) => s.mrr)),
    ndcg: mean(list.map((s) => s.ndcg)),
  };
}

const pct = (n: number) => `${(n * 100).toFixed(1)}`;

async function main() {
  const keep = process.argv.includes("--keep");
  const dbUrl = evalDatabaseUrl();
  const dbName = new URL(dbUrl).pathname.slice(1);
  if (!/^[a-z0-9_]*eval[a-z0-9_]*$/.test(dbName)) throw new Error(`Refusing to reset "${dbName}": the name must contain "eval".`);

  // 1. fresh database
  const admin = new URL(dbUrl);
  admin.pathname = "/postgres";
  const adminClient = new Client({ connectionString: admin.toString() });
  await adminClient.connect();
  await adminClient.query(`DROP DATABASE IF EXISTS ${dbName} WITH (FORCE)`);
  await adminClient.query(`CREATE DATABASE ${dbName}`);
  await adminClient.end();

  // the database client reads DATABASE_URL when it's first imported, so switch it before importing
  process.env.DATABASE_URL = dbUrl;
  const { db, pool } = await import("../db/client");
  const { jobs } = await import("../db/schema");
  const { migrate } = await import("drizzle-orm/node-postgres/migrator");
  const { eq } = await import("drizzle-orm");
  const { aiServiceIsUp, embedTexts } = await import("../lib/aiService");
  const { jobText } = await import("../lib/jobEmbeddings");
  const retrieval = await import("../lib/retrieval");
  const { expandedForEmbedding } = await import("../lib/queryExpansion");

  try {
    await migrate(db, { migrationsFolder: path.resolve(__dirname, "../../drizzle") });
    if (!(await aiServiceIsUp())) throw new Error("The AI service is not running (needed for embeddings).");

    // 2. test jobs + embeddings
    const idByKey = new Map<string, number>();
    for (const job of EVAL_JOBS) {
      const { key, ...values } = job;
      const [row] = await db.insert(jobs).values({ ...values, isDemo: false }).returning({ id: jobs.id });
      idByKey.set(key, row.id);
    }
    const jobVectors = await embedTexts(EVAL_JOBS.map(jobText));
    for (let i = 0; i < EVAL_JOBS.length; i++) {
      await db.update(jobs).set({ embedding: jobVectors[i] }).where(eq(jobs.id, idByKey.get(EVAL_JOBS[i].key)!));
    }
    const questionVectors = await embedTexts(EVAL_QUERIES.map((q) => q.question));
    const expandedVectors = await embedTexts(EVAL_QUERIES.map((q) => expandedForEmbedding(q.question)));
    const indexOf = new Map(EVAL_QUERIES.map((q, i) => [q, i]));
    const keyById = new Map([...idByKey].map(([k, id]) => [id, k]));

    // 3. every method on every question
    const methods: Record<string, (q: EvalQuery, vector: number[]) => Promise<number[]>> = {
      vector: (_q, v) => retrieval.vectorSearch(v, K),
      keyword: (q) => retrieval.keywordSearch(q.question, K),
      hybrid: (q, v) => retrieval.hybridSearch(q.question, v, K),
      // + generic words dropped and Bangla/Banglish words expanded to English, in the keyword search
      "hybrid + expanded keywords": (q, v) => retrieval.hybridSearch(q.question, v, K, true),
      // + the same English words also added to the text that is embedded
      "hybrid + expanded keywords & vector": (q) => retrieval.hybridSearch(q.question, expandedVectors[indexOf.get(q)!], K, true),
    };
    const results: Record<string, { query: EvalQuery; scores: Scores; top: string[] }[]> = {};
    for (const [name, run] of Object.entries(methods)) {
      results[name] = [];
      for (let i = 0; i < EVAL_QUERIES.length; i++) {
        const query = EVAL_QUERIES[i];
        const ranked = await run(query, questionVectors[i]);
        const relevant = new Set(query.relevant.map((k) => idByKey.get(k)!));
        results[name].push({ query, scores: score(ranked, relevant), top: ranked.slice(0, 3).map((id) => keyById.get(id)!) });
      }
    }

    // 4. report
    const langs = ["en", "banglish", "bn"] as const;
    const lines: string[] = [];
    lines.push("# RAG retrieval evaluation", "");
    lines.push(
      `${EVAL_JOBS.length} test jobs, ${EVAL_QUERIES.length} questions (` +
        langs.map((l) => `${EVAL_QUERIES.filter((q) => q.lang === l).length} ${l}`).join(", ") +
        `). K = ${K} (jobs sent to the LLM). Numbers are percentages, higher is better.`,
      "",
      "Generated by `npm run eval:rag` — do not edit by hand.",
      ""
    );
    lines.push("## Overall", "", `| Method | Recall@5 | Recall@${K} | Precision@3 | MRR | nDCG@${K} |`, "|---|---|---|---|---|---|");
    for (const name of Object.keys(methods)) {
      const a = average(results[name].map((r) => r.scores));
      lines.push(`| ${name} | ${pct(a.recall5)} | ${pct(a.recallK)} | ${pct(a.precision3)} | ${pct(a.mrr)} | ${pct(a.ndcg)} |`);
    }
    for (const [title, heldOut] of [["Tuning questions", false], ["Held-out questions (never used for tuning)", true]] as const) {
      lines.push("", `## ${title}: nDCG@${K} and MRR`, "", "| Method | nDCG | MRR |", "|---|---|---|");
      for (const name of Object.keys(methods)) {
        const a = average(results[name].filter((r) => !!r.query.heldOut === heldOut).map((r) => r.scores));
        lines.push(`| ${name} | ${pct(a.ndcg)} | ${pct(a.mrr)} |`);
      }
    }
    lines.push("", `## nDCG@${K} by question language`, "", `| Method | ${langs.join(" | ")} |`, `|---|${langs.map(() => "---").join("|")}|`);
    for (const name of Object.keys(methods)) {
      const cells = langs.map((l) => pct(average(results[name].filter((r) => r.query.lang === l).map((r) => r.scores)).ndcg));
      lines.push(`| ${name} | ${cells.join(" | ")} |`);
    }
    lines.push("", "## Per question (nDCG@" + K + ", and best method's top 3)", "", `| Question | ${Object.keys(methods).join(" | ")} | top 3 (last method) |`, `|---|${Object.keys(methods).map(() => "---").join("|")}|---|`);
    EVAL_QUERIES.forEach((q, i) => {
      const cells = Object.keys(methods).map((name) => pct(results[name][i].scores.ndcg));
      lines.push(`| ${q.heldOut ? "(held-out) " : ""}${q.question} | ${cells.join(" | ")} | ${results[Object.keys(methods).at(-1)!][i].top.join(", ")} |`);
    });

    const report = lines.join("\n") + "\n";
    writeFileSync(path.resolve(__dirname, "RESULTS.md"), report);
    console.log(report);
  } finally {
    await pool.end();
    if (!keep) {
      const cleanup = new Client({ connectionString: admin.toString() });
      await cleanup.connect();
      await cleanup.query(`DROP DATABASE IF EXISTS ${dbName} WITH (FORCE)`);
      await cleanup.end();
    }
  }
}

main().catch((err) => {
  console.error("[eval] failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
