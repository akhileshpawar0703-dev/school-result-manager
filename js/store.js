/* Data storage (browser localStorage) and the result model
 *
 * A class has:
 *   terms:    [{id:"t1", name:"प्रथम सत्र"}, {id:"t2", name:"द्वितीय सत्र"}]          (any number, names editable)
 *   subjects: [{id, name, kind:"main"|"co", inTotal, passPercent,
 *               components:[{id:"ak", name:"आकारिक", max:50}, {id:"sa", name:"संकलित", max:50}]}]
 *   marks:    marks[studentId]["t1:subjectId:ak"] = number | "AB"
 *   role:     "class" (class teacher: full result)  |  "subject" (subject teacher: only mySubjects)
 */
const LEGACY_STORAGE_KEY = "srm_data_v1";
let STORAGE_KEY = LEGACY_STORAGE_KEY; // becomes "srm_data_v1:<account id>" after login

// Maharashtra CCE 9-point grade scale (editable in Settings)
const DEFAULT_GRADES = [
  { min: 91, label: "A-1" },
  { min: 81, label: "A-2" },
  { min: 71, label: "B-1" },
  { min: 61, label: "B-2" },
  { min: 51, label: "C-1" },
  { min: 41, label: "C-2" },
  { min: 33, label: "D" },
  { min: 21, label: "E-1" },
  { min: 0, label: "E-2" },
];

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function defaultState() {
  return {
    version: 2,
    settings: {
      lang: "en",
      schoolName: "",
      schoolAddress: "",
      teacherName: "",
      headmasterName: "",
      academicYear: defaultAcademicYear(),
      marathiDigits: false,
      overallPassPercent: 33,
      subjectPassPercent: 33,
      annualPassPercent: 35, // इ. 5 वी व 8 वी वार्षिक परीक्षा (GR 7 Dec 2023)
      showRank: true,
      marathiGrades: true, theme: "blue", // अ१, अ२ … in Marathi
      evalMode: null, // null = सर्वंकष (साधनांनुसार) for इ. 1–8; "aksa" = only आकारिक + संकलित totals
      paper: "A4",
      fontScale: 1,
      wizardDone: false,
      nameLang: "mr",
      translitDict: {},
      grades: DEFAULT_GRADES.map((g) => ({ ...g })),
    },
    classes: [],
    register: [],
    activeClassId: null,
  };
}

function defaultAcademicYear() {
  const d = new Date();
  const y = d.getMonth() >= 5 ? d.getFullYear() : d.getFullYear() - 1; // session starts June
  return `${y}-${String((y + 1) % 100).padStart(2, "0")}`;
}

/* ---------- presets (Maharashtra pattern – everything stays editable) ---------- */
const COMP_NAMES = {
  en: { ak: "Formative", sa: "Summative", so: "Summative oral/practical", sw: "Summative written", m: "Marks" },
  mr: { ak: "आकारिक", sa: "संकलित", so: "संकलित तोंडी/प्रात्यक्षिक", sw: "संकलित लेखी", m: "गुण" },
};
/** parts that count as संकलित (summative): one part, or oral/practical + written */
const SUMMATIVE_IDS = ["sa", "so", "sw"];
/** marks for संकलित तोंडी/प्रात्यक्षिक in the 20 Aug 2010 GR (the rest of संकलित is लेखी) */
const SA_ORAL = 10;
const TERM_NAMES = { en: ["First Term", "Second Term"], mr: ["प्रथम सत्र", "द्वितीय सत्र"] };

/** subjects graded only by formative assessment (कला, कार्यानुभव, शारीरिक शिक्षण, माहिती तंत्रज्ञान, स्काउट-गाईड …) */
function isCoSubjectName(n) {
  return /कला|कार्यानुभव|शारीरिक|शा\.?\s*शि|आरोग्य|स्काउट|गाईड|माहिती\s*तंत्र|मा\.\s*त\.?|art\b|^art|work\s*exp|physical|health|drawing|scout|guide|information\s*tech|\bict\b/i.test(String(n || ""));
}

