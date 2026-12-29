/* 📥 A school's own Excel मूल्यमापन तक्ता → the subject's columns (⚙️ 📊 table), made by itself.
   Only the FORMAT is taken: heading rows and merged cells, column names, out of (the max row), formulas
   (from the first student's row). Student names and marks in the file are not read into the app.
   Works with the usual layouts: titles on top, अ.नं. / नाव columns, a सत्र row (प्रथम / द्वितीय),
   heading rows, a max-marks row, students below; (अ+ब), सरासरी, श्रेणी at the end are made by the app. */
const XLImport = {
  ROLL: /^(अ\.?\s*न[ंं]?\.?|अ\.?\s*क्र\.?|ह\.?\s*क्र\.?|क्र\.?|हजेरी|अनु\.?|roll|sr\.?|s\.?\s*no)/i,
  NAME: /नाव|name/i,
  TERM: /सत्र|term|semester/i,
  FINAL: /अ\s*\+\s*ब|a\s*\+\s*b|सरासरी|average|श्रेणी|grade|शेरा|remark|अंतिम|एकूण\s*गुण|final|निकाल|result/i,
  GRADE: /^(अ|ब|क|ड|इ|ई|फ)\s*[-१२12]?$|^[A-F][+12]?$|^(उत्तीर्ण|अनुत्तीर्ण|pass|fail)$/i,
  INFO: /वेळ|सेकंद|अंतर|संख्या|उंची|लांबी|time|sec|distance|count|height/i,
  TOTAL: /एकूण|बेरीज|total|sum/i,

  /** ask for the file, read it, show what was found; onDone({cols, grid, finalAvg}) */
  async pick(cls, onDone) {
    const inp = document.createElement("input");
    inp.type = "file";
    inp.accept = ".xlsx,.xls,.xlsm,.ods,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel";
    inp.addEventListener("change", async () => {
      const file = inp.files?.[0];
      if (!file) return;
      try {
        await loadXLSX();
        const wb = XLSX.read(await file.arrayBuffer(), { type: "array", cellFormula: true, cellNF: false });
        const found = [];
        for (const name of wb.SheetNames) {
          try { const r = XLImport.parse(wb.Sheets[name], cls); if (r) found.push({ name, r }); } catch (e) { console.warn("sheet", name, e); }
        }
        if (!found.length) return UI.toast(t("xi.none"), "err");
        const show = (f) => XLImport.confirm(f.r, file.name + (found.length > 1 ? ` · ${f.name}` : ""), () => onDone(f.r));
        if (found.length === 1) return show(found[0]);
        UI.modal({
          title: "📥 " + t("xi.whichSheet"),
          body: `<div class="sub-opts">${found.map((f, i) => `<button class="sub-opt" data-sheet="${i}"><b>${esc(f.name)}</b><small>${fmt(f.r.cols.length)} ${esc(t("cfg.cols"))}</small></button>`).join("")}</div>`,
          actions: [{ label: t("cancel"), cls: "btn-ghost" }],
          onOpen: (m) => m.querySelectorAll("[data-sheet]").forEach((b) => b.addEventListener("click", () => { m.close(); show(found[+b.dataset.sheet]); })),
        });
      } catch (e) {
        console.warn(e);
        UI.toast(t("xi.cant", { e: e.message || e }), "err");
      }
    });
    inp.click();
  },

  /** what was found, before using it */
  confirm(r, fileName, use) {
    const marks = r.cols.filter((c) => !c.formula && !c.info).length;
    const f = r.cols.filter((c) => c.formula).length;
    const notes = r.cols.filter((c) => c.info).length;
    UI.modal({
      title: "📥 " + t("xi.found"),
      wide: true,
      body: `<p class="muted small">📄 ${esc(fileName)}</p>
        <p>${esc(t("xi.summary", { n: fmt(r.cols.length), m: fmt(marks), f: fmt(f), i: fmt(notes), h: fmt(r.grid.rows.length) }))}</p>
        <div class="xs-wrap"><table class="xg xi-prev">${XLImport.previewRows(r)}</table></div>
        ${r.notes.length ? `<ul class="xi-notes">${r.notes.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
        <p class="note small">🔒 ${esc(t("xi.private"))}</p>`,
      actions: [{ label: t("cancel"), cls: "btn-ghost" }, { label: "✔ " + t("xi.use"), cls: "btn-primary", onClick: () => { use(); } }],
    });
  },
  previewRows(r) {
    const g = r.grid, H = g.rows.length, n = r.cols.length;
    const covered = new Set();
    let html = `<tr class="xg-letters"><th class="xg-corner"></th>${r.cols.map((c, k) => `<th>${colLetter(k)}</th>`).join("")}</tr>`;
    for (let i = 0; i < H; i++) {
      html += `<tr><th class="xg-rh">${i + 1}</th>`;
      for (let c = 0; c < n; c++) {
        if (covered.has(`${i}:${c}`)) continue;
        const m = g.merges.find((x) => x.r === i && x.c === c);
        if (m) for (let a = i; a < i + m.rs; a++) for (let b = c; b < c + m.cs; b++) covered.add(`${a}:${b}`);
        html += `<td ${m ? `rowspan="${m.rs}" colspan="${m.cs}"` : ""} class="${i === H - 1 || (m && m.r + m.rs === H) ? "xg-name" : "xg-head"}">${esc(g.rows[i][c])}</td>`;
      }
      html += "</tr>";
    }
    const fake = { components: r.cols };
    html += `<tr class="xg-type"><th class="xg-rh">${esc(t("xs.typeRow"))}</th>${r.cols.map((c) => `<td class="${c.formula ? "fml" : c.info ? "info" : ""}">${c.formula ? `<span class="xg-f">ƒ</span> <code>${esc(fmlToLetters(c.formula, r.cols))}</code>${c.isTotal ? " ★" : ""}` : c.info ? `<i>${esc(t("xs.noteWord"))}</i>` : fmt(c.max)}${c.terms ? `<br><small class="xs-term">${esc(t("xi.lastOnly"))}</small>` : ""}</td>`).join("")}</tr>`;
    return html;
  },

  /** one sheet → {cols, grid, finalAvg, notes} or null when it does not look like a marks sheet */
  parse(ws, cls) {
    if (!ws || !ws["!ref"]) return null;
    const R = XLSX.utils.decode_range(ws["!ref"]);
    const lastR = Math.min(R.e.r, 400), lastC = Math.min(R.e.c, 120);
    const cell = (r, c) => ws[XLSX.utils.encode_cell({ r, c })];
    const merges = (ws["!merges"] || []).map((m) => ({ r1: m.s.r, c1: m.s.c, r2: m.e.r, c2: m.e.c }));
    const mergeAt = (r, c) => merges.find((m) => r >= m.r1 && r <= m.r2 && c >= m.c1 && c <= m.c2);
    const digits = (s) => String(s).replace(/[०-९]/g, (d) => "०१२३४५६७८९".indexOf(d));
    const own = (r, c) => { const x = cell(r, c); return x && x.v !== undefined && x.v !== null ? digits(String(x.w ?? x.v)).replace(/\s+/g, " ").trim() : ""; };
    const text = (r, c) => { const m = mergeAt(r, c); return m ? own(m.r1, m.c1) : own(r, c); };
    const num = (r, c) => { const x = cell(r, c); if (!x) return null; if (typeof x.v === "number" && !x.f) return x.v; const s = digits(x.v ?? "").trim(); return !x.f && /^\d+(\.\d+)?$/.test(s) ? +s : null; };
    const fml = (r, c) => cell(r, c)?.f || "";
    const notes = [];

    // 1. the अ.नं. and नाव columns
    let rollC = -1, nameC = -1, labelR = -1;
    for (let r = R.s.r; r <= Math.min(lastR, 60) && (rollC < 0 || nameC < 0); r++) {
      for (let c = R.s.c; c <= Math.min(lastC, 8); c++) {
        const s = own(r, c);
        if (!s) continue;
        if (rollC < 0 && XLImport.ROLL.test(s) && s.length < 16) { rollC = c; labelR = labelR < 0 ? r : labelR; }
        else if (nameC < 0 && XLImport.NAME.test(s) && s.length < 40) { nameC = c; labelR = labelR < 0 ? r : Math.min(labelR, r); }
      }
    }
    if (nameC < 0) return null;
    if (rollC < 0) rollC = nameC - 1;
    // 2. the first student: a number in अ.नं. and a name
    let dataR = -1;
    for (let r = labelR + 1; r <= Math.min(lastR, labelR + 25); r++) {
      const roll = num(r, rollC);
      if (roll !== null && roll >= 1 && roll <= 3 && own(r, nameC) && !/^\d+$/.test(own(r, nameC))) { dataR = r; break; }
    }
    if (dataR < 0) {
      // an empty sheet: the first row below the headings with a number in अ.नं.
      for (let r = labelR + 1; r <= Math.min(lastR, labelR + 25); r++) if (num(r, rollC) === 1) { dataR = r; break; }
    }
    if (dataR < 0) return null;
    // 3. the max-marks row: the nearest row above the students with numbers (not a 1, 2, 3 … numbering row)
    let maxR = -1;
    for (let r = dataR - 1; r > labelR; r--) {
      const vals = [];
      for (let c = nameC + 1; c <= lastC; c++) { const v = num(r, c); if (v !== null) vals.push(v); else if (fml(r, c)) vals.push(-1); }
      if (vals.length < 2) continue;
      const nums = vals.filter((v) => v >= 0);
      const counting = nums.length >= 2 && nums.every((v, i) => v === i + 1);
      if (counting) continue;
      maxR = r;
      break;
    }
    const headEnd = (maxR >= 0 ? maxR : dataR) - 1;
    // 4. the सत्र row and blocks
    let termR = -1;
    const termStarts = [];
    for (let r = Math.max(R.s.r, labelR - 3); r <= headEnd && termR < 0; r++) {
      for (let c = nameC + 1; c <= lastC; c++) {
        const m = mergeAt(r, c);
        if (m && (m.r1 !== r || m.c1 !== c)) continue;
        if (XLImport.TERM.test(own(r, c)) && !XLImport.FINAL.test(own(r, c))) { termR = r; termStarts.push({ c, end: m ? m.c2 : c, name: own(r, c) }); }
      }
    }
    const used = (c) => { for (let r = (termR >= 0 ? termR : labelR); r <= dataR + 2 && r <= lastR; r++) if (own(r, c) || fml(r, c)) return true; return false; };
    const refsOf = (f) => [...f.matchAll(/\$?([A-Z]{1,3})\$?(\d+)/g)].map((x) => XLSX.utils.decode_col(x[1]));
    // a column after the सत्र that the app makes itself ((अ+ब), सरासरी, श्रेणी …) – judged by its own heading,
    // not by a heading merged over several columns (e.g. "अंतिम गुणदान" over एकूण, नोंदवही, एकूण गुण)
    const ownHeads = (c) => { const out = []; for (let r = Math.max(0, Math.min(labelR, termR >= 0 ? termR : labelR)); r <= headEnd; r++) { const m = mergeAt(r, c); if (m && m.c2 > m.c1) continue; const v = m ? own(m.r1, m.c1) : own(r, c); if (v) out.push(v); } return out.join(" "); };
    const finalCol = (c) => { const h = ownHeads(c); return XLImport.FINAL.test(h) && !(XLImport.TERM.test(h) && !/अ\s*\+\s*ब|a\s*\+\s*b/i.test(h)); }; // "द्वितीय सत्र एकूण गुण" = that सत्र's total
    let c1, c2;
    if (termStarts.length >= 2) {
      c1 = termStarts[0].c;
      c2 = termStarts[1].c - 1;
    } else {
      c1 = nameC + 1;
      while (c1 <= lastC && !used(c1)) c1++;
      c2 = c1;
      while (c2 + 1 <= lastC && used(c2 + 1) && !finalCol(c2 + 1)) c2++;
      if (termStarts.length === 1) notes.push(t("xi.oneTerm", { t: termStarts[0].name }));
    }
    if (c2 < c1) return null;
    // the block's own total can sit just after the सत्र heading (e.g. "एकूण" beside "प्रथम सत्र")
    // columns after the last सत्र: a typed column that is not (अ+ब) / सरासरी / श्रेणी = only in the last सत्र (नोंदवही)
    const extras = [];
    if (termStarts.length >= 2) {
      let lastEnd = termStarts[termStarts.length - 1].end;
      const lastStart = termStarts[termStarts.length - 1].c;
      while (lastEnd + 1 <= lastC && fml(dataR, lastEnd + 1) && refsOf(fml(dataR, lastEnd + 1)).every((x) => x >= lastStart && x <= lastEnd) && !finalCol(lastEnd + 1)) lastEnd++;
      for (let c = lastEnd + 1; c <= lastC; c++) {
        if (!used(c) || fml(dataR, c) || finalCol(c)) continue;
        const v = own(dataR, c);
        if (v && XLImport.GRADE.test(v)) continue;
        if (num(dataR, c) !== null || (maxR >= 0 && num(maxR, c) !== null)) extras.push(c);
      }
      if (termStarts.length > 2) notes.push(t("xi.moreTerms", { n: fmt(termStarts.length) }));
    }
    const colsX = [];
    for (let c = c1; c <= c2; c++) if (used(c)) colsX.push(c);
    colsX.push(...extras);
    if (!colsX.length) return null;

    // 5. the heading rows (below the सत्र row, above the max row), cut to these columns
    let top = termR >= 0 ? termR + 1 : labelR;
    // rows that are only titles (a merge reaching the अ.नं. column) are not headings
    while (top < headEnd && colsX.every((c) => { const m = mergeAt(top, c); return !own(top, c) && !(m && m.r1 === top) || (m && m.c1 <= rollC); })) top++;
    const rowsIdx = [];
    for (let r = top; r <= headEnd; r++) rowsIdx.push(r);
    const full = { rows: rowsIdx.map(() => colsX.map(() => "")), merges: [] };
    const pos = new Map(colsX.map((c, k) => [c, k]));
    const done = new Set();
    rowsIdx.forEach((r, i) => colsX.forEach((c, k) => {
      if (done.has(`${i}:${k}`)) return;
      const m = mergeAt(r, c);
      if (!m) { full.rows[i][k] = own(r, c); return; }
      // the part of a merge inside these rows and (consecutive) columns
      const ri1 = Math.max(m.r1, top) - top, ri2 = Math.min(m.r2, headEnd) - top;
      let k2 = k;
      while (k2 + 1 < colsX.length && colsX[k2 + 1] === colsX[k2] + 1 && colsX[k2 + 1] <= m.c2) k2++;
      full.rows[ri1][k] = own(m.r1, m.c1);
      for (let a = ri1; a <= ri2; a++) for (let b = k; b <= k2; b++) done.add(`${a}:${b}`);
      if (ri2 > ri1 || k2 > k) full.merges.push({ r: ri1, c: k, rs: ri2 - ri1 + 1, cs: k2 - k + 1 });
    }));
    // a heading row with nothing of its own (empty, or only covered by headings merged down from above) goes
    for (let i = full.rows.length - 1; i >= 0 && full.rows.length > 1; i--) {
      const empty = full.rows[i].every((v) => !v) && !full.merges.some((m) => m.r === i);
      if (empty) Grid.deleteRow(full, i);
    }
    const grid = full;

    // 6. each column: typed marks (out of), a formula, or a note
    const newId = (k) => "x" + Date.now().toString(36) + k + Math.random().toString(36).slice(2, 4);
    const cols = colsX.map((c, k) => ({ id: newId(k), name: "", max: 0, _c: c }));
    const idOfCol = new Map(cols.map((x) => [x._c, x.id]));
    const H = grid.rows.length;
    cols.forEach((x, k) => {
      x.name = (Grid.name(grid, k) || "").trim();
      const heads = grid.rows.map((_, i) => Grid.text(grid, i, k)).join(" ");
      const f = fml(dataR, x._c) || (maxR >= 0 ? fml(maxR, x._c) : "");
      if (f) {
        // Excel cells of this row → our columns
        let ok = true;
        const ours = f.replace(/\$?([A-Z]{1,3})\$?(\d+)/g, (all, L) => { const id = idOfCol.get(XLSX.utils.decode_col(L)); if (!id) ok = false; return id ? `{${id}}` : all; });
        if (ok) {
          try { parseFormula(ours, cols); x.formula = ours; x.max = 0; return; } catch (e) { /* not a formula we know: below */ }
        }
        notes.push(t("xi.fmlSkip", { c: colLetter(k), n: x.name || "?", f: "=" + f }));
      }
      const mx = maxR >= 0 ? num(maxR, x._c) : null;
      const inHead = /(\d+(\.\d+)?)\s*(गुण|marks)/i.exec(digits(heads));
      if (mx !== null && mx > 0) x.max = mx;
      else if (XLImport.INFO.test(heads) && !inHead) x.info = true;
      else if (inHead) x.max = +inHead[1];
      else {
        // no max anywhere: from the students' marks (10, 20, 25, 50, 100)
        let big = 0;
        for (let r = dataR; r <= Math.min(lastR, dataR + 80); r++) { const v = num(r, x._c); if (v !== null) big = Math.max(big, v); }
        if (big > 0) { x.max = [5, 10, 15, 20, 25, 30, 40, 50, 60, 80, 100, 200].find((s) => s >= big) || Math.ceil(big); notes.push(t("xi.guessMax", { c: colLetter(k), n: x.name || "?", m: fmt(x.max) })); }
        else x.max = 10;
      }
    });
    // a "एकूण" column with a number but no formula (a file without formulas): add up the columns before it
    // until their marks reach its number (an earlier total counts once, with its columns skipped)
    const firstOf = (y, j) => { if (!y.formula) return j; const ix = fmlRefs(parseFormula(y.formula, cols), cols).map((id) => cols.findIndex((z) => z.id === id)).filter((i) => i >= 0); return ix.length ? Math.min(...ix) : j; };
    const maxOf = (y) => (y.formula ? fmlMax({ components: cols }, y) : y.info ? 0 : +y.max || 0);
    cols.forEach((x, k) => {
      if (x.formula || x.info || !XLImport.TOTAL.test(x.name) || !(x.max > 0)) return;
      const take = [];
      let sum = 0, j = k - 1;
      while (j >= 0 && sum < x.max - 0.001) {
        const y = cols[j];
        if (!y.info) { take.push(y.id); sum += maxOf(y); }
        j = firstOf(y, j) - 1;
      }
      if (Math.abs(sum - x.max) < 0.01 && take.length >= 2) { x.formula = take.reverse().map((id) => `{${id}}`).join("+"); x.max = 0; }
    });
    // the सत्र total: the last formula column of the सत्र block
    const inBlock = cols.filter((x) => !extras.includes(x._c));
    const last = inBlock[inBlock.length - 1];
    if (last?.formula) {
      last.isTotal = true;
      // a column only in the last सत्र (नोंदवही) is added to the total, so the year comes out right
      const ex = cols.filter((x) => extras.includes(x._c) && !x.formula && !x.info);
      if (ex.length) last.formula = `${last.formula}+${ex.map((y) => `{${y.id}}`).join("+")}`;
    }
    if (extras.length) {
      const lastTerm = cls.terms[cls.terms.length - 1];
      cols.filter((x) => extras.includes(x._c)).forEach((x) => { if (lastTerm) x.terms = [lastTerm.id]; });
      notes.push(t("xi.extra", { c: cols.filter((x) => extras.includes(x._c)).map((x) => x.name).join(", "), t: lastTerm?.name || "" }));
    }
    cols.forEach((x, k) => {
      if (!x.name) x.name = x.formula ? t("total") : t("xi.colN", { c: colLetter(k) });
      delete x._c;
    });
    // (अ+ब) ÷ 2 – a सरासरी column after the सत्र
    let finalAvg = false;
    for (let c = c2 + 1; c <= lastC; c++) if (/सरासरी|average|\/\s*2/i.test(text(termR >= 0 ? termR : labelR, c) + " " + [...Array(Math.max(1, headEnd - labelR + 1))].map((_, i) => text(labelR + i, c)).join(" ") + " " + fml(dataR, c))) finalAvg = true;
    if (cols.length < 1) return null;
    return { cols, grid, finalAvg, notes };
  },
};
