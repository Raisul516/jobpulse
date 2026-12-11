import { describe, expect, it } from "vitest";
import { reciprocalRankFusion, toOrQuery } from "../lib/retrieval";
import { EVAL_JOBS, EVAL_QUERIES } from "./dataset";
import { mean, ndcgAtK, precisionAtK, recallAtK, reciprocalRank } from "./metrics";

describe("search quality metrics", () => {
  const relevant = new Set(["a", "b"]);
  const ranked = ["x", "a", "y", "b"];

  it("recall, precision and MRR", () => {
    expect(recallAtK(ranked, relevant, 2)).toBe(0.5);
    expect(recallAtK(ranked, relevant, 4)).toBe(1);
    expect(precisionAtK(ranked, relevant, 4)).toBe(0.5);
    expect(reciprocalRank(ranked, relevant)).toBe(0.5);
    expect(reciprocalRank(["x"], relevant)).toBe(0);
  });

  it("nDCG is 1 for a perfect order and lower when right answers are further down", () => {
    expect(ndcgAtK(["a", "b", "x"], relevant, 3)).toBeCloseTo(1);
    expect(ndcgAtK(["x", "a", "b"], relevant, 3)).toBeLessThan(1);
    expect(ndcgAtK(["x", "y"], relevant, 2)).toBe(0);
    expect(mean([1, 0])).toBe(0.5);
  });
});

describe("retrieval helpers", () => {
  it("fuses ranked lists: a job high in both wins", () => {
    expect(reciprocalRankFusion([[1, 2, 3], [3, 1, 4]], 3)).toEqual([1, 3, 2]);
    expect(reciprocalRankFusion([[], [5]], 5)).toEqual([5]);
  });

  it("turns a question into an OR word query that is safe for to_tsquery", () => {
    expect(toOrQuery("Dhakay fresher-der jonno a job? job!")).toBe("dhakay | fresher | der | jonno | job");
    expect(toOrQuery("ব্যাংকে চাকরি আছে?")).toBe("ব্যাংকে | চাকরি | আছে");
    expect(toOrQuery("' & | !")).toBe("");
  });
});

describe("eval dataset", () => {
  it("every relevant key points to a real job and keys are unique", () => {
    const keys = new Set(EVAL_JOBS.map((j) => j.key));
    expect(keys.size).toBe(EVAL_JOBS.length);
    for (const q of EVAL_QUERIES) for (const key of q.relevant) expect(keys, `${q.question} -> ${key}`).toContain(key);
  });
});