/* ---------- सर्वंकष मूल्यमापन: आकारिक साधने (tools) + संकलित लेखी / तोंडी ---------- */
const AK_TOOLS = [
  { id: "a_dn", mr: "दैनंदिन निरीक्षण", en: "Daily observation" },
  { id: "a_to", mr: "तोंडी काम", en: "Oral work" },
  { id: "a_pr", mr: "प्रात्य./प्रयोग", en: "Practical / experiment" },
  { id: "a_up", mr: "उपक्रम/कृती", en: "Activity" },
  { id: "a_pk", mr: "प्रकल्प", en: "Project" },
  { id: "a_ch", mr: "चाचणी", en: "Test" },
  { id: "a_sv", mr: "स्वाध्याय/वर्गकार्य", en: "Homework / class work" },
  { id: "a_it", mr: "इतर", en: "Other" },
];
/** usual tool marks (out of 40 for main subjects, 100 for कला …), as in school सर्वंकष मूल्यमापन sheets; scaled to the class's आकारिक marks */
const TOOL_TEMPLATES = {
  lang: { a_to: 10, a_up: 5, a_ch: 20, a_sv: 5 },
  math: { a_to: 10, a_up: 5, a_pk: 5, a_ch: 20 },
  sci: { a_to: 5, a_pr: 5, a_ch: 20, a_sv: 10 },
  social: { a_to: 5, a_up: 5, a_ch: 20, a_sv: 10 },
  art: { a_to: 30, a_pr: 50, a_sv: 20 },
  work: { a_to: 20, a_pr: 50, a_up: 30 },
  scout: { a_to: 30, a_pr: 40, a_up: 30 },
};
function subjectFamily(name) {
  const n = String(name || "").toLowerCase();
  if (/स्काउट|गाईड|scout|guide|एन\.?\s*सी\.?\s*सी|\bncc\b/.test(n)) return "scout";
  if (/कार्यानुभव|माहिती|तंत्रज्ञान|मा\.\s*त|work|\bict\b|computer|information/.test(n)) return "work";
  if (/कला|शारीरिक|शा\.?\s*शि|आरोग्य|खेळ|\bart\b|drawing|physical|health|sport/.test(n)) return "art";
  if (/गणित|math/.test(n)) return "math";
  if (/विज्ञान|science/.test(n)) return "sci";
  if (/इतिहास|भूगोल|सामाजिक|परिसर|नागरिक|history|geograph|social|civics|\bevs\b|environment/.test(n)) return "social";
  return "lang";
}
function toolLabel(id, lang = "mr") {
  const tl = AK_TOOLS.find((x) => x.id === id);
  return tl ? tl[lang] || tl.en : id;
}
/** आकारिक tools of a subject, marks scaled to akMax (whole numbers adding up to akMax) */
function toolComponents(name, akMax, lang = "mr") {
  const tpl = TOOL_TEMPLATES[subjectFamily(name)];
  const ids = AK_TOOLS.map((x) => x.id).filter((id) => tpl[id]);
  const base = ids.reduce((a, id) => a + tpl[id], 0);
  const step = akMax >= 40 && akMax % 5 === 0 ? 5 : 1;
  const vals = ids.map((id) => Math.max(step, Math.round((tpl[id] * akMax) / base / step) * step));
  const big = vals.indexOf(Math.max(...vals));
  vals[big] = Math.max(0, vals[big] + akMax - vals.reduce((a, b) => a + b, 0));
  return ids.map((id, i) => ({ id, name: toolLabel(id, lang), max: vals[i] }));
}
/** संकलित: लेखी + तोंडी (प्रात्यक्षिक for विज्ञान), तोंडी/प्रात्यक्षिक = 10 as in the GR */
function summativeComponents(name, saMax, lang = "mr") {
  const oral = Math.min(SA_ORAL, saMax);
  const prac = subjectFamily(name) === "sci";
  const mr = lang === "mr";
  return [
    { id: "sw", name: mr ? "संकलित लेखी" : "Summative written", max: saMax - oral },
    { id: "so", name: mr ? (prac ? "संकलित प्रात्यक्षिक" : "संकलित तोंडी") : prac ? "Summative practical" : "Summative oral", max: oral },
  ].filter((c) => c.max > 0);
}
/** "ak" for आकारिक parts, "sa" for संकलित parts, null for a part the teacher made up */
function partGroup(c) {
  if (c.group) return c.group;
  if (c.id === "ak" || String(c.id).startsWith("a_")) return "ak";
  if (SUMMATIVE_IDS.includes(c.id)) return "sa";
  return null;
}
/** columns of a subject in the result: आकारिक / संकलित totals when every part belongs to one, else one per part */
function partGroups(sub, lang) {
  if (sub.custom) return []; // own columns: the result shows the सत्र total and grade only (no आकारिक / संकलित)
  const cn = COMP_NAMES[lang || (typeof currentLang === "function" ? currentLang() : "mr")] || COMP_NAMES.en;
  if (sub.components.length && sub.components.every((c) => partGroup(c))) {
    return ["ak", "sa"].map((g) => {
      const comps = sub.components.filter((c) => partGroup(c) === g);
      return comps.length ? { id: g, name: cn[g], max: comps.reduce((a, c) => a + (+c.max || 0), 0), comps } : null;
    }).filter(Boolean);
  }
  return sub.components.map((c) => ({ id: c.id, name: c.name, max: c.max, comps: [c] }));
}
const hasTools = (sub) => sub.components.some((c) => String(c.id).startsWith("a_"));
/** short column heading of a part: तोंडी काम, चाचणी, लेखी, तोंडी … */
function partShort(c, lang) {
  if (String(c.id).startsWith("a_")) return c.name || toolLabel(c.id, lang);
  return String(c.name || "").replace(/^(संकलित|Summative)\s+/i, "") || c.name;
}

/** आकारिक / संकलित maximum marks by standard */
/** आकारिक : संकलित marks per सत्र, GR PRI/2010/(136/10)/PS-5 dated 20 Aug 2010 (इ. 1–8) */
function patternFor(level) {
  if (level === null || level === undefined) return [50, 50];
  if (level <= 2) return [70, 30];
  if (level <= 4) return [60, 40];
  if (level <= 6) return [50, 50];
  if (level <= 8) return [40, 60];
  return [20, 80];
}
const PATTERN_PRESETS = [
  { id: "1-2", ak: 70, sa: 30 },
  { id: "3-4", ak: 60, sa: 40 },
  { id: "5-6", ak: 50, sa: 50 },
  { id: "7-8", ak: 40, sa: 60 },
  { id: "9-10", ak: 20, sa: 80 },
];
/** main-subject parts for a pattern; split = संकलित as तोंडी/प्रात्यक्षिक + लेखी */
function patternComponents(ak, sa, lang = "mr", split = false) {
  const cn = COMP_NAMES[lang] || COMP_NAMES.en;
  if (!split) return [{ id: "ak", name: cn.ak, max: ak }, { id: "sa", name: cn.sa, max: sa }];
  const oral = Math.min(SA_ORAL, sa);
  return [{ id: "ak", name: cn.ak, max: ak }, { id: "sw", name: cn.sw, max: sa - oral }, { id: "so", name: cn.so, max: oral }];
}

/* ---------- इ. ९ वी / १० वी: each subject's own columns, as in the schools' मूल्यमापन तक्ते ----------
 * per सत्र; c(name, max, {out, group, info, last}) – out = counts as (converted), last = only in the last सत्र */
