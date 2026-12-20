/* Load the whole school's student list in one step.
 * Works with the UDISE+ "List of All Students" export and similar lists:
 *   Class | Section | Name | Gender | Father Name | Mother Name | Name As per AADHAAR | (DOB, PEN, Roll No, Admission No …)
 * from Excel (.xlsx/.xls/.ods), CSV or PDF.
 * Classes are created from Class + Section; the teacher ticks which classes to load.
 */

const SCHOOL_ALIASES = {
  class: ["class", "std", "standard", "class name", "grade", "इयत्ता", "वर्ग"],
  section: ["section", "sec", "div", "division", "तुकडी"],
  roll: ["roll", "roll no", "rollno", "roll number", "r no", "rno", "हजेरी क्र", "हजेरी क्रमांक", "हजेरी"],
  name: ["name", "student name", "name of student", "name of the student", "students name", "student s name", "full name", "नाव", "विद्यार्थ्याचे नाव", "विद्यार्थ्याचे पूर्ण नाव"],
  gender: ["gender", "sex", "लिंग", "मुलगा मुलगी"],
  father: ["father name", "father s name", "fathers name", "father", "name of father", "वडिलांचे नाव", "वडील"],
  mother: ["mother name", "mother s name", "mothers name", "mother", "name of mother", "आईचे नाव", "आई"],
  aadhaarName: ["name as per aadhaar", "name as per aadhar", "name as per", "aadhaar name", "aadhar name", "आधारप्रमाणे नाव"],
  dob: ["dob", "date of birth", "birth date", "date of birth dd mm yyyy", "जन्मतारीख", "जन्म दिनांक"],
  gr: ["gr", "gr no", "grno", "general register", "general register no", "admission no", "admission number", "adm no", "register no", "जनरल रजि क्र", "दाखल क्रमांक"],
  pen: ["pen", "student pen", "pen no", "pen number"],
  contact: ["contact", "contact no", "mobile", "mobile no", "mobile number", "phone", "phone number", "संपर्क", "मोबाईल"],
};

