/* Result calculations
 * per student → per term (सत्र) → per subject: components (आकारिक, संकलित …), एकूण, टक्के, श्रेणी
 * per term: total, percent, grade; overall (completed terms together): percent, grade, result, rank
 */

function gradeFor(percent, grades) {
  const sorted = [...grades].sort((a, b) => b.min - a.min);
  for (const g of sorted) if (percent >= g.min) return g.label;
  return sorted[sorted.length - 1]?.label || "";
}
const round2 = (x) => Math.round(x * 100) / 100;

function computeResults(cls, settings) {
  const subPass = (sub) => (sub.passPercent ?? settings.subjectPassPercent ?? 33);
  const rows = cls.students.map((st) => {
    const m = cls.marks[st.id] || {};
    const terms = {};
    let entered = 0;
    for (const term of cls.terms) {
      const tr = { subjects: {}, total: 0, max: 0, entered: 0, needed: 0 };
      for (const sub of cls.subjects) {
        const sr = { comps: {}, total: 0, max: subjectMax(sub), entered: 0, absent: false };
        for (const comp of sub.components) {
          const v = m[colKey(term.id, sub.id, comp.id)];
          sr.comps[comp.id] = v;
          if (v === "AB") { sr.entered++; sr.absent = true; }
          else if (typeof v === "number") { sr.entered++; sr.total += v; }
        }
        sr.complete = sr.entered === sub.components.length;
        sr.percent = sr.max ? round2((sr.total / sr.max) * 100) : 0;
        sr.grade = sr.complete ? gradeFor(sr.percent, settings.grades) : "";
        tr.subjects[sub.id] = sr;
        tr.needed += sub.components.length;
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
    return {
      student: st, terms, total, maxTotal: max, percent,
      grade: done.length ? gradeFor(percent, settings.grades) : "",
      status, failedSubjects, entered, termsDone: done.length, finalComplete: done.length === cls.terms.length, rank: null,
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
        term, subject: sub, maxMarks: subjectMax(sub), appeared: vals.length, absent, pass, fail: vals.length - pass,
        avg: round2(avg), max: Math.max(...vals), min: Math.min(...vals),
        passPercent: round2((pass / vals.length) * 100),
      });
    }
  }
  const complete = rows.filter((r) => r.status !== "incomplete");
  const passed = rows.filter((r) => r.status === "pass");
  const gradeCounts = {};
  for (const g of [...settings.grades].sort((a, b) => b.min - a.min)) gradeCounts[g.label] = 0;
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
