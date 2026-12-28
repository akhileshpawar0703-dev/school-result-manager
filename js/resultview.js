/* Result tables: one description ("spec") of a table is turned into
 *   – the on-screen table, – the printed sheet (PDF), – an Excel sheet with merged headings.
 *
 * Full result:  one row per सत्र for every student; every subject = its parts (आकारिक, संकलित …) + एकूण + श्रेणी
 * Mark list:    one row per student; the teacher chooses subjects, सत्र and columns
 */

const cellVal = (v) => (v === undefined || v === null ? "" : v);

/** spec -> HTML table */
function specToHtml(spec, tableClass = "table") {
  const cell = (c, tag) => {
    const attrs = `${c.rs > 1 ? ` rowspan="${c.rs}"` : ""}${c.cs > 1 ? ` colspan="${c.cs}"` : ""}${c.c ? ` class="${c.c}"` : ""}`;
    const inner = c.h !== undefined ? c.h : esc(typeof c.t === "number" ? fmt(c.t) : c.t === "AB" ? "AB" : cellVal(c.t));
    return `<${tag}${attrs}>${inner}</${tag}>`;
  };
  return `<table class="${tableClass}">
    <thead>${spec.head.map((r) => `<tr>${r.map((c) => cell(c, "th")).join("")}</tr>`).join("")}</thead>
    <tbody>${spec.body.map((r) => `<tr${r.cls ? ` class="${r.cls}"` : ""}${r.attrs || ""}>${r.cells.map((c) => cell(c, "td")).join("")}</tr>`).join("")}</tbody>
  </table>`;
}

/** spec -> SheetJS worksheet (title lines on top, merged headings) */
function specToSheet(spec, titles = []) {
  const aoa = [];
  const merges = [];
  const width = Math.max(...spec.head.map((r) => r.reduce((a, c) => a + (c.cs || 1), 0)), 1);
  titles.forEach((tl, i) => { aoa.push([tl]); merges.push({ s: { r: i, c: 0 }, e: { r: i, c: width - 1 } }); });
  if (titles.length) aoa.push([]);
  const place = (rowsIn) => {
    const start = aoa.length;
    const occupied = new Set();
    rowsIn.forEach((cells, ri) => {
      const r = start + ri;
      aoa[r] = aoa[r] || [];
      let c = 0;
      for (const cellObj of cells) {
        while (occupied.has(r + "," + c)) c++;
        const v = cellObj.t;
        aoa[r][c] = v === undefined || v === null ? "" : v;
        const rs = cellObj.rs || 1, cs = cellObj.cs || 1;
        if (rs > 1 || cs > 1) merges.push({ s: { r, c }, e: { r: r + rs - 1, c: c + cs - 1 } });
        for (let i = 0; i < rs; i++) for (let j = 0; j < cs; j++) occupied.add(r + i + "," + (c + j));
        c += cs;
      }
    });
    for (let i = start; i < start + rowsIn.length; i++) aoa[i] = aoa[i] || [];
  };
  place(spec.head);
  place(spec.body.map((r) => r.cells));
  for (const row of aoa) for (let i = 0; i < row.length; i++) if (row[i] === undefined) row[i] = "";
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws["!merges"] = merges;
  ws["!cols"] = Array.from({ length: width }, (_, i) => ({ wch: i === (spec.nameCol ?? 1) ? 28 : 8 }));
  return ws;
}

function printTitle(cls, title) {
  const s = App.state.settings;
  return [s.schoolName || t("appName"), `${title} – ${t("class")}: ${cls.name} ${cls.division} · ${t("academicYear")}: ${s.academicYear}${s.udise ? " · UDISE " + s.udise : ""}`];
}

/* ---------- full result: 2 rows (सत्र) per student ---------- */
/** इ. 5 वी / 8 वी annual exam outcome, e.g. "वार्षिक परीक्षा: उत्तीर्ण" or "पुनर्परीक्षा: गणित, इंग्रजी" */
function annualText(cls, r) {
  if (!r.annual || !r.annual.done) return "";
  if (!r.annual.failed.length) return t("ann.pass");
  return t("ann.re", { s: r.annual.failed.map((id) => cls.subjects.find((x) => x.id === id)?.name || "").join(", ") });
}

/** count students by grade (and boys / girls) for one सत्र – the "श्रेणी | मुले | मुली | एकूण" table of school sheets.
 *  subId: one subject's grade; otherwise the सत्र's overall grade */
