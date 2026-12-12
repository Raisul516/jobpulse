// Career fields: WHAT KIND OF WORK a job is (software, accounting, teaching...).
// Not the same as a job's category (Government, Bank, NGO...), which says what kind of EMPLOYER it is.
//
// Both sides are worked out here by rules, with no AI service needed:
//   detectJobField()  a job   -> one field, or null when it isn't clear
//   detectCvFields()  your CV -> the fields it fits, strongest first, with the skills that prove it
// The result is a suggestion: fields you choose yourself always win (see lib/userFields.ts).

type FieldRule = {
  label: string;
  title: RegExp; // the job title alone is enough
  text?: RegExp; // words in the description; two different ones are needed
  // CV skills that point to this field. 3 = clearly this work, 2 = often, 1 = a hint (shared tools like Docker)
  skills: Record<string, number>;
  study?: RegExp; // subject of a degree
  bdjobs: number[]; // bdjobs.com category ids with this kind of work
};

// \b doesn't work next to Bangla letters, so Bangla words are written without it.
const words = (en: string, bn = "") => new RegExp(`\\b(?:${en})\\b${bn ? `|${bn}` : ""}`, "i");
const wordsAll = (en: string) => new RegExp(`\\b(?:${en})\\b`, "gi");

// ORDER MATTERS for job titles: the first field whose title rule fits wins, so narrow fields come
// before broad ones ("Medical Promotion Officer" before "Medical", "IT Support" before "Officer").
const RULES = {
  qa: {
    label: "Software Testing (QA)",
    title: words("sqa|qa (?:engineer|analyst|tester|automation|intern)|software (?:test(?:er|ing)?|quality)[\\w ]*|test (?:automation )?engineer|automation tester"),
    text: wordsAll("test cases?|bug reports?|selenium|cypress|regression testing|manual testing"),
    skills: { Testing: 2 },
    bdjobs: [8],
  },
  mobile: {
    label: "Mobile App Development",
    title: words("(?:android|ios|flutter|react native|mobile app(?:lication)?s?|kotlin|swift)(?: \\w+)? (?:developer|engineer|programmer|intern)|app developer"),
    text: wordsAll("android|ios app|flutter|kotlin|jetpack compose|swiftui|react native"),
    skills: { Android: 3, iOS: 3, Flutter: 3, "React Native": 3, Kotlin: 3, Swift: 3, Dart: 2, Firebase: 1 },
    bdjobs: [8],
  },
  data_ai: {
    label: "AI, Machine Learning & Data",
    title: words(
      "machine learning|deep learning|ai|artificial intelligence|ml|nlp|computer vision|data (?:scientist|science|analyst|analytics|engineer)|business intelligence|bi (?:developer|analyst)|mis|erp reporting|statistician"
    ),
    text: wordsAll("machine learning|deep learning|pytorch|tensorflow|scikit-learn|power bi|tableau|data (?:analysis|visuali[sz]ation|pipelines?|warehouse)|llms?"),
    skills: {
      "Machine Learning": 3, "Deep Learning": 3, PyTorch: 3, TensorFlow: 3, Keras: 3, "scikit-learn": 3, XGBoost: 3, "Hugging Face": 3,
      BERT: 3, LSTM: 2, GRU: 2, CNN: 2, "TF-IDF": 2, NLP: 3, "Computer Vision": 3, OpenCV: 3, LLM: 2, RAG: 2, Pandas: 2, NumPy: 2,
      "Data Analysis": 3, "Power BI": 3, Tableau: 3, R: 2, Python: 1, SQL: 1, "MS Excel": 1,
    },
    study: words("statistics|data science|artificial intelligence"),
    bdjobs: [8],
  },
  it_infra: {
    label: "IT Support, Network & Cloud",
    title: words(
      "devops|site reliability|sre|cloud (?:engineer|architect|administrator)|(?:system|systems|network|server|database) (?:administrator|admin|engineer)|it (?:support|officer|executive|administrator|technician|manager|infrastructure)[\\w ]*|network (?:engineer|support)|noc|cyber ?security[\\w ]*|information security|technical support (?:engineer|officer)|hardware (?:engineer|technician)|officer \\(it\\)",
      "\\(it\\)|নেটওয়ার্ক|কম্পিউটার টেকনিশিয়ান"
    ),
    text: wordsAll("kubernetes|ccna|mikrotik|routers?|switches|firewall|active directory|troubleshoot(?:ing)?|terraform|ci/cd|servers?"),
    skills: { Kubernetes: 3, AWS: 2, Azure: 2, "Google Cloud": 2, Linux: 2, Docker: 1, "CI/CD": 1, Bash: 1 },
    bdjobs: [8],
  },
  software: {
    label: "Software & Web Development",
    title: words(
      "software|web (?:developer|engineer|programmer)|front[- ]?end|back[- ]?end|full[- ]?stack|programmer|mern[\\w ]*|mean stack|developer|(?:react|node|java|php|laravel|python|django|\\.?net|golang|ruby|wordpress|shopify|javascript|typescript)(?:\\.?js)? (?:\\w+ )?(?:engineer|intern|trainee)|solution (?:specialist|architect)|it project manager|game develop\\w*",
      "প্রোগ্রামার|সফটওয়্যার"
    ),
    text: wordsAll("react(?:\\.js)?|node(?:\\.js)?|laravel|django|rest(?:ful)? apis?|javascript|typescript|spring boot|web applications?|software development|git"),
    skills: {
      JavaScript: 2, TypeScript: 2, Java: 2, "C#": 2, "C++": 1, C: 1, PHP: 2, Ruby: 2, Go: 2, Rust: 2, Python: 1, HTML: 1, CSS: 1,
      React: 3, "Next.js": 3, "Vue.js": 3, Angular: 3, Svelte: 3, "Tailwind CSS": 2, Bootstrap: 1, jQuery: 1, Redux: 2,
      "Node.js": 3, Express: 3, NestJS: 3, Django: 3, Flask: 3, FastAPI: 3, "Spring Boot": 3, Laravel: 3, "ASP.NET": 3, "REST API": 2,
      GraphQL: 2, JWT: 1, "Socket.IO": 2, WebSockets: 1, Prisma: 2, Mongoose: 2, Microservices: 2,
      PostgreSQL: 1, MySQL: 1, MongoDB: 1, "SQL Server": 1, Redis: 1, Git: 1, GitHub: 1, Docker: 1, "CI/CD": 1,
    },
    study: words("computer science|software engineering|cse|computer (?:and|&) engineering|information technology|computer engineering"),
    bdjobs: [8],
  },
  design: {
    label: "Design & Creative",
    title: words("(?:graphics?|ui|ux|ui/ux|product|web|visual|motion|creative|fashion|interior) designer|ui/ux|video editor|animator|illustrator|photographer|motion graphics|videographer", "গ্রাফিক"),
    text: wordsAll("photoshop|illustrator|figma|adobe premiere|after effects|wireframes?"),
    skills: { "Graphic Design": 3, Figma: 2 },
    study: words("fine arts|graphic design"),
    bdjobs: [18],
  },
  healthcare: {
    label: "Medical & Pharmaceutical",
    title: words(
      "medical (?:officer|promotion|representative|information|technologist|services?)[\\w ]*|mpo|doctor|nurse|nursing|pharmacist|physician|physiotherapist|surgeon|dentist|lab technologist|pathologist|radiolog\\w+|tb advisor|clinical [\\w ]+|paramedic|midwife",
      "নার্স|ডাক্তার|চিকিৎসক|ফার্মাসিস্ট|মেডিকেল"
    ),
    text: wordsAll("hospital|patients?|mbbs|pharma(?:cy|ceuticals?)?|bmdc|clinical"),
    skills: {},
    study: words("mbbs|bds|pharmacy|nursing|medicine|public health|microbiology"),
    bdjobs: [11, 29],
  },
  teaching: {
    label: "Teaching & Research",
    title: words("teacher|lecturer|professor|tutor|instructor|trainer|principal|academic (?:coordinator|counsell?or)|faculty|research (?:assistant|associate|officer|fellow)|researcher|headmaster", "শিক্ষক|প্রভাষক|অধ্যাপক|গবেষ"),
    text: wordsAll("teaching|classroom|curriculum|students|lesson plans?"),
    skills: {},
    study: words("education|b\\.?ed|m\\.?ed"),
    bdjobs: [4],
  },
  ngo: {
    label: "NGO & Development",
    title: words(
      "monitoring(?:,| and| &)? evaluations?[\\w &,]*|monitoring|meal|m&e|field (?:officer|facilitator|organi[sz]er|coordinator)[\\w ]*|community (?:mobili[sz]er|development|organi[sz]er)[\\w ]*|livelihoods?[\\w ]*|humanitarian[\\w ]*|advocacy[\\w ]*|programme? (?:officer|coordinator|manager)|project (?:officer|coordinator)|microfinance (?:officer|manager)|credit organi[sz]er",
      "ফিল্ড অফিসার|মাঠ কর্মী|মাঠকর্মী"
    ),
    text: wordsAll("donors?|beneficiar(?:y|ies)|humanitarian|kobotoolbox|rohingya|community mobili[sz]ation|livelihoods?|microfinance"),
    skills: {},
    study: words("development studies|social (?:work|welfare|science)|sociology|anthropology"),
    bdjobs: [12],
  },
  garments: {
    label: "Garments & Textile",
    title: words("merchandis(?:er|ing)|garments?|textile|knit(?:ting)?|dyeing|apparel|sewing|pattern master|quality (?:inspector|assurance|controller)[\\w ]*|compliance", "গার্মেন্টস|সুইং"),
    text: wordsAll("buyers?|garments?|fabrics?|knitwear|rmg|textiles?"),
    skills: {},
    study: words("textile[\\w ]*|apparel[\\w ]*|fashion[\\w ]*"),
    bdjobs: [6],
  },
  marketing: {
    label: "Marketing, Content & Media",
    title: words("(?:digital |social media |brand |content |product )?market(?:ing|er)|seo[\\w ]*|content (?:writer|creator|strategist|manager)|copywriter|brand [\\w ]+|social media [\\w ]+|journalist|reporter|news[\\w ]*|presenter|public relations|media [\\w ]+", "মার্কেটিং|কনটেন্ট"),
    text: wordsAll("seo|facebook ads?|google ads?|campaigns?|brand(?:ing)?|content (?:calendar|creation|writing)"),
    skills: { Marketing: 3, "Digital Marketing": 3, "Content Writing": 3 },
    study: words("marketing|journalism|media[\\w ]*|mass communication"),
    bdjobs: [9, 10, 30],
  },
  customer: {
    label: "Customer Service",
    title: words("customer (?:service|support|care|relations?|success|experience)[\\w ]*|call cent(?:er|re)[\\w &]*|crm [\\w ]+|receptionist|front desk[\\w ]*|help ?desk[\\w ]*", "কল সেন্টার|কাস্টমার"),
    text: wordsAll("customers? (?:calls?|queries|complaints?)|call cent(?:er|re)|hotline"),
    skills: { "Customer Service": 3 },
    bdjobs: [16],
  },
  banking: {
    label: "Banking",
    title: words("bank(?:ing|er)?|probationary officer|management trainee officer|cash officer|teller|relationship (?:officer|manager)[\\w ]*|credit (?:officer|analyst)|loan officer|trade finance", "ব্যাংক|ক্যাশ অফিসার"),
    text: wordsAll("branch(?: banking)?|loans?|core banking|deposits?|retail banking|sme banking"),
    skills: { Banking: 3, Finance: 1 },
    study: words("banking[\\w ]*"),
    bdjobs: [2],
  },
  accounting: {
    label: "Accounting & Finance",
    title: words("account(?:s|ant|ants|ing)|financ(?:e|ial)[\\w ]*|audit(?:or|ing)?|vat|tax(?:ation)?|chartered|bookkeeper|treasury|cost(?:ing)? (?:officer|executive|analyst)", "হিসাব|অডিট|নিরীক্ষ"),
    text: wordsAll("tally|vouchers?|ledgers?|balance sheet|reconciliations?|vat|financial statements?"),
    skills: { Accounting: 3, Tally: 3, Auditing: 3, Finance: 3, "MS Excel": 1 },
    study: words("accounting[\\w ]*|finance[\\w ]*|accountancy"),
    bdjobs: [1],
  },
  supply_chain: {
    label: "Supply Chain & Logistics",
    title: words("supply chain|procurement|purchas(?:e|ing)|logistics|warehouse|store (?:keeper|officer|executive|manager|in[- ]?charge)|inventory|distribution|shipping|import|export", "স্টোর"),
    text: wordsAll("procurement|inventory|suppliers?|vendors?|warehouse|shipments?"),
    skills: { "Supply Chain": 3 },
    study: words("supply chain[\\w ]*|logistics"),
    bdjobs: [],
  },
  hr_admin: {
    label: "HR, Admin & Office",
    title: words(
      "hr|human resources?|hrm|talent acquisition|recruit(?:er|ment)|admin(?:istration|istrative)?(?: \\w+)?|office (?:assistant|executive|secretary|manager|coordinator)|personal (?:assistant|secretary)|executive assistant|secretary|computer operator|data entry[\\w ]*|payroll",
      "কম্পিউটার অপারেটর|অফিস সহায়ক|অফিস সহকারী|ডাটা এন্ট্রি|প্রশাসন"
    ),
    text: wordsAll("recruitment|payroll|attendance|employee relations|office management|filing"),
    skills: { "Human Resources": 3, "Data Entry": 3, "MS Office": 1, "MS Word": 1, "MS Excel": 1, "MS PowerPoint": 1 },
    study: words("human resources?[\\w ]*|public administration"),
    bdjobs: [7],
  },
  engineering: {
    label: "Engineering (Civil, EEE, Mechanical)",
    title: words(
      "(?:civil|electrical|mechanical|site|structural|production|industrial|maintenance|project|chemical|plant|factory|power|design|r&i|electronics?|automobile|hvac|planning) engineer(?:ing)?|sub[- ]?assistant engineer|architect|autocad[\\w ]*|draftsman|surveyor|quantity surveyor|hse [\\w ]+",
      "প্রকৌশলী|ইঞ্জিনিয়ার"
    ),
    text: wordsAll("autocad|construction|substations?|generators?|plc|boilers?|site supervision|structural"),
    skills: { MATLAB: 1 },
    study: words("civil[\\w ]*|electrical[\\w ,&]*|mechanical[\\w ]*|eee|architecture|industrial (?:and|&) production[\\w ]*"),
    bdjobs: [5],
  },
  sales: {
    label: "Sales & Business Development",
    title: words("sales[\\w ]*|business development[\\w ]*|territory [\\w ]+|key account[\\w ]*|area manager|showroom[\\w ]*|dealer[\\w ]*", "বিক্রয়|সেলস"),
    text: wordsAll("sales targets?|dealers?|distributors?|retailers?|territory"),
    skills: { Sales: 3 },
    bdjobs: [9],
  },
} satisfies Record<string, FieldRule>;

