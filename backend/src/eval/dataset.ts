// Fixed test set for measuring RAG retrieval ("does search find the right jobs?").
// 40 made-up Bangladeshi job posts + questions in English, Banglish and Bangla, each with the jobs
// a human would call relevant. Change it carefully: results are only comparable on the same set.
// Companies and posts are invented for testing; any resemblance to a real vacancy is accidental.

export type EvalJob = {
  key: string;
  title: string;
  company: string;
  location: string;
  jobType: "Full-time" | "Part-time" | "Internship" | "Contract";
  category: "Government" | "Private" | "Bank" | "NGO" | "Internship";
  description: string;
};

export type EvalQuery = {
  question: string;
  lang: "en" | "banglish" | "bn";
  relevant: string[]; // job keys
  // Written AFTER the Bangla/Banglish word list was tuned on the other questions, never used for tuning.
  // If a method only does well on the tuning questions, it's overfitted.
  heldOut?: boolean;
};

export const EVAL_JOBS: EvalJob[] = [
  { key: "react-jr", title: "Junior React Developer", company: "Nexa Soft Ltd", location: "Dhaka", jobType: "Full-time", category: "Private",
    description: "Build web apps with React.js, JavaScript and REST APIs. 0-1 years experience. Fresh graduates in CSE are welcome to apply." },
  { key: "frontend-mid", title: "Frontend Engineer (Vue/React)", company: "RideNow Technologies", location: "Dhaka", jobType: "Full-time", category: "Private",
    description: "3+ years building single page applications with Vue.js or React, TypeScript, CSS and performance optimisation." },
  { key: "node-backend", title: "Backend Developer (Node.js)", company: "TicketGo Ltd", location: "Dhaka", jobType: "Full-time", category: "Private",
    description: "Design REST APIs with Node.js, Express and PostgreSQL. 2 years experience with backend services and Redis." },
  { key: "laravel", title: "PHP Laravel Developer", company: "Port City IT", location: "Chattogram", jobType: "Full-time", category: "Private",
    description: "Develop and maintain web applications using PHP, Laravel and MySQL. 1-3 years experience. Office in Agrabad, Chattogram." },
  { key: "python-intern", title: "Python Developer Intern", company: "Data Bridge BD", location: "Dhaka", jobType: "Internship", category: "Internship",
    description: "Six month paid internship for final year students or fresh graduates. Learn Django, Python scripting and Git." },
  { key: "ml-engineer", title: "Machine Learning Engineer", company: "Insight AI Lab", location: "Dhaka", jobType: "Full-time", category: "Private",
    description: "Train and deploy deep learning models with Python, PyTorch and scikit-learn. NLP experience with Bangla text is a plus. 2 years experience." },
  { key: "data-analyst", title: "Data Analyst", company: "TeleConnect Bangladesh", location: "Dhaka", jobType: "Full-time", category: "Private",
    description: "Analyse customer data with SQL and Excel, build dashboards in Power BI, and present insights to management." },
  { key: "devops", title: "DevOps Engineer", company: "CloudNest Ltd", location: "Dhaka", jobType: "Full-time", category: "Private",
    description: "Manage Docker and Kubernetes clusters on AWS, build CI/CD pipelines with GitHub Actions, monitor with Grafana. 3 years experience." },
  { key: "qa", title: "SQA Engineer", company: "Nexa Soft Ltd", location: "Dhaka", jobType: "Full-time", category: "Private",
    description: "Manual and automated software testing with Selenium. Write test cases and bug reports. Freshers with testing knowledge can apply." },
  { key: "android", title: "Android Developer (Kotlin)", company: "Tea Valley Apps", location: "Sylhet", jobType: "Full-time", category: "Private",
    description: "Build native Android apps in Kotlin with Jetpack Compose and Firebase. 2 years of mobile development experience." },
  { key: "flutter", title: "Flutter Mobile App Developer", company: "AppForge", location: "Remote", jobType: "Contract", category: "Private",
    description: "Six month contract to build a cross-platform iOS and Android app in Flutter and Dart. Work from home." },
  { key: "wordpress-pt", title: "WordPress Developer (Part-time)", company: "PixelCraft Agency", location: "Remote", jobType: "Part-time", category: "Private",
    description: "Part-time remote role, 20 hours a week. Customise WordPress themes and WooCommerce shops. Flexible hours." },
  { key: "bank-it-officer", title: "Senior Officer (IT)", company: "Padma Commercial Bank PLC", location: "Dhaka", jobType: "Full-time", category: "Bank",
    description: "Support the core banking system, Oracle database and branch network. BSc in CSE/EEE. 3 years IT experience in a bank preferred." },
  { key: "bank-probationary", title: "Probationary Officer", company: "Jamuna State Bank", location: "Dhaka", jobType: "Full-time", category: "Bank",
    description: "Graduates from any discipline. Maximum age 30 years. Selection by written exam, viva and training at the bank's academy." },
  { key: "bank-cash", title: "Cash Officer", company: "Meghna Bank PLC", location: "Khulna", jobType: "Full-time", category: "Bank",
    description: "Handle cash deposits and withdrawals at the branch counter and serve customers. Graduate with good customer service skills." },
  { key: "ngo-me", title: "Monitoring & Evaluation Officer", company: "Shapla Development Society", location: "Cox's Bazar", jobType: "Contract", category: "NGO",
    description: "Track project indicators for the humanitarian response in Ukhiya, Cox's Bazar. Data collection with KoboToolbox and reporting to donors." },
  { key: "ngo-field", title: "Field Officer (Humanitarian Response)", company: "Hope Foundation BD", location: "Cox's Bazar", jobType: "Contract", category: "NGO",
    description: "Work with Rohingya and host communities in Teknaf, Cox's Bazar. Community mobilisation, distributions and field reports." },
  { key: "ngo-it", title: "IT Support Officer", company: "Hope Foundation BD", location: "Chattogram", jobType: "Full-time", category: "NGO",
    description: "Maintain computers, printers and the office LAN network. Troubleshoot hardware and Windows issues for staff." },
  { key: "govt-computer-operator", title: "কম্পিউটার অপারেটর", company: "ভূমি মন্ত্রণালয়", location: "Dhaka", jobType: "Full-time", category: "Government",
    description: "সরকারি চাকরি। শিক্ষাগত যোগ্যতা: স্নাতক। কম্পিউটারে বাংলা ও ইংরেজি টাইপিং (বাংলা ২৫, ইংরেজি ৩০ শব্দ প্রতি মিনিট)। বয়স ১৮ থেকে ৩০ বছর। Computer Operator post, grade 13." },
  { key: "govt-assistant-programmer", title: "সহকারী প্রোগ্রামার", company: "বাংলাদেশ তথ্যপ্রযুক্তি অধিদপ্তর", location: "Dhaka", jobType: "Full-time", category: "Government",
    description: "সরকারি চাকরি। কম্পিউটার বিজ্ঞান বা কম্পিউটার প্রকৌশলে স্নাতক ডিগ্রি। প্রোগ্রামিং ও ডাটাবেজ জ্ঞান আবশ্যক। Assistant Programmer, 9th grade." },
  { key: "govt-office-assistant", title: "অফিস সহায়ক", company: "জেলা প্রশাসকের কার্যালয়, রাজশাহী", location: "Rajshahi", jobType: "Full-time", category: "Government",
    description: "সরকারি চাকরি। শিক্ষাগত যোগ্যতা: অষ্টম শ্রেণি পাস। বয়স ১৮ থেকে ৩২ বছর। রাজশাহী জেলার স্থায়ী বাসিন্দা হতে হবে।" },
  { key: "govt-teacher", title: "সহকারী শিক্ষক (Assistant Teacher)", company: "প্রাথমিক শিক্ষা অধিদপ্তর", location: "Bogura", jobType: "Full-time", category: "Government",
    description: "সরকারি প্রাথমিক বিদ্যালয়ে শিক্ষকতা। স্নাতক পাস। লিখিত ও মৌখিক পরীক্ষার মাধ্যমে নিয়োগ। Primary school teacher." },
  { key: "accountant", title: "Accounts Officer", company: "Delta Knit Garments Ltd", location: "Gazipur", jobType: "Full-time", category: "Private",
    description: "Maintain books of accounts for a garments factory, VAT and tax returns, Tally and Excel. M.Com in Accounting, CA-CC preferred." },
  { key: "hr-exec", title: "HR Executive", company: "Orbit Consumer Goods", location: "Dhaka", jobType: "Full-time", category: "Private",
    description: "Handle recruitment, onboarding, payroll and employee records. Knowledge of Bangladesh Labour Law. MBA in HRM." },
  { key: "sales", title: "Sales Executive (FMCG)", company: "Orbit Consumer Goods", location: "Khulna", jobType: "Full-time", category: "Private",
    description: "Meet monthly sales targets, visit retailers and distributors in Khulna. Must have a motorcycle and driving licence. Attractive incentives." },
  { key: "digital-marketing", title: "Digital Marketing Executive", company: "BuyFast.com.bd", location: "Dhaka", jobType: "Full-time", category: "Private",
    description: "Run Facebook and Google ad campaigns, SEO and email marketing for an e-commerce brand. Report on campaign results." },
  { key: "content-writer-bn", title: "Bangla Content Writer", company: "Golpo Media", location: "Remote", jobType: "Part-time", category: "Private",
    description: "Write Bangla articles, blog posts and social media captions from home. Part-time, paid per article. Strong Bangla writing skills required." },
  { key: "graphic-designer", title: "Graphic Designer", company: "PixelCraft Agency", location: "Dhaka", jobType: "Full-time", category: "Private",
    description: "Design social media posts, banners and brand identity with Adobe Photoshop and Illustrator. Portfolio required." },
  { key: "customer-support", title: "Call Center Agent", company: "TeleConnect Bangladesh", location: "Dhaka", jobType: "Part-time", category: "Private",
    description: "Answer customer calls and chats in rotating shifts including night shift. Good Bangla and English communication. HSC pass." },
  { key: "civil-engineer", title: "Civil Engineer (Site)", company: "Sonar Bangla Builders", location: "Narayanganj", jobType: "Full-time", category: "Private",
    description: "Supervise building construction at site, check structural drawings, BOQ and quality of concrete work. BSc in Civil Engineering." },
  { key: "electrical-engineer", title: "Electrical Engineer", company: "Karnaphuli Power Ltd", location: "Chattogram", jobType: "Full-time", category: "Private",
    description: "Operate and maintain generators, switchgear and substations at a 100 MW power plant. BSc in EEE, shift duty." },
  { key: "mern-intern", title: "MERN Stack Intern", company: "CodeNest Remote", location: "Remote", jobType: "Internship", category: "Internship",
    description: "Paid remote internship (BDT 10,000/month). Build features with MongoDB, Express, React and Node.js. Students and fresh graduates welcome." },
  { key: "network-engineer", title: "Network Engineer", company: "FiberLink ISP", location: "Dhaka", jobType: "Full-time", category: "Private",
    description: "Configure Mikrotik and Cisco routers, OSPF and BGP for an internet service provider. CCNA certification required." },
  { key: "doctor", title: "Medical Officer", company: "Northern Care Hospital", location: "Rangpur", jobType: "Full-time", category: "Private",
    description: "MBBS with BMDC registration. Duty in the emergency and indoor departments of a 100-bed hospital." },
  { key: "senior-java", title: "Senior Java Engineer", company: "FinEdge Systems", location: "Dhaka", jobType: "Full-time", category: "Private",
    description: "6+ years building microservices with Java, Spring Boot and Kafka for banking software. Lead a team of engineers." },
  { key: "teacher-cse", title: "Lecturer, Department of CSE", company: "Northgate University", location: "Dhaka", jobType: "Full-time", category: "Private",
    description: "Teach undergraduate computer science courses and supervise theses. MSc in CSE with good CGPA; publications preferred." },
  { key: "project-manager-it", title: "IT Project Manager", company: "FinEdge Systems", location: "Dhaka", jobType: "Full-time", category: "Private",
    description: "Plan and deliver software projects with Agile/Scrum, manage clients and timelines. 7 years experience, PMP is a plus." },
  { key: "driver", title: "Driver (Light Vehicle)", company: "Shapla Development Society", location: "Dhaka", jobType: "Full-time", category: "NGO",
    description: "Drive the office car safely. Valid light vehicle driving licence and 3 years driving experience. Class 8 pass." },
  { key: "pharma-mpo", title: "Medical Promotion Officer (MPO)", company: "HealthPlus Pharmaceuticals", location: "Bogura", jobType: "Full-time", category: "Private",
    description: "Promote company medicines to doctors and pharmacies in the Bogura territory. Science graduates preferred, motorcycle riding required." },
  { key: "garments-merch", title: "Merchandiser", company: "Delta Knit Garments Ltd", location: "Chattogram", jobType: "Full-time", category: "Private",
    description: "Handle buyer orders, sampling, costing and shipment for a knit garments factory. Good English for buyer communication." },
];