function gradeCountTable(cls, rows, termId, subId) {
  const order = [...App.state.settings.grades].sort((a, b) => b.min - a.min).map((g) => gradeLabel(g.label));
  const counts = Object.fromEntries(order.map((g) => [g, { m: 0, f: 0, all: 0 }]));
  for (const r of rows) {
    const tr = r.terms[termId];
    const g = subId ? (tr.subjects[subId].complete ? tr.subjects[subId].grade : "") : tr.grade;
    if (!g) continue;
    const c = (counts[g] = counts[g] || { m: 0, f: 0, all: 0 });
    c.all++;
    if (r.student.gender === "male") c.m++;
    else if (r.student.gender === "female") c.f++;
  }
  const used = order.filter((g) => counts[g].all);
  const sum = (k) => used.reduce((n, g) => n + counts[g][k], 0);
  return { rows: used.map((g) => ({ grade: g, ...counts[g] })), total: { m: sum("m"), f: sum("f"), all: sum("all") } };
}
function gradeCountHtml(cls, rows, termId, subId, title) {
  const gc = gradeCountTable(cls, rows, termId, subId);
  return `<table class="p-table p-gc">
    ${title ? `<caption>${esc(title)}</caption>` : ""}
    <thead><tr><th>${esc(t("grade"))}</th><th>${esc(t("fmt.boys"))}</th><th>${esc(t("fmt.girls"))}</th><th>${esc(t("total"))}</th></tr></thead>
    <tbody>${gc.rows.map((x) => `<tr><td>${esc(x.grade)}</td><td>${fmt(x.m)}</td><td>${fmt(x.f)}</td><td>${fmt(x.all)}</td></tr>`).join("") || `<tr><td colspan="4">–</td></tr>`}
      <tr class="p-total"><td>${esc(t("total"))}</td><td>${fmt(gc.total.m)}</td><td>${fmt(gc.total.f)}</td><td>${fmt(gc.total.all)}</td></tr></tbody>
  </table>`;
}

/** The "आकारिक संकलित निकाल पत्रक" (overall result) as used in schools:
 *  अ.क्र. | विद्यार्थ्यांचे नाव | रजि.नंबर | सत्र | each subject: आकारिक, संकलित, एकूण, श्रेणी | एकूण | टक्केवारी | श्रेणी
 *  with a row of maximum marks under the headings and two rows (सत्र १, सत्र २) per student.
 *  On screen it also has the selection box, rank and निकाल; the निकाल column is printed only for इ. 5 वी / 8 वी. */
function buildResultSpec(cls, rows, { selectable = false, sel = null, screen = false } = {}) {
  const s = App.state.settings;
  const showRank = screen && s.showRank !== false;
  const showResult = screen || !!annualExamTerm(cls);
  const nT = cls.terms.length;
  const totalMax = classMaxLabel(cls);
  const head1 = [], head2 = [], head3 = [];
  const fixed = (o) => head1.push({ rs: 3, ...o });
  if (selectable) fixed({ h: `<input type="checkbox" id="selAll" ${rows.length && rows.every((r) => sel.has(r.student.id)) ? "checked" : ""}/>`, t: "", c: "chk" });
  if (showRank) fixed({ t: t("rank") });
  fixed({ t: t("fmt.sr"), c: "roll-h" });
  fixed({ t: t("fmt.studentName"), c: "left name-h" });
  fixed({ t: t("fmt.regNo"), c: "rot reg-h" });
  fixed({ t: t("res.term"), c: "term-h" });
  cls.subjects.forEach((sub, si) => {
    const band = ` band-${si % 6}`;
    const gs = partGroups(sub);
    head1.push({ t: sub.name, cs: gs.length + 2, c: "sub-h" + band, h: screen && (sub.custom || gs.every((g) => g.id === "ak" || g.id === "sa")) ? `<button class="sub-open" data-open-eval="${sub.id}" title="${esc(t("fmt.openSheet"))}">${esc(sub.name)} <span>📋</span></button>` : undefined });
    for (const g of gs) { head2.push({ t: g.name, c: "rot" + band }); head3.push({ t: g.max, c: "max" + band }); }
    head2.push({ t: t("total"), c: "rot tot-h" + band }, { t: t("grade"), c: "rot gr-h" + band });
    head3.push({ t: subjectMaxLabel(sub, cls.terms), c: "max" + band }, { t: "", c: "max" + band });
  });
  head1.push({ t: t("total"), rs: 2, c: "rot all-h" }, { t: t("fmt.percent"), rs: 2, c: "rot all-h" }, { t: t("grade"), rs: 3, c: "rot gr-h all-h" });
  head3.push({ t: totalMax, c: "max" }, { t: 100, c: "max" });
  if (showResult) head1.push({ t: t("result"), rs: 3 });

  const body = [];
  for (const r of rows) {
    cls.terms.forEach((term, ti) => {
      const tr = r.terms[term.id];
      const cells = [];
      if (ti === 0) {
        if (selectable) cells.push({ h: `<input type="checkbox" data-sel="${r.student.id}" ${sel.has(r.student.id) ? "checked" : ""}/>`, t: "", rs: nT, c: "chk" });
        if (showRank) cells.push({ t: r.rank ?? "", rs: nT, h: r.rank ? `<span class="rank ${r.rank <= 3 ? "rank-" + r.rank : ""}">${fmt(r.rank)}</span>` : "" });
        cells.push({ t: num(r.student.roll), rs: nT, c: "roll" }, { t: stName(r.student), rs: nT, c: "left name-cell" }, { t: r.student.gr ? num(r.student.gr) : "", rs: nT, c: "reg" });
      }
      cells.push({ t: term.name, c: "term-cell" });
      for (const sub of cls.subjects) {
        const sr = tr.subjects[sub.id];
        for (const g of partGroups(sub)) {
          const v = sr.groups[g.id];
          cells.push({ t: v === undefined ? "" : v, c: v === "AB" ? "ab" : "" });
        }
        const fail = sr.complete && sr.percent < (sub.passPercent ?? s.subjectPassPercent ?? 33);
        cells.push({ t: sr.entered ? sr.total : "", c: "tot" + (fail ? " fail-text" : "") }, { t: sr.grade, c: "gr" });
      }
      cells.push({ t: tr.entered ? tr.total : "", c: "tot all" }, { t: tr.complete ? tr.percent : "", c: "all" }, { t: tr.grade, c: "gr all" });
      if (ti === 0 && showResult) {
        const ann = annualText(cls, r);
        cells.push(screen ? {
          t: (r.status === "incomplete" ? "" : `${statusLabel(r.status)} ${r.percent}% ${r.grade}`) + (ann ? ` · ${ann}` : ""), rs: nT, c: "res-cell",
          h: (r.status === "incomplete" ? "" : `${statusBadge(r.status)}<div class="small">${fmt(r.percent)}% · ${esc(r.grade)}</div>`) + (ann ? `<div class="ann ${r.annual.failed.length ? "re" : "ok"}">${esc(ann)}</div>` : ""),
        } : { t: ann || (r.status === "incomplete" ? "" : statusLabel(r.status)), rs: nT, c: "res-cell" });
      }
      body.push({ cells, cls: ti === 0 ? "first-term" : "next-term", attrs: ti === 0 && selectable ? ` data-row="${r.student.id}"` : "" });
    });
  }
  return { head: [head1, head2, head3], body, nameCol: (selectable ? 1 : 0) + (showRank ? 1 : 0) + 1 };
}

