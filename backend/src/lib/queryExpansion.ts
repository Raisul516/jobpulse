// Query cleaning + expansion for keyword search, because most job posts are in English but questions
// often come in Bangla or Banglish.
//   - Generic words ("job", "chakri", "চাকরি", "ache", "কোনো") match almost every job, so they're dropped.
//   - Common Bangla/Banglish job-search words get English equivalents added ("sorkari" -> government).
// The list is deliberately general (job-search vocabulary), not tuned to single test questions.

// Matched at the START of a word, so "dhakay" matches "dhaka" and "ব্যাংকে" matches "ব্যাংক".
const EXPANSIONS: [string, string][] = [
  // Banglish
  ["sorkari", "government"], ["shorkari", "government"], ["sarkari", "government"],
  ["basha theke", "remote home"], ["bari theke", "remote home"], ["ghore boshe", "remote home"], ["online", "remote"],
  ["kom experience", "fresher junior intern"], ["experience chara", "fresher junior intern"], ["notun", "fresher junior"],
  ["shikkhok", "teacher"], ["daktar", "doctor medical"], ["dhaka", "dhaka"], ["chittagong", "chattogram"], ["ctg", "chattogram"],
  ["programming", "developer software programmer"], ["software", "developer software"],
  // Bangla
  ["সরকারি", "government"], ["ব্যাংক", "bank"], ["শিক্ষক", "teacher"], ["প্রোগ্রামার", "programmer developer software"],
  ["প্রোগ্রামিং", "programmer developer software"], ["সফটওয়্যার", "software developer"], ["নেটওয়ার্ক", "network"],
  ["ইঞ্জিনিয়ার", "engineer"], ["প্রকৌশলী", "engineer"], ["কম্পিউটার", "computer"], ["অপারেটর", "operator"],
  ["ডাক্তার", "doctor medical"], ["চিকিৎসক", "doctor medical"], ["হিসাবরক্ষক", "accountant accounts"], ["বিক্রয়", "sales"],
  ["ইন্টার্ন", "internship intern"], ["খণ্ডকালীন", "part time"], ["বাসা থেকে", "remote home"], ["ফ্রেশার", "fresher"],
  ["অভিজ্ঞতা ছাড়া", "fresher junior"], ["ঢাকা", "dhaka"], ["চট্টগ্রাম", "chattogram"], ["এনজিও", "ngo"], ["ড্রাইভার", "driver"],
];

// Words that say nothing about WHICH job (English stop words are already removed by Postgres).
const GENERIC = new Set([
  "job", "jobs", "work", "vacancy", "vacancies", "post", "position", "any", "kon", "kono", "ki", "ache", "ase", "achhe",
  "er", "der", "jonno", "jay", "emon", "kaj", "chakri", "chakuri", "niyog", "nijog", "dorkar",
  "চাকরি", "চাকুরি", "চাকুরী", "কাজ", "আছে", "কোনো", "কোন", "কী", "কি", "পদ", "নিয়োগ", "জন্য", "এর", "দরকার",
]);

const wordStart = (term: string) => new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])${term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "u");

// Words for the keyword search: the question's own meaningful words plus English equivalents.
export function keywordTerms(question: string): string[] {
  const lower = question.toLowerCase();
  const own = (lower.match(/[\p{L}\p{M}\p{N}]+/gu) ?? []).filter((w) => w.length >= 2 && !GENERIC.has(w));
  const added = EXPANSIONS.filter(([term]) => wordStart(term).test(lower)).flatMap(([, english]) => english.split(" "));
  return [...new Set([...own, ...added])];
}

// Text for the embedding: the question, plus the English equivalents in brackets (helps Bangla/Banglish).
export function expandedForEmbedding(question: string): string {
  const lower = question.toLowerCase();
  const added = [...new Set(EXPANSIONS.filter(([term]) => wordStart(term).test(lower)).map(([, english]) => english))];
  return added.length ? `${question} (${added.join(", ")})` : question;
}
