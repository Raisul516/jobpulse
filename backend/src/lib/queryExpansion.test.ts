import { describe, expect, it } from "vitest";
import { expandedForEmbedding, keywordTerms } from "./queryExpansion";

describe("query expansion", () => {
  it("drops generic words that match every job", () => {
    expect(keywordTerms("bank e kono chakri ache?")).toEqual(["bank"]);
    expect(keywordTerms("ব্যাংকে কোনো চাকরি আছে?")).toEqual(["ব্যাংকে", "bank"]);
  });

  it("adds English words for Bangla and Banglish", () => {
    expect(keywordTerms("sorkari chakri")).toEqual(["sorkari", "government"]);
    expect(keywordTerms("basha theke kaj")).toEqual(expect.arrayContaining(["remote", "home"]));
    expect(keywordTerms("Dhakay software job")).toEqual(expect.arrayContaining(["dhakay", "dhaka", "developer"]));
  });

  it("matches only at the start of a word", () => {
    expect(keywordTerms("abctg")).not.toContain("chattogram");
    expect(keywordTerms("ctg te job")).toContain("chattogram");
  });

  it("adds the English words in brackets for embeddings", () => {
    expect(expandedForEmbedding("সরকারি চাকরি")).toBe("সরকারি চাকরি (government)");
    expect(expandedForEmbedding("React developer")).toBe("React developer");
  });
});