/** title lines of the overall result: as on the school's निकाल पत्रक */
function resultTitles(cls) {
  const s = App.state.settings;
  return {
    title: t("fmt.resultTitle", { y: s.academicYear || "" }),
    school: `${t("fmt.schoolName")} – ${s.schoolName || ""}`,
    teacher: `${t("fmt.classTeacherName")} – ${s.teacherName || ""}`,
    std: `${t("fmt.std")} – ${classLabel(cls)}`,
  };
}

/* ---------- सर्वंकष मूल्यमापन तक्ता: one subject, one सत्र ----------
 * अ. नं. | विद्यार्थ्याचे नाव | आकारीक मूल्यमापन: 8 tools + एकूण (अ) | संकलित मूल्य.: लेखी, तोंडी + एकूण (ब) | एकूण (अ+ब) | श्रेणी */
function evalLayout(sub) {
  const grouped = sub.components.every((c) => partGroup(c));
  const tools = hasTools(sub);
  const akComps = sub.components.filter((c) => partGroup(c) === "ak");
  const saComps = sub.components.filter((c) => partGroup(c) === "sa");
  return {
    grouped,
    tools,
    // the 8 tool columns are always shown (a tool that is not used stays empty), as in the printed format
    toolCols: AK_TOOLS.map((tl) => ({ id: tl.id, name: toolLabel(tl.id, currentLang()), comp: sub.components.find((c) => c.id === tl.id) || null })),
    akMax: akComps.reduce((a, c) => a + (+c.max || 0), 0),
    saComps,
    saMax: saComps.reduce((a, c) => a + (+c.max || 0), 0),
  };
}

function buildEvalSpec(cls, sub, term, rows, { inputs = false } = {}) {
  // own columns (⚙️ / इ. ९ वी – १० वी): the school's format; term "year" = every सत्र side by side
  if (sub.custom) return Columns.spec(cls, sub, rows, term.id === "year" ? cls.terms : [term]);
  const L = evalLayout(sub);
  if (!L.grouped) {
    // a subject with made-up parts: the parts, एकूण and श्रेणी
    const head = [[{ t: t("fmt.no"), rs: 2 }, { t: t("fmt.studentNameOne"), rs: 2, c: "left name-h" }, ...sub.components.map((c) => ({ t: c.name, c: "rot" })), { t: t("total"), c: "rot" }, { t: t("grade"), rs: 2, c: "rot gr-h" }],
      [...sub.components.map((c) => ({ t: c.max, c: "max" })), { t: subjectMax(sub), c: "max" }]];
    const body = rows.map((r) => {
      const sr = r.terms[term.id].subjects[sub.id];
      return { cells: [{ t: num(r.student.roll) }, { t: stName(r.student), c: "left name-cell" }, ...sub.components.map((c) => ({ t: sr.comps[c.id] ?? "", key: colKey(term.id, sub.id, c.id), max: c.max })), { t: sr.entered ? sr.total : "", c: "tot" }, { t: sr.grade, c: "gr" }], sid: r.student.id };
    });
    return { head, body, nameCol: 1 };
  }
  const hasSa = L.saComps.length > 0;
  const head1 = [{ t: t("fmt.no"), rs: 3 }, { t: t("fmt.studentNameOne"), rs: 3, c: "left name-h" }, { t: t("fmt.akEval"), cs: 9, c: "band-0" }];
  if (hasSa) head1.push({ t: t("fmt.saEval"), cs: L.saComps.length + 1, c: "band-1" });
  head1.push({ t: hasSa ? t("fmt.totalAB") : t("total"), rs: 2, c: "rot all-h" }, { t: t("grade"), rs: 3, c: "rot gr-h" });
  const head2 = [...L.toolCols.map((x) => ({ t: x.name, c: "rot band-0" })), { t: t("fmt.totA"), c: "rot tot-h band-0" }];
  const head3 = [...L.toolCols.map((x) => ({ t: x.comp ? x.comp.max : "", c: "max band-0" })), { t: L.akMax, c: "max band-0" }];
  if (hasSa) {
    head2.push(...L.saComps.map((c) => ({ t: partShort(c, currentLang()), c: "rot band-1" })), { t: t("fmt.totB"), c: "rot tot-h band-1" });
    head3.push(...L.saComps.map((c) => ({ t: c.max, c: "max band-1" })), { t: L.saMax, c: "max band-1" });
  }
  head3.push({ t: subjectMax(sub), c: "max" });
  const body = rows.map((r) => {
    const sr = r.terms[term.id].subjects[sub.id];
    const cell = (comp) => comp ? { t: sr.comps[comp.id] ?? "", key: colKey(term.id, sub.id, comp.id), max: comp.max, c: sr.comps[comp.id] === "AB" ? "ab" : "" } : { t: "", c: "na" };
    const cells = [{ t: num(r.student.roll) }, { t: stName(r.student), c: "left name-cell" }];
    // without tools, the आकारिक total itself is the entry (it sits under एकूण (अ))
    if (L.tools) cells.push(...L.toolCols.map((x) => cell(x.comp)), { t: sr.groups.ak ?? "", c: "tot", k: "ak" });
    else cells.push(...L.toolCols.map(() => ({ t: "", c: "na" })), { ...cell(sub.components.find((c) => partGroup(c) === "ak")), c: "tot" });
    if (hasSa) {
      if (L.saComps.length === 1 && L.saComps[0].id === "sa") cells.push({ t: "", c: "na" }, { ...cell(L.saComps[0]), c: "tot" });
      else cells.push(...L.saComps.map((c) => cell(c)), { t: sr.groups.sa ?? "", c: "tot", k: "sa" });
    }
    cells.push({ t: sr.entered ? sr.total : "", c: "tot all", k: "total" }, { t: sr.grade, c: "gr", k: "grade" });
    return { cells, sid: r.student.id };
  });
  // a single संकलित total ("sa") shows as एकूण (ब) with one empty part column
  if (hasSa && L.saComps.length === 1 && L.saComps[0].id === "sa") {
    head2.splice(9, 2, { t: "", c: "rot band-1" }, { t: t("fmt.totB"), c: "rot tot-h band-1" });
    head3.splice(9, 2, { t: "", c: "max band-1" }, { t: L.saMax, c: "max band-1" });
    head1[3].cs = 2;
  }
  return { head: [head1, head2, head3], body, nameCol: 1 };
}