export const EVAL_QUERIES: EvalQuery[] = [
  { question: "React developer jobs for freshers", lang: "en", relevant: ["react-jr", "mern-intern", "frontend-mid"] },
  { question: "machine learning or AI jobs", lang: "en", relevant: ["ml-engineer"] },
  { question: "Docker Kubernetes cloud engineer", lang: "en", relevant: ["devops"] },
  { question: "mobile app developer", lang: "en", relevant: ["android", "flutter"] },
  { question: "accounting job in a garments factory", lang: "en", relevant: ["accountant"] },
  { question: "internship for CSE students", lang: "en", relevant: ["python-intern", "mern-intern"] },
  { question: "Node.js backend developer", lang: "en", relevant: ["node-backend", "mern-intern"] },
  { question: "data analysis with SQL and Power BI", lang: "en", relevant: ["data-analyst"] },
  { question: "teaching jobs", lang: "en", relevant: ["govt-teacher", "teacher-cse"] },
  { question: "marketing and sales jobs", lang: "en", relevant: ["digital-marketing", "sales", "pharma-mpo"] },
  { question: "software testing QA", lang: "en", relevant: ["qa"] },
  { question: "IT job at a bank", lang: "en", relevant: ["bank-it-officer"] },
  { question: "government computer jobs", lang: "en", relevant: ["govt-computer-operator", "govt-assistant-programmer"] },
  { question: "NGO jobs in Cox's Bazar", lang: "en", relevant: ["ngo-me", "ngo-field"] },
  { question: "remote part-time work from home", lang: "en", relevant: ["wordpress-pt", "content-writer-bn"] },
  { question: "jobs in Chattogram", lang: "en", relevant: ["laravel", "ngo-it", "electrical-engineer", "garments-merch"] },
  { question: "Java Spring Boot senior engineer", lang: "en", relevant: ["senior-java"] },
  { question: "graphic design Photoshop", lang: "en", relevant: ["graphic-designer"] },
  { question: "call center job with night shift", lang: "en", relevant: ["customer-support"] },
  { question: "power plant electrical engineer", lang: "en", relevant: ["electrical-engineer"] },
  { question: "Dhakay fresher der jonno kon software job ache?", lang: "banglish", relevant: ["react-jr", "qa", "python-intern"] },
  { question: "kom experience er programming job", lang: "banglish", relevant: ["react-jr", "qa", "python-intern", "mern-intern"] },
  { question: "bank e kono chakri ache?", lang: "banglish", relevant: ["bank-it-officer", "bank-probationary", "bank-cash"] },
  { question: "sorkari chakri", lang: "banglish", relevant: ["govt-computer-operator", "govt-assistant-programmer", "govt-office-assistant", "govt-teacher"] },
  { question: "basha theke kaj kora jay emon job", lang: "banglish", relevant: ["wordpress-pt", "content-writer-bn", "flutter", "mern-intern"] },
  { question: "ব্যাংকে কোনো চাকরি আছে?", lang: "bn", relevant: ["bank-it-officer", "bank-probationary", "bank-cash"] },
  { question: "সরকারি চাকরি", lang: "bn", relevant: ["govt-computer-operator", "govt-assistant-programmer", "govt-office-assistant", "govt-teacher"] },
  { question: "কম্পিউটার অপারেটর পদ", lang: "bn", relevant: ["govt-computer-operator"] },
  { question: "প্রোগ্রামার চাকরি", lang: "bn", relevant: ["govt-assistant-programmer", "react-jr", "node-backend", "python-intern"] },
  { question: "শিক্ষক নিয়োগ", lang: "bn", relevant: ["govt-teacher", "teacher-cse"] },
  { question: "নেটওয়ার্ক ইঞ্জিনিয়ার", lang: "bn", relevant: ["network-engineer", "ngo-it"] },
  { question: "অষ্টম শ্রেণি পাস চাকরি", lang: "bn", relevant: ["govt-office-assistant", "driver"] },
  // ---- held-out questions (see EvalQuery.heldOut) ----
  { question: "Kotlin Android app job in Sylhet", lang: "en", relevant: ["android"], heldOut: true },
  { question: "jobs for MBBS doctors", lang: "en", relevant: ["doctor"], heldOut: true },
  { question: "humanitarian work with Rohingya", lang: "en", relevant: ["ngo-field", "ngo-me"], heldOut: true },
  { question: "PHP developer", lang: "en", relevant: ["laravel", "wordpress-pt"], heldOut: true },
  { question: "garments factory job", lang: "en", relevant: ["accountant", "garments-merch"], heldOut: true },
  { question: "sorkari teacher er chakri", lang: "banglish", relevant: ["govt-teacher"], heldOut: true },
  { question: "ghore boshe lekhalekhir kaj", lang: "banglish", relevant: ["content-writer-bn"], heldOut: true },
  { question: "bank e IT er job", lang: "banglish", relevant: ["bank-it-officer"], heldOut: true },
  { question: "ড্রাইভার পদে নিয়োগ", lang: "bn", relevant: ["driver"], heldOut: true },
  { question: "চট্টগ্রামে চাকরি", lang: "bn", relevant: ["laravel", "ngo-it", "electrical-engineer", "garments-merch"], heldOut: true },
  { question: "হিসাবরক্ষক চাকরি", lang: "bn", relevant: ["accountant"], heldOut: true },
  { question: "সফটওয়্যার ইঞ্জিনিয়ার", lang: "bn", relevant: ["react-jr", "frontend-mid", "node-backend", "senior-java", "devops"], heldOut: true },
];