const SEC_FORMATS = {
  lang: { mr: "भाषा (मराठी / हिंदी / इंग्रजी)", en: "Language (Marathi / Hindi / English)", avg: true,
    cols: (m) => [[m ? "लेखी गुण" : "Written", 80], [m ? "श्रवण" : "Listening", 5, { g: 1 }], [m ? "भाषण" : "Speaking", 5, { g: 1 }], [m ? "स्वाध्याय १" : "Assignment 1", 5, { g: 1 }], [m ? "स्वाध्याय २" : "Assignment 2", 5, { g: 1 }]],
    groups: (m) => [null, m ? "अंतर्गत मूल्यमापन" : "Internal assessment"] },
  sci: { mr: "विज्ञान व तंत्रज्ञान", en: "Science & Technology", avg: true,
    cols: (m) => [[m ? "विज्ञान भाग १" : "Science part 1", 40, { g: 0 }], [m ? "विज्ञान भाग २" : "Science part 2", 40, { g: 0 }], [m ? "प्रात्यक्षिक (२० चे १० मध्ये रूपांतर)" : "Practical (20 → 10)", 10, { g: 1 }], [m ? "चाचणी (२० चे १० मध्ये रूपांतर)" : "Test (20 → 10)", 10, { g: 1 }]],
    groups: (m) => [m ? "लेखी" : "Written", m ? "अंतर्गत" : "Internal"] },
  math: { mr: "गणित (भाग १ व २)", en: "Mathematics (part 1 & 2)", avg: true,
    cols: (m) => [[m ? "गणित भाग १ (बीजगणित)" : "Part 1 (Algebra)", 40, { g: 0 }], [m ? "गणित भाग २ (भूमिती)" : "Part 2 (Geometry)", 40, { g: 0 }], [m ? "प्रात्यक्षिक / उपक्रम" : "Practical / activity", 10, { g: 1 }], [m ? "चाचणी" : "Test", 10, { g: 1 }]],
    groups: (m) => [m ? "लेखी" : "Written", m ? "अंतर्गत" : "Internal"] },
  soc: { mr: "सामाजिक शास्त्रे (इतिहास व राज्यशास्त्र, भूगोल)", en: "Social sciences (History & Political science, Geography)", avg: true,
    cols: (m) => [[m ? "इतिहास व राज्यशास्त्र लेखी" : "History & Pol. sci. written", 40, { g: 0 }], [m ? "गृहपाठ / स्वाध्याय" : "Homework / assignment", 10, { g: 0, out: 5 }], [m ? "बहुपर्यायी" : "Multiple choice", 10, { g: 0, out: 5 }],
      [m ? "भूगोल लेखी" : "Geography written", 40, { g: 1 }], [m ? "उपक्रम / स्वाध्याय" : "Activity / assignment", 10, { g: 1, out: 5 }], [m ? "बहुपर्यायी" : "Multiple choice", 10, { g: 1, out: 5 }]],
    groups: (m) => [m ? "इतिहास व राज्यशास्त्र" : "History & Political science", m ? "भूगोल" : "Geography"] },
  jal: { mr: "जलसुरक्षा", en: "Water security", avg: false,
    cols: (m) => [[m ? "उपक्रम (घटक १)" : "Activity (unit 1)", 10], [m ? "उपक्रम (घटक २)" : "Activity (unit 2)", 10], [m ? "प्रकल्प (घटक १ व २)" : "Project (units 1 & 2)", 15], [m ? "तोंडी / लेखी परीक्षा" : "Oral / written test", 10], [m ? "नोंदवही" : "Notebook", 10, { last: true }]] },
  def: { mr: "संरक्षणशास्त्र", en: "Defence studies", avg: true,
    cols: (m) => [[m ? "लेखी काम" : "Written work", 40], [m ? "उपक्रमातील प्रत्यक्ष सहभाग" : "Participation in activities", 60]] },
  pe: { mr: "आरोग्य व शारीरिक शिक्षण", en: "Health & Physical education", avg: true,
    cols: (m) => [
      [m ? "१०० मीटर – वेळ (सेकंद)" : "100 m – time (s)", 0, { g: 0, info: true }], [m ? "१०० मीटर – गुण" : "100 m – marks", 10, { g: 0 }],
      [m ? "गोळाफेक – अंतर" : "Shot put – distance", 0, { g: 0, info: true }], [m ? "गोळाफेक – गुण" : "Shot put – marks", 10, { g: 0 }],
      [m ? "दोरी उड्या – संख्या" : "Skipping – count", 0, { g: 1, info: true }], [m ? "दोरी उड्या – गुण" : "Skipping – marks", 10, { g: 1 }],
      [m ? "स्टँडिंग हाय जंप – अंतर" : "Standing high jump – height", 0, { g: 1, info: true }], [m ? "स्टँडिंग हाय जंप – गुण" : "Standing high jump – marks", 10, { g: 1 }],
      [m ? "सांघिक खेळातील कौशल्य" : "Team game skills", 10, { g: 2 }], [m ? "मूल्य व शिष्टाचार जोपासना उपक्रम" : "Values & manners activities", 10, { g: 2 }],
      [m ? "BMI काढणे" : "BMI", 10, { g: 3 }], [m ? "WHR / शारीरिक सुदृढता अभ्यास" : "WHR / fitness study", 10, { g: 3 }],
      [m ? "विविध खेळांतील संज्ञा" : "Terms of games", 10, { g: 4 }], [m ? "शारीरिक व्यंग व सुधारात्मक उपाय" : "Posture defects & remedies", 10, { g: 5 }]],
    groups: (m) => [m ? "मैदानी उपक्रम चाचणी" : "Field tests", m ? "कारक सुदृढता चाचणी" : "Motor fitness tests", m ? "मोठे खेळ" : "Major games", m ? "आरोग्य" : "Health", m ? "लेखी" : "Written", m ? "कार्य" : "Work"] },
};
/** which format fits a subject name */
function secFormatFor(name) {
  const n = String(name || "").toLowerCase();
  if (/जल|water/.test(n)) return "jal";
  if (/संरक्षण|defen/.test(n)) return "def";
  if (/शारीरिक|आरोग्य|शा\.?\s*शि|physical|health/.test(n)) return "pe";
  if (/विज्ञान|science/.test(n) && !/सामाजिक|social/.test(n)) return "sci";
  if (/गणित|बीजगणित|भूमिती|math|algebra|geometry/.test(n)) return "math";
  if (/सामाजिक|इतिहास|भूगोल|राज्यशास्त्र|social|history|geograph/.test(n)) return "soc";
  if (/मराठी|हिंदी|हिन्दी|इंग्रजी|इंग्लिश|संस्कृत|उर्दू|कन्नड|गुजराती|marathi|hindi|english|sanskrit|urdu|language/.test(n)) return "lang";
  return null;
}
/** a format's columns for a class's सत्र (ids stay the same when used again, so marks stay) */
function secFormatColumns(fid, lang = "mr", terms = []) {
  const f = SEC_FORMATS[fid];
  if (!f) return null;
  const m = lang === "mr";
  const groups = f.groups ? f.groups(m) : [];
  const last = terms.length ? terms[terms.length - 1].id : null;
  return f.cols(m).map(([name, max, o = {}], i) => ({
    id: `${fid}${i + 1}`, name, max: o.info ? 0 : max,
    ...(o.out !== undefined ? { out: o.out } : {}),
    ...(o.g !== undefined && groups[o.g] ? { group: groups[o.g] } : {}),
    ...(o.info ? { info: true } : {}),
    ...(o.last && last ? { terms: [last] } : {}),
  }));
}
/** put a format on a subject (own columns) */
function applySecFormat(sub, fid, lang, terms) {
  sub.components = secFormatColumns(fid, lang, terms);
  sub.custom = true;
  sub.finalAvg = !!SEC_FORMATS[fid].avg;
  return sub;
}