/** title lines of a सर्वंकष मूल्यमापन तक्ता */
function evalTitles(cls, sub, term) {
  const s = App.state.settings;
  const teacher = sub.teacher || (!isClassTeacher(cls) || (cls.mySubjects || []).includes(sub.id) ? s.teacherName || "" : "");
  return {
    school: s.schoolName || "",
    title: t(sub.custom ? "cfg.evalTitle" : "fmt.evalTitle", { c: classLabel(cls), y: s.academicYear || "" }),
    line: `${t("subject")} : ${sub.name}     ${t("res.term")} : ${term.name}     ${t("fmt.subjectTeacher")} : ${teacher}`,
  };
}

/* ---------- mark list: chosen subjects × सत्र × columns, one row per student ---------- */
function buildMarkListSpec(cls, rows, { subjectIds, termIds, fields }) {
  const subjects = cls.subjects.filter((x) => subjectIds.includes(x.id));
  const terms = cls.terms.filter((x) => termIds.includes(x.id));
  // per subject: chosen parts (tools …), the आकारिक / संकलित totals ("g:ak", "g:sa"), एकूण, श्रेणी
  const colsFor = (sub) => {
    const out = [];
    // own columns (इ. ९ वी / १० वी): the chosen columns themselves
    if (sub.custom) for (const c of sub.components) if (fields.includes(c.id)) out.push({ kind: "comp", c });
    for (const g of partGroups(sub)) {
      const grouped = g.id === "ak" || g.id === "sa";
      const wantG = grouped && fields.includes("g:" + g.id);
      for (const c of g.comps) if (fields.includes(c.id) && !(wantG && g.comps.length === 1)) out.push({ kind: "comp", c });
      if (wantG) out.push({ kind: "group", g });
    }
    if (fields.includes("total")) out.push({ kind: "total" });
    if (fields.includes("grade")) out.push({ kind: "grade" });
    return out;
  };
  const multiSub = subjects.length > 1, multiTerm = terms.length > 1;
  const head = [[{ t: t("rollNo"), rs: 1 + multiSub + multiTerm }, { t: t("name"), rs: 1 + multiSub + multiTerm, c: "left" }]];
  const h2 = [], h3 = [];
  for (const sub of subjects) {
    const cs = colsFor(sub);
    if (!cs.length) continue;
    if (multiSub) head[0].push({ t: sub.name, cs: cs.length * terms.length, c: "sub-h" });
    for (const term of terms) {
      const lvl = multiSub ? h2 : head[0];
      if (multiTerm) lvl.push({ t: term.name, cs: cs.length, c: "term-h" });
      const fl = multiSub && multiTerm ? h3 : multiSub || multiTerm ? h2 : head[0];
      for (const x of cs) fl.push(x.kind === "comp" ? { t: x.c.name, h: `${esc(x.c.name)}<div class="sub-max">${fmt(x.c.max)}</div>` }
        : x.kind === "group" ? { t: x.g.name, h: `${esc(x.g.name)}<div class="sub-max">${fmt(x.g.max)}</div>`, c: "tot-h" } : x.kind === "total" ? { t: t("total"), h: `${esc(t("total"))}<div class="sub-max">${fmt(subjectMax(sub))}</div>` } : { t: t("grade") });
    }
  }
  if (h2.length) head.push(h2);
  if (h3.length) head.push(h3);
  const body = rows.map((r) => {
    const cells = [{ t: num(r.student.roll) }, { t: stName(r.student), c: "left" }];
    for (const sub of subjects) {
      for (const term of terms) {
        const sr = r.terms[term.id].subjects[sub.id];
        for (const x of colsFor(sub)) {
          if (x.kind === "comp") { const v = sr.comps[x.c.id]; cells.push({ t: v === undefined ? "" : v }); }
          else if (x.kind === "group") { const v = sr.groups[x.g.id]; cells.push({ t: v === undefined ? "" : v, c: "tot" }); }
          else if (x.kind === "total") cells.push({ t: sr.entered ? sr.total : "", c: "tot" });
          else cells.push({ t: sr.grade, c: "gr" });
        }
      }
    }
    return { cells };
  });
  return { head, body, nameCol: 1 };
}