export type FieldId = keyof typeof RULES;
export const FIELD_IDS = Object.keys(RULES) as FieldId[];
const entries = Object.entries(RULES) as [FieldId, FieldRule][];

// For menus, A to Z
export const FIELDS: { id: FieldId; label: string }[] = entries
  .map(([id, r]) => ({ id, label: r.label }))
  .sort((a, b) => a.label.localeCompare(b.label));

export const isFieldId = (value: string): value is FieldId => Object.hasOwn(RULES, value);
export const fieldLabel = (id: FieldId): string => RULES[id].label;

// bdjobs.com category ids that carry jobs in these fields
export const bdjobsCategoriesFor = (ids: FieldId[]): number[] => [
  ...new Set(ids.flatMap((id) => (RULES[id] as FieldRule).bdjobs)),
];

// ---------- a job ----------

// Work outside all these fields. Without this, an NGO's driver would count as "NGO & Development".
const OTHER_WORK = words(
  "driver|security guard|guard|cleaner|cook|chef|waiter|waitress|housekeep\\w*|room attendant|electrician|plumber|welder|carpenter|peon|helper|delivery (?:man|rider)",
  "ড্রাইভার|গাড়িচালক|গাড়িচালক|মিস্ত্রি|নিরাপত্তা প্রহরী|পরিচ্ছন্নতা|বাবুর্চি"
);

