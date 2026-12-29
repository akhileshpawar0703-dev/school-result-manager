/* Result calculations
 * per student → per term (सत्र) → per subject: components (आकारिक, संकलित …), एकूण, टक्के, श्रेणी
 * per term: total, percent, grade; overall (completed terms together): percent, grade, result, rank
 */

/** grades in Marathi letters, as on school result sheets (अ१, अ२, ब१ …) */
const MR_GRADES = { "A-1": "अ१", "A-2": "अ२", "B-1": "ब१", "B-2": "ब२", "C-1": "क१", "C-2": "क२", D: "ड", "E-1": "इ१", "E-2": "इ२" };
function gradeLabel(label) {
  const s = typeof App !== "undefined" ? App.state?.settings : null;
  const mr = typeof currentLang === "function" && currentLang() === "mr" && s?.marathiGrades !== false;
  return mr ? MR_GRADES[label] || label : label;
}
function gradeFor(percent, grades) {
  const sorted = [...grades].sort((a, b) => b.min - a.min);
  for (const g of sorted) if (percent >= g.min) return gradeLabel(g.label);
  return gradeLabel(sorted[sorted.length - 1]?.label || "");
}
const round2 = (x) => Math.round(x * 100) / 100;

/** इ. 5 वी व 8 वी: द्वितीय सत्रातील संकलित मूल्यमापन २ = वार्षिक परीक्षा; each subject needs at least 35 % (GR 7 Dec 2023) */
function annualExamTerm(cls) {
  const lv = typeof classLevel === "function" ? classLevel(cls.name) : null;
  return (lv === 5 || lv === 8) && cls.terms.length >= 2 ? cls.terms[cls.terms.length - 1] : null;
}
function annualNeed(max, pct) {
  return Math.ceil((max * pct) / 100 - 1e-9);
}

function computeResults(cls, settings) {
  const subPass = (sub) => (sub.passPercent ?? settings.subjectPassPercent ?? 33);
  const annTerm = annualExamTerm(cls);
  const annPct = settings.annualPassPercent ?? 35;
  const rows = cls.students.map((st) => {
    const m = cls.marks[st.id] || {};
    const terms = {};
    let entered = 0;
    for (const term of cls.terms) {
      const tr = { subjects: {}, total: 0, max: 0, entered: 0, needed: 0 };
      for (const sub of cls.subjects) {
        const comps = compsFor(sub, term.id);
        const counted = comps.filter((c) => !c.info && !c.formula); // notes (time, distance …) and formulas are not typed in
        const sr = { comps: {}, total: 0, max: subjectMax(sub, term.id), entered: 0, absent: false, cgroups: {} };
        for (const comp of comps) {
          if (comp.formula) continue;
          const v = m[colKey(term.id, sub.id, comp.id)];
          sr.comps[comp.id] = v;
          if (comp.info) continue;
          if (v === "AB") { sr.entered++; sr.absent = true; }
          else if (typeof v === "number") { sr.entered++; sr.total += partValue(comp, v); }
        }
        sr.total = round2(sr.total);
        // formula columns (=A+B …); one of them can be the सत्र total
        if (comps.some((c) => c.formula)) {
          const fv = fmlValues(sub, term.id, (id) => sr.comps[id]);
          Object.assign(sr.comps, fv);
          const tf = totalFormula(sub, term.id);
          if (tf) sr.total = typeof fv[tf.id] === "number" ? fv[tf.id] : 0;
        }
        sr.none = !counted.length; // this subject has nothing in this सत्र
        sr.complete = !sr.none && sr.entered === counted.length;
        // own columns: total of each heading (इतिहास, भूगोल, अंतर्गत …)
        for (const g of sub.custom ? colGroups(sub, term.id) : []) {
          let sum = 0, n = 0, ab = 0;
          for (const c of g.comps) {
            const v = sr.comps[c.id];
            if (v === "AB") { n++; ab++; } else if (typeof v === "number") { n++; sum += partValue(c, v); }
          }
          sr.cgroups[g.name] = n === 0 ? undefined : ab === n ? "AB" : round2(sum);
        }
        // आकारिक / संकलित totals (sum of their tools / parts); "AB" when every entered part is AB
        sr.groups = {};
        for (const g of partGroups(sub)) {
          let sum = 0, n = 0, ab = 0;
          for (const c of g.comps) {
            const v = sr.comps[c.id];
            if (v === "AB") { n++; ab++; } else if (typeof v === "number") { n++; sum += v; }
          }
          sr.groups[g.id] = n === 0 ? undefined : ab === n ? "AB" : round2(sum);
        }
        sr.percent = sr.max ? round2((sr.total / sr.max) * 100) : 0;
        sr.grade = sr.complete ? gradeFor(sr.percent, settings.grades) : "";
        tr.subjects[sub.id] = sr;
        tr.needed += counted.length;
        tr.entered += sr.entered;
        if (sub.inTotal !== false) { tr.total += sr.total; tr.max += sr.max; }
      }
      tr.complete = tr.needed > 0 && tr.entered === tr.needed;
      tr.percent = tr.max ? round2((tr.total / tr.max) * 100) : 0;
      tr.grade = tr.complete ? gradeFor(tr.percent, settings.grades) : "";
      terms[term.id] = tr;
      entered += tr.entered;
    }
    // overall = all completed terms together
    const done = cls.terms.filter((t) => terms[t.id].complete);
    let total = 0, max = 0;
    for (const t of done) { total += terms[t.id].total; max += terms[t.id].max; }
    const percent = max ? round2((total / max) * 100) : 0;
    const failedSubjects = [];
    if (done.length) {
      for (const sub of cls.subjects) {
        let a = 0, b = 0;
        for (const t of done) { a += terms[t.id].subjects[sub.id].total; b += terms[t.id].subjects[sub.id].max; }
        if (b && (a / b) * 100 < subPass(sub)) failedSubjects.push(sub.id);
      }
    }
    const status = !done.length ? "incomplete" : failedSubjects.length === 0 && percent >= (+settings.overallPassPercent || 0) ? "pass" : "fail";
    let annual = null;
    if (annTerm) {
      annual = { done: true, failed: [], subjects: {} };
      let any = false;
      for (const sub of cls.subjects) {
        if (sub.kind === "co") continue; // कला, कार्यानुभव, शारीरिक शिक्षण: no annual exam
        const parts = sub.components.filter((c) => SUMMATIVE_IDS.includes(c.id));
        if (!parts.length) continue;
        let got = 0, mx = 0, complete = true;
        for (const c of parts) {
          const v = m[colKey(annTerm.id, sub.id, c.id)];
          mx += c.max;
          if (typeof v === "number") got += v;
          else if (v !== "AB") complete = false;
        }
        if (!complete) { annual.done = false; continue; }
        any = true;
        const need = annualNeed(mx, annPct);
        annual.subjects[sub.id] = { got, max: mx, need, pass: got >= need };
        if (got < need) annual.failed.push(sub.id);
      }
      annual.done = annual.done && any;
    }
    // इ. 5 वी / 8 वी: failing the annual exam in a subject means अनुत्तीर्ण until the re-exam
    let finalStatus = status;
    if (annual?.done && annual.failed.length) {
      finalStatus = "fail";
      for (const id of annual.failed) if (!failedSubjects.includes(id)) failedSubjects.push(id);
    }
    return {
      student: st, terms, total, maxTotal: max, percent, annual,
      grade: done.length ? gradeFor(percent, settings.grades) : "",
      status: finalStatus, failedSubjects, entered, termsDone: done.length, finalComplete: done.length === cls.terms.length, rank: null,
    };
  });

  const ranked = rows.filter((r) => r.status === "pass").sort((a, b) => b.percent - a.percent);
  let prev = null, prevRank = 0;
  ranked.forEach((r, i) => {
    r.rank = prev !== null && r.percent === prev ? prevRank : i + 1;
    prev = r.percent;
    prevRank = r.rank;
  });
  return rows;
}