/* ================= Results page ================= */
function viewResults(root, cls) {
  if (!cls.roleSet) {
    root.innerHTML = `<div class="page-head"><h2>${esc(t("nav.results"))}</h2></div>${roleAskHtml(cls)}`;
    return bindRoleAsk(root, cls);
  }
  if (!isClassTeacher(cls)) return viewMyMarkLists(root, cls);
  const s = App.state;
  const sel = App.ui.sel.results;
  for (const id of [...sel]) if (!cls.students.some((x) => x.id === id)) sel.delete(id);
  const all = computeResults(cls, s.settings);
  const stats = computeStats(cls, all, s.settings);
  const q = App.ui.search.toLowerCase();
  let rows = all.filter((r) => (App.ui.resultFilter === "all" || r.status === App.ui.resultFilter) &&
    (!q || String(r.student.roll).includes(q) || [r.student.name, r.student.nameMr].some((v) => String(v || "").toLowerCase().includes(q))));
  rows = App.ui.resultSort === "pct" ? rows.sort((a, b) => b.percent - a.percent || sortByRoll(a.student, b.student)) : rows.sort((a, b) => sortByRoll(a.student, b.student));
  const maxGradeCount = Math.max(1, ...Object.values(stats.gradeCounts));
  const spec = buildResultSpec(cls, rows, { selectable: true, sel, screen: true });

  root.innerHTML = `
    <div class="page-head">
      <div><h2>${esc(t("res.full"))}</h2><p class="muted">${esc(classLabel(cls))} · ${cls.terms.map((x) => esc(x.name)).join(" + ")}</p></div>
      <div class="row gap wrap">
        <button class="btn btn-primary" id="printSheet">🖨 ${esc(t("printResultSheet"))}</button>
        <button class="btn btn-ghost" id="printCards">🖨 ${esc(t("printReportCards"))}</button>
        <button class="btn btn-ghost" id="xlsx">📊 Excel</button>
        <button class="btn btn-ghost" id="markList">📄 ${esc(t("ml.button"))}</button>
      </div>
    </div>
    <div class="stats">
      <div class="stat"><div class="stat-label">${esc(t("totalStudents"))}</div><div class="stat-val">${fmt(stats.total)}</div></div>
      <div class="stat stat-green"><div class="stat-label">${esc(t("passed"))}</div><div class="stat-val">${fmt(stats.passed)}</div></div>
      <div class="stat stat-red"><div class="stat-label">${esc(t("failed"))}</div><div class="stat-val">${fmt(stats.failed)}</div></div>
      <div class="stat"><div class="stat-label">${esc(t("passPercent"))}</div><div class="stat-val">${fmt(stats.passPercent)}%</div></div>
      <div class="stat"><div class="stat-label">${esc(t("average"))} %</div><div class="stat-val">${fmt(stats.avgPercent)}%</div></div>
    </div>
    ${SchoolSync.boxHtml(cls)}
    ${annualExamTerm(cls) ? (() => {
      const re = all.filter((r) => r.annual?.done && r.annual.failed.length).length;
      const lv = classLevel(cls.name);
      return `<p class="note small">📝 ${esc(t("ann.note", { s: lv, term: annualExamTerm(cls).name, p: App.state.settings.annualPassPercent ?? 35 }))}${re ? ` <b>${esc(t("ann.count", { n: fmt(re) }))}</b>` : ""}</p>`;
    })() : ""}
    <div class="toolbar">
      <input type="search" id="search" class="search" placeholder="${esc(t("search"))}" value="${esc(App.ui.search)}" />
      <div class="seg">
        ${["all", "pass", "fail", "incomplete"].map((f) => `<button data-filter="${f}" class="${App.ui.resultFilter === f ? "active" : ""}">${esc(f === "all" ? t("filterAll") : statusLabel(f))}</button>`).join("")}
      </div>
      <select id="resSort"><option value="roll">${esc(t("res.byRoll"))}</option><option value="pct" ${App.ui.resultSort === "pct" ? "selected" : ""}>${esc(t("res.byPct"))}</option></select>
      <select id="paper" title="${esc(t("res.paper"))}">${["A4", "Legal", "A3"].map((p) => `<option ${s.settings.paper === p ? "selected" : ""}>${p}</option>`).join("")}</select>
    </div>
    ${selectionBar(sel.size, [
      { id: "selPrint", label: "🖨 " + t("printSelected"), cls: "btn-primary" },
      { id: "selDelete", label: "🗑 " + t("deleteSelected"), cls: "btn-danger" },
    ])}
    <div class="card no-pad"><div class="table-wrap rtable-wrap">${specToHtml(spec, "table rtable selectable")}</div></div>
    <p class="muted small">🧮 ${esc(t("fmt.resAuto"))}</p>

    <div class="analysis-grid">
      <section class="card">
        <h3>${esc(t("subjectAnalysis"))}</h3>
        <div class="table-wrap"><table class="table compact">
          <thead><tr><th class="left">${esc(t("res.term"))}</th><th class="left">${esc(t("subject"))}</th><th>${esc(t("average"))}</th><th>${esc(t("highest"))}</th><th>${esc(t("lowest"))}</th><th>${esc(t("passPercent"))}</th></tr></thead>
          <tbody>${stats.subjectStats.map((x) => `<tr>
            <td class="left small">${esc(x.term.name)}</td><td class="left">${esc(x.subject.name)}</td><td>${fmt(x.avg)} / ${fmt(x.maxMarks)}</td><td>${fmt(x.max)}</td><td>${fmt(x.min)}</td>
            <td><div class="mini-bar"><div style="width:${x.passPercent}%"></div><span>${fmt(x.passPercent)}%</span></div></td>
          </tr>`).join("") || `<tr><td colspan="6" class="muted">–</td></tr>`}</tbody>
        </table></div>
      </section>
      <section class="card">
        <h3>${esc(t("gradeDistribution"))}</h3>
        <div class="bars">
          ${Object.entries(stats.gradeCounts).map(([g, n]) => `<div class="bar-row"><span class="bar-label">${esc(g)}</span><div class="bar-track"><div class="bar-fill" style="width:${(n / maxGradeCount) * 100}%"></div></div><span class="bar-n">${fmt(n)}</span></div>`).join("")}
        </div>
        ${s.settings.showRank !== false ? `<h3 class="mt">${esc(t("toppers"))}</h3>
        <ol class="toppers">${stats.toppers.map((r) => `<li><span class="rank rank-${Math.min(r.rank, 4)}">${fmt(r.rank)}</span> ${esc(stName(r.student))} <b>${fmt(r.percent)}%</b></li>`).join("") || "<li class='muted'>–</li>"}</ol>` : ""}
      </section>
    </div>`;

  bindSearch(root);
  bindSelection(root, sel, rows.map((r) => r.student.id));
  root.querySelector("#selPrint")?.addEventListener("click", () => Print.reportCards(cls, [...sel]));
  root.querySelector("#selDelete")?.addEventListener("click", () => deleteStudents(cls, [...sel], true));
  root.querySelectorAll("[data-filter]").forEach((b) => b.addEventListener("click", () => { App.ui.resultFilter = b.dataset.filter; App.render(); }));
  root.querySelector("#resSort").addEventListener("change", (e) => { App.ui.resultSort = e.target.value; App.render(); });
  root.querySelector("#paper").addEventListener("change", (e) => { s.settings.paper = e.target.value; App.save(); });
  root.querySelector("#printSheet").addEventListener("click", () => Print.resultSheet(cls));
  root.querySelector("#printCards").addEventListener("click", () => Print.reportCards(cls));
  root.querySelector("#xlsx").addEventListener("click", () => exportResultWorkbook(cls));
  root.querySelector("#markList").addEventListener("click", () => openMarkListModal(cls));
  root.querySelectorAll("[data-open-eval]").forEach((b) => b.addEventListener("click", () => openEvalEntry(cls, b.dataset.openEval, cls.terms[0].id)));
  SchoolSync.bindBox(root, cls);
  SchoolSync.run({ fresh: true }); // subject teachers' newest marks
}