function defaultSubjectNames(level, lang) {
  const mr = lang === "mr";
  if (level !== null && level >= 9) return mr
    ? ["मराठी", "हिंदी", "इंग्रजी", "गणित", "विज्ञान व तंत्रज्ञान", "सामाजिक शास्त्रे", "आरोग्य व शारीरिक शिक्षण", "जलसुरक्षा", "संरक्षणशास्त्र"]
    : ["Marathi", "Hindi", "English", "Mathematics", "Science & Technology", "Social Sciences", "Health & Physical Education", "Water Security", "Defence Studies"];
  const co = mr ? ["कला", "कार्यानुभव", "शारीरिक शिक्षण"] : ["Art", "Work Experience", "Physical Education"];
  if (level !== null && level <= 2) return [...(mr ? ["मराठी", "इंग्रजी", "गणित"] : ["Marathi", "English", "Mathematics"]), ...co];
  if (level !== null && level <= 4) return [...(mr ? ["मराठी", "इंग्रजी", "गणित", "परिसर अभ्यास"] : ["Marathi", "English", "Mathematics", "EVS"]), ...co];
  if (level === 5) return [...(mr ? ["मराठी", "हिंदी", "इंग्रजी", "गणित", "परिसर अभ्यास भाग १", "परिसर अभ्यास भाग २"] : ["Marathi", "Hindi", "English", "Mathematics", "EVS Part 1", "EVS Part 2"]), ...co];
  return [...(mr ? ["मराठी", "हिंदी", "इंग्रजी", "गणित", "विज्ञान", "इतिहास व नागरिकशास्त्र", "भूगोल"] : ["Marathi", "Hindi", "English", "Mathematics", "Science", "History & Civics", "Geography"]), ...co];
}

/** every subject follows the सर्वंकष मूल्यमापन format: आकारिक साधने + संकलित लेखी / तोंडी */
function defaultEvalMode() {
  return "tools";
}

/** a subject that still has only आकारिक / संकलित totals (made before the सर्वंकष format) */
function isTotalsSubject(sub) {
  const ids = sub.components.map((c) => c.id).join(",");
  return ["ak,sa", "ak,sw,so", "ak,so,sw", "ak"].includes(ids);
}
/** the same subject in the सर्वंकष format, with the same आकारिक and संकलित maximum marks */
function toToolsComponents(sub, lang = "mr") {
  const ak = sub.components.filter((c) => partGroup(c) === "ak").reduce((a, c) => a + (+c.max || 0), 0);
  const sa = sub.components.filter((c) => partGroup(c) === "sa").reduce((a, c) => a + (+c.max || 0), 0);
  return isCoSubjectName(sub.name) || sub.kind === "co" ? toolComponents(sub.name, ak + sa || 100, lang) : subjectComponents(sub.name, "tools", ak, sa, lang);
}
/** marks already typed for some of these parts of a subject? */
function hasMarksFor(cls, sub, comps) {
  const ids = new Set(comps.map((c) => c.id));
  for (const m of Object.values(cls.marks || {})) {
    for (const k of Object.keys(m || {})) {
      const [, sid, cid] = k.split(":");
      if (sid === sub.id && ids.has(cid)) return true;
    }
  }
  return false;
}
/** parts of a subject for a mode: tools | aksa | split | ak */
function subjectComponents(name, mode, ak, sa, lang = "mr") {
  const cn = COMP_NAMES[lang] || COMP_NAMES.en;
  const co = isCoSubjectName(name);
  if (co || mode === "ak") return mode === "tools" ? toolComponents(name, co ? 100 : ak + sa, lang) : [{ id: "ak", name: cn.ak, max: co ? 100 : ak + sa }];
  if (mode === "tools") return [...toolComponents(name, ak, lang), ...summativeComponents(name, sa, lang)];
  return patternComponents(ak, sa, lang, mode === "split");
}

function makeSubject(name, level, lang = "mr", pattern, mode, terms) {
  const [ak, sa] = pattern || patternFor(level);
  const co = isCoSubjectName(name);
  // इ. ९ वी / १० वी: the subject's own format (लेखी + अंतर्गत …), no आकारिक / संकलित
  const fid = level >= 9 && !pattern && !mode ? secFormatFor(name) : null;
  if (fid) return applySecFormat({ id: uid(), name, kind: co ? "co" : "main", inTotal: true, passPercent: null }, fid, lang, terms || defaultTerms(lang));
  return {
    id: uid(),
    name,
    kind: co ? "co" : "main",
    inTotal: true,
    passPercent: null, // null = use the school setting
    components: subjectComponents(name, mode || defaultEvalMode(level), ak, sa, lang),
  };
}

function defaultTerms(lang = "mr") {
  const n = TERM_NAMES[lang] || TERM_NAMES.en;
  return [{ id: "t1", name: n[0] }, { id: "t2", name: n[1] }];
}