function computeStats(cls, rows, settings) {
  // per term × subject
  const subjectStats = [];
  for (const term of cls.terms) {
    for (const sub of cls.subjects) {
      const vals = [];
      let pass = 0, absent = 0;
      for (const r of rows) {
        const sr = r.terms[term.id].subjects[sub.id];
        if (!sr.complete) continue;
        if (sr.absent) absent++;
        vals.push(sr.total);
        if (sr.percent >= (sub.passPercent ?? settings.subjectPassPercent ?? 33)) pass++;
      }
      if (!vals.length) continue;
      const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
      subjectStats.push({
        term, subject: sub, maxMarks: subjectMax(sub, term.id), appeared: vals.length, absent, pass, fail: vals.length - pass,
        avg: round2(avg), max: Math.max(...vals), min: Math.min(...vals),
        passPercent: round2((pass / vals.length) * 100),
      });
    }
  }
  const complete = rows.filter((r) => r.status !== "incomplete");
  const passed = rows.filter((r) => r.status === "pass");
  const gradeCounts = {};
  for (const g of [...settings.grades].sort((a, b) => b.min - a.min)) gradeCounts[gradeLabel(g.label)] = 0;
  for (const r of complete) if (r.grade) gradeCounts[r.grade] = (gradeCounts[r.grade] || 0) + 1;
  const avgPercent = complete.length ? complete.reduce((a, r) => a + r.percent, 0) / complete.length : 0;
  return {
    total: rows.length,
    complete: complete.length,
    passed: passed.length,
    failed: complete.length - passed.length,
    passPercent: complete.length ? round2((passed.length / complete.length) * 100) : 0,
    avgPercent: round2(avgPercent),
    toppers: [...passed].sort((a, b) => a.rank - b.rank).slice(0, 5),
    gradeCounts,
    subjectStats,
  };
}