/** Subject teacher: the सर्वंकष मूल्यमापन तक्ता of my subjects (one सत्र at a time) + send to the class teacher */
function viewMyMarkLists(root, cls) {
  const mine = mySubjectsOf(cls);
  const ui = (App.ui.myml = App.ui.myml || {});
  if (!mine.some((x) => x.id === ui.sub)) ui.sub = mine[0]?.id;
  if (!cls.terms.some((x) => x.id === ui.term)) ui.term = cls.terms[0]?.id;
  const sub = cls.subjects.find((x) => x.id === ui.sub);
  const term = cls.terms.find((x) => x.id === ui.term);
  const rows = computeResults(cls, App.state.settings).sort((a, b) => sortByRoll(a.student, b.student));
  const spec = sub && term ? buildEvalSpec(cls, sub, term, rows) : null;
  const tt = sub && term ? evalTitles(cls, sub, term) : null;
  root.innerHTML = `
    <div class="page-head">
      <div><h2>${esc(t("fmt.evalSheet"))}</h2><p class="muted">${esc(classLabel(cls))} · 👩‍🏫 ${esc(t("cls.roleSubject"))}</p></div>
      <div class="row gap wrap">
        <button class="btn btn-primary" id="sendMarks">📤 ${esc(t("share.sendMarks"))}</button>
        <button class="btn btn-ghost" id="markList">📄 ${esc(t("ml.button"))}</button>
      </div>
    </div>
    ${SchoolSync.boxHtml(cls)}
    <div class="class-chips">${mine.map((x) => `<button class="cchip ${x.id === ui.sub ? "on" : ""}" data-s="${x.id}">${esc(x.name)}</button>`).join("")}</div>
    <div class="seg seg-lg mt">${cls.terms.map((x) => `<button data-tm="${x.id}" class="${x.id === ui.term ? "active" : ""}">${esc(x.name)}</button>`).join("")}</div>
    ${spec ? `<div class="card no-pad mt"><div class="eval-head"><b>${esc(tt.school)}</b><div>${esc(tt.title)}</div><div class="small">${esc(tt.line)}</div></div>
      <div class="table-wrap">${specToHtml(spec, "table rtable evaltable")}</div></div>` : ""}
    <div class="row gap wrap mt">
      <button class="btn btn-primary" id="mlFill">📋 ${esc(t("fmt.fillSheet"))}</button>
      <button class="btn btn-ghost" id="mlX">📊 Excel</button>
      <button class="btn btn-ghost" id="mlP">🖨 PDF</button>
    </div>
    <p class="note mt">💡 ${esc(t(SchoolSync.on() && SchoolSync.sendsTo(cls) ? "ml.subjectTeacherAuto" : "ml.subjectTeacherHelp"))}</p>`;
  root.querySelectorAll("[data-s]").forEach((b) => b.addEventListener("click", () => { ui.sub = b.dataset.s; App.render(); }));
  root.querySelectorAll("[data-tm]").forEach((b) => b.addEventListener("click", () => { ui.term = b.dataset.tm; App.render(); }));
  root.querySelector("#sendMarks").addEventListener("click", () => Share.sendMarks(cls));
  root.querySelector("#markList").addEventListener("click", () => openMarkListModal(cls));
  root.querySelector("#mlFill").addEventListener("click", () => openEvalEntry(cls, ui.sub, ui.term));
  root.querySelector("#mlX").addEventListener("click", () => sub && exportEvalSheets(cls, [sub.id], [ui.term]));
  root.querySelector("#mlP").addEventListener("click", () => sub && Print.evalSheets(cls, [sub.id], [ui.term]));
  SchoolSync.bindBox(root, cls);
}

