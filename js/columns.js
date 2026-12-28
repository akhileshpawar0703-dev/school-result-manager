/* Own columns of a subject (⚙️ on the marks page) – for इ. ९ वी / १० वी and any school's own format.

   A column: {id, name, max, out?, group?, info?, terms?}
     max   – marks typed out of
     out   – marks it counts as (रूपांतर, e.g. typed out of 10, counts out of 5); missing = max
     group – heading above it (लेखी, अंतर्गत, इतिहास …); the heading gets its own एकूण when it has 2+ columns
     info  – only a note (time, distance, count …), not in the total
     terms – only in these सत्र; missing = every सत्र
   The subject: custom = true (no आकारिक / संकलित in the result), finalAvg = वार्षिक shows (अ+ब) ÷ सत्र as सरासरी.
   Marks are kept under the column id, so renaming or moving a column keeps them. */

const Columns = {
  /* ================= the ⚙️ editor ================= */
  open(cls, subId, termId) {
    const sub = cls.subjects.find((x) => x.id === subId);
    if (!sub) return;
    const lang = currentLang();
    const D = {
      name: sub.name,
      finalAvg: sub.custom ? sub.finalAvg !== false : true,
      cols: JSON.parse(JSON.stringify(sub.components)),
      wasCustom: !!sub.custom,
      others: new Set(),
      fmt: "",
    };
    const sameSub = (c) => c.subjects.find((x) => normHead(x.name) === normHead(sub.name));
    const otherClasses = App.state.classes.filter((c) => c !== cls && sameSub(c));
    const term = (id) => cls.terms.find((x) => x.id === id);
    const newId = () => "c" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);

    const colRow = (c, i) => {
      const allTerms = !c.terms || !c.terms.length;
      return `<div class="cf-col ${c.info ? "info" : ""}" data-i="${i}">
        <div class="cf-top">
          <span class="cf-no">${fmt(i + 1)}</span>
          <input class="cf-name" data-f="name" value="${esc(c.name)}" placeholder="${esc(t("cfg.colName"))}" aria-label="${esc(t("cfg.colName"))}" />
          <div class="cf-move">
            <button class="icon-btn" data-up="${i}" ${i === 0 ? "disabled" : ""} title="${esc(t("cfg.up"))}">↑</button>
            <button class="icon-btn" data-down="${i}" ${i === D.cols.length - 1 ? "disabled" : ""} title="${esc(t("cfg.down"))}">↓</button>
            <button class="icon-btn danger" data-del="${i}" title="${esc(t("delete"))}">🗑</button>
          </div>
        </div>
        <div class="cf-grid">
          <label>${esc(t("cfg.outOf"))}<input type="number" min="0" step="any" inputmode="decimal" data-f="max" value="${c.info ? "" : esc(c.max)}" ${c.info ? "disabled" : ""} /></label>
          <label title="${esc(t("cfg.countsAsHelp"))}">${esc(t("cfg.countsAs"))}<input type="number" min="0" step="any" inputmode="decimal" data-f="out" value="${c.info || !isConverted(c) ? "" : esc(compOut(c))}" placeholder="${c.info ? "" : esc(c.max)}" ${c.info ? "disabled" : ""} /></label>
          <label class="cf-wide">${esc(t("cfg.heading"))}<input data-f="group" list="cfGroups" value="${esc(c.group || "")}" placeholder="${esc(t("cfg.headingPh"))}" /></label>
        </div>
        <div class="cf-bottom">
          ${cls.terms.length > 1 ? `<span class="cf-terms">${cls.terms.map((tm) => `<label class="chip ${allTerms || c.terms.includes(tm.id) ? "on" : ""}"><input type="checkbox" data-term="${tm.id}" ${allTerms || c.terms.includes(tm.id) ? "checked" : ""}/> ${esc(tm.name)}</label>`).join("")}</span>` : ""}
          <label class="check small"><input type="checkbox" data-f="info" ${c.info ? "checked" : ""}/> ${esc(t("cfg.info"))}</label>
        </div>
      </div>`;
    };
    const summary = () => {
      const per = cls.terms.map((tm) => ({ tm, max: D.cols.filter((c) => !c.terms?.length || c.terms.includes(tm.id)).reduce((a, c) => a + compOut(c), 0) }));
      const year = per.reduce((a, x) => a + x.max, 0);
      const used = per.filter((x) => x.max > 0).length || 1;
      return `${per.map((x) => `<span class="cf-sum-t">${esc(x.tm.name)}: <b>${fmt(x.max)}</b></span>`).join("")}
        ${cls.terms.length > 1 ? `<span class="cf-sum-t">${esc(t("cfg.yearTotal"))}: <b>${fmt(year)}</b>${D.finalAvg ? ` → ${esc(t("cfg.avg"))} <b>${fmt(Math.round((year / used) * 100) / 100)}</b>` : ""}</span>` : ""}`;
    };
    const body = () => {
      const groups = [...new Set(D.cols.map((c) => c.group).filter(Boolean))];
      const fid = secFormatFor(D.name);
      return `
        ${!D.wasCustom ? `<p class="note small">ℹ️ ${esc(t("cfg.fromAksa"))}</p>` : ""}
        <div class="form-row"><label for="cfName">${esc(t("subject"))}</label><input id="cfName" class="input-lg" value="${esc(D.name)}" /></div>
        <div class="cf-ready">
          <label for="cfFmt">📐 ${esc(t("cfg.ready"))}</label>
          <select id="cfFmt">
            <option value="">${esc(t("cfg.readyPick"))}</option>
            ${Object.entries(SEC_FORMATS).map(([id, f]) => `<option value="${id}" ${fid === id ? "data-fit" : ""}>${esc(lang === "mr" ? f.mr : f.en)}${fid === id ? " ✓" : ""}</option>`).join("")}
            <option value="aksa">${esc(t("cfg.readyAksa"))}</option>
          </select>
        </div>
        <div class="cf-sum" id="cfSum">${summary()}</div>
        <datalist id="cfGroups">${groups.map((g) => `<option value="${esc(g)}"></option>`).join("")}</datalist>
        <div class="cf-cols" id="cfCols">${D.cols.map(colRow).join("")}</div>
        <button class="btn btn-ghost btn-lg btn-block" id="cfAdd">＋ ${esc(t("cfg.add"))}</button>
        ${cls.terms.length > 1 ? `<label class="set-toggle mt"><input type="checkbox" id="cfAvg" ${D.finalAvg ? "checked" : ""}/><span class="sw"></span><span>${esc(t("cfg.finalAvg"))}</span></label>` : ""}
        ${otherClasses.length ? `<p class="auth-label mt">${esc(t("cfg.alsoFor"))}</p><div class="chip-grid">${otherClasses.map((c) => `<label class="chip ${D.others.has(c.id) ? "on" : ""}"><input type="checkbox" data-other="${c.id}" ${D.others.has(c.id) ? "checked" : ""}/> ${esc(classLabel(c))}</label>`).join("")}</div>` : ""}
        <p class="muted small mt">💡 ${esc(t("cfg.help"))}</p>`;
    };
    // read every field into D (before drawing again or saving)
    const read = (m) => {
      D.name = m.querySelector("#cfName").value.trim() || D.name;
      const avg = m.querySelector("#cfAvg");
      if (avg) D.finalAvg = avg.checked;
      m.querySelectorAll(".cf-col").forEach((row) => {
        const c = D.cols[+row.dataset.i];
        const f = (k) => row.querySelector(`[data-f="${k}"]`);
        c.name = f("name").value.trim();
        c.info = f("info").checked || undefined;
        if (!c.info) {
          c.max = +f("max").value || 0;
          const o = f("out").value.trim();
          if (o === "" || +o === c.max) delete c.out;
          else c.out = +o;
        } else { c.max = 0; delete c.out; }
        if (!c.info) delete c.info;
        const g = f("group").value.trim();
        if (g) c.group = g; else delete c.group;
        const on = [...row.querySelectorAll("[data-term]")].filter((x) => x.checked).map((x) => x.dataset.term);
        if (!row.querySelector("[data-term]") || on.length === cls.terms.length || !on.length) delete c.terms;
        else c.terms = on;
      });
      D.others = new Set([...m.querySelectorAll("[data-other]:checked")].map((x) => x.dataset.other));
    };
    const draw = (m) => {
      m.querySelector(".modal-body").innerHTML = body();
      bind(m);
    };
    const bind = (m) => {
      m.querySelector("#cfAdd").addEventListener("click", () => {
        read(m);
        const last = D.cols[D.cols.length - 1];
        D.cols.push({ id: newId(), name: "", max: 10, ...(last?.group ? { group: last.group } : {}), ...(last?.terms ? { terms: [...last.terms] } : {}) });
        draw(m);
        const rows = m.querySelectorAll(".cf-col");
        rows[rows.length - 1]?.scrollIntoView({ block: "center" });
        rows[rows.length - 1]?.querySelector(".cf-name").focus();
      });
      m.querySelectorAll("[data-up]").forEach((b) => b.addEventListener("click", () => { read(m); const i = +b.dataset.up; [D.cols[i - 1], D.cols[i]] = [D.cols[i], D.cols[i - 1]]; draw(m); }));
      m.querySelectorAll("[data-down]").forEach((b) => b.addEventListener("click", () => { read(m); const i = +b.dataset.down; [D.cols[i + 1], D.cols[i]] = [D.cols[i], D.cols[i + 1]]; draw(m); }));
      m.querySelectorAll("[data-del]").forEach((b) => b.addEventListener("click", () => { read(m); D.cols.splice(+b.dataset.del, 1); draw(m); }));
      m.querySelectorAll('[data-f="info"]').forEach((x) => x.addEventListener("change", () => { read(m); draw(m); }));
      m.querySelectorAll("[data-term], [data-other]").forEach((x) => x.addEventListener("change", () => x.closest(".chip")?.classList.toggle("on", x.checked)));
      m.querySelectorAll('[data-f="max"], [data-f="out"], [data-term], #cfAvg').forEach((x) => x.addEventListener("change", () => { read(m); m.querySelector("#cfSum").innerHTML = summary(); }));
      m.querySelector("#cfFmt").addEventListener("change", (e) => {
        read(m);
        const v = e.target.value;
        if (!v) return;
        if (v === "aksa") {
          const lv = classLevel(cls.name);
          const [ak, sa] = patternFor(lv);
          D.cols = subjectComponents(D.name, "tools", ak, sa, lang);
          D.toAksa = true;
        } else {
          D.cols = secFormatColumns(v, lang, cls.terms);
          D.finalAvg = !!SEC_FORMATS[v].avg;
          D.toAksa = false;
        }
        draw(m);
        UI.toast(t("cfg.readyDone"));
      });
    };

    UI.modal({
      title: `⚙️ ${sub.name} – ${t("cfg.title")}`,
      wide: true,
      sticky: true,
      body: body(),
      actions: [
        { label: t("cancel"), cls: "btn-ghost" },
        {
          label: "✔ " + t("save"),
          cls: "btn-primary",
          onClick: (m) => {
            read(m);
            const err = Columns.check(D.cols);
            if (err) { UI.toast(err, "err"); return false; }
            const apply = () => Columns.save(cls, sub, D, otherClasses.filter((c) => D.others.has(c.id)));
            // marks in columns that go away, or above a new maximum: ask first
            const lost = Columns.lostMarks(cls, sub, D.cols);
            if (!lost.removed && !lost.over) { apply(); return true; }
            UI.modal({
              title: t("cfg.careTitle"),
              body: `${lost.removed ? `<p>⚠️ ${esc(t("cfg.careRemoved", { n: fmt(lost.removed) }))}</p>` : ""}${lost.over ? `<p>⚠️ ${esc(t("cfg.careOver", { n: fmt(lost.over) }))}</p>` : ""}<p class="muted small">${esc(t("cfg.careUndo"))}</p>`,
              actions: [{ label: t("cancel"), cls: "btn-ghost" }, { label: t("save"), cls: "btn-danger", onClick: () => { apply(); m.close(); } }],
            });
            return false;
          },
        },
      ],
      onOpen: (m) => bind(m),
    });
  },

  check(cols) {
    if (!cols.length) return t("cfg.errNone");
    if (cols.some((c) => !c.name)) return t("cfg.errName");
    if (cols.some((c) => !c.info && !(c.max > 0))) return t("cfg.errMax");
    if (!cols.some((c) => !c.info)) return t("cfg.errAllInfo");
    return "";
  },
  /** marks that would be lost (column removed) or are above the new maximum */
  lostMarks(cls, sub, cols) {
    const keep = new Map(cols.map((c) => [c.id, c]));
    let removed = 0, over = 0;
    for (const m of Object.values(cls.marks || {})) {
      for (const [k, v] of Object.entries(m || {})) {
        const [, sid, cid] = k.split(":");
        if (sid !== sub.id || v === "" || v === undefined) continue;
        const c = keep.get(cid);
        if (!c) removed++;
        else if (!c.info && typeof v === "number" && v > c.max) over++;
      }
    }
    return { removed, over };
  },
  save(cls, sub, D, others) {
    const before = [cls, ...others].map((c) => ({ c, subjects: JSON.stringify(c.subjects), marks: JSON.stringify(c.marks) }));
    const put = (c, s) => {
      s.name = D.name;
      s.components = JSON.parse(JSON.stringify(D.cols));
      if (D.toAksa) { delete s.custom; delete s.finalAvg; }
      else { s.custom = true; s.finalAvg = D.finalAvg; }
      // marks of removed columns go away
      const ids = new Set(s.components.map((x) => x.id));
      for (const m of Object.values(c.marks || {})) for (const k of Object.keys(m || {})) { const [, sid, cid] = k.split(":"); if (sid === s.id && !ids.has(cid)) delete m[k]; }
    };
    put(cls, sub);
    for (const c of others) { const s = c.subjects.find((x) => normHead(x.name) === normHead(sub.name)); if (s) put(c, s); }
    App.save();
    App.render();
    UI.toast(t("cfg.saved") + (others.length ? " · " + t("cfg.savedOthers", { n: fmt(others.length) }) : ""), "ok", {
      label: "↶ " + t("undo"),
      onClick: () => { for (const b of before) { b.c.subjects = JSON.parse(b.subjects); b.c.marks = JSON.parse(b.marks); } App.save(); App.render(); },
    });
  },

  /** इ. ९ वी / १० वी: every subject that fits gets its format (subjects with marks: ask first) */
  useSecFormats(cls, subs) {
    const lang = currentLang();
    const go = () => {
      const before = JSON.stringify(cls.subjects);
      for (const s of subs) applySecFormat(s, secFormatFor(s.name), lang, cls.terms);
      App.save();
      App.render();
      UI.toast(t("cfg.secDone", { n: fmt(subs.length) }), "ok", { label: "↶ " + t("undo"), onClick: () => { cls.subjects = JSON.parse(before); App.save(); App.render(); } });
    };
    const withMarks = subs.filter((x) => hasMarksFor(cls, x, x.components));
    if (!withMarks.length) return go();
    UI.modal({
      title: t("cfg.secUse"),
      body: `<p>⚠️ ${esc(t("cfg.secMarks", { s: withMarks.map((x) => x.name).join(", ") }))}</p>`,
      actions: [{ label: t("cancel"), cls: "btn-ghost" }, { label: t("cfg.secUse"), cls: "btn-danger", onClick: go }],
    });
  },

  /* ================= the subject sheet: one सत्र, or the whole year ================= */
  letters(lang) {
    return lang === "mr" ? ["अ", "ब", "क", "ड"] : ["A", "B", "C", "D"];
  },
  /** blocks of one सत्र: columns under the same heading stay together */
  blocks(sub, termId) {
    const out = [];
    for (const c of compsFor(sub, termId)) {
      const last = out[out.length - 1];
      if (c.group && last && last.group === c.group) last.comps.push(c);
      else out.push({ group: c.group || "", comps: [c] });
    }
    for (const b of out) b.total = !!b.group && b.comps.filter((c) => !c.info).length >= 2;
    return out;
  },
  /** table description for screen / print / Excel; terms = [one सत्र] or every सत्र (वार्षिक) */
  spec(cls, sub, rows, terms) {
    const lang = currentLang();
    const L = Columns.letters(lang);
    const year = terms.length > 1;
    const used = terms.filter((tm) => compsFor(sub, tm.id).length);
    const head = [[], [], [], []];
    head[0].push({ t: t("fmt.no"), rs: 4 }, { t: t("fmt.studentNameOne"), rs: 4, c: "left name-h" });
    const layout = []; // per column: what it is (for the body and Excel formulas)
    used.forEach((tm, ti) => {
      const band = ` band-${ti % 6}`;
      const letter = L[cls.terms.indexOf(tm)] || "";
      let n = 0;
      for (const b of Columns.blocks(sub, tm.id)) {
        const cells = [];
        for (const c of b.comps) {
          cells.push({ kind: "comp", c, tm });
          if (isConverted(c)) cells.push({ kind: "conv", c, tm });
        }
        if (b.total) cells.push({ kind: "gtot", g: b.group, comps: b.comps, tm });
        n += cells.length;
        if (b.group) {
          head[1].push({ t: b.group, cs: cells.length, c: band.trim() });
          for (const x of cells) head[2].push(x.kind === "comp" ? { t: x.c.name, c: "rot" + band + (x.c.info ? " info-h" : "") } : x.kind === "conv" ? { t: t("cfg.conv", { n: fmt(compOut(x.c)) }), c: "rot conv-h" + band } : { t: t("total"), c: "rot tot-h" + band });
        } else if (cells.length === 1) {
          head[1].push({ t: b.comps[0].name, rs: 2, c: "rot" + band + (b.comps[0].info ? " info-h" : "") });
        } else {
          head[1].push({ t: b.comps[0].name, cs: cells.length, c: band.trim() });
          head[2].push({ t: t("cfg.typed"), c: "rot" + band }, { t: t("cfg.conv", { n: fmt(compOut(b.comps[0])) }), c: "rot conv-h" + band });
        }
        for (const x of cells) {
          head[3].push({ t: x.kind === "comp" ? (x.c.info ? "" : x.c.max) : x.kind === "conv" ? compOut(x.c) : x.comps.filter((c) => !c.info).reduce((a, c) => a + compOut(c), 0), c: "max" + band });
          layout.push(x);
        }
      }
      layout.push({ kind: "ttot", tm });
      head[1].push({ t: year ? `${t("total")} (${letter})` : t("total"), rs: 2, c: "rot tot-h all-h" + band });
      head[3].push({ t: subjectMax(sub, tm.id), c: "max" + band });
      head[0].push({ t: year ? `${tm.name} (${letter})` : `${sub.name} – ${tm.name}`, cs: n + 1, c: "sub-h" + band });
    });
    const yMax = used.reduce((a, tm) => a + subjectMax(sub, tm.id), 0);
    const avg = year && sub.finalAvg !== false && used.length > 1;
    if (year) {
      layout.push({ kind: "ytot" });
      head[0].push({ t: `${t("total")} (${used.map((tm) => L[cls.terms.indexOf(tm)]).join("+")})`, rs: 3, c: "rot all-h" });
      head[3].push({ t: yMax, c: "max" });
      if (avg) {
        layout.push({ kind: "avg" });
        head[0].push({ t: t("cfg.avg"), rs: 3, c: "rot all-h" });
        head[3].push({ t: Math.round((yMax / used.length) * 100) / 100, c: "max" });
      }
    }
    layout.push({ kind: "grade" });
    head[0].push({ t: t("grade"), rs: 4, c: "rot gr-h" });

    const s = App.state.settings;
    const body = rows.map((r) => {
      const cells = [{ t: num(r.student.roll) }, { t: stName(r.student), c: "left name-cell" }];
      let yTot = 0, yAny = false, yDone = true;
      for (const tm of used) {
        const sr = r.terms[tm.id].subjects[sub.id];
        if (sr.entered) { yTot += sr.total; yAny = true; }
        if (!sr.complete) yDone = false;
      }
      yTot = round2(yTot);
      const yGrade = yDone && yMax ? gradeFor((yTot / yMax) * 100, s.grades) : "";
      for (const x of layout) {
        const sr = x.tm ? r.terms[x.tm.id].subjects[sub.id] : null;
        if (x.kind === "comp") {
          const v = sr.comps[x.c.id];
          cells.push({ t: v ?? "", key: colKey(x.tm.id, sub.id, x.c.id), max: x.c.info ? Infinity : x.c.max, c: (v === "AB" ? "ab" : "") + (x.c.info ? " info" : "") });
        } else if (x.kind === "conv") {
          cells.push({ t: partValue(x.c, sr.comps[x.c.id]) ?? "", c: "conv", k: `cv:${x.tm.id}:${x.c.id}` });
        } else if (x.kind === "gtot") {
          cells.push({ t: sr.cgroups?.[x.g] ?? "", c: "tot", k: `g:${x.tm.id}:${x.g}` });
        } else if (x.kind === "ttot") {
          cells.push({ t: sr.entered ? sr.total : "", c: "tot all", k: `t:${x.tm.id}` });
        } else if (x.kind === "ytot") {
          cells.push({ t: yAny ? yTot : "", c: "tot all", k: "y" });
        } else if (x.kind === "avg") {
          cells.push({ t: yAny ? round2(yTot / used.length) : "", c: "tot all", k: "avg" });
        } else if (x.kind === "grade") {
          const sr1 = used.length === 1 ? r.terms[used[0].id].subjects[sub.id] : null;
          cells.push({ t: sr1 ? sr1.grade : yGrade, c: "gr", k: "grade" });
        }
      }
      return { cells, sid: r.student.id };
    });
    return { head, body, nameCol: 1, layout, used, yMax, avg };
  },

  /** one Excel sheet in the school's format, with formulas (totals, रूपांतर, सरासरी, श्रेणी) */
  addSheet(wb, cls, sub, rows, terms, name) {
    const sp = Columns.spec(cls, sub, rows, terms);
    const width = 2 + sp.layout.length;
    const ws = wb.addWorksheet(name, { views: [{ state: "frozen", xSplit: 2, ySplit: 7 }] });
    const tt = evalTitles(cls, sub, terms.length > 1 ? { id: "year", name: t("cfg.year") } : terms[0]);
    XL.title(ws, 1, 1, width, tt.school, 14);
    XL.title(ws, 2, 1, width, tt.title, 12);
    XL.title(ws, 3, 1, width, tt.line, 11);
    // headings (rows 4–7), placed like the table on screen
    const taken = new Set();
    sp.head.forEach((cellsIn, ri) => {
      let c = 1;
      for (const h of cellsIn) {
        while (taken.has(`${4 + ri}:${c}`)) c++;
        const rs = h.rs || 1, cs = h.cs || 1;
        const r0 = 4 + ri;
        const band = /band-(\d)/.exec(h.c || "");
        const fill = (h.c || "").includes("gr-h") ? XL.GRADE_FILL : band ? XL.BANDS[+band[1]] : undefined;
        XL.put(ws, r0, c, h.t === "" ? null : h.t, { bold: true, wrap: true, rot: (h.c || "").includes("rot"), fill });
        for (let rr = r0; rr < r0 + rs; rr++) for (let cc = c; cc < c + cs; cc++) { taken.add(`${rr}:${cc}`); if (rr !== r0 || cc !== c) XL.put(ws, rr, cc, null, { fill }); }
        XL.merge(ws, r0, c, r0 + rs - 1, c + cs - 1);
        c += cs;
      }
    });
    ws.getRow(6).height = 90;
    // the students: typed marks as numbers, everything else as formulas
    const colOf = new Map(sp.layout.map((x, i) => [x, 3 + i]));
    const termTotCol = new Map(sp.layout.filter((x) => x.kind === "ttot").map((x) => [x.tm.id, colOf.get(x)]));
    const maxOf = (x) => (x.kind === "ttot" ? subjectMax(sub, x.tm.id) : sp.yMax);
    let r = 8;
    sp.body.forEach((row) => {
      XL.put(ws, r, 1, row.cells[0].t);
      XL.put(ws, r, 2, row.cells[1].t, { left: true });
      sp.layout.forEach((x, i) => {
        const cell = row.cells[2 + i];
        const col = 3 + i;
        const ref = (c) => XL.ref(r, colOf.get(c));
        const res = XL.num(cell.t);
        let v = res, o = {};
        const compsCols = (comps) => comps.filter((c) => !c.info).map((c) => {
          const conv = sp.layout.find((y) => y.kind === "conv" && y.c === c && y.tm === x.tm);
          return conv ? ref(conv) : ref(sp.layout.find((y) => y.kind === "comp" && y.c === c && y.tm === x.tm));
        });
        if (x.kind === "comp") v = x.c.info ? (cell.t === "" ? "" : cell.t) : res;
        else if (x.kind === "conv") v = { formula: `IF(${ref(sp.layout.find((y) => y.kind === "comp" && y.c === x.c && y.tm === x.tm))}="","",ROUND(${ref(sp.layout.find((y) => y.kind === "comp" && y.c === x.c && y.tm === x.tm))}*${compOut(x.c)}/${x.c.max},2))`, result: res };
        else if (x.kind === "gtot") { v = { formula: XL.sumFormula(compsCols(x.comps)), result: res }; o = { bold: true }; }
        else if (x.kind === "ttot") { v = { formula: XL.sumFormula(compsCols(compsFor(sub, x.tm.id))), result: res }; o = { bold: true, thick: true }; }
        else if (x.kind === "ytot") { v = { formula: XL.sumFormula([...termTotCol.values()].map((c) => XL.ref(r, c))), result: res }; o = { bold: true, thick: true }; }
        else if (x.kind === "avg") { const yc = XL.ref(r, colOf.get(sp.layout.find((y) => y.kind === "ytot"))); v = { formula: `IF(${yc}="","",ROUND(${yc}/${sp.used.length},2))`, result: res }; o = { bold: true }; }
        else if (x.kind === "grade") {
          const src = sp.layout.find((y) => y.kind === "ytot") || sp.layout.find((y) => y.kind === "ttot");
          v = { formula: XL.gradeFormula(XL.ref(r, colOf.get(src)), maxOf(src)), result: cell.t || "" };
          o = { bold: true, fill: XL.GRADE_FILL };
        }
        XL.put(ws, r, col, v, o);
      });
      r++;
    });
    XL.signatures(ws, r + 2, [[2, t("ml.subjectTeacher")], [Math.max(width - 3, 5), t("headmaster")]]);
    ws.getColumn(1).width = 6;
    ws.getColumn(2).width = 30;
    for (let c = 3; c <= width; c++) ws.getColumn(c).width = 7;
    XL.pageSetup(ws, { landscape: width > 14, titleRows: "4:7" });
    return ws;
  },
};
