// Standard search-quality scores. "ranked" = what search returned, best first; "relevant" = the right answers.
//   Recall@k   share of the right jobs that appear in the top k        (did we find them?)
//   Precision@k share of the top k that are right                      (how much noise?)
//   MRR        1 / position of the first right job                     (is a good one near the top?)
//   nDCG@k     like recall, but finding them higher up scores more     (is the order good?)

export function recallAtK<T>(ranked: T[], relevant: Set<T>, k: number): number {
  if (relevant.size === 0) return 0;
  return ranked.slice(0, k).filter((r) => relevant.has(r)).length / relevant.size;
}

export function precisionAtK<T>(ranked: T[], relevant: Set<T>, k: number): number {
  if (k <= 0) return 0;
  return ranked.slice(0, k).filter((r) => relevant.has(r)).length / k;
}

export function reciprocalRank<T>(ranked: T[], relevant: Set<T>): number {
  const index = ranked.findIndex((r) => relevant.has(r));
  return index === -1 ? 0 : 1 / (index + 1);
}

export function ndcgAtK<T>(ranked: T[], relevant: Set<T>, k: number): number {
  const dcg = ranked.slice(0, k).reduce((sum, r, i) => sum + (relevant.has(r) ? 1 / Math.log2(i + 2) : 0), 0);
  let ideal = 0;
  for (let i = 0; i < Math.min(k, relevant.size); i++) ideal += 1 / Math.log2(i + 2);
  return ideal === 0 ? 0 : dcg / ideal;
}

export const mean = (values: number[]) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0);