/** open the marks grid for one subject + सत्र (all its parts) */
function openEvalEntry(cls, subId, termId) {
  const e = Entry.state();
  e.subjectId = subId;
  e.termId = termId;
  e.mode = "table";
  App.ui.tableTerm = termId;
  App.ui.tableSubject = subId;
  location.hash = "#marks";
  App.render();
}

/* ---------- mark list chooser (customizable) ---------- */
function openMarkListModal(cls) {
  const mine = mySubjectsOf(cls);
  const st = (App.ui.mlSel = App.ui.mlSel || {});
  st.subjects = (st.subjects || mine.map((x) => x.id)).filter((id) => mine.some((x) => x.id === id));
  if (!st.subjects.length) st.subjects = [mine[0].id];
  st.terms = (st.terms || cls.terms.map((x) => x.id)).filter((id) => cls.terms.some((x) => x.id === id));
  if (!st.terms.length) st.terms = [cls.terms[0].id];
  const lang = currentLang();
  const cn = COMP_NAMES[lang] || COMP_NAMES.en;
  const compKinds = [];
  const add = (id, name, def) => { if (!compKinds.some((k) => k.id === id)) compKinds.push({ id, name, def }); };
  for (const sub of mine) for (const g of partGroups(sub)) if (g.id === "ak" || g.id === "sa") add("g:" + g.id, t("ml.groupTotal", { g: g.name }), true);
  for (const sub of mine) for (const c of sub.components) {
    const g = partGroup(c);
    if (c.id === "ak" || c.id === "sa") continue; // the totals above
    add(c.id, g ? `${cn[g]}: ${partShort(c, lang)}` : c.name, !g);
  }
  st.fields = (st.fields || [...compKinds.filter((k) => k.def).map((k) => k.id), "total", "grade"]).filter((id) => id === "total" || id === "grade" || compKinds.some((k) => k.id === id));
  if (!st.fields.length) st.fields = [...compKinds.filter((k) => k.def).map((k) => k.id), "total", "grade"];
  st.kind = st.kind || (mine.some(hasTools) ? "eval" : "list");
  const chip = (group, id, label, on) => `<label class="chip ${on ? "on" : ""}"><input type="checkbox" data-g="${group}" value="${id}" ${on ? "checked" : ""}/> ${esc(label)}</label>`;
  const m = UI.modal({
    title: t("ml.title"),
    wide: true,
    body: `
      <div class="seg seg-lg" id="mlKind">
        <button data-kind="eval" class="${st.kind === "eval" ? "active" : ""}">📋 ${esc(t("fmt.evalSheet"))}</button>
        <button data-kind="list" class="${st.kind === "list" ? "active" : ""}">📄 ${esc(t("ml.title"))}</button>
      </div>
      <p class="muted mt" data-kh="eval" ${st.kind === "eval" ? "" : "hidden"}>${esc(t("fmt.evalHelp"))}</p>
      <p class="muted mt" data-kh="list" ${st.kind === "list" ? "" : "hidden"}>${esc(t("ml.help"))}</p>
      <h4>${esc(t("subjects"))}</h4><div class="chip-grid">${mine.map((x) => chip("subjects", x.id, x.name, st.subjects.includes(x.id))).join("")}</div>
      <h4>${esc(t("res.term"))}</h4><div class="chip-grid">${cls.terms.map((x) => chip("terms", x.id, x.name, st.terms.includes(x.id))).join("")}</div>
      <div data-kh="list" ${st.kind === "list" ? "" : "hidden"}><h4>${esc(t("ml.columns"))}</h4><div class="chip-grid">${[...compKinds.map((k) => [k.id, k.name]), ["total", t("total")], ["grade", t("grade")]].map(([id, l]) => chip("fields", id, l, st.fields.includes(id))).join("")}</div></div>`,
    actions: [
      { label: t("close"), cls: "btn-ghost" },
      { label: "🖨 PDF", cls: "btn-ghost", onClick: (mm) => { if (read(mm)) st.kind === "eval" ? Print.evalSheets(cls, st.subjects, st.terms) : Print.markList(cls, opts()); return false; } },
      { label: "📤 " + t("share.share"), cls: "btn-ghost", onClick: (mm) => { if (read(mm)) st.kind === "eval" ? exportEvalSheets(cls, st.subjects, st.terms, true) : exportMarkList(cls, opts(), true); return false; } },
      { label: "📊 Excel", cls: "btn-primary", onClick: (mm) => { if (read(mm)) st.kind === "eval" ? exportEvalSheets(cls, st.subjects, st.terms) : exportMarkList(cls, opts()); return false; } },
    ],
  });
  const opts = () => ({ subjectIds: st.subjects, termIds: st.terms, fields: st.fields });
  const read = (mm) => {
    for (const g of ["subjects", "terms", "fields"]) st[g] = [...mm.querySelectorAll(`[data-g="${g}"]:checked`)].map((x) => x.value);
    if (!st.subjects.length || !st.terms.length || (st.kind === "list" && !st.fields.length)) { UI.toast(t("ml.pick"), "err"); return false; }
    return true;
  };
  m.querySelectorAll("[data-kind]").forEach((b) => b.addEventListener("click", () => {
    st.kind = b.dataset.kind;
    m.querySelectorAll("[data-kind]").forEach((x) => x.classList.toggle("active", x === b));
    m.querySelectorAll("[data-kh]").forEach((x) => (x.hidden = x.dataset.kh !== st.kind));
  }));
  m.querySelectorAll("[data-g]").forEach((c) => c.addEventListener("change", () => c.closest(".chip").classList.toggle("on", c.checked)));
}

