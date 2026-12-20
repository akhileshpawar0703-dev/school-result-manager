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

/** subjects graded only by formative assessment (कला, कार्यानुभव, शारीरिक शिक्षण …) */
function isCoSubjectName(n) {
  return /कला|कार्यानुभव|शारीरिक|शा\.?\s*शि|आरोग्य|स्काउट|art\b|^art|work\s*exp|physical|health|drawing/i.test(String(n || ""));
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
  return [{ id: "ak", name: cn.ak, max: ak }, { id: "so", name: cn.so, max: oral }, { id: "sw", name: cn.sw, max: sa - oral }];
}

function defaultSubjectNames(level, lang) {
  const mr = lang === "mr";
  const co = mr ? ["कला", "कार्यानुभव", "शारीरिक शिक्षण"] : ["Art", "Work Experience", "Physical Education"];
  if (level !== null && level <= 2) return [...(mr ? ["मराठी", "इंग्रजी", "गणित"] : ["Marathi", "English", "Mathematics"]), ...co];
  if (level !== null && level <= 4) return [...(mr ? ["मराठी", "इंग्रजी", "गणित", "परिसर अभ्यास"] : ["Marathi", "English", "Mathematics", "EVS"]), ...co];
  if (level === 5) return [...(mr ? ["मराठी", "हिंदी", "इंग्रजी", "गणित", "परिसर अभ्यास भाग १", "परिसर अभ्यास भाग २"] : ["Marathi", "Hindi", "English", "Mathematics", "EVS Part 1", "EVS Part 2"]), ...co];
  return [...(mr ? ["मराठी", "हिंदी", "इंग्रजी", "गणित", "विज्ञान", "इतिहास व नागरिकशास्त्र", "भूगोल"] : ["Marathi", "Hindi", "English", "Mathematics", "Science", "History & Civics", "Geography"]), ...co];
}

function makeSubject(name, level, lang = "mr", pattern) {
  const [ak, sa] = pattern || patternFor(level);
  const cn = COMP_NAMES[lang] || COMP_NAMES.en;
  const co = isCoSubjectName(name);
  return {
    id: uid(),
    name,
    kind: co ? "co" : "main",
    inTotal: true,
    passPercent: null, // null = use the school setting
    components: co ? [{ id: "ak", name: cn.ak, max: 100 }] : patternComponents(ak, sa, lang),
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
    subjects: (c.subjects || []).map((sub) => {
      const comps = Array.isArray(sub.components) && sub.components.length
        ? sub.components.map((k, i) => ({ id: k.id || "c" + i, name: k.name || "", max: +k.max || 0 }))
        : [{ id: "m", name: cn.m, max: +sub.max || 100 }]; // old single-marks subject
      return {
        id: sub.id || uid(),
        name: sub.name || "",
        kind: sub.kind || (isCoSubjectName(sub.name) ? "co" : "main"),
        inTotal: sub.inTotal !== false,
        passPercent: sub.passPercent ?? (sub.pass && sub.max ? Math.round((sub.pass / sub.max) * 100) : null),
        components: comps,
      };
    }),
    students: (c.students || []).map((st) => ({ id: st.id || uid(), ...st })),
    marks: c.marks || {},
    remarks: c.remarks || {},
    shared: c.shared || null,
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
  const subs = (subjects || []).map((s) => (typeof s === "string" ? makeSubject(s, level, lang) : s));
  return normalizeClass({ id: uid(), name, division, exam, subjects: subs, terms: terms || defaultTerms(lang), role, mySubjects, roleSet, v: 2 }, lang);
}

/* ---------- marks columns ---------- */
function colKey(termId, subjectId, compId) {
  return `${termId}:${subjectId}:${compId}`;
}
function subjectMax(sub) {
  return sub.components.reduce((a, c) => a + (+c.max || 0), 0);
}
/** One markable column, used by the entry screens: {id, name, max, term, subject, comp} */
function getColumn(cls, key) {
  const [tid, sid, cid] = String(key).split(":");
  const term = cls.terms.find((t) => t.id === tid);
  const subject = cls.subjects.find((s) => s.id === sid);
  const comp = subject?.components.find((c) => c.id === cid);
  if (!term || !subject || !comp) return null;
  const label = subject.components.length > 1 ? `${subject.name} · ${comp.name}` : subject.name;
  return { id: key, name: `${label} · ${term.name}`, short: label, max: comp.max, term, subject, comp };
}
function columnsOf(cls, { termId, subjectIds } = {}) {
  const out = [];
  for (const term of cls.terms) {
    if (termId && term.id !== termId) continue;
    for (const sub of cls.subjects) {
      if (subjectIds && !subjectIds.includes(sub.id)) continue;
      for (const comp of sub.components) out.push(getColumn(cls, colKey(term.id, sub.id, comp.id)));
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
