/* Excel files in the formats schools use (made with ExcelJS so they have borders, colours, rotated headings,
 * merged cells, print setup and live formulas):
 *
 *  1. संपूर्ण निकाल (exportResultWorkbook) – like "संकलीत निकाल": first sheet "निकाल पत्रक" (आकारिक संकलित निकाल पत्रक),
 *     then one "सर्वंकष मूल्यमापन तक्ता" sheet per subject and सत्र. The निकाल पत्रक takes आकारिक / संकलित from those
 *     sheets with formulas, so changing a mark in Excel changes the result too.
 *  2. सर्वंकष मूल्यमापन तक्ता (exportEvalSheets) – like "Sarwankash Mulyamapan": one sheet per subject and सत्र:
 *     8 आकारिक tools + एकूण (अ), संकलित लेखी / तोंडी + एकूण (ब), एकूण (अ+ब), श्रेणी, and the श्रेणी count (मुले / मुली).
 */

async function loadExcelJS() {
  if (typeof ExcelJS !== "undefined") return;
  try {
    await loadScript("vendor/exceljs.min.js");
  } catch {
    await loadScript("https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js");
  }
}

const XL = {
  FONT: "Nirmala UI",
  BANDS: ["FFFCE4CC", "FFDDEBF7", "FFE2EFDA", "FFEDE2F6", "FFFFF2CC", "FFDDF2EF"],
  GRADE_FILL: "FFF8CBAD",
  HEAD_FILL: "FFF2F2F2",
  PAPER: { A4: 9, Legal: 5, A3: 8 },

  col(n) {
    let s = "";
    for (; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
    return s;
  },
  ref(r, c) {
    return XL.col(c) + r;
  },
  /** a safe, unique sheet name (≤ 31 characters, none of : \ / ? * [ ]) */
  sheetName(name, used) {
    let base = String(name).replace(/[:\\/?*[\]']/g, " ").replace(/\s+/g, " ").trim().slice(0, 31) || "Sheet";
    let nm = base, i = 2;
    while (used.has(nm.toLowerCase())) nm = base.slice(0, 28) + " " + i++;
    used.add(nm.toLowerCase());
    return nm;
  },
  quote(name) {
    return `'${name.replace(/'/g, "''")}'`;
  },
  border(cell, thick) {
    const b = { style: thick ? "medium" : "thin", color: { argb: "FF404040" } };
    cell.border = { top: b, left: b, bottom: b, right: b };
  },
  fill(cell, argb) {
    if (argb) cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb } };
  },
  /** write one cell: value or {formula, result}, with border, centring and font */
  put(ws, r, c, v, o = {}) {
    const cell = ws.getCell(r, c);
    if (v && typeof v === "object" && "formula" in v) cell.value = { formula: v.formula, result: v.result === "" || v.result === undefined ? "" : v.result };
    else cell.value = v === undefined || v === "" ? null : v;
    cell.font = { name: XL.FONT, size: o.size || 10, bold: !!o.bold };
    cell.alignment = { vertical: "middle", horizontal: o.left ? "left" : "center", wrapText: !!o.wrap, textRotation: o.rot ? 90 : 0 };
    if (o.border !== false) XL.border(cell, o.thick);
    XL.fill(cell, o.fill);
    return cell;
  },
  merge(ws, r1, c1, r2, c2) {
    if (r1 !== r2 || c1 !== c2) ws.mergeCells(r1, c1, r2, c2);
  },
  /** a title line merged across the sheet, without borders */
  title(ws, r, c1, c2, text, size = 14) {
    XL.merge(ws, r, c1, r, c2);
    const cell = ws.getCell(r, c1);
    cell.value = text;
    cell.font = { name: XL.FONT, size, bold: true };
    cell.alignment = { vertical: "middle", horizontal: "center" };
    ws.getRow(r).height = size + 10;
  },
  num(v) {
    return v === undefined || v === null || v === "" ? "" : v === "AB" ? "AB" : +v;
  },
  /** श्रेणी from marks: LOOKUP over the grade table (works in Excel and LibreOffice) */
  gradeFormula(ref, max) {
    const gs = [...App.state.settings.grades].sort((a, b) => a.min - b.min);
    const pct = max === 100 ? ref : `${ref}*100/${max}`;
    return `IF(${ref}="","",LOOKUP(${pct},{${gs.map((g) => g.min).join(",")}},{${gs.map((g) => `"${gradeLabel(g.label)}"`).join(",")}}))`;
  },
  sumFormula(refs) {
    const list = refs.join(",");
    return `IF(COUNT(${list})=0,"",SUM(${list}))`;
  },
  pageSetup(ws, { landscape, paper = "A4", titleRows }) {
    ws.pageSetup = {
      paperSize: XL.PAPER[paper] || 9,
      orientation: landscape ? "landscape" : "portrait",
      fitToPage: true, fitToWidth: 1, fitToHeight: 0,
      horizontalCentered: true,
      margins: { left: 0.25, right: 0.25, top: 0.35, bottom: 0.35, header: 0.1, footer: 0.1 },
      printTitlesRow: titleRows,
    };
  },
  /** श्रेणी | मुले | मुली | एकूण table */
  gradeCount(ws, r0, c0, gc, caption) {
    let r = r0;
    if (caption) { XL.merge(ws, r, c0, r, c0 + 3); XL.put(ws, r, c0, caption, { bold: true }); r++; }
    [t("grade"), t("fmt.boys"), t("fmt.girls"), t("total")].forEach((h, i) => XL.put(ws, r, c0 + i, h, { bold: true, fill: XL.HEAD_FILL }));
    r++;
    for (const x of gc.rows) { [x.grade, x.m, x.f, x.all].forEach((v, i) => XL.put(ws, r, c0 + i, v)); r++; }
    [t("total"), gc.total.m, gc.total.f, gc.total.all].forEach((v, i) => XL.put(ws, r, c0 + i, v, { bold: true }));
    return r + 1;
  },
  signatures(ws, r, positions) {
    for (const [c, text] of positions) {
      const cell = ws.getCell(r, c);
      cell.value = text;
      cell.font = { name: XL.FONT, size: 11, bold: true };
    }
  },
  async save(wb, name, share, title, payload) {
    wb.calcProperties = { fullCalcOnLoad: true };
    const buf = await wb.xlsx.writeBuffer();
    const blob = new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    const fname = name.replace(/[^\p{L}\p{M}\p{N}_.-]+/gu, "_");
    if (share) UI.shareFile(fname, blob, title || name, payload);
    else UI.download(fname, blob);
  },
};

/** one सर्वंकष मूल्यमापन तक्ता sheet; returns where the आकारिक / संकलित totals of each student are */
function addEvalSheet(wb, cls, sub, term, rows, name) {
  const ws = wb.addWorksheet(name, { views: [{ state: "frozen", xSplit: 2, ySplit: 6 }] });
  const L = evalLayout(sub);
  const hasSa = L.saComps.length > 0;
  const saCols = !hasSa ? [] : L.saComps.length === 1 && L.saComps[0].id === "sa" ? [null] : L.saComps;
  // columns: A अ.नं. | B नाव | C..J 8 tools | K एकूण(अ) | संकलित parts | एकूण(ब) | एकूण | श्रेणी
  const cTool = 3, cAk = cTool + 8, cSa = cAk + 1;
  const cSaTot = hasSa ? cSa + saCols.length : null;
  const cTot = hasSa ? cSaTot + 1 : cAk + 1;
  const cGr = cTot + 1;
  const tt = evalTitles(cls, sub, term);
  XL.title(ws, 1, 1, cGr, tt.school, 14);
  XL.title(ws, 2, 1, cGr, tt.title, 12);
  XL.title(ws, 3, 1, cGr, tt.line, 11);
  // headings (rows 4–5) and maximum marks (row 6)
  const H = { bold: true, wrap: true };
  XL.put(ws, 4, 1, t("fmt.no"), H); XL.merge(ws, 4, 1, 6, 1);
  XL.put(ws, 4, 2, t("fmt.studentNameOne"), H); XL.merge(ws, 4, 2, 6, 2);
  XL.put(ws, 4, cTool, t("fmt.akEval"), { ...H, fill: XL.BANDS[0] });
  for (let c = cTool + 1; c <= cAk; c++) XL.put(ws, 4, c, null, { fill: XL.BANDS[0] });
  XL.merge(ws, 4, cTool, 4, cAk);
  L.toolCols.forEach((x, i) => {
    XL.put(ws, 5, cTool + i, x.name, { ...H, rot: true, fill: XL.BANDS[0] });
    XL.put(ws, 6, cTool + i, x.comp ? x.comp.max : "", { bold: true, fill: XL.BANDS[0] });
  });
  XL.put(ws, 5, cAk, t("fmt.totA"), { ...H, rot: true, fill: XL.BANDS[0] });
  XL.put(ws, 6, cAk, L.akMax, { bold: true, fill: XL.BANDS[0], thick: true });
  if (hasSa) {
    XL.put(ws, 4, cSa, t("fmt.saEval"), { ...H, fill: XL.BANDS[1] });
    for (let c = cSa + 1; c <= cSaTot; c++) XL.put(ws, 4, c, null, { fill: XL.BANDS[1] });
    XL.merge(ws, 4, cSa, 4, cSaTot);
    saCols.forEach((c, i) => {
      XL.put(ws, 5, cSa + i, c ? partShort(c, currentLang()) : "", { ...H, rot: true, fill: XL.BANDS[1] });
      XL.put(ws, 6, cSa + i, c ? c.max : "", { bold: true, fill: XL.BANDS[1] });
    });
    XL.put(ws, 5, cSaTot, t("fmt.totB"), { ...H, rot: true, fill: XL.BANDS[1] });
    XL.put(ws, 6, cSaTot, L.saMax, { bold: true, fill: XL.BANDS[1], thick: true });
  }
  XL.put(ws, 4, cTot, hasSa ? t("fmt.totalAB") : t("total"), H); XL.merge(ws, 4, cTot, 5, cTot);
  XL.put(ws, 6, cTot, subjectMax(sub), { bold: true, thick: true });
  XL.put(ws, 4, cGr, t("grade"), { ...H, fill: XL.GRADE_FILL }); XL.merge(ws, 4, cGr, 6, cGr);
  ws.getRow(5).height = 92;

  const where = {};
  let r = 7;
  for (const row of rows) {
    const st = row.student;
    const sr = row.terms[term.id].subjects[sub.id];
    XL.put(ws, r, 1, num(st.roll));
    XL.put(ws, r, 2, stName(st), { left: true });
    const v = (comp) => (comp ? XL.num(sr.comps[comp.id]) : "");
    // आकारिक: tools, or (without tools) the आकारिक total typed straight into एकूण (अ)
    if (L.tools) {
      L.toolCols.forEach((x, i) => XL.put(ws, r, cTool + i, v(x.comp)));
      XL.put(ws, r, cAk, { formula: XL.sumFormula([`${XL.ref(r, cTool)}:${XL.ref(r, cAk - 1)}`]), result: XL.num(sr.groups.ak) }, { bold: true, thick: true });
    } else {
      L.toolCols.forEach((_, i) => XL.put(ws, r, cTool + i, ""));
      XL.put(ws, r, cAk, XL.num(sr.groups.ak), { bold: true, thick: true });
    }
    if (hasSa) {
      if (saCols[0] === null) {
        XL.put(ws, r, cSa, "");
        XL.put(ws, r, cSaTot, XL.num(sr.groups.sa), { bold: true, thick: true });
      } else {
        saCols.forEach((c, i) => XL.put(ws, r, cSa + i, v(c)));
        XL.put(ws, r, cSaTot, { formula: XL.sumFormula([`${XL.ref(r, cSa)}:${XL.ref(r, cSaTot - 1)}`]), result: XL.num(sr.groups.sa) }, { bold: true, thick: true });
      }
    }
    const parts = hasSa ? [XL.ref(r, cAk), XL.ref(r, cSaTot)] : [XL.ref(r, cAk)];
    XL.put(ws, r, cTot, { formula: XL.sumFormula(parts), result: sr.entered ? sr.total : "" }, { bold: true, thick: true });
    XL.put(ws, r, cGr, { formula: XL.gradeFormula(XL.ref(r, cTot), subjectMax(sub)), result: sr.complete ? sr.grade : "" }, { bold: true, fill: XL.GRADE_FILL });
    where[st.id] = { ak: XL.ref(r, cAk), sa: hasSa ? XL.ref(r, cSaTot) : null };
    r++;
  }
  // श्रेणी count and signature
  const end = XL.gradeCount(ws, r + 1, 4, gradeCountTable(cls, rows, term.id, sub.id));
  XL.signatures(ws, end + 2, [[2, t("ml.subjectTeacher")], [Math.max(cTot - 2, 6), t("headmaster")]]);
  // widths like the school sheet
  ws.getColumn(1).width = 6;
  ws.getColumn(2).width = 30;
  for (let c = cTool; c < cAk; c++) ws.getColumn(c).width = 5;
  ws.getColumn(cAk).width = 6;
  if (hasSa) { for (let c = cSa; c < cSaTot; c++) ws.getColumn(c).width = 6.5; ws.getColumn(cSaTot).width = 6; }
  ws.getColumn(cTot).width = 7;
  ws.getColumn(cGr).width = 7;
  XL.pageSetup(ws, { landscape: false, paper: "A4", titleRows: "4:6" });
  return where;
}

/** आकारिक संकलित निकाल पत्रक sheet (first sheet of the result workbook) */
function addResultSheet(wb, cls, rows, refs, name) {
  const s = App.state.settings;
  const ws = wb.addWorksheet(name, { views: [{ state: "frozen", xSplit: 4, ySplit: 7 }] });
  const tt = resultTitles(cls);
  const annual = !!annualExamTerm(cls);
  // columns: A अ.क्र. | B नाव | C रजि.नंबर | D सत्र | subjects … | एकूण | टक्केवारी | श्रेणी | (निकाल)
  let c = 5;
  const subCols = cls.subjects.map((sub, si) => {
    const gs = partGroups(sub);
    const o = { sub, gs, band: XL.BANDS[si % XL.BANDS.length], c0: c, gCols: gs.map((_, i) => c + i), cTot: c + gs.length, cGr: c + gs.length + 1 };
    c = o.cGr + 1;
    return o;
  });
  const cAll = c, cPct = c + 1, cGrade = c + 2, cRes = annual ? c + 3 : null;
  const last = cRes || cGrade;
  XL.title(ws, 1, 1, last, tt.title, 18);
  XL.title(ws, 2, 1, last, tt.school, 14);
  const half = Math.max(5, Math.floor(last / 2));
  XL.merge(ws, 3, 1, 3, half);
  XL.merge(ws, 3, half + 1, 3, last);
  for (const [col, text, align] of [[1, tt.teacher, "left"], [half + 1, tt.std, "right"]]) {
    const cell = ws.getCell(3, col);
    cell.value = text;
    cell.font = { name: XL.FONT, size: 12, bold: true };
    cell.alignment = { horizontal: align, vertical: "middle" };
  }
  // headings rows 5–6, maximum marks row 7
  const H = { bold: true, wrap: true };
  [[1, t("fmt.sr")], [2, t("fmt.studentName")], [3, t("fmt.regNo")], [4, t("res.term")]].forEach(([col, text]) => {
    XL.put(ws, 5, col, text, { ...H, rot: col === 3 });
    XL.put(ws, 6, col, null); XL.put(ws, 7, col, null);
    XL.merge(ws, 5, col, 7, col);
  });
  const totalMax = classMaxLabel(cls);
  for (const o of subCols) {
    for (let cc = o.c0; cc <= o.cGr; cc++) XL.put(ws, 5, cc, null, { fill: o.band });
    XL.put(ws, 5, o.c0, o.sub.name, { ...H, fill: o.band, size: 11 });
    XL.merge(ws, 5, o.c0, 5, o.cGr);
    o.gs.forEach((g, i) => { XL.put(ws, 6, o.gCols[i], g.name, { ...H, rot: true, fill: o.band }); XL.put(ws, 7, o.gCols[i], g.max, { bold: true, fill: o.band }); });
    XL.put(ws, 6, o.cTot, t("total"), { ...H, rot: true, fill: o.band }); XL.put(ws, 7, o.cTot, subjectMaxLabel(o.sub, cls.terms), { bold: true, fill: o.band });
    XL.put(ws, 6, o.cGr, t("grade"), { ...H, rot: true, fill: o.band }); XL.put(ws, 7, o.cGr, null, { fill: o.band });
  }
  XL.put(ws, 5, cAll, t("total"), { ...H, rot: true }); XL.merge(ws, 5, cAll, 6, cAll); XL.put(ws, 7, cAll, totalMax, { bold: true });
  XL.put(ws, 5, cPct, t("fmt.percent"), { ...H, rot: true }); XL.merge(ws, 5, cPct, 6, cPct); XL.put(ws, 7, cPct, 100, { bold: true });
  XL.put(ws, 5, cGrade, t("grade"), { ...H, rot: true, fill: XL.GRADE_FILL }); XL.put(ws, 6, cGrade, null); XL.put(ws, 7, cGrade, null); XL.merge(ws, 5, cGrade, 7, cGrade);
  if (cRes) { XL.put(ws, 5, cRes, t("result"), H); XL.put(ws, 6, cRes, null); XL.put(ws, 7, cRes, null); XL.merge(ws, 5, cRes, 7, cRes); }
  ws.getRow(6).height = 70;

  let r = 8;
  for (const row of rows) {
    const st = row.student;
    const r0 = r;
    cls.terms.forEach((term, ti) => {
      const tr = row.terms[term.id];
      if (ti === 0) {
        XL.put(ws, r, 1, num(st.roll));
        XL.put(ws, r, 2, stName(st), { left: true });
        XL.put(ws, r, 3, st.gr ? num(st.gr) : "");
      } else for (const col of [1, 2, 3]) XL.put(ws, r, col, null);
      XL.put(ws, r, 4, term.name, { bold: true });
      const totRefs = [];
      for (const o of subCols) {
        const sr = tr.subjects[o.sub.id];
        const link = refs[`${o.sub.id}|${term.id}`]?.[st.id];
        o.gs.forEach((g, i) => {
          const val = XL.num(sr.groups[g.id]);
          const src = link && (g.id === "ak" || g.id === "sa") ? link[g.id] : null;
          XL.put(ws, r, o.gCols[i], src ? { formula: `${XL.quote(link.sheet)}!${src}`, result: val } : val, { fill: o.band });
        });
        const gRefs = o.gCols.map((cc) => XL.ref(r, cc));
        // own columns (no आकारिक / संकलित): the सत्र total itself
        XL.put(ws, r, o.cTot, gRefs.length ? { formula: XL.sumFormula(gRefs), result: sr.entered ? sr.total : "" } : sr.entered ? sr.total : "", { bold: true, fill: o.band });
        XL.put(ws, r, o.cGr, { formula: XL.gradeFormula(XL.ref(r, o.cTot), subjectMax(o.sub, term.id)), result: sr.complete ? sr.grade : "" }, { bold: true, fill: o.band });
        if (o.sub.inTotal !== false) totRefs.push(XL.ref(r, o.cTot));
      }
      XL.put(ws, r, cAll, { formula: XL.sumFormula(totRefs), result: tr.entered ? tr.total : "" }, { bold: true });
      XL.put(ws, r, cPct, { formula: `IF(${XL.ref(r, cAll)}="","",ROUND(${XL.ref(r, cAll)}*100/${totalMax || 1},2))`, result: tr.complete ? tr.percent : "" }, { bold: true });
      XL.put(ws, r, cGrade, { formula: XL.gradeFormula(XL.ref(r, cPct), 100), result: tr.complete ? tr.grade : "" }, { bold: true, fill: XL.GRADE_FILL });
      if (cRes) XL.put(ws, r, cRes, ti === 0 ? annualText(cls, row) || (row.status === "incomplete" ? "" : statusLabel(row.status)) : null, { wrap: true });
      r++;
    });
    if (cls.terms.length > 1) {
      for (const col of [1, 2, 3]) XL.merge(ws, r0, col, r - 1, col);
      if (cRes) XL.merge(ws, r0, cRes, r - 1, cRes);
    }
  }
  // श्रेणी count per सत्र, side by side, and signatures
  let end = r + 1;
  cls.terms.forEach((term, ti) => {
    end = Math.max(end, XL.gradeCount(ws, r + 1, 2 + ti * 6 + (ti ? 3 : 0), gradeCountTable(cls, rows, term.id, null), term.name));
  });
  XL.signatures(ws, end + 2, [[2, t("classTeacher")], [Math.max(cAll - 4, 10), t("headmaster")]]);
  ws.getColumn(1).width = 5;
  ws.getColumn(2).width = 30;
  ws.getColumn(3).width = 6;
  ws.getColumn(4).width = 9;
  for (const o of subCols) { for (const cc of o.gCols) ws.getColumn(cc).width = 4.6; ws.getColumn(o.cTot).width = 5; ws.getColumn(o.cGr).width = 4.6; }
  ws.getColumn(cAll).width = 6.5;
  ws.getColumn(cPct).width = 7;
  ws.getColumn(cGrade).width = 5;
  if (cRes) ws.getColumn(cRes).width = 16;
  XL.pageSetup(ws, { landscape: true, paper: s.paper || "A4", titleRows: "5:7" });
}

/** संपूर्ण निकाल: निकाल पत्रक + सर्वंकष मूल्यमापन sheets of every subject and सत्र */
async function exportResultWorkbook(cls) {
  try {
    await loadExcelJS();
  } catch (e) {
    UI.toast(t("g.errOffline"), "err");
    return;
  }
  const s = App.state.settings;
  const rows = computeResults(cls, s).sort((a, b) => sortByRoll(a.student, b.student));
  const wb = new ExcelJS.Workbook();
  wb.creator = "School Result Manager";
  const used = new Set();
  const resName = XL.sheetName(t("fmt.resultSheetName"), used);
  // subject sheets first (the result sheet refers to them), then the result sheet is put in front
  const refs = {};
  for (const term of cls.terms) {
    for (const sub of cls.subjects) {
      if (!sub.components.every((c) => partGroup(c))) continue;
      const nm = XL.sheetName(`${sub.name} (${term.name})`, used);
      const where = addEvalSheet(wb, cls, sub, term, rows, nm);
      for (const id of Object.keys(where)) where[id].sheet = nm;
      refs[`${sub.id}|${term.id}`] = where;
    }
  }
  addResultSheet(wb, cls, rows, refs, resName);
  wb.getWorksheet(resName).orderNo = -1; // ExcelJS orders sheets by orderNo
  await XL.save(wb, `${t("fmt.resultFile")}_${fileTag(cls)}.xlsx`);
}

/** सर्वंकष मूल्यमापन तक्ता: chosen subjects × सत्र, one sheet each (+ hidden marks so the class teacher can load it) */
async function exportEvalSheets(cls, subjectIds, termIds, share = false) {
  try {
    await loadExcelJS();
  } catch (e) {
    UI.toast(t("g.errOffline"), "err");
    return;
  }
  const rows = computeResults(cls, App.state.settings).sort((a, b) => sortByRoll(a.student, b.student));
  const wb = new ExcelJS.Workbook();
  wb.creator = "School Result Manager";
  const used = new Set();
  const subs = cls.subjects.filter((x) => subjectIds.includes(x.id));
  const terms = cls.terms.filter((x) => termIds.includes(x.id));
  for (const sub of subs) {
    if (sub.custom) {
      // own columns: the school's format; every सत्र chosen = one वार्षिक sheet with (अ+ब) and सरासरी
      const year = terms.length > 1 && terms.length === cls.terms.length;
      if (year) Columns.addSheet(wb, cls, sub, rows, terms, XL.sheetName(`${sub.name} (${t("cfg.year")})`, used));
      else for (const term of terms) Columns.addSheet(wb, cls, sub, rows, [term], XL.sheetName(`${sub.name} (${term.name})`, used));
    } else for (const term of terms) addEvalSheet(wb, cls, sub, term, rows, XL.sheetName(`${sub.name} (${term.name})`, used));
  }
  const hidden = wb.addWorksheet("srm");
  hidden.state = "hidden";
  hidden.getCell(1, 1).value = "School Result Manager – do not edit";
  const payload = Share.marksPayload(cls, subjectIds, termIds);
  hidden.getCell(2, 1).value = JSON.stringify(payload);
  const nm = `${t("fmt.evalFile")}_${fileTag(cls)}_${subs.length > 2 ? "subjects" : subs.map((x) => x.name).join("_")}_${terms.map((x) => x.name).join("_")}.xlsx`;
  await XL.save(wb, nm, share, t("fmt.evalSheet"), payload);
}
