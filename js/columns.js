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
  /* ================= the ⚙️ editor: 📝 simple form  |  📊 Excel-like table ================= */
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
      view: App.ui.cfView || "form",
      cur: 0,                 // the column in the formula bar
      sel: new Set(),         // columns picked (tap the letters) for a heading
      showTop: sub.components.some((c) => c.top),
      sample: [{}, {}],       // two example rows in the table (not saved)
    };
    const sameSub = (c) => c.subjects.find((x) => normHead(x.name) === normHead(sub.name));
    const otherClasses = App.state.classes.filter((c) => c !== cls && sameSub(c));
    const newId = () => "c" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
    const L = (i) => colLetter(i);
    const fx = (c) => (c.formula ? fmlToLetters(c.formula, D.cols) : "");
    const termsBadge = (c) => (c.terms?.length && cls.terms.length > 1 ? cls.terms.filter((tm) => c.terms.includes(tm.id)).map((tm) => tm.name).join(", ") : "");

    /* ----- 📝 simple form ----- */
    const colRow = (c, i) => {
      const allTerms = !c.terms || !c.terms.length;
      return `<div class="cf-col ${c.info ? "info" : ""} ${c.formula ? "fml" : ""}" data-i="${i}">
        <div class="cf-top">
          <span class="cf-no" title="${esc(t("fx.letterHelp"))}">${L(i)}</span>
          <input class="cf-name" data-f="name" value="${esc(c.name)}" placeholder="${esc(t("cfg.colName"))}" aria-label="${esc(t("cfg.colName"))}" />
          <div class="cf-move">
            <button class="icon-btn" data-up="${i}" ${i === 0 ? "disabled" : ""} title="${esc(t("cfg.up"))}">↑</button>
            <button class="icon-btn" data-down="${i}" ${i === D.cols.length - 1 ? "disabled" : ""} title="${esc(t("cfg.down"))}">↓</button>
            <button class="icon-btn danger" data-del="${i}" title="${esc(t("delete"))}">🗑</button>
          </div>
        </div>
        ${c.formula ? `
        <div class="cf-grid cf-fx">
          <label class="cf-wide">ƒx ${esc(t("fx.formula"))}<input data-f="formula" value="${esc(fx(c))}" placeholder="=A+B" spellcheck="false" autocomplete="off" /></label>
          <label class="cf-wide">${esc(t("cfg.heading"))}<input data-f="group" list="cfGroups" value="${esc(c.group || "")}" placeholder="${esc(t("cfg.headingPh"))}" /></label>
        </div>
        <div class="cf-bottom"><label class="check small"><input type="checkbox" data-f="isTotal" ${c.isTotal ? "checked" : ""}/> ${esc(t("fx.isTotal"))}</label>
          <span class="muted small">${esc(t("fx.max"))}: ${fmt(fmlMax({ components: D.cols }, c))}</span></div>` : `
        <div class="cf-grid">
          <label>${esc(t("cfg.outOf"))}<input type="number" min="0" step="any" inputmode="decimal" data-f="max" value="${c.info ? "" : esc(c.max)}" ${c.info ? "disabled" : ""} /></label>
          <label title="${esc(t("cfg.countsAsHelp"))}">${esc(t("cfg.countsAs"))}<input type="number" min="0" step="any" inputmode="decimal" data-f="out" value="${c.info || !isConverted(c) ? "" : esc(compOut(c))}" placeholder="${c.info ? "" : esc(c.max)}" ${c.info ? "disabled" : ""} /></label>
          <label class="cf-wide">${esc(t("cfg.heading"))}<input data-f="group" list="cfGroups" value="${esc(c.group || "")}" placeholder="${esc(t("cfg.headingPh"))}" /></label>
        </div>`}
        <div class="cf-bottom">
          ${cls.terms.length > 1 ? `<span class="cf-terms">${cls.terms.map((tm) => `<label class="chip ${allTerms || c.terms.includes(tm.id) ? "on" : ""}"><input type="checkbox" data-term="${tm.id}" ${allTerms || c.terms.includes(tm.id) ? "checked" : ""}/> ${esc(tm.name)}</label>`).join("")}</span>` : ""}
          ${c.formula ? "" : `<label class="check small"><input type="checkbox" data-f="info" ${c.info ? "checked" : ""}/> ${esc(t("cfg.info"))}</label>`}
        </div>
      </div>`;
    };
    /* ----- 📊 Excel-like table ----- */
    const sampleVal = (si, c) => {
      const v = D.sample[si][c.id];
      if (v !== undefined) return v;
      if (c.info) return "";
      return Math.round((+c.max || 0) * (si === 0 ? 0.8 : 0.55));
    };
    const sampleRow = (si) => {
      const fake = { components: D.cols };
      const fv = fmlValues(fake, null, (id) => { const c = D.cols.find((x) => x.id === id); const v = sampleVal(si, c); return v === "" ? "" : +v; });
      const tf = D.cols.find((c) => c.formula && c.isTotal);
      const total = tf ? fv[tf.id] : round2(D.cols.filter((c) => !c.formula && !c.info).reduce((a, c) => { const v = sampleVal(si, c); return a + (v === "" ? 0 : partValue(c, +v)); }, 0));
      return { fv, total };
    };
    const runs = (key) => {
      // consecutive columns with the same heading → one wide cell
      const out = [];
      D.cols.forEach((c, i) => { const v = c[key] || ""; const last = out[out.length - 1]; if (last && v && last.v === v) last.n++; else out.push({ v, i, n: 1 }); });
      return out;
    };
    const sheetHtml = () => {
      const cur = D.cols[D.cur];
      const samples = [0, 1].map(sampleRow);
      const headRow = (key, label) => `<tr class="xs-h"><th class="xs-rowh">${esc(label)}</th>${runs(key).map((r) => `<td colspan="${r.n}" class="xs-hcell ${r.v ? "on" : ""}"><input data-xh="${key}" data-i="${r.i}" data-n="${r.n}" value="${esc(r.v)}" placeholder="—" aria-label="${esc(label)}" /></td>`).join("")}<td class="xs-auto"></td></tr>`;
      return `
        <div class="xs-bar">
          <button class="btn btn-ghost btn-sm" id="xsAdd">＋ ${esc(t("fx.addCol"))}</button>
          <button class="btn btn-ghost btn-sm" id="xsAddFx">＋ ƒx<span class="xl-long"> ${esc(t("fx.addFx"))}</span></button>
          <button class="btn btn-ghost btn-sm" id="xsHead" ${D.sel.size ? "" : "disabled"}>🏷<span class="xl-long"> ${esc(t("fx.headSel", { n: fmt(D.sel.size) }))}</span><span class="xl-short"> ${esc(t("fx.headShort"))} (${fmt(D.sel.size)})</span></button>
          <button class="btn btn-ghost btn-sm" id="xsTopRow">${D.showTop ? "➖" : "＋"} ${esc(t("fx.topRow"))}</button>
          <span class="spacer"></span>
          <button class="icon-btn" id="xsLeft" title="${esc(t("fx.left"))}" ${D.cur > 0 ? "" : "disabled"}>◀</button>
          <button class="icon-btn" id="xsRight" title="${esc(t("fx.right"))}" ${D.cur < D.cols.length - 1 ? "" : "disabled"}>▶</button>
          <button class="icon-btn danger" id="xsDel" title="${esc(t("delete"))}" ${D.cols.length > 1 ? "" : "disabled"}>🗑</button>
        </div>
        <div class="xs-fxbar">
          <span class="xs-ref">${cur ? L(D.cur) : ""}</span><b class="xs-fxl">ƒx</b>
          <input id="xsFx" value="${esc(cur ? fx(cur) : "")}" placeholder="${esc(cur && !cur.formula ? t("fx.typedPh") : "=A+B")}" spellcheck="false" autocomplete="off" aria-label="${esc(t("fx.formula"))}" />
          <label class="check small ${cur?.formula ? "" : "dim"}"><input type="checkbox" id="xsTot" ${cur?.isTotal ? "checked" : ""} ${cur?.formula ? "" : "disabled"}/> ${esc(t("fx.isTotal"))}</label>
        </div>
        <p class="auth-err small" id="xsErr" role="alert"></p>
        <div class="xs-wrap"><table class="xs">
          <tr class="xs-letters"><th class="xs-rowh"></th>${D.cols.map((c, i) => `<th data-xcol="${i}" class="${D.sel.has(i) ? "sel" : ""} ${i === D.cur ? "cur" : ""}">${L(i)}</th>`).join("")}<th class="xs-auto">${esc(t("total"))}</th></tr>
          ${D.showTop ? headRow("top", t("fx.topHead")) : ""}
          ${headRow("group", t("cfg.heading"))}
          <tr class="xs-name"><th class="xs-rowh">${esc(t("fx.name"))}</th>${D.cols.map((c, i) => `<td class="${i === D.cur ? "cur" : ""} ${c.formula ? "fml" : ""} ${c.info ? "info" : ""}"><input data-xname="${i}" value="${esc(c.name)}" placeholder="${esc(t("cfg.colName"))}" /></td>`).join("")}<td class="xs-auto"><b>${esc(t("total"))}</b></td></tr>
          <tr class="xs-max"><th class="xs-rowh">${esc(t("cfg.outOf"))}</th>${D.cols.map((c, i) => `<td class="${i === D.cur ? "cur" : ""}">${c.formula ? `<span class="xs-calc">${fmt(fmlMax({ components: D.cols }, c))}</span>` : c.info ? `<span class="muted">${esc(t("cfg.infoShort"))}</span>` : `<input type="number" min="0" step="any" inputmode="decimal" data-xmax="${i}" value="${esc(c.max)}" />`}</td>`).join("")}<td class="xs-auto"><b>${fmt(subjectMax({ components: D.cols }))}</b></td></tr>
          <tr class="xs-kind"><th class="xs-rowh">${esc(t("fx.kind"))}</th>${D.cols.map((c, i) => `<td class="${i === D.cur ? "cur" : ""}"><small>${c.formula ? `<code>${esc(fx(c))}</code>${c.isTotal ? " ★" : ""}` : c.info ? esc(t("cfg.infoShort")) : isConverted(c) ? `→ ${fmt(compOut(c))}` : esc(t("cfg.typed"))}${termsBadge(c) ? `<br><span class="xs-term">${esc(termsBadge(c))}</span>` : ""}</small></td>`).join("")}<td class="xs-auto"><small>${esc(D.cols.some((c) => c.isTotal) ? "★" : t("fx.autoSum"))}</small></td></tr>
          ${[0, 1].map((si) => `<tr class="xs-sample"><th class="xs-rowh">${esc(t("fx.sample", { n: fmt(si + 1) }))}</th>${D.cols.map((c, i) => `<td class="${i === D.cur ? "cur" : ""} ${c.formula ? "fml" : ""}">${c.formula ? `<span class="xs-calc" data-xs="${si}:${c.id}">${esc(samples[si].fv[c.id] === "" ? "" : fmt(samples[si].fv[c.id]))}</span>` : `<input inputmode="decimal" data-xsample="${si}:${c.id}" value="${esc(sampleVal(si, c))}" />`}</td>`).join("")}<td class="xs-auto"><b data-xstot="${si}">${fmt(samples[si].total)}</b></td></tr>`).join("")}
        </table></div>
        <p class="muted small">💡 ${esc(t("fx.help"))}</p>`;
    };
    const summary = () => {
      const fake = { components: D.cols };
      const per = cls.terms.map((tm) => ({ tm, max: subjectMax(fake, tm.id) }));
      const year = per.reduce((a, x) => a + x.max, 0);
      const used = per.filter((x) => x.max > 0).length || 1;
      return `${per.map((x) => `<span class="cf-sum-t">${esc(x.tm.name)}: <b>${fmt(x.max)}</b></span>`).join("")}
        ${cls.terms.length > 1 ? `<span class="cf-sum-t">${esc(t("cfg.yearTotal"))}: <b>${fmt(year)}</b>${D.finalAvg ? ` → ${esc(t("cfg.avg"))} <b>${fmt(Math.round((year / used) * 100) / 100)}</b>` : ""}</span>` : ""}`;
    };
    const body = () => {
      const groups = [...new Set(D.cols.map((c) => c.group).filter(Boolean))];
      const fid = secFormatFor(D.name);
      return `
        <div class="seg seg-lg cf-tabs" role="tablist">
          <button role="tab" data-view="form" class="${D.view === "form" ? "active" : ""}">📝 ${esc(t("fx.tabForm"))}</button>
          <button role="tab" data-view="sheet" class="${D.view === "sheet" ? "active" : ""}">📊 ${esc(t("fx.tabSheet"))}</button>
        </div>
        ${!D.wasCustom ? `<p class="note small">ℹ️ ${esc(t("cfg.fromAksa"))}</p>` : ""}
        ${D.view === "sheet" ? `<details class="set-sub xs-top-box" ${D.topOpen ? "open" : ""}><summary>📚 ${esc(D.name)} · ${esc(t("fx.subjectReady"))}</summary>` : ""}
        <div class="form-row"><label for="cfName">${esc(t("subject"))}</label><input id="cfName" class="input-lg" value="${esc(D.name)}" /></div>
        <div class="cf-ready">
          <label for="cfFmt">📐 ${esc(t("cfg.ready"))}</label>
          <select id="cfFmt">
            <option value="">${esc(t("cfg.readyPick"))}</option>
            ${Object.entries(SEC_FORMATS).map(([id, f]) => `<option value="${id}">${esc(lang === "mr" ? f.mr : f.en)}${fid === id ? " ✓" : ""}</option>`).join("")}
            <option value="aksa">${esc(t("cfg.readyAksa"))}</option>
          </select>
        </div>
        ${D.view === "sheet" ? `</details>` : ""}
        <div class="cf-sum" id="cfSum">${summary()}</div>
        <datalist id="cfGroups">${groups.map((g) => `<option value="${esc(g)}"></option>`).join("")}</datalist>
        ${D.view === "sheet" ? sheetHtml() : `
        <div class="cf-cols" id="cfCols">${D.cols.map(colRow).join("")}</div>
        <div class="row gap wrap"><button class="btn btn-ghost btn-lg grow" id="cfAdd">＋ ${esc(t("cfg.add"))}</button><button class="btn btn-ghost btn-lg grow" id="cfAddFx">＋ ƒx ${esc(t("fx.addFx"))}</button></div>`}
        ${cls.terms.length > 1 ? `<label class="set-toggle mt"><input type="checkbox" id="cfAvg" ${D.finalAvg ? "checked" : ""}/><span class="sw"></span><span>${esc(t("cfg.finalAvg"))}</span></label>` : ""}
        ${otherClasses.length ? `<p class="auth-label mt">${esc(t("cfg.alsoFor"))}</p><div class="chip-grid">${otherClasses.map((c) => `<label class="chip ${D.others.has(c.id) ? "on" : ""}"><input type="checkbox" data-other="${c.id}" ${D.others.has(c.id) ? "checked" : ""}/> ${esc(classLabel(c))}</label>`).join("")}</div>` : ""}
        ${D.view === "form" ? `<p class="muted small mt">💡 ${esc(t("cfg.help"))}</p>` : ""}`;
    };
    // the simple form's fields → D (the table writes into D as you type)
    const read = (m) => {
      D.name = m.querySelector("#cfName").value.trim() || D.name;
      const avg = m.querySelector("#cfAvg");
      if (avg) D.finalAvg = avg.checked;
      D.others = new Set([...m.querySelectorAll("[data-other]:checked")].map((x) => x.dataset.other));
      let err = "";
      m.querySelectorAll(".cf-col").forEach((row) => {
        const c = D.cols[+row.dataset.i];
        const f = (k) => row.querySelector(`[data-f="${k}"]`);
        c.name = f("name").value.trim();
        if (c.formula) {
          try { c.formula = fmlFromLetters(f("formula").value, D.cols); } catch (e) { err = err || `${L(+row.dataset.i)}: ${e.message}`; }
          if (f("isTotal").checked) c.isTotal = true; else delete c.isTotal;
        } else {
          c.info = f("info").checked || undefined;
          if (!c.info) {
            c.max = +f("max").value || 0;
            const o = f("out").value.trim();
            if (o === "" || +o === c.max) delete c.out; else c.out = +o;
            delete c.info;
          } else { c.max = 0; delete c.out; }
        }
        const g = f("group").value.trim();
        if (g) c.group = g; else delete c.group;
        const on = [...row.querySelectorAll("[data-term]")].filter((x) => x.checked).map((x) => x.dataset.term);
        if (!row.querySelector("[data-term]") || on.length === cls.terms.length || !on.length) delete c.terms; else c.terms = on;
      });
      return err;
    };
    const draw = (m) => {
      const keep = m.querySelector(".xs-wrap")?.scrollLeft;
      m.querySelector(".modal-body").innerHTML = body();
      if (keep !== undefined && m.querySelector(".xs-wrap")) m.querySelector(".xs-wrap").scrollLeft = keep;
      bind(m);
    };
    const addCol = (m, formula) => {
      if (D.view === "form") read(m);
      const at = D.view === "sheet" ? D.cur + 1 : D.cols.length;
      const near = D.cols[at - 1];
      // a new marks column joins its neighbour's heading; a formula column stands on its own
      const c = { id: newId(), name: formula ? t("total") : "", max: formula ? 0 : 10, ...(!formula && near?.group ? { group: near.group } : {}), ...(!formula && near?.top ? { top: near.top } : {}), ...(near?.terms ? { terms: [...near.terms] } : {}) };
      if (formula) {
        const prev = D.cols.slice(0, at).map((x, i) => ({ x, i })).filter(({ x }) => !x.formula && !x.info);
        c.formula = prev.length ? fmlFromLetters(`=SUM(${L(prev[0].i)}:${L(prev[prev.length - 1].i)})`, D.cols) : "0";
      }
      D.cols.splice(at, 0, c);
      D.cur = at;
      draw(m);
      if (D.view === "sheet") m.querySelector(formula ? "#xsFx" : `[data-xname="${at}"]`)?.focus();
      else { const rows = m.querySelectorAll(".cf-col"); rows[at]?.scrollIntoView({ block: "center" }); rows[at]?.querySelector(formula ? '[data-f="formula"]' : ".cf-name")?.focus(); }
    };
    const refreshSheetNumbers = (m) => {
      // sample results and totals without drawing the table again (typing stays smooth)
      [0, 1].forEach((si) => {
        const r = sampleRow(si);
        m.querySelectorAll(`[data-xs^="${si}:"]`).forEach((el) => { const v = r.fv[el.dataset.xs.split(":")[1]]; el.textContent = v === "" || v === undefined ? "" : fmt(v); });
        const tot = m.querySelector(`[data-xstot="${si}"]`); if (tot) tot.textContent = fmt(r.total);
      });
      m.querySelector("#cfSum").innerHTML = summary();
    };
    const bind = (m) => {
      m.querySelectorAll("[data-view]").forEach((b) => b.addEventListener("click", () => {
        if (D.view === "form") { const err = read(m); if (err) { UI.toast(err, "err"); return; } }
        else D.name = m.querySelector("#cfName").value.trim() || D.name;
        D.view = App.ui.cfView = b.dataset.view;
        draw(m);
      }));
      m.querySelector(".xs-top-box")?.addEventListener("toggle", (e) => { D.topOpen = e.target.open; });
      m.querySelector("#cfFmt").addEventListener("change", (e) => {
        if (D.view === "form") read(m);
        const v = e.target.value;
        if (!v) return;
        if (v === "aksa") { const [ak, sa] = patternFor(classLevel(cls.name)); D.cols = subjectComponents(D.name, "tools", ak, sa, lang); D.toAksa = true; }
        else { D.cols = secFormatColumns(v, lang, cls.terms); D.finalAvg = !!SEC_FORMATS[v].avg; D.toAksa = false; }
        D.cur = 0; D.sel.clear(); D.showTop = D.cols.some((c) => c.top);
        draw(m);
        UI.toast(t("cfg.readyDone"));
      });
      m.querySelector("#cfAvg")?.addEventListener("change", (e) => { D.finalAvg = e.target.checked; m.querySelector("#cfSum").innerHTML = summary(); });
      m.querySelectorAll("[data-other]").forEach((x) => x.addEventListener("change", () => x.closest(".chip")?.classList.toggle("on", x.checked)));
      if (D.view === "form") {
        m.querySelector("#cfAdd").addEventListener("click", () => addCol(m, false));
        m.querySelector("#cfAddFx").addEventListener("click", () => addCol(m, true));
        m.querySelectorAll("[data-up]").forEach((b) => b.addEventListener("click", () => { read(m); const i = +b.dataset.up; [D.cols[i - 1], D.cols[i]] = [D.cols[i], D.cols[i - 1]]; draw(m); }));
        m.querySelectorAll("[data-down]").forEach((b) => b.addEventListener("click", () => { read(m); const i = +b.dataset.down; [D.cols[i + 1], D.cols[i]] = [D.cols[i], D.cols[i + 1]]; draw(m); }));
        m.querySelectorAll("[data-del]").forEach((b) => b.addEventListener("click", () => { read(m); D.cols.splice(+b.dataset.del, 1); draw(m); }));
        m.querySelectorAll('[data-f="info"], [data-f="isTotal"]').forEach((x) => x.addEventListener("change", () => { read(m); if (x.dataset.f === "isTotal" && x.checked) { const me = D.cols[+x.closest(".cf-col").dataset.i]; D.cols.forEach((c) => { if (c !== me) delete c.isTotal; }); } draw(m); }));
        m.querySelectorAll("[data-term]").forEach((x) => x.addEventListener("change", () => x.closest(".chip")?.classList.toggle("on", x.checked)));
        m.querySelectorAll('[data-f="max"], [data-f="out"], [data-term], [data-f="formula"]').forEach((x) => x.addEventListener("change", () => { const err = read(m); if (err) UI.toast(err, "err"); m.querySelector("#cfSum").innerHTML = summary(); }));
        return;
      }
      /* the table */
      const err = (msg) => { const el = m.querySelector("#xsErr"); if (el) el.textContent = msg || ""; };
      m.querySelector("#xsAdd").addEventListener("click", () => addCol(m, false));
      m.querySelector("#xsAddFx").addEventListener("click", () => addCol(m, true));
      m.querySelector("#xsTopRow").addEventListener("click", () => { D.showTop = !D.showTop; if (!D.showTop) D.cols.forEach((c) => delete c.top); draw(m); });
      m.querySelector("#xsLeft").addEventListener("click", () => { const i = D.cur; [D.cols[i - 1], D.cols[i]] = [D.cols[i], D.cols[i - 1]]; D.cur--; D.sel.clear(); draw(m); });
      m.querySelector("#xsRight").addEventListener("click", () => { const i = D.cur; [D.cols[i + 1], D.cols[i]] = [D.cols[i], D.cols[i + 1]]; D.cur++; D.sel.clear(); draw(m); });
      m.querySelector("#xsDel").addEventListener("click", () => {
        const c = D.cols[D.cur];
        const users = D.cols.filter((x) => x.formula && x.formula.includes(`{${c.id}}`));
        if (users.length) { err(t("fx.inUse", { c: users.map((x) => L(D.cols.indexOf(x))).join(", ") })); return; }
        D.cols.splice(D.cur, 1); D.cur = Math.max(0, D.cur - 1); D.sel.clear(); draw(m);
      });
      m.querySelector("#xsHead").addEventListener("click", () => {
        const idx = [...D.sel].sort((x, y) => x - y);
        UI.modal({
          title: "🏷 " + t("fx.headTitle"),
          body: `<p class="muted">${esc(t("fx.headFor", { c: idx.map(L).join(", ") }))}</p><div class="form-row"><input id="xsHeadName" class="input-lg" list="cfGroups" value="${esc(D.cols[idx[0]].group || "")}" /></div>
            ${D.showTop ? `<label class="check"><input type="checkbox" id="xsHeadTop"/> ${esc(t("fx.asTop"))}</label>` : ""}`,
          actions: [{ label: t("cancel"), cls: "btn-ghost" }, { label: t("save"), cls: "btn-primary", onClick: (w) => {
            const v = w.querySelector("#xsHeadName").value.trim();
            const key = w.querySelector("#xsHeadTop")?.checked ? "top" : "group";
            // the picked columns go next to each other under the heading
            const picked = idx.map((i) => D.cols[i]);
            const first = idx[0];
            D.cols = D.cols.filter((c) => !picked.includes(c));
            D.cols.splice(Math.min(first, D.cols.length), 0, ...picked);
            for (const c of picked) { if (v) c[key] = v; else delete c[key]; }
            D.sel.clear(); D.cur = first; draw(m);
          } }],
        });
      });
      m.querySelectorAll("[data-xcol]").forEach((th) => th.addEventListener("click", () => {
        const i = +th.dataset.xcol;
        D.sel.has(i) ? D.sel.delete(i) : D.sel.add(i);
        D.cur = i;
        draw(m);
      }));
      m.querySelectorAll("[data-xname]").forEach((x) => {
        x.addEventListener("focus", () => { if (D.cur !== +x.dataset.xname) { D.cur = +x.dataset.xname; const v = x.selectionStart; draw(m); const n = m.querySelector(`[data-xname="${D.cur}"]`); n.focus(); try { n.setSelectionRange(v, v); } catch (e) { /* */ } } });
        x.addEventListener("input", () => { D.cols[+x.dataset.xname].name = x.value; });
      });
      m.querySelectorAll("[data-xmax]").forEach((x) => x.addEventListener("change", () => { D.cols[+x.dataset.xmax].max = +x.value || 0; draw(m); }));
      m.querySelectorAll("[data-xh]").forEach((x) => x.addEventListener("change", () => {
        // a heading cell covers its columns: renaming it renames them all
        const i = +x.dataset.i, n = +x.dataset.n, key = x.dataset.xh, v = x.value.trim();
        for (let k = i; k < i + n; k++) { if (v) D.cols[k][key] = v; else delete D.cols[k][key]; }
        draw(m);
      }));
      m.querySelectorAll("[data-xsample]").forEach((x) => x.addEventListener("input", () => {
        const [si, id] = x.dataset.xsample.split(":");
        D.sample[+si][id] = x.value.trim() === "" ? "" : x.value.replace(/[०-९]/g, (d) => "०१२३४५६७८९".indexOf(d));
        refreshSheetNumbers(m);
      }));
      const fxIn = m.querySelector("#xsFx");
      const applyFx = () => {
        const c = D.cols[D.cur];
        if (!c) return;
        const v = fxIn.value.trim();
        if (!v || v === "=") {
          if (c.formula) { delete c.formula; delete c.isTotal; c.max = c.max || 10; draw(m); }
          return;
        }
        if (!v.startsWith("=") && !c.formula) { err(t("fx.startEq")); return; }
        try {
          const f = fmlFromLetters(v, D.cols);
          if (f.includes(`{${c.id}}`)) throw new Error(t("fx.self"));
          c.formula = f; delete c.info; delete c.out; c.max = 0;
          err("");
          draw(m);
        } catch (e) { err(`${L(D.cur)}: ${e.message}`); }
      };
      fxIn.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); applyFx(); } });
      fxIn.addEventListener("change", applyFx);
      m.querySelector("#xsTot").addEventListener("change", (e) => { const c = D.cols[D.cur]; D.cols.forEach((x) => delete x.isTotal); if (e.target.checked && c.formula) c.isTotal = true; draw(m); });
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
            const ferr = D.view === "form" ? read(m) : ((D.name = m.querySelector("#cfName").value.trim() || D.name), "");
            if (D.view === "sheet") { D.finalAvg = m.querySelector("#cfAvg") ? m.querySelector("#cfAvg").checked : D.finalAvg; D.others = new Set([...m.querySelectorAll("[data-other]:checked")].map((x) => x.dataset.other)); }
            const err = ferr || Columns.check(D.cols);
            if (err) { UI.toast(err, "err"); return false; }
            const apply = () => Columns.save(cls, sub, D, otherClasses.filter((c) => D.others.has(c.id)));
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
    if (cols.some((c) => !c.info && !c.formula && !(c.max > 0))) return t("cfg.errMax");
    if (!cols.some((c) => !c.info && !c.formula)) return t("cfg.errAllInfo");
    for (const [i, c] of cols.entries()) {
      if (!c.formula) continue;
      try { parseFormula(c.formula, cols); } catch (e) { return `${colLetter(i)}: ${e.message}`; }
      // a formula must not use itself (also through other formulas)
      const seen = new Set();
      const walk = (id) => { if (id === c.id && seen.size) return true; if (seen.has(id)) return false; seen.add(id); const x = cols.find((k) => k.id === id); if (!x?.formula) return false; return fmlRefs(parseFormula(x.formula, cols), cols).some(walk); };
      if (fmlRefs(parseFormula(c.formula, cols), cols).some(walk)) return `${colLetter(i)}: ${t("fx.self")}`;
    }
    if (cols.filter((c) => c.isTotal).length > 1) return t("fx.oneTotal");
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
        if (!c || c.formula) removed++; // gone, or now worked out by a formula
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
      const ids = new Set(s.components.filter((x) => !x.formula).map((x) => x.id));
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
    // heading totals are added by the app – unless the teacher writes their own formulas
    const own = sub.components.some((c) => c.formula);
    for (const b of out) b.total = !own && !!b.group && b.comps.filter((c) => !c.info).length >= 2;
    return out;
  },
  /** table description for screen / print / Excel; terms = [one सत्र] or every सत्र (वार्षिक) */
  spec(cls, sub, rows, terms) {
    const lang = currentLang();
    const L = Columns.letters(lang);
    const year = terms.length > 1;
    const used = terms.filter((tm) => compsFor(sub, tm.id).length);
    // 1. every column with its heading path: [second heading, heading, name, (typed | रूपांतर)]
    const layout = [];
    const termSpans = [];
    used.forEach((tm, ti) => {
      const letter = L[cls.terms.indexOf(tm)] || "";
      const start = layout.length;
      for (const b of Columns.blocks(sub, tm.id)) {
        for (const c of b.comps) {
          const base = [c.top || null, c.group || null];
          if (c.formula) layout.push({ kind: "fml", c, tm, path: [...base, c.name, null], max: fmlMax(sub, c) });
          else if (isConverted(c)) {
            layout.push({ kind: "comp", c, tm, path: [...base, c.name, t("cfg.typed")], max: c.max });
            layout.push({ kind: "conv", c, tm, path: [...base, c.name, t("cfg.conv", { n: fmt(compOut(c)) })], max: compOut(c) });
          } else layout.push({ kind: "comp", c, tm, path: [...base, c.name, null], max: c.info ? "" : c.max });
        }
        if (b.total) layout.push({ kind: "gtot", g: b.group, comps: b.comps, tm, path: [b.comps[0].top || null, b.group, t("total"), null], max: b.comps.filter((c) => !c.info && !c.formula).reduce((a, c) => a + compOut(c), 0) });
      }
      if (!totalFormula(sub, tm.id)) layout.push({ kind: "ttot", tm, path: [year ? `${t("total")} (${letter})` : t("total"), null, null, null], max: subjectMax(sub, tm.id), all: true });
      termSpans.push({ tm, ti, n: layout.length - start, text: year ? `${tm.name} (${letter})` : `${sub.name} – ${tm.name}` });
    });
    // 2. heading rows: drop levels nobody uses; a label reaches down to the next label of its column
    const P = layout.map((x) => x.path);
    const levels = [0, 1, 2, 3].filter((lv) => P.some((p) => p[lv]));
    const D = Math.max(levels.length, 1);
    const cellsOf = P.map((p) => {
      const labs = levels.map((lv, k) => (p[lv] ? { k, text: p[lv] } : null)).filter(Boolean);
      return labs.map((x, i) => ({ text: x.text, r0: i === 0 ? 0 : x.k, r1: i + 1 < labs.length ? labs[i + 1].k - 1 : D - 1 }));
    });
    const above = (j, r) => cellsOf[j].filter((c) => c.r1 < r).map((c) => c.text).join("|");
    const head = Array.from({ length: D + 2 }, () => []);
    head[0].push({ t: t("fmt.no"), rs: D + 2 }, { t: t("fmt.studentNameOne"), rs: D + 2, c: "left name-h" });
    termSpans.forEach((s2) => head[0].push({ t: s2.text, cs: s2.n, c: `sub-h band-${s2.ti % 6}` }));
    const bandOf = (j) => { let n = 0; for (const s2 of termSpans) { if (j < n + s2.n) return ` band-${s2.ti % 6}`; n += s2.n; } return ""; };
    for (let r = 0; r < D; r++) {
      for (let j = 0; j < layout.length; ) {
        const cell = cellsOf[j].find((c) => c.r0 === r);
        if (!cell) { j++; continue; }
        let k = j + 1;
        while (k < layout.length && bandOf(k) === bandOf(j)) {
          const o = cellsOf[k].find((c) => c.r0 === r);
          if (!o || o.text !== cell.text || o.r1 !== cell.r1 || above(k, r) !== above(j, r) || cell.r1 === D - 1) break;
          k++;
        }
        const x = layout[j];
        const bottom = cell.r1 === D - 1 && k - j === 1;
        head[1 + r].push({ t: cell.text, rs: cell.r1 - cell.r0 + 1, cs: k - j,
          c: (bottom ? "rot" : "") + bandOf(j) + (x.kind === "conv" && bottom ? " conv-h" : "") + (x.kind === "fml" && bottom ? " fml-h" : "") + ((x.kind === "gtot" || x.kind === "ttot") && bottom ? " tot-h" : "") + (x.all ? " all-h" : "") + (x.c?.info ? " info-h" : "") });
        j = k;
      }
    }
    for (let j = 0; j < layout.length; j++) head[D + 1].push({ t: layout[j].max ?? "", c: "max" + bandOf(j) });
    // 3. after the सत्र: (अ+ब), सरासरी, श्रेणी
    const yMax = used.reduce((a, tm) => a + subjectMax(sub, tm.id), 0);
    const avg = year && sub.finalAvg !== false && used.length > 1;
    if (year) {
      layout.push({ kind: "ytot" });
      head[0].push({ t: `${t("total")} (${used.map((tm) => L[cls.terms.indexOf(tm)]).join("+")})`, rs: D + 1, c: "rot all-h" });
      head[D + 1].push({ t: yMax, c: "max" });
      if (avg) {
        layout.push({ kind: "avg" });
        head[0].push({ t: t("cfg.avg"), rs: D + 1, c: "rot all-h" });
        head[D + 1].push({ t: Math.round((yMax / used.length) * 100) / 100, c: "max" });
      }
    }
    layout.push({ kind: "grade" });
    head[0].push({ t: t("grade"), rs: D + 2, c: "rot gr-h" });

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
        } else if (x.kind === "conv") cells.push({ t: partValue(x.c, sr.comps[x.c.id]) ?? "", c: "conv", k: `cv:${x.tm.id}:${x.c.id}` });
        else if (x.kind === "fml") cells.push({ t: sr.comps[x.c.id] ?? "", c: "fml" + (x.c.isTotal ? " tot all" : ""), k: `f:${x.tm.id}:${x.c.id}` });
        else if (x.kind === "gtot") cells.push({ t: sr.cgroups?.[x.g] ?? "", c: "tot", k: `g:${x.tm.id}:${x.g}` });
        else if (x.kind === "ttot") cells.push({ t: sr.entered ? sr.total : "", c: "tot all", k: `t:${x.tm.id}` });
        else if (x.kind === "ytot") cells.push({ t: yAny ? yTot : "", c: "tot all", k: "y" });
        else if (x.kind === "avg") cells.push({ t: yAny ? round2(yTot / used.length) : "", c: "tot all", k: "avg" });
        else if (x.kind === "grade") {
          const sr1 = used.length === 1 ? r.terms[used[0].id].subjects[sub.id] : null;
          cells.push({ t: sr1 ? sr1.grade : yGrade, c: "gr", k: "grade" });
        }
      }
      return { cells, sid: r.student.id };
    });
    return { head, body, nameCol: 1, layout, used, yMax, avg };
  },

  /** a saved formula ({id}) as an Excel formula for one row; empty when nothing is typed */
  toExcel(f, comps, cellOf) {
    const tree = parseFormula(f, comps);
    const refs = [...new Set(fmlRefs(tree, comps))].map(cellOf);
    const w = (n) => {
      if (n.t === "n") return String(n.v);
      if (n.t === "r") return `N(${cellOf(n.id)})`;
      if (n.t === "rg") return fmlRefs(n, comps).map((id) => `N(${cellOf(id)})`).join(",");
      if (n.t === "neg") return `-(${w(n.x)})`;
      if (n.t === "op") return n.o === "/" ? `IF((${w(n.r)})=0,0,(${w(n.l)})/(${w(n.r)}))` : `(${w(n.l)}${n.o}${w(n.r)})`;
      if (n.t === "f") return `${n.name}(${n.args.map(w).join(",")})`;
      return "0";
    };
    const body = `ROUND(${w(tree)},2)`;
    return refs.length ? `IF(COUNTA(${refs.join(",")})=0,"",${body})` : body;
  },

  /** one Excel sheet in the school's format, with formulas (totals, रूपांतर, सरासरी, श्रेणी) */
  addSheet(wb, cls, sub, rows, terms, name) {
    const sp = Columns.spec(cls, sub, rows, terms);
    const width = 2 + sp.layout.length;
    const H = sp.head.length; // heading rows (start at row 4)
    const ws = wb.addWorksheet(name, { views: [{ state: "frozen", xSplit: 2, ySplit: 3 + H }] });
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
    ws.getRow(3 + H - 1).height = 90;
    // the students: typed marks as numbers, everything else as formulas
    const colOf = new Map(sp.layout.map((x, i) => [x, 3 + i]));
    // the सत्र total: the एकूण column, or the formula column marked "एकूण"
    const termTotCol = new Map(sp.layout.filter((x) => x.kind === "ttot" || (x.kind === "fml" && x.c.isTotal)).map((x) => [x.tm.id, colOf.get(x)]));
    const maxOf = (x) => (x.kind === "ttot" || x.kind === "fml" ? subjectMax(sub, x.tm.id) : sp.yMax);
    let r = 3 + H + 1;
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
        else if (x.kind === "ttot") { v = { formula: XL.sumFormula(compsCols(compsFor(sub, x.tm.id).filter((c) => !c.formula))), result: res }; o = { bold: true, thick: true }; }
        else if (x.kind === "fml") {
          // the teacher's formula, with this row's cells
          const cellOf = (id) => { const y = sp.layout.find((z) => (z.kind === "comp" || z.kind === "fml") && z.c.id === id && z.tm === x.tm); return y ? ref(y) : "0"; };
          v = { formula: Columns.toExcel(x.c.formula, sub.components, cellOf), result: res };
          o = x.c.isTotal ? { bold: true, thick: true } : {};
        }
        else if (x.kind === "ytot") { v = { formula: XL.sumFormula([...termTotCol.values()].map((c) => XL.ref(r, c))), result: res }; o = { bold: true, thick: true }; }
        else if (x.kind === "avg") { const yc = XL.ref(r, colOf.get(sp.layout.find((y) => y.kind === "ytot"))); v = { formula: `IF(${yc}="","",ROUND(${yc}/${sp.used.length},2))`, result: res }; o = { bold: true }; }
        else if (x.kind === "grade") {
          const src = sp.layout.find((y) => y.kind === "ytot") || sp.layout.find((y) => y.kind === "ttot") || sp.layout.find((y) => y.kind === "fml" && y.c.isTotal);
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
    XL.pageSetup(ws, { landscape: width > 14, titleRows: `4:${3 + H}` });
    return ws;
  },
};