/** Bring any class object (old or new) to the current shape */
function normalizeClass(c, lang = "mr") {
  const cn = COMP_NAMES[lang] || COMP_NAMES.en;
  const cls = {
    id: c.id || uid(),
    name: c.name || "",
    division: c.division || "",
    exam: c.exam || "",
    role: c.role === "subject" ? "subject" : "class",
    roleSet: !!c.roleSet,   // has the teacher told us his/her role in this class?
    notMine: !!c.notMine,   // a class the teacher does not work with (kept, but shown last)
    mySubjects: Array.isArray(c.mySubjects) ? c.mySubjects : [],
    terms: Array.isArray(c.terms) && c.terms.length ? c.terms.map((t, i) => ({ id: t.id || "t" + (i + 1), name: t.name || "" })) : defaultTerms(lang),
    // सत्र taken out of the class: name and place kept, so the सत्र and its marks can be brought back
    ...(Array.isArray(c.oldTerms) && c.oldTerms.length ? { oldTerms: c.oldTerms.filter((x) => x && x.id).map((x) => ({ id: String(x.id), name: String(x.name || ""), pos: +x.pos || 0, at: +x.at || 0 })) } : {}),
    subjects: (c.subjects || []).map((sub) => {
      const comps = Array.isArray(sub.components) && sub.components.length
        ? sub.components.map((k, i) => ({
          id: k.id || "c" + i, name: k.name || "", max: +k.max || 0,
          // own columns (⚙️): counts as (e.g. out of 10 → 5), heading, only a note (not in the total), only in some सत्र
          ...(k.out !== undefined && k.out !== null && k.out !== "" && +k.out !== +k.max ? { out: +k.out } : {}),
          ...(k.group ? { group: String(k.group) } : {}),
          ...(k.info ? { info: true } : {}),
          ...(Array.isArray(k.terms) && k.terms.length ? { terms: k.terms.map(String) } : {}),
          ...(k.formula ? { formula: String(k.formula) } : {}),   // worked out: =A+B …
          ...(k.formula && k.isTotal ? { isTotal: true } : {}),    // this formula is the सत्र total
          ...(k.top ? { top: String(k.top) } : {}),                // a second heading, above "group"
        }))
        : [{ id: "m", name: cn.m, max: +sub.max || 100 }]; // old single-marks subject
      return {
        id: sub.id || uid(),
        name: sub.name || "",
        kind: sub.kind || (isCoSubjectName(sub.name) ? "co" : "main"),
        inTotal: sub.inTotal !== false,
        passPercent: sub.passPercent ?? (sub.pass && sub.max ? Math.round((sub.pass / sub.max) * 100) : null),
        components: comps,
        ...(sub.custom ? { custom: true } : {}),        // own columns (इ. ९ वी / १० वी नमुने): no आकारिक / संकलित
        ...(sub.custom && Grid.valid(sub.grid, comps.length) ? { grid: { rows: sub.grid.rows.map((r) => r.map((x) => String(x ?? ""))), merges: sub.grid.merges.map((m) => ({ r: +m.r, c: +m.c, rs: +m.rs, cs: +m.cs })) } } : {}), // heading cells typed and merged like Excel
        ...(sub.finalAvg !== undefined ? { finalAvg: !!sub.finalAvg } : {}), // वार्षिक: (अ+ब) ÷ सत्र = सरासरी
        ...(sub.teacher ? { teacher: String(sub.teacher) } : {}),
      };
    }),
    students: (c.students || []).map((st) => ({ id: st.id || uid(), ...st })),
    marks: c.marks || {},
    remarks: c.remarks || {},
    shared: c.shared || null,
    // the class teacher's name and Gmail (a subject teacher's marks go there by themselves through Google Drive)
    ct: c.ct && (c.ct.uid || c.ct.key || c.ct.name) ? { name: String(c.ct.name || ""), uid: String(c.ct.uid || ""), key: String(c.ct.key || c.ct.email || "").trim().toLowerCase() } : null,
    // class teacher: subject teachers' marks files in Google Drive that come into this result by themselves
    links: Array.isArray(c.links) ? c.links.filter((l) => l && l.id) : [],
    v: 2,
  };
  if (c.v !== 2) {
    // old format: marks[student][subjectId] -> first term, single component
    const t1 = cls.terms[0].id;
    for (const sid of Object.keys(cls.marks)) {
      const m = cls.marks[sid] || {};
      const out = {};
      for (const [k, v] of Object.entries(m)) out[k.includes(":") ? k : `${t1}:${k}:${cls.subjects.find((s) => s.id === k)?.components[0].id || "m"}`] = v;
      cls.marks[sid] = out;
    }
  }
  // the सर्वंकष format for every subject: subjects with only totals and no marks yet change by themselves;
  // a subject that already has total marks keeps them until the teacher changes it (class settings)
  for (const sub of cls.subjects) {
    if (sub.custom) continue;
    if (isTotalsSubject(sub) && !hasMarksFor(cls, sub, sub.components)) sub.components = toToolsComponents(sub, lang);
  }
  return cls;
}

const Store = {
  /** Use this teacher's own data. The first account on a device takes over older data saved before login existed. */
  useAccount(id, adoptOld) {
    STORAGE_KEY = `${LEGACY_STORAGE_KEY}:${id}`;
    if (adoptOld && !localStorage.getItem(STORAGE_KEY)) {
      const old = localStorage.getItem(LEGACY_STORAGE_KEY);
      if (old) {
        localStorage.setItem(STORAGE_KEY, old);
        localStorage.removeItem(LEGACY_STORAGE_KEY);
      }
    }
  },

  load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      return Store.normalize(JSON.parse(raw));
    } catch (e) {
      console.error("Failed to load data", e);
      return defaultState();
    }
  },

  normalize(data) {
    const base = defaultState();
    const s = { ...base, ...data, settings: { ...base.settings, ...(data.settings || {}) } };
    if (!Array.isArray(s.settings.grades) || !s.settings.grades.length) s.settings.grades = base.settings.grades;
    s.classes = (s.classes || []).map((c) => normalizeClass(c, s.settings.lang));
    s.register = Array.isArray(s.register) ? s.register : [];
    s.version = 2;
    if (!s.classes.find((c) => c.id === s.activeClassId)) s.activeClassId = s.classes[0]?.id || null;
    return s;
  },

  /** stamp: mark the data as changed now (used to keep Google Drive and the device in step) */
  save(state, { stamp = true } = {}) {
    try {
      if (stamp) state.updatedAt = Date.now();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      return true;
    } catch (e) {
      console.error("Failed to save", e);
      alert("Could not save data (storage full?). Please download a backup.");
      return false;
    }
  },
};