function markListName(cls, opts) {
  const subs = cls.subjects.filter((x) => opts.subjectIds.includes(x.id)).map((x) => x.name);
  const terms = cls.terms.filter((x) => opts.termIds.includes(x.id)).map((x) => x.name);
  return { title: `${t("ml.title")} – ${subs.length > 2 ? subs.length + " " + t("subjects") : subs.join(", ")} – ${terms.join(", ")}`, file: `${fileTag(cls)}_${subs.length > 2 ? "subjects" : subs.join("_")}_${terms.join("_")}` };
}

async function exportMarkList(cls, opts, share = false) {
  await loadXLSX();
  const rows = computeResults(cls, App.state.settings).sort((a, b) => sortByRoll(a.student, b.student));
  const spec = buildMarkListSpec(cls, rows, opts);
  const nm = markListName(cls, opts);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, specToSheet(spec, printTitle(cls, nm.title)), "Marks");
  // hidden copy of the marks so the class teacher can load this Excel file straight back into the app
  const payload = Share.marksPayload(cls, opts.subjectIds, opts.termIds);
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["School Result Manager – do not edit"], [JSON.stringify(payload)]]), "srm");
  wb.Workbook = { Sheets: [{ Hidden: 0 }, { Hidden: 1 }] };
  const out = XLSX.write(wb, { type: "array", bookType: "xlsx" });
  const blob = new Blob([out], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const fname = (nm.file + ".xlsx").replace(/[^\p{L}\p{M}\p{N}_.-]+/gu, "_");
  if (share) UI.shareFile(fname, blob, nm.title, payload);
  else UI.download(fname, blob);
}

async function exportFullResult(cls) {
  await loadXLSX();
  const s = App.state.settings;
  const rows = computeResults(cls, s).sort((a, b) => sortByRoll(a.student, b.student));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, specToSheet(buildResultSpec(cls, rows), printTitle(cls, t("resultSheet"))), "Result");
  const stats = computeStats(cls, rows, s);
  const head = [t("res.term"), t("subject"), t("maxMarks"), t("average"), t("highest"), t("lowest"), t("passed"), t("failed"), t("passPercent")];
  const body = stats.subjectStats.map((x) => [x.term.name, x.subject.name, x.maxMarks, x.avg, x.max, x.min, x.pass, x.fail, x.passPercent]);
  const ws2 = XLSX.utils.aoa_to_sheet([head, ...body, [], [t("totalStudents"), stats.total], [t("passed"), stats.passed], [t("failed"), stats.failed], [t("passPercent"), stats.passPercent]]);
  ws2["!cols"] = head.map((_, i) => ({ wch: i < 2 ? 22 : 11 }));
  XLSX.utils.book_append_sheet(wb, ws2, "Analysis");
  saveWorkbook(wb, `result_${fileTag(cls)}.xlsx`);
}