const MAX_TEXT = 3000; // what the work is stands near the top; the end is usually about the company

export function detectJobField(job: { title: string; description: string | null; category?: string }): FieldId | null {
  if (OTHER_WORK.test(job.title)) return null;

  // 1. the title says it
  for (const [id, rule] of entries) if (rule.title.test(job.title)) return id;

  // 2. the description does: the field with the most different words, at least two
  const text = (job.description ?? "").slice(0, MAX_TEXT);
  let best: { id: FieldId; hits: number } | null = null;
  for (const [id, rule] of entries) {
    if (!rule.text) continue;
    const hits = new Set((text.match(rule.text) ?? []).map((w) => w.toLowerCase())).size;
    if (hits >= 2 && hits > (best?.hits ?? 0)) best = { id, hits };
  }
  if (best) return best.id;

  // 3. the kind of employer is a fair guess for these two
  if (job.category === "Bank") return "banking";
  if (job.category === "NGO") return "ngo";
  return null; // better no field than a wrong one
}

// ---------- your CV ----------

export type CvField = {
  id: FieldId;
  label: string;
  score: number; // points; only meaningful compared with your other fields
  evidence: string[]; // what in the CV points to it, strongest first
};

const MIN_SCORE = 3; // one clear skill, or a degree in it
const MIN_SHARE = 0.2; // of your strongest field: hides fields you only touched
const MAX_FIELDS = 5;
const STUDY_POINTS = 3;