/** Create a new class (subjects may be names or subject objects) */
function newClass({ name, division, exam, subjects, terms, role, mySubjects, roleSet }) {
  const lang = (typeof App !== "undefined" && App.state?.settings.lang) || "mr";
  const level = typeof classLevel === "function" ? classLevel(name) : null;
  const tms = terms || defaultTerms(lang);
  const subs = (subjects || []).map((s) => (typeof s === "string" ? makeSubject(s, level, lang, undefined, undefined, tms) : s));
  return normalizeClass({ id: uid(), name, division, exam, subjects: subs, terms: tms, role, mySubjects, roleSet, v: 2 }, lang);
}

/* ---------- marks columns ---------- */
function colKey(termId, subjectId, compId) {
  return `${termId}:${subjectId}:${compId}`;
}
/* ---------- own columns (⚙️ on the marks page) ---------- */
/** columns of a subject in one सत्र (a column can be only for some सत्र); no termId = all */
function compsFor(sub, termId) {
  return termId ? sub.components.filter((c) => !c.terms || !c.terms.length || c.terms.includes(termId)) : sub.components;
}
/** marks a column counts as: its own max, or the converted max (e.g. typed out of 10, counts out of 5); 0 for a note */
function compOut(c) {
  if (c.formula) return 0; // a formula column is worked out, not added (unless it is the सत्र total)
  return c.info ? 0 : c.out !== undefined && c.out !== null && c.out !== "" ? +c.out : +c.max || 0;
}
/** the typed mark as it counts (converted) */
function partValue(c, v) {
  if (typeof v !== "number" || c.info) return v;
  const out = compOut(c);
  return out !== +c.max && +c.max ? Math.round(((v * out) / c.max) * 100) / 100 : v;
}
const isConverted = (c) => !c.info && !c.formula && compOut(c) !== +c.max;
/** columns marks are typed in (not formulas) */
function inputComps(sub, termId) {
  return compsFor(sub, termId).filter((c) => !c.formula);
}
/** headings of a subject's own columns, in order: [{name, comps, max}] (only columns that count) */
function colGroups(sub, termId) {
  const out = [];
  for (const c of compsFor(sub, termId)) {
    if (!c.group || c.info || c.formula) continue;
    let g = out.find((x) => x.name === c.group);
    if (!g) out.push((g = { name: c.group, comps: [], max: 0 }));
    g.comps.push(c);
    g.max += compOut(c);
  }
  return out;
}
/** maximum marks of a subject in a सत्र (all सत्र columns when no termId) */
function subjectMax(sub, termId) {
  const tf = totalFormula(sub, termId);
  if (tf) return fmlMax(sub, tf, termId);
  return compsFor(sub, termId).reduce((a, c) => a + compOut(c), 0);
}
/** maximum for a heading row shared by all सत्र: one number, or "45 / 55" when the सत्र differ */
function subjectMaxLabel(sub, terms) {
  const ms = terms.map((tm) => subjectMax(sub, tm.id));
  return ms.every((x) => x === ms[0]) ? ms[0] : ms.join(" / ");
}
function classMaxLabel(cls) {
  const ms = cls.terms.map((tm) => cls.subjects.filter((x) => x.inTotal !== false).reduce((a, x) => a + subjectMax(x, tm.id), 0));
  return ms.every((x) => x === ms[0]) ? ms[0] : ms.join(" / ");
}
/** वार्षिक maximum: every सत्र together */
function subjectYearMax(sub, terms) {
  return terms.reduce((a, tm) => a + subjectMax(sub, tm.id), 0);
}
/** One markable column, used by the entry screens: {id, name, max, term, subject, comp} */
function getColumn(cls, key) {
  const [tid, sid, cid] = String(key).split(":");
  const term = cls.terms.find((t) => t.id === tid);
  const subject = cls.subjects.find((s) => s.id === sid);
  const comp = subject?.components.find((c) => c.id === cid);
  if (!term || !subject || !comp) return null;
  const label = subject.components.length > 1 ? `${subject.name} · ${comp.name}` : subject.name;
  // a note column (time, distance …) has no maximum
  return { id: key, name: `${label} · ${term.name}`, short: label, max: comp.info ? Infinity : comp.max, info: !!comp.info, term, subject, comp };
}
function columnsOf(cls, { termId, subjectIds } = {}) {
  const out = [];
  for (const term of cls.terms) {
    if (termId && term.id !== termId) continue;
    for (const sub of cls.subjects) {
      if (subjectIds && !subjectIds.includes(sub.id)) continue;
      for (const comp of inputComps(sub, term.id)) out.push(getColumn(cls, colKey(term.id, sub.id, comp.id)));
    }
  }
  return out;
}
/** subjects this teacher works on in this class */
function mySubjectsOf(cls) {
  if (cls.role !== "subject") return cls.subjects;
  const mine = cls.subjects.filter((s) => cls.mySubjects.includes(s.id));
  return mine.length ? mine : cls.subjects;
}
function isClassTeacher(cls) {
  return !cls || cls.role !== "subject";
}

/** Parse a raw marks cell value. Returns number, "AB", or "" (empty). */
function parseMark(raw) {
  if (raw === null || raw === undefined) return "";
  let s = fromMarathiDigits(String(raw)).trim();
  if (s === "") return "";
  if (/^(ab|a|abs|absent|गैरहजर|गै)$/i.test(s)) return "AB";
  s = s.replace(",", ".");
  const n = Number(s);
  if (!isFinite(n) || n < 0) return null; // invalid
  return Math.round(n * 100) / 100;
}

function sortByRoll(a, b) {
  const na = parseFloat(a.roll), nb = parseFloat(b.roll);
  if (!isNaN(na) && !isNaN(nb) && na !== nb) return na - nb;
  return String(a.roll).localeCompare(String(b.roll), undefined, { numeric: true });
}

/* ---------- formulas in own columns: =A+B, =(A+B)/2, =SUM(A:D), =ROUND(E/2) ----------
   Letters are the subject's columns in order (A = first). Saved with column ids ({id}), so moving a column
   does not break a formula. No eval(): a small parser. */
