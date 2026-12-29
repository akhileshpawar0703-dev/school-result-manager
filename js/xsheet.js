/* 📊 the ⚙️ editor's Excel-like table: cells you select and type in, Merge / Unmerge, insert and delete
   rows and columns, a formula bar. Rows: the heading rows (typed, merged), then "किती पैकी / सूत्र"
   (a number = marks out of, =A+B = a formula, नोंद = a note column), then two example rows.
   D = the editor's draft: D.cols (columns), D.grid (headings), D.sample, D.sa / D.sb (selection). */
const XSheet = {
  H(D) { return D.grid.rows.length; },
  range(D) {
    const r1 = Math.min(D.sa.r, D.sb.r), r2 = Math.max(D.sa.r, D.sb.r), c1 = Math.min(D.sa.c, D.sb.c), c2 = Math.max(D.sa.c, D.sb.c);
    return { r1, r2, c1, c2 };
  },
  ref(D, r, c) {
    const H = XSheet.H(D);
    return colLetter(c) + (r < H ? r + 1 : r === H ? "·" + t("xs.typeRowShort") : "·" + t("fx.sample", { n: fmt(r - H) }));
  },
  sampleVal(D, si, c) {
    const v = D.sample[si][c.id];
    if (v !== undefined) return v;
    if (c.info || c.formula) return "";
    return Math.round((+c.max || 0) * (si === 0 ? 0.8 : 0.55));
  },
  sampleCalc(D, si) {
    const fake = { components: D.cols };
    const fv = fmlValues(fake, null, (id) => { const c = D.cols.find((x) => x.id === id); const v = XSheet.sampleVal(D, si, c); return v === "" ? "" : +v; });
    const tf = D.cols.find((c) => c.formula && c.isTotal);
    const total = tf ? fv[tf.id] : round2(D.cols.filter((c) => !c.formula && !c.info).reduce((a, c) => { const v = XSheet.sampleVal(D, si, c); return a + (v === "" ? 0 : +v); }, 0));
    return { fv, total };
  },
  /** what the formula bar shows for a cell */
  raw(D, r, c) {
    const H = XSheet.H(D), col = D.cols[c];
    if (r < H) return Grid.text(D.grid, r, c);
    if (r === H) return col.formula ? fmlToLetters(col.formula, D.cols) : col.info ? t("xs.noteWord") : String(col.max ?? "");
    const v = XSheet.sampleVal(D, r - H - 1, col);
    return col.formula ? "" : String(v);
  },
  html(D, cls) {
    const H = XSheet.H(D), n = D.cols.length, g = D.grid;
    const { r1, r2, c1, c2 } = XSheet.range(D);
    const inSel = (r, c) => r >= r1 && r <= r2 && c >= c1 && c <= c2;
    const col = D.cols[D.sb.c];
    const auto = !D.cols.some((c) => c.isTotal);
    const samples = [0, 1].map((si) => XSheet.sampleCalc(D, si));
    const fake = { components: D.cols };
    const cell = (r, c, inner, extra = "", span = "") => `<td data-r="${r}" data-c="${c}" ${span} class="${inSel(r, c) ? "sel" : ""} ${r === D.sb.r && c === D.sb.c ? "act" : ""} ${extra}">${inner}</td>`;
    let rows = "";
    const covered = new Set();
    for (let r = 0; r < H; r++) {
      rows += `<tr><th class="xg-rh">${r + 1}${r === H - 1 ? `<small>${esc(t("fx.name"))}</small>` : ""}</th>`;
      for (let c = 0; c < n; c++) {
        if (covered.has(`${r}:${c}`)) continue;
        const m = g.merges.find((x) => x.r === r && x.c === c);
        if (m) for (let rr = r; rr < r + m.rs; rr++) for (let cc = c; cc < c + m.cs; cc++) covered.add(`${rr}:${cc}`);
        const selHit = m ? [...Array(m.rs)].some((_, i) => [...Array(m.cs)].some((__, j) => inSel(r + i, c + j))) : inSel(r, c);
        rows += `<td data-r="${r}" data-c="${c}" ${m ? `rowspan="${m.rs}" colspan="${m.cs}"` : ""} class="${selHit ? "sel" : ""} ${r === D.sb.r && c === D.sb.c ? "act" : ""} ${m ? "mrg" : ""} ${r === H - 1 || (m && m.r + m.rs === H) ? "xg-name" : "xg-head"}">${esc(g.rows[r][c]) || ""}</td>`;
      }
      if (r === 0 && auto) rows += `<td class="xg-auto" rowspan="${H}"><b>${esc(t("total"))}</b><small>${esc(t("fx.autoSum"))}</small></td>`;
      rows += "</tr>";
    }
    rows += `<tr class="xg-type"><th class="xg-rh">${esc(t("xs.typeRow"))}</th>${D.cols.map((c, k) => cell(H, k, c.formula ? `<span class="xg-f">ƒ</span> <b>${fmt(fmlMax(fake, c))}</b>${c.isTotal ? " ★" : ""}` : c.info ? `<i>${esc(t("xs.noteWord"))}</i>` : esc(fmt(c.max)), c.formula ? "fml" : c.info ? "info" : "")).join("")}${auto ? `<td class="xg-auto"><b>${fmt(subjectMax(fake))}</b></td>` : ""}</tr>`;
    for (let si = 0; si < 2; si++) {
      rows += `<tr class="xg-sample"><th class="xg-rh">${esc(t("fx.sample", { n: fmt(si + 1) }))}</th>${D.cols.map((c, k) => cell(H + 1 + si, k, c.formula ? `<b class="xg-calc">${esc(samples[si].fv[c.id] === "" ? "" : fmt(samples[si].fv[c.id]))}</b>` : esc(String(XSheet.sampleVal(D, si, c))), c.formula ? "fml" : c.info ? "info" : "")).join("")}${auto ? `<td class="xg-auto"><b data-xgtot="${si}">${fmt(samples[si].total)}</b></td>` : ""}</tr>`;
    }
    const multi = r1 !== r2 || c1 !== c2;
    const headSel = r2 < H;
    return `
      <div class="xg-ribbon" role="toolbar">
        <div class="xg-grp"><span class="xg-gl">${esc(t("xs.cells"))}</span>
          <button class="xg-b" id="xgMerge" ${multi && headSel ? "" : "disabled"} title="${esc(t("xs.mergeHelp"))}"><span>⊞</span>${esc(t("xs.merge"))}</button>
          <button class="xg-b" id="xgUnmerge" ${headSel && g.merges.some((m) => !(m.r > r2 || m.r + m.rs - 1 < r1 || m.c > c2 || m.c + m.cs - 1 < c1)) ? "" : "disabled"}><span>⊟</span>${esc(t("xs.unmerge"))}</button>
          <button class="xg-b ${D.extend ? "on" : ""}" id="xgExtend" title="${esc(t("xs.extendHelp"))}"><span>⬚</span>${esc(t("xs.extend"))}</button>
        </div>
        <div class="xg-grp"><span class="xg-gl">${esc(t("xs.columns"))}</span>
          <button class="xg-b" id="xgColL"><span>⇤</span>${esc(t("xs.colLeft"))}</button>
          <button class="xg-b" id="xgColR"><span>⇥</span>${esc(t("xs.colRight"))}</button>
          <button class="xg-b" id="xgMoveL" ${c1 > 0 && c1 === c2 ? "" : "disabled"}><span>◀</span>${esc(t("xs.moveL"))}</button>
          <button class="xg-b" id="xgMoveR" ${c2 < n - 1 && c1 === c2 ? "" : "disabled"}><span>▶</span>${esc(t("xs.moveR"))}</button>
          <button class="xg-b danger" id="xgColDel" ${n > c2 - c1 + 1 ? "" : "disabled"}><span>✕</span>${esc(t("xs.colDel"))}</button>
        </div>
        <div class="xg-grp"><span class="xg-gl">${esc(t("xs.file"))}</span>
          <button class="xg-b" id="xgImport" title="${esc(t("xi.buttonHelp"))}"><span>📥</span>${esc(t("xs.fromExcel"))}</button>
        </div>
        <div class="xg-grp"><span class="xg-gl">${esc(t("xs.rows"))}</span>
          <button class="xg-b" id="xgRowA"><span>⤒</span>${esc(t("xs.rowAbove"))}</button>
          <button class="xg-b" id="xgRowB"><span>⤓</span>${esc(t("xs.rowBelow"))}</button>
          <button class="xg-b danger" id="xgRowDel" ${H > 1 && headSel ? "" : "disabled"}><span>✕</span>${esc(t("xs.rowDel"))}</button>
        </div>
      </div>
      <div class="xg-colbar">
        <b>${esc(t("xs.colOf", { c: colLetter(D.sb.c) }))}</b>
        <select id="xgType" aria-label="${esc(t("fx.kind"))}">
          <option value="marks" ${!col.formula && !col.info ? "selected" : ""}>✏️ ${esc(t("xs.tMarks"))}</option>
          <option value="fml" ${col.formula ? "selected" : ""}>ƒ ${esc(t("xs.tFml"))}</option>
          <option value="info" ${col.info ? "selected" : ""}>📝 ${esc(t("xs.tNote"))}</option>
        </select>
        ${col.formula ? `<label class="check small"><input type="checkbox" id="xgTot" ${col.isTotal ? "checked" : ""}/> ★ ${esc(t("fx.isTotal"))}</label>` : ""}
        ${cls.terms.length > 1 ? `<select id="xgTerm" aria-label="${esc(t("res.term"))}"><option value="">${esc(t("xs.allTerms"))}</option>${cls.terms.map((tm) => `<option value="${tm.id}" ${col.terms?.length === 1 && col.terms[0] === tm.id ? "selected" : ""}>${esc(t("xs.onlyTerm", { t: tm.name }))}</option>`).join("")}</select>` : ""}
      </div>
      <div class="xs-fxbar">
        <span class="xs-ref">${esc(XSheet.ref(D, D.sb.r, D.sb.c))}</span><b class="xs-fxl">ƒx</b>
        <input id="xgFx" value="${esc(XSheet.raw(D, D.sb.r, D.sb.c))}" placeholder="${esc(D.sb.r === H ? t("xs.typePh") : D.sb.r < H ? t("xs.headPh") : "")}" spellcheck="false" autocomplete="off" aria-label="${esc(t("fx.formula"))}" ${D.sb.r > H && col.formula ? "readonly" : ""} />
      </div>
      <p class="auth-err small" id="xgErr" role="alert"></p>
      <div class="xs-wrap"><table class="xg" id="xgTable" tabindex="0">
        <tr class="xg-letters"><th class="xg-corner"></th>${D.cols.map((c, k) => `<th data-col="${k}" class="${k >= c1 && k <= c2 ? "sel" : ""}">${colLetter(k)}</th>`).join("")}${auto ? `<th class="xg-auto"></th>` : ""}</tr>
        ${rows}
      </table></div>
      <p class="muted small">💡 ${esc(t("xs.help"))}</p>`;
  },

  bind(m, D, cls, redraw, refresh) {
    const H = () => XSheet.H(D);
    const err = (msg) => { const el = m.querySelector("#xgErr"); if (el) el.textContent = msg || ""; };
    const fx = m.querySelector("#xgFx");
    const table = m.querySelector("#xgTable");
    const maxR = () => H() + 2;
    const clamp = (r, c) => ({ r: Math.max(0, Math.min(maxR(), r)), c: Math.max(0, Math.min(D.cols.length - 1, c)) });
    const topLeft = (r, c) => { if (r >= H()) return { r, c }; const mm = Grid.cover(D.grid, r, c); return mm ? { r: mm.r, c: mm.c } : { r, c }; };
    const select = (r, c, extend) => {
      const p = topLeft(r, c);
      D.sb = p;
      if (!extend) D.sa = { ...p };
      redraw({ focusTable: true });
    };
    // write the formula bar into its cell (the cell chosen when this bar was drawn)
    const at = { ...D.sb };
    let done = false;
    const commit = (v) => {
      if (done) return true;
      const { r, c } = at;
      const col = D.cols[c];
      if (r < H()) { Grid.setText(D.grid, r, c, v.trim()); return true; }
      if (r === H()) {
        const s = v.trim();
        if (!s) return true;
        if (s.startsWith("=")) {
          try {
            const f = fmlFromLetters(s, D.cols);
            if (f.includes(`{${col.id}}`)) throw new Error(t("fx.self"));
            col.formula = f; delete col.info; delete col.out; col.max = 0;
          } catch (e) { err(`${colLetter(c)}: ${e.message}`); return false; }
          return true;
        }
        if (/^(नोंद|note|-|–)$/i.test(s)) { col.info = true; col.max = 0; delete col.formula; delete col.isTotal; delete col.out; return true; }
        const n = +s.replace(/[०-९]/g, (d) => "०१२३४५६७८९".indexOf(d));
        if (Number.isFinite(n) && n > 0) { col.max = n; delete col.formula; delete col.isTotal; delete col.info; delete col.out; return true; }
        err(t("xs.typeErr"));
        return false;
      }
      if (!col.formula) D.sample[r - H() - 1][col.id] = v.trim().replace(/[०-९]/g, (d) => "०१२३४५६७८९".indexOf(d));
      return true;
    };
    const move = (dr, dc) => {
      // step out of a merged cell in the direction of travel
      let { r, c } = D.sb;
      const mm = r < H() ? Grid.cover(D.grid, r, c) : null;
      if (mm) { if (dr > 0) r = mm.r + mm.rs - 1; if (dc > 0) c = mm.c + mm.cs - 1; }
      const p = clamp(r + dr, c + dc);
      select(p.r, p.c, false);
    };
    fx.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        if (!commit(fx.value)) return;
        done = true;
        err("");
        move(e.key === "Enter" ? (e.shiftKey ? -1 : 1) : 0, e.key === "Tab" ? (e.shiftKey ? -1 : 1) : 0);
      } else if (e.key === "Escape") { e.stopPropagation(); fx.value = XSheet.raw(D, at.r, at.c); table.focus(); }
    });
    fx.addEventListener("change", () => { if (done || !fx.isConnected) return; if (commit(fx.value)) { done = true; err(""); redraw({}); } });
    if (D.sb.r > H()) fx.addEventListener("input", () => { if (!D.cols[D.sb.c].formula) { commit(fx.value); refresh(); } });
    // cells: tap / click to select, drag with a mouse to pick many, tap the chosen cell again to type
    let dragging = false, dragged = false;
    table.querySelectorAll("td[data-r]").forEach((td) => {
      const r = +td.dataset.r, c = +td.dataset.c;
      td.addEventListener("pointerdown", (e) => {
        if (e.pointerType !== "mouse" || e.button !== 0) return;
        dragging = true; dragged = false;
        if (!e.shiftKey && !D.extend) D.sa = topLeft(r, c);
        D.sb = topLeft(r, c);
      });
      td.addEventListener("pointerenter", (e) => {
        if (!dragging || e.buttons !== 1) return;
        const p = topLeft(r, c);
        if (p.r !== D.sb.r || p.c !== D.sb.c) { D.sb = p; dragged = true; XSheet.paintSel(m, D); }
      });
      td.addEventListener("click", (e) => {
        dragging = false;
        if (dragged) { dragged = false; return; }
        const p = topLeft(r, c);
        const single = D.sa.r === D.sb.r && D.sa.c === D.sb.c;
        // the chosen cell tapped again: write in it
        if (!e.shiftKey && !D.extend && single && p.r === D.sb.r && p.c === D.sb.c && m.dataset.picked === `${p.r}:${p.c}`) { fx.focus(); fx.select(); return; }
        select(r, c, e.shiftKey || D.extend);
      });
      td.addEventListener("dblclick", () => { fx.focus(); fx.select(); });
    });
    // the mouse let go after a drag: buttons (Merge …) follow the new selection
    table.addEventListener("pointerup", () => {
      if (!dragging) return;
      dragging = false;
      if (dragged) { dragged = false; setTimeout(() => redraw({ focusTable: true }), 0); }
    });
    m.dataset.picked = `${D.sb.r}:${D.sb.c}`;
    m.querySelectorAll("[data-col]").forEach((th) => th.addEventListener("click", (e) => {
      // a column letter picks the whole column
      const c = +th.dataset.col;
      if (e.shiftKey || D.extend) D.sb = { r: maxR(), c };
      else { D.sa = { r: 0, c }; D.sb = { r: maxR(), c }; }
      redraw({ focusTable: true });
    }));
    table.addEventListener("keydown", (e) => {
      const k = e.key;
      const arrows = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
      if (arrows[k]) {
        e.preventDefault();
        const [dr, dc] = arrows[k];
        if (e.shiftKey) { D.sb = clamp(D.sb.r + dr, D.sb.c + dc); redraw({ focusTable: true }); } else move(dr, dc);
      } else if (k === "Enter" || k === "F2") { e.preventDefault(); fx.focus(); fx.select(); }
      else if (k === "Tab") { e.preventDefault(); move(0, e.shiftKey ? -1 : 1); }
      else if (k === "Delete" || k === "Backspace") {
        e.preventDefault();
        const { r1, r2, c1, c2 } = XSheet.range(D);
        for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) { if (r < H()) Grid.setText(D.grid, r, c, ""); else if (r > H()) delete D.sample[r - H() - 1][D.cols[c].id]; }
        redraw({ focusTable: true });
      } else if (k.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        // typing on a cell starts writing in it (like Excel)
        e.preventDefault();
        fx.focus();
        fx.value = k;
      }
    });
    // ribbon
    const on = (id, fn) => m.querySelector("#" + id)?.addEventListener("click", fn);
    on("xgMerge", () => { const { r1, r2, c1, c2 } = XSheet.range(D); Grid.merge(D.grid, r1, c1, Math.min(r2, H() - 1), c2); D.sa = D.sb = { r: r1, c: c1 }; redraw({}); });
    on("xgUnmerge", () => { const { r1, r2, c1, c2 } = XSheet.range(D); Grid.unmerge(D.grid, r1, c1, Math.min(r2, H() - 1), c2); redraw({}); });
    on("xgExtend", () => { D.extend = !D.extend; redraw({}); });
    const newCol = (at) => {
      const c = { id: "c" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name: "", max: 10 };
      D.cols.splice(at, 0, c);
      Grid.insertCol(D.grid, at, "");
      D.sa = D.sb = { r: H() - 1, c: at };
      redraw({ focusFx: true });
    };
    on("xgColL", () => newCol(XSheet.range(D).c1));
    on("xgColR", () => newCol(XSheet.range(D).c2 + 1));
    on("xgColDel", () => {
      const { c1, c2 } = XSheet.range(D);
      const gone = D.cols.slice(c1, c2 + 1);
      const users = D.cols.filter((x) => !gone.includes(x) && x.formula && gone.some((g) => x.formula.includes(`{${g.id}}`)));
      if (users.length) return err(t("fx.inUse", { c: users.map((x) => colLetter(D.cols.indexOf(x))).join(", ") }));
      for (let c = c2; c >= c1; c--) { D.cols.splice(c, 1); Grid.deleteCol(D.grid, c); }
      D.sa = D.sb = { r: Math.min(D.sb.r, maxR()), c: Math.max(0, c1 - 1) };
      redraw({});
    });
    const moveCol = (d) => {
      const c = D.sb.c, j = c + d;
      const touched = D.grid.merges.some((mm) => (c >= mm.c && c < mm.c + mm.cs && mm.cs > 1) || (j >= mm.c && j < mm.c + mm.cs && mm.cs > 1));
      [D.cols[c], D.cols[j]] = [D.cols[j], D.cols[c]];
      Grid.swapCols(D.grid, c, j);
      D.sa = { ...D.sa, c: j }; D.sb = { ...D.sb, c: j };
      redraw({});
      if (touched) UI.toast(t("xs.movedUnmerged"));
    };
    on("xgMoveL", () => moveCol(-1));
    on("xgMoveR", () => moveCol(1));
    on("xgRowA", () => { const r = Math.min(XSheet.range(D).r1, H() - 1); Grid.insertRow(D.grid, r); D.sa = D.sb = { r, c: D.sb.c }; redraw({ focusFx: true }); });
    on("xgRowB", () => { const r = Math.min(XSheet.range(D).r2 + 1, H() - 1); Grid.insertRow(D.grid, r); D.sa = D.sb = { r, c: D.sb.c }; redraw({ focusFx: true }); });
    on("xgRowDel", () => { const { r1, r2 } = XSheet.range(D); for (let r = Math.min(r2, H() - 1); r >= r1 && H() > 1; r--) Grid.deleteRow(D.grid, r); D.sa = D.sb = { r: Math.max(0, r1 - 1), c: D.sb.c }; redraw({}); });
    // the chosen column
    m.querySelector("#xgType")?.addEventListener("change", (e) => {
      const col = D.cols[D.sb.c];
      if (e.target.value === "marks") { delete col.formula; delete col.isTotal; delete col.info; col.max = col.max || 10; redraw({}); }
      else if (e.target.value === "info") { col.info = true; col.max = 0; delete col.formula; delete col.isTotal; redraw({}); }
      else { D.sa = D.sb = { r: H(), c: D.sb.c }; redraw({ focusFx: true, fxText: "=" }); }
    });
    m.querySelector("#xgTot")?.addEventListener("change", (e) => { const col = D.cols[D.sb.c]; D.cols.forEach((x) => delete x.isTotal); if (e.target.checked) col.isTotal = true; redraw({}); });
    m.querySelector("#xgTerm")?.addEventListener("change", (e) => { const col = D.cols[D.sb.c]; if (e.target.value) col.terms = [e.target.value]; else delete col.terms; redraw({}); });
  },
  /** example results while typing an example mark (the table is not drawn again) */
  paintSamples(m, D) {
    const H = XSheet.H(D);
    for (let si = 0; si < 2; si++) {
      const r = XSheet.sampleCalc(D, si);
      D.cols.forEach((c, k) => {
        const td = m.querySelector(`#xgTable td[data-r="${H + 1 + si}"][data-c="${k}"]`);
        if (!td) return;
        if (c.formula) td.innerHTML = `<b class="xg-calc">${esc(r.fv[c.id] === "" ? "" : fmt(r.fv[c.id]))}</b>`;
        else td.textContent = String(XSheet.sampleVal(D, si, c));
      });
      const tot = m.querySelector(`[data-xgtot="${si}"]`);
      if (tot) tot.textContent = fmt(r.total);
    }
  },
  /** only the selection colours (while dragging) */
  paintSel(m, D) {
    const { r1, r2, c1, c2 } = XSheet.range(D);
    m.querySelectorAll("#xgTable td[data-r]").forEach((td) => {
      const r = +td.dataset.r, c = +td.dataset.c, rs = +(td.getAttribute("rowspan") || 1), cs = +(td.getAttribute("colspan") || 1);
      const hit = r <= r2 && r + rs - 1 >= r1 && c <= c2 && c + cs - 1 >= c1;
      td.classList.toggle("sel", hit);
    });
  },
};