function normHead(h) {
  return fromMarathiDigits(String(h ?? "")).toLowerCase().replace(/['’`]/g, " ").replace(/[.:_\-()/\\]/g, " ").replace(/\s+/g, " ").trim();
}

/** Which field a heading means (or null) */
function headerField(h) {
  const n = normHead(h);
  if (!n) return null;
  for (const [f, al] of Object.entries(SCHOOL_ALIASES)) if (al.includes(n)) return f;
  return null;
}

/** 5 for "V", "5", "5th", "Class V", "पाचवी"; 0 for nursery/KG; null if unknown */
function classLevel(name) {
  let s = fromMarathiDigits(String(name ?? "")).trim().toUpperCase().replace(/^(CLASS|STD\.?|STANDARD|GRADE|इयत्ता)\s*/, "").replace(/\s*(ST|ND|RD|TH|वी|ली|री|थी)$/, "").trim();
  const d = s.match(/^\d+/);
  if (d) return +d[0];
  const roman = { I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6, VII: 7, VIII: 8, IX: 9, X: 10, XI: 11, XII: 12 };
  if (roman[s]) return roman[s];
  const mr = { "पहिली": 1, "दुसरी": 2, "तिसरी": 3, "चौथी": 4, "पाचवी": 5, "सहावी": 6, "सातवी": 7, "आठवी": 8, "नववी": 9, "दहावी": 10, "अकरावी": 11, "बारावी": 12 };
  for (const [k, v] of Object.entries(mr)) if (String(name).includes(k)) return v;
  if (/NURSERY|PRE|KG|LKG|UKG|BAL|बाल|अंगणवाडी/.test(s)) return 0;
  return null;
}

function classKey(name, section) {
  const lv = classLevel(name);
  return (lv !== null ? "L" + lv : String(name).trim().toUpperCase()) + "|" + String(section ?? "").trim().toUpperCase();
}

function sortClasses(classes) {
  return classes.sort((a, b) => {
    const la = classLevel(a.name), lb = classLevel(b.name);
    if (la !== lb) return (la ?? 99) - (lb ?? 99);
    return String(a.division).localeCompare(String(b.division)) || String(a.exam).localeCompare(String(b.exam));
  });
}

function normPersonName(s) {
  return String(s ?? "").toUpperCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
}
function titleCase(s) {
  return String(s ?? "").toLowerCase().replace(/(^|[\s.'-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase());
}
function normGender(g) {
  const s = String(g ?? "").trim().toLowerCase();
  if (/^(m|male|boy|b|पुरुष|मुलगा|पु)$/.test(s)) return "male";
  if (/^(f|female|girl|g|स्त्री|मुलगी|स्त्री)$/.test(s)) return "female";
  if (/trans|other|इतर/.test(s)) return "other";
  return "";
}

const SchoolImport = {
  /** File -> { rows: [[...]], pre: "text before the table" } */
  async readFile(file) {
    const name = file.name.toLowerCase();
    if (name.endsWith(".pdf") || file.type === "application/pdf") return SchoolImport.pdfRows(file);
    await loadXLSX();
    let wb;
    if (name.endsWith(".csv") || name.endsWith(".txt")) wb = XLSX.read(await file.text(), { type: "string", raw: true });
    else wb = XLSX.read(await file.arrayBuffer(), { type: "array", cellDates: true });
    // use the sheet that has the biggest table
    let best = { rows: [], pre: "" };
    for (const sn of wb.SheetNames) {
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[sn], { header: 1, defval: "", raw: false, dateNF: "dd/mm/yyyy" });
      if (rows.length > best.rows.length) best = { rows, pre: "" };
    }
    return best;
  },

  /** PDF table -> rows.
   *  Columns: from the x positions of the headings (headings may wrap onto 2 lines).
   *  Rows: every student has one Gender (or Class) value; text lines of wrapped names or
   *  addresses are joined to the student row they sit closest to. */
  async pdfRows(file) {
    await loadPdfJs();
    const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false }).promise;
    const isDataWord = (txt) => normGender(txt) !== "" || /^(I|II|III|IV|V|VI|VII|VIII|IX|X|XI|XII)$/.test(txt.trim());
    const footer = /^(page\s*\d+|\d+\s*(of|\/)\s*\d+$|udise\+?\s*$)|printed on|generated on|page \d+ of \d+/i;
    const joinCells = (items) => {
      const cells = [];
      for (const it of items) {
        const prev = cells[cells.length - 1];
        if (prev && it.x - prev.x1 < it.h * 0.55) { prev.text += " " + it.str; prev.x1 = Math.max(prev.x1, it.x + it.w); }
        else cells.push({ text: it.str, x0: it.x, x1: it.x + it.w });
      }
      return cells;
    };
    // "Class Section" can come as one piece of text: split it into known headings
    const splitHead = (cells) => cells.flatMap((c) => {
      if (headerField(c.text)) return [c];
      const words = c.text.split(/\s+/);
      const best = new Array(words.length + 1).fill(null);
      best[0] = [];
      for (let i = 0; i < words.length; i++) {
        if (!best[i]) continue;
        for (let j = words.length; j > i; j--) {
          const ph = words.slice(i, j).join(" ");
          if (headerField(ph) && (!best[j] || best[j].length > best[i].length + 1)) best[j] = [...best[i], ph];
        }
      }
      const parts = best[words.length];
      if (!parts || parts.length < 2) return [c];
      const total = c.text.length, out = [];
      let off = 0;
      for (const ph of parts) {
        const i0 = c.text.indexOf(ph, off);
        out.push({ text: ph, x0: c.x0 + ((c.x1 - c.x0) * i0) / total, x1: c.x0 + ((c.x1 - c.x0) * (i0 + ph.length)) / total });
        off = i0 + ph.length;
      }
      return out;
    });
    let anchors = null, cols = null, anyText = false;
    const rows = [], pre = [];
    for (let p = 1; p <= pdf.numPages; p++) {
      const page = await pdf.getPage(p);
      const tc = await page.getTextContent();
      const items = tc.items.filter((it) => it.str && it.str.trim()).map((it) => {
        const n = it.str.length, lead = n - it.str.trimStart().length, core = it.str.trim().length, w = it.width || 0;
        return { str: it.str.trim(), x: it.transform[4] + (w * lead) / n, y: it.transform[5], w: (w * core) / n, h: it.height || Math.abs(it.transform[3]) || 8 };
      });
      if (items.length) anyText = true;
      const lines = [];
      for (const it of items.sort((a, b) => b.y - a.y)) {
        let line = lines.find((l) => Math.abs(l.y - it.y) < Math.max(2, it.h * 0.45));
        if (!line) { line = { y: it.y, h: it.h, items: [] }; lines.push(line); }
        line.items.push(it);
      }
      lines.sort((a, b) => b.y - a.y);
      lines.forEach((l) => l.items.sort((a, b) => a.x - b.x));

      // heading line on this page (repeated on every page in most lists)
      const hIdx = lines.findIndex((l) => {
        const f = splitHead(joinCells(l.items)).map((c) => headerField(c.text)).filter(Boolean);
        return f.includes("name") && f.length >= 2;
      });
      let start = 0;
      if (hIdx >= 0) {
        // a heading may wrap onto the line above/below ("Name As per" / "AADHAAR"):
        // a nearby piece is joined only if the joined text is a known heading
        const base = splitHead(joinCells(lines[hIdx].items)).map((c) => ({ ...c }));
        const tryLine = (k, above) => {
          const add = [];
          for (const c of splitHead(joinCells(lines[k].items))) {
            let best = null, ov = 0;
            for (const h of base) {
              const o = Math.min(h.x1, c.x1) - Math.max(h.x0, c.x0);
              if (o > ov) { ov = o; best = h; }
            }
            if (best) {
              const joined = above ? c.text + " " + best.text : best.text + " " + c.text;
              if (headerField(joined) && !headerField(best.text)) add.push([best, joined, c]);
              else if (headerField(joined) && headerField(joined) === headerField(best.text)) add.push([best, joined, c]);
              else return null;
            } else if (headerField(c.text)) add.push([null, c.text, c]);
            else return null;
          }
          for (const [h, joined, c] of add) {
            if (h) { h.text = joined; h.x0 = Math.min(h.x0, c.x0); h.x1 = Math.max(h.x1, c.x1); }
            else base.push({ ...c });
          }
          return true;
        };
        let a = hIdx, z = hIdx;
        while (a > 0 && lines[a - 1].y - lines[a].y < lines[a].h * 1.6 && tryLine(a - 1, true)) a--;
        while (z < lines.length - 1 && lines[z].y - lines[z + 1].y < lines[z].h * 1.6 && tryLine(z + 1, false)) z++;
        start = z + 1;
        if (!anchors) {
          anchors = base.sort((x, y) => x.x0 - y.x0);
          rows.push(anchors.map((c) => c.text));
          cols = SchoolImport.mapColumns(rows[0]);
          for (let k = 0; k < a; k++) pre.push(lines[k].items.map((it) => it.str).join(" "));
        }
      }
      if (!anchors) { lines.forEach((l) => pre.push(l.items.map((it) => it.str).join(" "))); continue; }

      // split each data line into columns
      // column boundaries = the vertical strips of white space between the headings that values do not cross
      const body = lines.slice(start).flatMap((l) => l.items);
      const bounds = anchors.slice(1).map((h, j) => {
        const lo = Math.floor((anchors[j].x0 + anchors[j].x1) / 2), hi = Math.ceil((h.x0 + h.x1) / 2);
        if (hi - lo < 2) return (anchors[j].x1 + h.x0) / 2;
        const cov = new Int32Array(hi - lo);
        for (const it of body) for (let x = Math.max(lo, Math.floor(it.x)); x < Math.min(hi, Math.ceil(it.x + it.w)); x++) cov[x - lo]++;
        const mn = Math.min(...cov);
        let bestA = 0, bestL = -1, runA = -1;
        for (let i = 0; i <= cov.length; i++) {
          if (i < cov.length && cov[i] === mn) { if (runA < 0) runA = i; }
          else if (runA >= 0) { if (i - runA > bestL) { bestL = i - runA; bestA = runA; } runA = -1; }
        }
        return lo + bestA + bestL / 2;
      });
      const zoneOf = (x) => { let k = 0; while (k < bounds.length && x >= bounds[k]) k++; return k; };
      const cwList = body.filter((it) => zoneOf(it.x) === zoneOf(it.x + it.w) && it.str.length > 2).map((it) => it.w / it.str.length).sort((x, y) => x - y);
      const cw = cwList[Math.floor(cwList.length / 2)] || 5;
      // one PDF text piece can cover two cells ("DNYANESHWAR      SHUBHANGI"): share its words out
      const place = (it) => {
        const z0 = zoneOf(it.x + 0.5), z1 = zoneOf(it.x + it.w - 0.5);
        if (z0 === z1) return [{ k: z0, str: it.str, x: it.x }];
        const words = it.str.split(/\s+/);
        if (words.length === 1) return [{ k: zoneOf(it.x + it.w / 2), str: it.str, x: it.x }];
        let before = 0;
        const total = it.str.replace(/\s+/g, " ").length;
        return words.map((w, i) => {
          const fromLeft = it.x + before * cw;                       // if the gap before it was a normal space
          const fromRight = it.x + it.w - (total - before) * cw;     // if the gap after it was a normal space
          before += w.length + 1;
          const k = i === words.length - 1 ? z1 : i === 0 ? z0 : zoneOf(Math.max(fromLeft, Math.min(fromRight, it.x + it.w)));
          return { k, str: w, x: fromLeft };
        });
      };
      const data = lines.slice(start)
        .filter((l) => !footer.test(l.items.map((it) => it.str).join(" ").trim()))
        .filter((l) => splitHead(joinCells(l.items)).map((c) => headerField(c.text)).filter(Boolean).length < 2)
        .map((l) => ({ y: l.y, h: l.h, frags: l.items.flatMap((it) => place(it).map((f) => ({ ...f, y: it.y }))) }));
      const key = cols.gender ?? cols.class ?? cols.name;
      const rowAnchors = data.filter((l) => l.frags.some((f) => f.k === key));
      if (!rowAnchors.length) continue;
      const gaps = rowAnchors.slice(1).map((r, i) => rowAnchors[i].y - r.y).sort((x, y) => x - y);
      const medGap = gaps.length ? gaps[Math.floor(gaps.length / 2)] : rowAnchors[0].h * 3;
      const groups = new Map(rowAnchors.map((r) => [r, [...r.frags]]));
      const nearest = (l, among) => {
        let best = null, d = Infinity;
        for (const r of among) { const dd = Math.abs(r.y - l.y); if (dd < d) { d = dd; best = r; } }
        return { best, d };
      };
      // table rows are separated by a bigger gap (cell padding) than the wrapped lines inside a row
      const fs = [...data.map((l) => l.h)].sort((x, y) => x - y)[Math.floor(data.length / 2)] || 8;
      const blocks = [];
      for (const l of data) {
        const prev = blocks[blocks.length - 1];
        if (prev && prev[prev.length - 1].y - l.y <= fs * 1.3) prev.push(l);
        else blocks.push([l]);
      }
      const firstY = rowAnchors[0].y, lastY = rowAnchors[rowAnchors.length - 1].y;
      for (const blk of blocks) {
        const own = blk.filter((l) => groups.has(l));
        for (const l of blk) {
          if (groups.has(l)) continue;
          if (!own.length && (l.y > firstY || l.y < lastY)) continue; // text above the first / below the last row
          if (own.length === 1) { groups.get(own[0]).push(...l.frags); continue; }
          const { best, d } = nearest(l, own.length ? own : rowAnchors);
          if (best && (own.length || d < Math.max(l.h * 1.7, medGap * 0.75))) groups.get(best).push(...l.frags);
        }
      }
      for (const r of rowAnchors) {
        const out = new Array(anchors.length).fill("");
        groups.get(r).sort((a, b) => b.y - a.y || a.x - b.x).forEach((f) => { out[f.k] = !out[f.k] ? f.str : out[f.k].endsWith("-") ? out[f.k] + f.str : out[f.k] + " " + f.str; });
        rows.push(out);
      }
    }
    if (!anyText) throw new Error("scanned");
    return { rows, pre: pre.join(" ") };
  },

  mapColumns(header) {
    const cols = {};
    header.forEach((h, i) => {
      const f = headerField(h);
      if (f && cols[f] === undefined) cols[f] = i;
    });
    return cols;
  },

  /** rows -> { students, meta, hasClass } */
  parseRows({ rows, pre }) {
    let hi = -1;
    for (let i = 0; i < Math.min(rows.length, 25); i++) {
      const f = rows[i].map(headerField).filter(Boolean);
      if (f.includes("name") && f.length >= 2) { hi = i; break; }
    }
    if (hi < 0) throw new Error("noheader");
    const header = rows[hi];
    const cols = SchoolImport.mapColumns(header);
    const extraCols = header.map((h, i) => (Object.values(cols).includes(i) || !String(h).trim() ? null : { i, key: normHead(h) })).filter(Boolean);
    const title = [pre, ...rows.slice(0, hi).map((r) => r.join(" "))].join(" ");
    const meta = {
      title: title.replace(/\s+/g, " ").trim(),
      udise: (title.match(/\b(\d{11})\b/) || [])[1] || "",
      year: ((title.match(/\b(20\d{2})\s*[-–]\s*(\d{2,4})\b/) || []).slice(1, 3).join("-")) || "",
    };
    if (meta.year) meta.year = meta.year.replace(/-(\d{2})(\d{2})$/, "-$2");

    const students = [];
    let curClass = "", curSection = "";
    const get = (r, f) => (cols[f] !== undefined ? String(r[cols[f]] ?? "").replace(/\s+/g, " ").trim() : "");
    for (const r of rows.slice(hi + 1)) {
      if (r.map(headerField).filter(Boolean).length >= 2) continue; // repeated heading
      const name = get(r, "name");
      const klass = get(r, "class"), sec = get(r, "section");
      if (klass) { curClass = klass; curSection = sec; } else if (sec) curSection = sec;
      if (!name || /^(total|एकूण)\b/i.test(name) || /^page \d+/i.test(name)) continue;
      const st = {
        class: klass || curClass,
        section: klass ? sec : sec || curSection,
        name,
        gender: normGender(get(r, "gender")),
        father: get(r, "father"),
        mother: get(r, "mother"),
        aadhaarName: get(r, "aadhaarName"),
        dob: get(r, "dob"),
        gr: get(r, "gr"),
        pen: get(r, "pen"),
        contact: get(r, "contact"),
        roll: fromMarathiDigits(get(r, "roll")).replace(/\D/g, ""),
        extra: {},
      };
      for (const { i, key } of extraCols) if (String(r[i] ?? "").trim()) st.extra[key] = String(r[i]).trim();
      students.push(st);
    }
    return { students, meta, hasClass: cols.class !== undefined, hasRoll: cols.roll !== undefined, cols };
  },

  /** Group students into classes and compare with classes already in the app */
  groups(parsed, targetClassId, oneClass = false) {
    const byClass = parsed.hasClass && !oneClass;
    const map = new Map();
    for (const st of parsed.students) {
      const key = byClass ? classKey(st.class, st.section) : "__one";
      if (!map.has(key)) map.set(key, { key, name: st.class, section: st.section, students: [], include: true });
      map.get(key).students.push(st);
    }
    const list = [...map.values()];
    for (const g of list) {
      g.targets = byClass
        ? App.state.classes.filter((c) => classKey(c.name, c.division) === g.key)
        : App.state.classes.filter((c) => c.id === targetClassId);
      const known = new Set(g.targets.flatMap((c) => c.students.map((s) => normPersonName(s.name))));
      g.existing = g.students.filter((s) => known.has(normPersonName(s.name))).length;
      g.boys = g.students.filter((s) => s.gender === "male").length;
      g.girls = g.students.filter((s) => s.gender === "female").length;
    }
    return list.sort((a, b) => {
      const la = classLevel(a.name), lb = classLevel(b.name);
      return (la ?? 99) - (lb ?? 99) || String(a.section).localeCompare(String(b.section));
    });
  },

  order(list, how) {
    const byName = (a, b) => normPersonName(a.name).localeCompare(normPersonName(b.name));
    const surname = (s) => normPersonName(s.name).split(" ").pop();
    const g = (s, first) => (s.gender === first ? 0 : 1);
    const L = [...list];
    if (how === "alpha") L.sort(byName);
    else if (how === "surname") L.sort((a, b) => surname(a).localeCompare(surname(b)) || byName(a, b));
    else if (how === "girls") L.sort((a, b) => g(a, "female") - g(b, "female") || byName(a, b));
    else if (how === "boys") L.sort((a, b) => g(a, "male") - g(b, "male") || byName(a, b));
    return L; // "file": as in the file
  },

  /** Put the chosen groups into the app. Returns {classes, added, updated} */
  apply(groups, opts) {
    const s = App.state;
    let added = 0, updated = 0, created = 0;
    const touched = [];
    for (const g of groups) {
      if (!g.include) continue;
      let targets = g.targets;
      if (!targets.length) {
        const lang = App.state.settings.lang;
        const lv = classLevel(g.name);
        const c = newClass({ name: g.name, division: g.section, exam: opts.exam || "", subjects: defaultSubjectNames(lv, lang) });
        s.classes.push(c);
        targets = [c];
        created++;
      }
      for (const cls of targets) {
        const fresh = [];
        for (const st0 of g.students) {
          const st = opts.titleCase ? { ...st0, name: titleCase(st0.name), father: titleCase(st0.father), mother: titleCase(st0.mother), aadhaarName: titleCase(st0.aadhaarName) } : st0;
          const match = cls.students.find((x) => (st.regId && x.regId === st.regId) || (st.pen && x.pen === st.pen) || normPersonName(x.name) === normPersonName(st.name));
          const fields = { gender: st.gender, father: st.father, mother: st.mother, aadhaarName: st.aadhaarName, dob: st.dob, gr: st.gr, pen: st.pen, contact: st.contact, regId: st.regId };
          const mr = {};
          for (const f of ["name", "father", "mother"]) if (st[f + "Mr"]) { mr[f + "Mr"] = st[f + "Mr"]; mr[f + "MrAuto"] = !!st[f + "MrAuto"]; }
          if (match) {
            for (const [k, v] of Object.entries(fields)) if (v) match[k] = v;
            for (const f of ["name", "father", "mother"]) if (mr[f + "Mr"] && (!match[f + "Mr"] || match[f + "MrAuto"])) { match[f + "Mr"] = mr[f + "Mr"]; match[f + "MrAuto"] = mr[f + "MrAuto"]; }
            SchoolImport.applyMarks(cls, match, st);
            updated++;
          } else fresh.push({ st, fields: { ...fields, ...mr } });
        }
        const used = new Set(cls.students.map((x) => String(x.roll)));
        let next = Math.max(0, ...cls.students.map((x) => parseInt(x.roll, 10) || 0)) + 1;
        const ordered = SchoolImport.order(fresh.map((f) => ({ ...f.st, _f: f })), opts.order);
        for (const st of ordered) {
          let roll = opts.order === "file" && st.roll && !used.has(String(+st.roll)) ? String(+st.roll) : "";
          if (!roll) { while (used.has(String(next))) next++; roll = String(next++); }
          used.add(roll);
          const rec = { id: uid(), roll, name: st.name, ...Object.fromEntries(Object.entries(st._f.fields).filter(([, v]) => v !== "" && v !== undefined && v !== null)) };
          cls.students.push(rec);
          SchoolImport.applyMarks(cls, rec, st);
          added++;
        }
        cls.students.sort(sortByRoll);
        touched.push(cls);
      }
    }
    sortClasses(s.classes);
    return { touched, added, updated, created };
  },

  /** Columns named like a subject of the class (e.g. "Marathi") carry marks */
  /** a column named like a subject ("Marathi") carries marks: first सत्र, first part */
  applyMarks(cls, rec, st) {
    for (const sub of cls.subjects) {
      const v = st.extra?.[normHead(sub.name)];
      if (v === undefined) continue;
      const comp = sub.components[0];
      const m = parseMark(v);
      if (m === null || m === "" || (typeof m === "number" && m > comp.max)) continue;
      cls.marks[rec.id] = cls.marks[rec.id] || {};
      cls.marks[rec.id][colKey(cls.terms[0].id, sub.id, comp.id)] = m;
    }
  },
};

/* ================= Import screen ================= */
function viewImport(root) {
  const s = App.state;
  const st = (App.ui.imp = App.ui.imp || {
    mode: null, groups: null, parsed: null, file: "",
    order: "file", titleCase: false, marathi: true,
    exam: "", subjects: DEFAULT_SUBJECTS[s.settings.lang].join(", "), max: 100, pass: 35,
    target: s.activeClassId, preview: null,
  });
  if (!st.mode) return renderImportChoice(root);
  if (!st.groups) return renderImportUpload(root);
  renderImportReview(root);
}

/** Two clear choices */
function renderImportChoice(root) {
  root.innerHTML = `
    <div class="page-head">
      <div><h2>📥 ${esc(t("imp.title"))}</h2><p class="muted">${esc(t("imp.whichList"))}</p></div>
      <button class="btn btn-ghost" id="impHelp">❓ ${esc(t("help"))}</button>
    </div>
    <div class="way-grid imp-modes">
      <button class="way-card" data-mode="school"><span>🏫</span><div><b>${esc(t("imp.modeSchool"))}</b><small>${esc(t("imp.modeSchoolHelp"))}</small></div></button>
      <button class="way-card" data-mode="class"><span>👥</span><div><b>${esc(t("imp.modeClass"))}</b><small>${esc(t("imp.modeClassHelp"))}</small></div></button>
    </div>`;
  root.querySelector("#impHelp").addEventListener("click", openHelp);
  root.querySelectorAll("[data-mode]").forEach((b) => b.addEventListener("click", () => {
    App.ui.imp.mode = b.dataset.mode;
    App.render();
  }));
}

function renderImportUpload(root) {
  const s = App.state;
  const st = App.ui.imp;
  const classMode = st.mode === "class";
  if (classMode && !s.classes.some((c) => c.id === st.target)) st.target = s.classes[0]?.id || null;
  root.innerHTML = `
    <div class="page-head">
      <div><h2>${classMode ? "👥 " + esc(t("imp.modeClass")) : "🏫 " + esc(t("imp.modeSchool"))}</h2>
        <p class="muted">${esc(classMode ? t("imp.modeClassHelp") : t("imp.intro"))}</p></div>
      <button class="btn btn-ghost" id="impBack">← ${esc(t("back"))}</button>
    </div>
    ${classMode ? `
    <section class="card hub-step">
      <div class="hub-num">1</div>
      <div class="grow">
        <h3>${esc(t("entry.chooseClass"))}</h3>
        <div class="row gap wrap">
          ${s.classes.length ? `<select id="impTarget" class="input-lg hub-select">${s.classes.map((c) => `<option value="${c.id}" ${c.id === st.target ? "selected" : ""}>${esc(classLabel(c))}</option>`).join("")}</select>` : ""}
          <button class="btn btn-ghost" id="impNewClass">＋ ${esc(t("addClass"))}</button>
        </div>
      </div>
    </section>` : ""}
    <section class="card ${classMode ? "hub-step" : ""} ${classMode && !st.target ? "locked" : ""}">
      ${classMode ? `<div class="hub-num">2</div>` : ""}
      <div class="grow">
        <label class="drop-zone" id="impDrop">
          <input type="file" id="impFile" accept=".xlsx,.xls,.ods,.csv,.pdf,application/pdf" hidden ${classMode && !st.target ? "disabled" : ""} />
          <span class="dz-icon">${classMode ? "👥" : "🏫"}</span>
          <b>${esc(t("imp.choose"))}</b>
          <span class="muted">${esc(t("entry.formats"))}</span>
        </label>
        <div class="progress hidden" id="impProg"><div class="bar" style="width:100%"></div><span>${esc(t("entry.reading"))}</span></div>
        <h3 class="mt">${esc(t("entry.fileFormat"))}</h3>
        <div class="table-wrap"><table class="table compact fmt-sample">
          ${classMode ? `
          <thead><tr><th>Roll No</th><th class="left">Name</th><th>Gender</th><th class="left">Father Name</th><th class="left">Mother Name</th></tr></thead>
          <tbody><tr><td>1</td><td class="left">AARAV SUNIL PATIL</td><td>Male</td><td class="left">SUNIL</td><td class="left">ANITA</td></tr></tbody>` : `
          <thead><tr><th colspan="7" class="left">List of All Students - 27000000001 (2026-27)</th></tr>
          <tr><th>Class</th><th>Section</th><th class="left">Name</th><th>Gender</th><th class="left">Father Name</th><th class="left">Mother Name</th><th class="left">Name As per AADHAAR</th></tr></thead>
          <tbody><tr><td>V</td><td>A</td><td class="left">AARAV SUNIL PATIL</td><td>Male</td><td class="left">SUNIL</td><td class="left">ANITA</td><td class="left">AARAV SUNIL PATIL</td></tr></tbody>`}
        </table></div>
        <ul class="muted small">
          ${classMode ? `<li>${esc(t("imp.fmtClass"))}</li>` : `<li>${esc(t("imp.fmt1"))}</li><li>${esc(t("imp.fmt3"))}</li>`}
          <li>${esc(t("imp.fmt2"))}</li>
        </ul>
      </div>
    </section>`;
  root.querySelector("#impBack").addEventListener("click", () => { App.ui.imp = null; App.render(); });
  root.querySelector("#impTarget")?.addEventListener("change", (ev) => { st.target = ev.target.value; App.state.activeClassId = ev.target.value; App.save(); });
  root.querySelector("#impNewClass")?.addEventListener("click", () => openClassModal(null, { onSaved: (c) => { st.target = c.id; App.render(); } }));
  const handle = async (file) => {
    if (classMode && !st.target) return UI.toast(t("noClass"), "err");
    const prog = root.querySelector("#impProg");
    prog.classList.remove("hidden");
    try {
      const data = await SchoolImport.readFile(file);
      const parsed = SchoolImport.parseRows(data);
      if (!parsed.students.length) throw new Error("empty");
      st.parsed = parsed;
      st.file = file.name;
      st.order = "file";
      st.groups = SchoolImport.groups(parsed, st.target, classMode);
      st.preview = st.groups[0]?.key || null;
      App.render();
    } catch (e) {
      console.error(e);
      prog.classList.add("hidden");
      const msg = e.message === "scanned" ? t("imp.scanned") : e.message === "noheader" ? t("imp.noHeader") : e.message === "empty" ? t("imp.empty") : t("entry.failed") + " " + e.message;
      UI.toast(msg, "err");
    }
  };
  root.querySelector("#impFile").addEventListener("change", (ev) => ev.target.files[0] && handle(ev.target.files[0]));
  const dz = root.querySelector("#impDrop");
  dz.addEventListener("dragover", (ev) => { ev.preventDefault(); dz.classList.add("over"); });
  dz.addEventListener("dragleave", () => dz.classList.remove("over"));
  dz.addEventListener("drop", (ev) => { ev.preventDefault(); dz.classList.remove("over"); ev.dataTransfer.files[0] && handle(ev.dataTransfer.files[0]); });
}

/** Copy of the uploaded students with the chosen name options applied */
function preparedStudents(list, st) {
  return list.map((x) => {
    const y = { ...x, extra: { ...(x.extra || {}) } };
    if (st.titleCase) for (const f of ["name", "father", "mother", "aadhaarName"]) y[f] = titleCase(y[f]);
    if (st.marathi) fillMarathi(y, true);
    if (st.mode === "class") {
      const c = App.state.classes.find((k) => k.id === st.target);
      if (c) { y.class = c.name; y.section = c.division; }
    }
    return y;
  });
}

function renderImportReview(root) {
  const s = App.state;
  const st = App.ui.imp;
  const { parsed } = st;
  const classMode = st.mode === "class";
  const groups = st.groups;
  const chosen = groups.filter((g) => g.include);
  const nChosen = chosen.reduce((a, g) => a + g.students.length, 0);
  const anyNew = !classMode && chosen.some((g) => !g.targets.length);
  const target = s.classes.find((c) => c.id === st.target);
  const nClassesInFile = parsed.hasClass ? new Set(parsed.students.map((x) => classKey(x.class, x.section))).size : 0;
  const prevGroup = groups.find((g) => g.key === st.preview) || groups[0] || null;
  const label = (g) => (classMode ? (target ? classLabel(target) : "") : `${g.name}${g.section ? " – " + g.section : ""}`);

  let previewHtml = "";
  if (prevGroup) {
    const ordered = SchoolImport.order(preparedStudents(prevGroup.students, st), st.order);
    previewHtml = `
      <section class="card">
        <h3>👁 ${esc(t("imp.preview"))}: ${esc(label(prevGroup))} <small class="muted">(${fmt(prevGroup.students.length)})</small></h3>
        <div class="table-wrap imp-preview"><table class="table compact">
          <thead><tr><th>${esc(t("rollNo"))}</th>${st.marathi ? `<th class="left">${esc(t("nameMr"))}</th>` : ""}<th class="left">${esc(t("nameEn"))}</th><th>${esc(t("gender"))}</th><th class="left">${esc(t("fatherName"))}</th><th class="left">${esc(t("motherName"))}</th></tr></thead>
          <tbody>${ordered.map((x, i) => {
            const roll = st.order === "file" && x.roll ? x.roll : prevGroup.targets.length ? "…" : i + 1;
            return `<tr><td>${fmt(roll)}</td>${st.marathi ? `<td class="left"><b>${esc(x.nameMr)}</b></td>` : ""}<td class="left">${esc(x.name)}</td><td>${x.gender ? esc(t(x.gender)) : ""}</td>
              <td class="left">${esc(st.marathi ? x.fatherMr : x.father)}</td><td class="left">${esc(st.marathi ? x.motherMr : x.mother)}</td></tr>`;
          }).join("")}</tbody>
        </table></div>
        ${prevGroup.targets.length ? `<p class="muted small">${esc(t("imp.rollAfter"))}</p>` : ""}
        ${st.marathi ? `<p class="muted small">✏️ ${esc(t("mr.help"))}</p>` : ""}
      </section>`;
  }

  root.innerHTML = `
    <div class="page-head">
      <div><h2>${classMode ? "👥 " + esc(t("imp.modeClass")) : "🏫 " + esc(t("imp.modeSchool"))}</h2>
        <p class="muted">📄 ${esc(st.file)}${parsed.meta.udise ? ` · UDISE ${esc(parsed.meta.udise)}` : ""}${parsed.meta.year ? ` · ${esc(parsed.meta.year)}` : ""}</p></div>
      <button class="btn btn-ghost" id="impOther">📄 ${esc(t("entry.otherFile"))}</button>
    </div>
    <div class="ok-banner">✅ ${esc(classMode ? t("imp.foundClass", { n: fmt(parsed.students.length), c: target ? classLabel(target) : "" }) : t("imp.found", { n: fmt(parsed.students.length), c: fmt(groups.length) }))}
      ${!classMode ? `<br/>📋 ${esc(t("imp.toRegister"))}` : ""}</div>
    ${classMode && nClassesInFile > 1 ? `<div class="note">⚠️ ${esc(t("imp.manyClasses", { c: fmt(nClassesInFile) }))} <button class="btn btn-ghost btn-sm" id="impToSchool">🏫 ${esc(t("imp.modeSchool"))}</button></div>` : ""}

    ${!classMode ? `
    <section class="card">
      <h3>🏫 ${esc(t("imp.classesFound"))}</h3>
      <div class="class-chips">${groups.map((g) => `<button class="cchip ${prevGroup === g ? "on" : ""}" data-view="${esc(g.key)}">${esc(label(g))} <small>${fmt(g.students.length)}</small></button>`).join("")}</div>
      <p class="muted small">👩‍🏫 ${esc(t("imp.nextMe"))}</p>
    </section>` : ""}

    <section class="card hub-step">
      <div class="hub-num">1</div>
      <div class="grow">
        <h3>${esc(t("imp.namesRolls"))}</h3>
        <label class="check big-check"><input type="checkbox" id="impMr" ${st.marathi ? "checked" : ""}/> अ ${esc(t("imp.marathi"))}</label>
        <label class="check"><input type="checkbox" id="impTitle" ${st.titleCase ? "checked" : ""}/> ${esc(t("imp.titleCase"))}</label>
        <div class="form-row mt"><label>${esc(t("imp.rollOrder"))}</label>
        <select id="impOrder" class="input-lg hub-select">
          ${[["file", parsed.hasRoll ? t("imp.orderRoll") : t("imp.orderFile")], ["alpha", t("imp.orderAlpha")], ["surname", t("imp.orderSurname")], ["girls", t("imp.orderGirls")], ["boys", t("imp.orderBoys")]]
            .map(([v, l]) => `<option value="${v}" ${st.order === v ? "selected" : ""}>${esc(l)}</option>`).join("")}
        </select></div>
      </div>
    </section>


    <div class="imp-go">
      <button class="btn btn-success btn-lg btn-block" id="impGo" ${(classMode ? target : parsed.students.length) ? "" : "disabled"}>
        ✔ ${esc(classMode ? t("imp.goClass", { n: fmt(parsed.students.length), c: target ? classLabel(target) : "" }) : t("imp.goSchool2", { n: fmt(parsed.students.length) }))}
      </button>
    </div>
    ${previewHtml}`;

  const rer = () => App.render();
  const readOpts = () => {
    const ex = root.querySelector("#impExam");
    if (ex) {
      st.exam = ex.value.trim();
      st.subjects = root.querySelector("#impSubjects").value;
      st.max = +root.querySelector("#impMax").value || 100;
      st.pass = Math.min(st.max, +root.querySelector("#impPass").value || 0);
    }
  };
  root.querySelector("#impOther").addEventListener("click", () => { st.groups = null; st.parsed = null; rer(); });
  root.querySelector("#impToSchool")?.addEventListener("click", () => { st.mode = "school"; st.groups = SchoolImport.groups(parsed, st.target, false); st.preview = st.groups[0]?.key; rer(); });
  root.querySelectorAll("[data-inc]").forEach((c) => c.addEventListener("change", () => { readOpts(); groups.find((g) => g.key === c.dataset.inc).include = c.checked; rer(); }));
  root.querySelectorAll("[data-view]").forEach((b) => b.addEventListener("click", () => {
    readOpts();
    st.preview = b.dataset.view;
    rer();
    setTimeout(() => document.querySelector(".imp-preview")?.scrollIntoView({ behavior: "smooth", block: "center" }), 50);
  }));
  root.querySelector("#impAll")?.addEventListener("click", () => { readOpts(); groups.forEach((g) => (g.include = true)); rer(); });
  root.querySelector("#impNone")?.addEventListener("click", () => { readOpts(); groups.forEach((g) => (g.include = false)); rer(); });
  root.querySelector("#impOrder").addEventListener("change", (ev) => { readOpts(); st.order = ev.target.value; rer(); });
  root.querySelector("#impTitle").addEventListener("change", (ev) => { readOpts(); st.titleCase = ev.target.checked; rer(); });
  root.querySelector("#impMr").addEventListener("change", (ev) => { readOpts(); st.marathi = ev.target.checked; rer(); });
  root.querySelector("#impGo").addEventListener("click", () => {
    readOpts();
    const snap = JSON.stringify({ classes: App.state.classes, activeClassId: App.state.activeClassId, settings: App.state.settings, register: App.state.register || [] });
    const students = preparedStudents(parsed.students, st);
    // 1. everyone goes into the school register (UDISE+ details, sorted by class)
    Register.add(students, { source: st.file });
    // 2. class lists for marks
    const fresh = SchoolImport.groups({ ...parsed, students }, st.target, classMode);
    // whole school: only class lists that already exist are updated; the teacher picks his/her classes next
    for (const g of fresh) g.include = classMode || g.targets.length > 0;
    const res = SchoolImport.apply(fresh, { order: st.order, titleCase: false });
    const set = App.state.settings;
    if (!classMode) {
      if (parsed.meta.udise && !set.udise) set.udise = parsed.meta.udise;
      if (parsed.meta.year) set.academicYear = parsed.meta.year;
    }
    set.wizardDone = true;
    if (res.touched[0]) App.state.activeClassId = res.touched[0].id;
    App.clearSel();
    App.save();
    App.ui.imp = null;
    if (!classMode) App.ui.me = null;
    location.hash = classMode ? "#students" : "#me";
    App.render();
    UI.toast(t(classMode ? "imp.doneClass" : "imp.doneSchool", { n: fmt(students.length), a: fmt(res.added), u: fmt(res.updated), c: fmt(res.touched.length) }), "ok", {
      label: "↶ " + t("undo"),
      onClick: () => { Object.assign(App.state, JSON.parse(snap)); App.save(); App.render(); },
    });
  });
}