const FML_FUNCS = { SUM: 1, AVERAGE: 1, AVG: 1, ROUND: 1, MAX: 1, MIN: 1, ABS: 1 };
function colLetter(i) {
  let s = "";
  i++;
  while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); }
  return s;
}
function letterIndex(l) {
  let n = 0;
  for (const ch of l.toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}
/** text → tree; refs as column ids. Throws Error(message) for a wrong formula. */
function parseFormula(text, comps) {
  const src = String(text || "").replace(/[०-९]/g, (d) => "०१२३४५६७८९".indexOf(d)).replace(/[×✕]/g, "*").replace(/÷/g, "/").replace(/^\s*=/, "").trim();
  if (!src) throw new Error(t("fx.empty"));
  let i = 0;
  const peek = () => { while (src[i] === " ") i++; return src[i]; };
  const ref = () => {
    if (peek() === "{") { const j = src.indexOf("}", i); const id = src.slice(i + 1, j); i = j + 1; if (!comps.some((c) => c.id === id)) throw new Error(t("fx.badRef", { r: "?" })); return id; }
    const m = /^[A-Za-z]+/.exec(src.slice(i));
    if (!m) return null;
    const idx = letterIndex(m[0]);
    if (!comps[idx]) throw new Error(t("fx.badRef", { r: m[0].toUpperCase() }));
    i += m[0].length;
    return comps[idx].id;
  };
  const primary = () => {
    const ch = peek();
    if (ch === "(") { i++; const e = expr(); if (peek() !== ")") throw new Error(t("fx.bracket")); i++; return e; }
    const num = /^\d+(\.\d+)?|^\.\d+/.exec(src.slice(i));
    if (num) { i += num[0].length; return { t: "n", v: +num[0] }; }
    const fn = /^([A-Za-z]+)\s*\(/.exec(src.slice(i));
    if (fn && FML_FUNCS[fn[1].toUpperCase()]) {
      i += fn[0].length;
      const args = [];
      if (peek() !== ")") {
        for (;;) {
          const save = i;
          const a = ref();
          if (a && peek() === ":") { i++; const b = ref(); if (!b) throw new Error(t("fx.range")); args.push({ t: "rg", a, b }); }
          else { i = save; args.push(expr()); }
          if (peek() === ",") { i++; continue; }
          break;
        }
      }
      if (peek() !== ")") throw new Error(t("fx.bracket"));
      i++;
      return { t: "f", name: fn[1].toUpperCase() === "AVG" ? "AVERAGE" : fn[1].toUpperCase(), args };
    }
    const r = ref();
    if (r) return { t: "r", id: r };
    throw new Error(t("fx.unknown", { s: src.slice(i, i + 6) || "…" }));
  };
  const factor = () => { if (peek() === "-") { i++; return { t: "neg", x: factor() }; } if (peek() === "+") { i++; } return primary(); };
  const term = () => { let l = factor(); while (peek() === "*" || peek() === "/") { const o = src[i++]; l = { t: "op", o, l, r: factor() }; } return l; };
  const expr = () => { let l = term(); while (peek() === "+" || peek() === "-") { const o = src[i++]; l = { t: "op", o, l, r: term() }; } return l; };
  const tree = expr();
  if (peek() !== undefined) throw new Error(t("fx.unknown", { s: src.slice(i, i + 6) }));
  return tree;
}
/** ids used by a tree (ranges expanded by column order) */
function fmlRefs(tree, comps, out = []) {
  if (!tree) return out;
  if (tree.t === "r") out.push(tree.id);
  else if (tree.t === "rg") { let a = comps.findIndex((c) => c.id === tree.a), b = comps.findIndex((c) => c.id === tree.b); if (a > b) [a, b] = [b, a]; for (let k = a; k <= b; k++) out.push(comps[k].id); }
  else if (tree.t === "op") { fmlRefs(tree.l, comps, out); fmlRefs(tree.r, comps, out); }
  else if (tree.t === "neg") fmlRefs(tree.x, comps, out);
  else if (tree.t === "f") tree.args.forEach((a) => fmlRefs(a, comps, out));
  return out;
}
/** value of a tree; val(id) gives a number (missing = 0) */
function fmlEval(tree, comps, val) {
  const ev = (n) => {
    if (n.t === "n") return n.v;
    if (n.t === "r") return val(n.id);
    if (n.t === "neg") return -ev(n.x);
    if (n.t === "op") { const a = ev(n.l), b = ev(n.r); return n.o === "+" ? a + b : n.o === "-" ? a - b : n.o === "*" ? a * b : b === 0 ? 0 : a / b; }
    if (n.t === "f") {
      const list = [];
      for (const a of n.args) if (a.t === "rg") fmlRefs(a, comps).forEach((id) => list.push(val(id))); else list.push(ev(a));
      if (n.name === "SUM") return list.reduce((x, y) => x + y, 0);
      if (n.name === "AVERAGE") return list.length ? list.reduce((x, y) => x + y, 0) / list.length : 0;
      if (n.name === "MAX") return list.length ? Math.max(...list) : 0;
      if (n.name === "MIN") return list.length ? Math.min(...list) : 0;
      if (n.name === "ABS") return Math.abs(list[0] || 0);
      if (n.name === "ROUND") { const d = Math.max(0, Math.min(4, Math.round(list[1] || 0))); const p = 10 ** d; return Math.round((list[0] || 0) * p) / p; }
    }
    return 0;
  };
  const v = ev(tree);
  return Number.isFinite(v) ? Math.round(v * 100) / 100 : 0;
}
/** saved form ({id}) → letters for the teacher */
function fmlToLetters(f, comps) {
  return "=" + String(f || "").replace(/^=/, "").replace(/\{([^}]+)\}/g, (m, id) => { const k = comps.findIndex((c) => c.id === id); return k < 0 ? "?" : colLetter(k); });
}
/** the teacher's letters → saved form ({id}); throws for a wrong formula */
function fmlFromLetters(text, comps) {
  parseFormula(text, comps); // throws for a wrong formula
  // keep the teacher's own writing; only column letters become ids (function names like SUM stay)
  const src = String(text).replace(/[०-९]/g, (d) => "०१२३४५६७८९".indexOf(d)).replace(/[×✕]/g, "*").replace(/÷/g, "/").replace(/^\s*=/, "").trim();
  return src.replace(/\{[^}]*\}|[A-Za-z]+(?=\s*\()|[A-Za-z]+/g, (tok) => {
    if (tok.startsWith("{") || FML_FUNCS[tok.toUpperCase()]) return tok.startsWith("{") ? tok : tok.toUpperCase();
    const c = comps[letterIndex(tok)];
    return c ? `{${c.id}}` : tok;
  });
}
function fmlFromLettersTree(text, comps) {
  const tree = parseFormula(text, comps);
  const w = (n) => {
    if (n.t === "n") return String(n.v);
    if (n.t === "r") return `{${n.id}}`;
    if (n.t === "rg") return `{${n.a}}:{${n.b}}`;
    if (n.t === "neg") return `-${w(n.x)}`;
    if (n.t === "op") return `(${w(n.l)}${n.o}${w(n.r)})`;
    if (n.t === "f") return `${n.name}(${n.args.map(w).join(",")})`;
    return "";
  };
  return w(tree).replace(/^\((.*)\)$/, "$1");
}
/** one subject's formula values in a सत्र: {id: value | "" | "AB"}; vals(id) = typed value */
function fmlValues(sub, termId, typed) {
  const comps = sub.components;
  const out = {}, busy = new Set();
  const get = (id) => {
    const c = comps.find((x) => x.id === id);
    if (!c) return "";
    if (!c.formula) return typed(id);
    if (id in out) return out[id];
    if (busy.has(id)) return ""; // a formula that uses itself
    busy.add(id);
    let res = "";
    try {
      const tree = parseFormula(c.formula, comps);
      const refs = fmlRefs(tree, comps);
      const vs = refs.map(get);
      if (refs.length && vs.every((v) => v === "" || v === undefined)) res = "";
      else if (refs.length && vs.every((v) => v === "AB")) res = "AB";
      else res = fmlEval(tree, comps, (rid) => { const v = get(rid); return typeof v === "number" ? v : 0; });
    } catch (e) { res = ""; }
    busy.delete(id);
    return (out[id] = res);
  };
  for (const c of compsFor(sub, termId)) if (c.formula) get(c.id);
  return out;
}
/** the column that is the सत्र total (a formula column marked "एकूण"), if any */
function totalFormula(sub, termId) {
  return compsFor(sub, termId).find((c) => c.formula && c.isTotal) || null;
}
/** maximum of a formula column: the formula worked out with every column at its maximum */
function fmlMax(sub, c, termId) {
  if (c.max) return +c.max;
  const here = new Set(compsFor(sub, termId).map((x) => x.id)); // a column of another सत्र counts 0
  const v = fmlValues({ ...sub, components: sub.components }, null, (id) => { const x = sub.components.find((k) => k.id === id); return x && here.has(id) ? (x.info ? 0 : +x.max || 0) : 0; })[c.id];
  return typeof v === "number" ? v : 0;
}


/* ---------- a सत्र taken out by mistake: its marks are never deleted, so it can come back ---------- */
/** how many marks are kept under a सत्र */
function termMarkCount(cls, termId) {
  let n = 0;
  const pre = termId + ":";
  for (const m of Object.values(cls.marks || {})) for (const [k, v] of Object.entries(m || {})) if (k.startsWith(pre) && v !== "" && v !== null && v !== undefined) n++;
  return n;
}
/** सत्र whose marks are still kept but that are no longer in the class: [{id, name, count}] */
function lostTerms(cls, lang = (typeof App !== "undefined" && App.state?.settings?.lang) || "mr") {
  const have = new Set(cls.terms.map((x) => x.id));
  const count = new Map();
  for (const m of Object.values(cls.marks || {})) for (const [k, v] of Object.entries(m || {})) {
    const tid = k.split(":")[0];
    if (!have.has(tid) && k.includes(":") && v !== "" && v !== null && v !== undefined) count.set(tid, (count.get(tid) || 0) + 1);
  }
  const defs = defaultTerms(lang);
  return [...count].map(([id, n]) => {
    const old = (cls.oldTerms || []).find((x) => x.id === id);
    const def = defs.find((x) => x.id === id);
    return { id, count: n, name: old?.name || def?.name || (lang === "mr" ? "जुने सत्र" : "Old term"), pos: old ? old.pos : def ? defs.indexOf(def) : cls.terms.length };
  }).sort((a, b) => a.pos - b.pos);
}
/** remember a सत्र that is being taken out (only when it has marks) */
function rememberTerm(cls, term, pos) {
  cls.oldTerms = (cls.oldTerms || []).filter((x) => x.id !== term.id);
  cls.oldTerms.push({ id: term.id, name: term.name, pos, at: Date.now() });
}
/** bring a सत्र back with all its marks. If a new सत्र of the same name was made since, the two become one
 *  (marks typed in the new one stay; the rest come from the old one). Returns the सत्र. */
function restoreTerm(cls, termId) {
  const lost = lostTerms(cls).find((x) => x.id === termId);
  if (!lost || cls.terms.some((x) => x.id === termId)) return cls.terms.find((x) => x.id === termId) || null;
  const norm = (x) => String(x || "").replace(/\s+/g, "").toLowerCase();
  const same = cls.terms.find((x) => norm(x.name) === norm(lost.name));
  let term;
  if (same) {
    const from = same.id + ":";
    for (const m of Object.values(cls.marks || {})) for (const k of Object.keys(m || {})) {
      if (!k.startsWith(from)) continue;
      m[termId + k.slice(same.id.length)] = m[k];
      delete m[k];
    }
    for (const sub of cls.subjects) for (const c of sub.components) if (c.terms) c.terms = [...new Set(c.terms.map((x) => (x === same.id ? termId : x)))];
    same.id = termId;
    term = same;
  } else {
    term = { id: termId, name: lost.name };
    cls.terms.splice(Math.min(Math.max(0, lost.pos), cls.terms.length), 0, term);
  }
  cls.oldTerms = (cls.oldTerms || []).filter((x) => x.id !== termId);
  if (!cls.oldTerms.length) delete cls.oldTerms;
  return term;
}