const key = (skill: string) => skill.toLowerCase().replace(/\.js$|\.js(?=\s)/, "").replace(/[^a-z0-9+#]/g, "");

// Spellings people use in CVs that differ from the names above
const ALIASES: Record<string, string> = {
  expressjs: "express", nodejs: "node", reactjs: "react", nextjs: "next", vuejs: "vue", tailwind: "tailwindcss", restapis: "restapi",
  restfulapi: "restapi", restfulapis: "restapi", htmlcss: "html", githubactions: "cicd", githubactionsci: "cicd", playwright: "testing",
  selenium: "testing", embeddings: "rag", geminiapi: "llm", llmapis: "llm", pgvector: "rag", excel: "msexcel", audit: "auditing",
  hr: "humanresources", seo: "digitalmarketing", procurement: "supplychain", logistics: "supplychain", photoshop: "graphicdesign",
  illustrator: "graphicdesign", plpgsql: "postgresql", postgres: "postgresql", randomforest: "machinelearning", lstmgru: "lstm",
};

export function detectCvFields(cv: {
  skills: string[];
  education: { degree: string; subject: string | null }[];
  summary?: string | null;
}): CvField[] {
  const mine = new Map<string, string>(); // normalised -> as written in the CV
  for (const skill of cv.skills) {
    const k = key(skill);
    const known = ALIASES[k] ?? k;
    if (known && !mine.has(known)) mine.set(known, skill);
  }
  const study = cv.education.map((e) => [e.degree, e.subject].filter(Boolean).join(" "));

  const found: CvField[] = [];
  for (const [id, rule] of entries) {
    const hits = Object.entries(rule.skills)
      .map(([skill, points]) => ({ points, written: mine.get(key(skill)) }))
      .filter((h): h is { points: number; written: string } => !!h.written)
      .sort((a, b) => b.points - a.points);
    let score = hits.reduce((sum, h) => sum + h.points, 0);
    const evidence = hits.map((h) => h.written);

    // Shared tools alone (Git, Docker, Excel) prove nothing: at least one skill worth 2 points, or a degree
    const degree = rule.study ? study.find((s) => rule.study!.test(s)) : undefined;
    if (degree) {
      score += STUDY_POINTS;
      evidence.push(degree);
    }
    // Naming the work in the summary ("seeking a role in sales") counts as well
    const named = !!cv.summary && rule.title.test(cv.summary);
    if (named) score += 2;
    if (!degree && !(hits[0]?.points >= 2)) continue;
    if (score >= MIN_SCORE) found.push({ id, label: rule.label, score, evidence });
  }
  found.sort((a, b) => b.score - a.score);
  return found.filter((f) => f.score >= (found[0]?.score ?? 0) * MIN_SHARE).slice(0, MAX_FIELDS);
}
