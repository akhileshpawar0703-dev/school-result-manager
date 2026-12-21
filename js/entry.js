/* Simplified marks entry:
 *   1. choose class   2. choose subject   3. choose a way:
 *      - One by one: the screen shows each Roll No, type the mark, press Enter -> next roll
 *      - Upload file: PDF / Excel / CSV containing "Roll No  Marks"
 *      - Scan photo (OCR page)       - All subjects table (spreadsheet grid)
 */

const Entry = {
  state() {
    return (App.ui.entry = App.ui.entry || { mode: null, subjectId: null, termId: null, compId: null, idx: 0, onlyEmpty: false, speak: false });
  },
  /** the column being entered: subject + सत्र + part (आकारिक / संकलित) */
  subject(cls) {
    const e = Entry.state();
    const sub = cls.subjects.find((s) => s.id === e.subjectId);
    if (!sub) return null;
    if (!cls.terms.some((tm) => tm.id === e.termId)) e.termId = cls.terms[0]?.id;
    if (!sub.components.some((c) => c.id === e.compId)) e.compId = sub.components[0]?.id;
    return getColumn(cls, colKey(e.termId, sub.id, e.compId));
  },
  progress(cls, col) {
    let filled = 0;
    for (const st of cls.students) {
      const v = cls.marks[st.id]?.[col.id];
      if (v !== undefined && v !== "") filled++;
    }
    return filled;
  },
  /** students with every part of a subject filled for a term */
  subjectProgress(cls, sub, termId) {
    let n = 0;
    for (const st of cls.students) {
      const m = cls.marks[st.id] || {};
      if (sub.components.every((c) => (m[colKey(termId, sub.id, c.id)] ?? "") !== "")) n++;
    }
    return n;
  },
};

function viewMarks(root, cls) {
  const e = Entry.state();
  if (e.subjectId && !mySubjectsOf(cls).some((s) => s.id === e.subjectId)) { e.subjectId = null; e.mode = null; }
  if (!cls.subjects.length || !cls.students.length) {
    root.innerHTML = `<div class="page-head"><h2>${esc(t("nav.marks"))}</h2></div>
      <div class="card empty big">✍️<p>${esc(!cls.subjects.length ? t("step2") : t("noStudents"))}</p>
      ${!cls.subjects.length ? `<button class="btn btn-primary" id="editCls">${esc(t("editClass"))}</button>` : `<a class="btn btn-primary" href="#students">${esc(t("addStudent"))}</a>`}</div>`;
    root.querySelector("#editCls")?.addEventListener("click", () => openClassModal(cls));
    return;
  }
  if (e.mode === "table" && App.ui.tableSubject && mySubjectsOf(cls).some((x) => x.id === App.ui.tableSubject)) return viewEvalEntry(root, cls);
  if (e.mode === "table") return viewMarksTable(root, cls);
  if (e.mode === "roll" && Entry.subject(cls)) return viewRollEntry(root, cls);
  if (e.mode === "upload" && Entry.subject(cls)) return viewUpload(root, cls);
  e.mode = null;
  viewEntryHub(root, cls);
}

/* ---------- hub ---------- */
function viewEntryHub(root, cls) {
  const s = App.state;
  const e = Entry.state();
  const col = Entry.subject(cls);
  const sub = col?.subject || null;
  const total = cls.students.length;
  const subjects = mySubjectsOf(cls);
  const termId = e.termId || cls.terms[0].id;
  root.innerHTML = `
    <div class="page-head">
      <div><h2>${esc(t("nav.marks"))}</h2><p class="muted">${esc(t("entry.intro"))}</p></div>
      <button class="btn btn-ghost" id="hubHelp">❓ ${esc(t("help"))}</button>
    </div>
    ${roleAskHtml(cls)}

    <section class="card hub-step">
      <div class="hub-num">1</div>
      <div class="grow">
        <div class="row space wrap"><h3>${esc(t("entry.chooseClass"))}</h3><a href="#me" class="btn btn-ghost btn-sm" id="hubMe">✏️ ${esc(t("me.change"))}</a></div>
        <div class="me-classes">
          ${[...myClasses(), ...(cls.notMine ? [cls] : [])].map((c) => `<button class="me-class ${c.id === cls.id ? "on" : ""}" data-cls="${c.id}"><b>${esc(c.name)}${c.division ? " – " + esc(c.division) : ""}</b><small>${c.roleSet ? esc(roleText(c)) : "❓ " + esc(t("me.notAsked"))}</small></button>`).join("")}
        </div>
      </div>
    </section>

    <section class="card hub-step">
      <div class="hub-num">2</div>
      <div class="grow">
        <h3>${esc(t("entry.chooseTerm"))}</h3>
        <div class="seg seg-lg">${cls.terms.map((tm) => `<button data-term="${tm.id}" class="${tm.id === termId ? "active" : ""}">${esc(tm.name)}</button>`).join("")}</div>
      </div>
    </section>

    <section class="card hub-step">
      <div class="hub-num">3</div>
      <div class="grow">
        <h3>${esc(t("entry.chooseSubject"))}</h3>
        <div class="subj-grid">
          ${subjects.map((x) => {
            const n = Entry.subjectProgress(cls, x, termId);
            return `<button class="subj-card ${x.id === e.subjectId ? "active" : ""}" data-subj="${x.id}">
              <b>${esc(x.name)}</b>
              <small>${partGroups(x).map((c) => `${esc(c.name)} ${fmt(c.max)}`).join(" + ")}</small>
              <span class="mini-prog"><i style="width:${total ? (n / total) * 100 : 0}%"></i></span>
              <small>${fmt(n)} / ${fmt(total)} ${esc(t("entry.done"))}</small>
            </button>`;
          }).join("")}
        </div>
        ${isClassTeacher(cls) && App.state.settings.evalMode !== "aksa" && !cls.subjects.some(hasTools) ? `<p class="note small mt">💡 ${esc(t("fmt.switchHint"))} <button class="btn btn-ghost btn-sm" id="toTools">⚙️ ${esc(t("editClass"))}</button></p>` : ""}
        ${sub && sub.components.length > 1 ? `
        <h3 class="mt">${esc(t("entry.choosePart"))} – <span class="accent">${esc(sub.name)}</span></h3>
        <div class="seg seg-lg">${sub.components.map((c) => {
          const n = Entry.progress(cls, getColumn(cls, colKey(termId, sub.id, c.id)));
          return `<button data-comp="${c.id}" class="${c.id === e.compId ? "active" : ""}">${esc(c.name)} <small>(${fmt(c.max)}) · ${fmt(n)}/${fmt(total)}</small></button>`;
        }).join("")}</div>` : ""}
      </div>
    </section>

    <section class="card hub-step ${col ? "" : "locked"}">
      <div class="hub-num">4</div>
      <div class="grow">
        <h3>${esc(t("entry.chooseWay"))}${col ? ` – <span class="accent">${esc(col.name)}</span> <small class="muted">/ ${fmt(col.max)}</small>` : ""}</h3>
        ${col ? "" : `<p class="muted">👆 ${esc(t("entry.pickFirst"))}</p>`}
        <div class="way-grid">
          ${sub && sub.components.length > 1 ? `<button class="way-card way-main" data-way="sheet"><span>📋</span><div><b>${esc(t("fmt.waySheet"))}</b><small>${esc(t("fmt.waySheetHelp", { s: sub.name, n: fmt(sub.components.length) }))}</small></div></button>` : ""}
          <button class="way-card" data-way="roll" ${col ? "" : "disabled"}><span>⌨️</span><div><b>${esc(t("entry.wayRoll"))}</b><small>${esc(t("entry.wayRollHelp"))}</small></div></button>
          <button class="way-card" data-way="upload" ${col ? "" : "disabled"}><span>📄</span><div><b>${esc(t("entry.wayUpload"))}</b><small>${esc(t("entry.wayUploadHelp"))}</small></div></button>
          <button class="way-card" data-way="scan" ${col ? "" : "disabled"}><span>📷</span><div><b>${esc(t("entry.wayScan"))}</b><small>${esc(t("entry.wayScanHelp"))}</small></div></button>
        </div>
        <button class="btn btn-ghost btn-sm mt" data-way="table">📊 ${esc(t("entry.wayTable"))}</button>
      </div>
    </section>`;

  root.querySelector("#hubHelp").addEventListener("click", openHelp);
  root.querySelector("#toTools")?.addEventListener("click", () => openClassModal(cls));
  bindRoleAsk(root, cls);
  root.querySelector("#hubMe").addEventListener("click", () => (App.ui.me = null));
  root.querySelectorAll("[data-cls]").forEach((b) => b.addEventListener("click", () => {
    App.state.activeClassId = b.dataset.cls;
    App.clearSel();
    e.subjectId = null;
    App.save();
    App.render();
  }));
  root.querySelector("#hubClass")?.addEventListener("change", (ev) => {
    App.state.activeClassId = ev.target.value;
    App.clearSel();
    e.subjectId = null;
    App.save();
    App.render();
  });
  root.querySelectorAll("[data-term]").forEach((b) => b.addEventListener("click", () => { e.termId = b.dataset.term; App.render(); }));
  root.querySelectorAll("[data-comp]").forEach((b) => b.addEventListener("click", () => {
    e.compId = b.dataset.comp;
    App.render();
    setTimeout(() => document.querySelector(".way-grid")?.scrollIntoView({ behavior: "smooth", block: "center" }), 50);
  }));
  root.querySelectorAll("[data-subj]").forEach((b) => b.addEventListener("click", () => {
    e.subjectId = b.dataset.subj;
    e.termId = termId;
    // first part that still has empty marks
    const sb = cls.subjects.find((x) => x.id === e.subjectId);
    const firstEmpty = sb.components.find((c) => Entry.progress(cls, getColumn(cls, colKey(termId, sb.id, c.id))) < total);
    e.compId = (firstEmpty || sb.components[0]).id;
    App.render();
    setTimeout(() => document.querySelector(sb.components.length > 1 ? "[data-comp]" : ".way-grid")?.scrollIntoView({ behavior: "smooth", block: "center" }), 50);
  }));
  root.querySelectorAll("[data-way]").forEach((b) => b.addEventListener("click", () => {
    const way = b.dataset.way;
    if (way === "sheet") return openEvalEntry(cls, sub.id, termId);
    if (way === "scan") {
      App.ui.ocrTerm = e.termId;
      App.ui.ocrCols = [col.id];
      location.hash = "#ocr";
      return;
    }
    e.mode = way;
    if (way === "table") { App.ui.tableTerm = termId; App.ui.tableSubject = null; }
    if (way === "roll") startRollEntry(cls);
    App.render();
    window.scrollTo(0, 0);
  }));
}

/* ---------- one by one (roll by roll) ---------- */
function rollOrder(cls, sub, onlyEmpty) {
  return [...cls.students].sort(sortByRoll)
    .filter((st) => !onlyEmpty || (cls.marks[st.id]?.[sub.id] ?? "") === "")
    .map((st) => st.id);
}

function startRollEntry(cls) {
  const e = Entry.state();
  const sub = Entry.subject(cls);
  e.order = rollOrder(cls, sub, e.onlyEmpty);
  // start at the first student without marks
  const first = e.order.findIndex((id) => (cls.marks[id]?.[sub.id] ?? "") === "");
  e.idx = first >= 0 ? first : 0;
  e.finished = false;
}

function viewRollEntry(root, cls) {
  const e = Entry.state();
  const sub = Entry.subject(cls);
  if (!e.order || e.order.some((id) => !cls.students.find((s) => s.id === id))) startRollEntry(cls);
  if (!e.order.length) { e.finished = true; }
  if (e.finished) return viewRollSummary(root, cls, sub);

  const byId = new Map(cls.students.map((s) => [s.id, s]));
  root.innerHTML = `
    <div class="re-top">
      <button class="btn btn-ghost" id="reBack">← ${esc(t("entry.menu"))}</button>
      <div class="re-title"><b>${esc(sub.name)}</b><span class="muted">${esc(classLabel(cls))} · ${esc(t("outOf"))} ${fmt(sub.max)}</span></div>
      <label class="check small"><input type="checkbox" id="reSpeak" ${e.speak ? "checked" : ""}/> 🔊 ${esc(t("entry.speak"))}</label>
    </div>
    <div class="re-progress"><div id="reBar"></div></div>
    <div class="re-count muted" id="reCount"></div>

    <form class="re-card" id="reForm" autocomplete="off">
      <div class="re-roll-label">${esc(t("rollNo"))}</div>
      <div class="re-roll" id="reRoll"></div>
      <div class="re-name" id="reName"></div>
      <div class="re-input-row">
        <input id="reInput" class="re-input" inputmode="decimal" enterkeyhint="next" autocomplete="off" aria-label="${esc(t("entry.typeMark"))}" />
        <span class="re-max">/ ${fmt(sub.max)}</span>
      </div>
      <div class="re-msg" id="reMsg">${esc(t("entry.pressEnter"))}</div>
      <div class="re-actions">
        <button type="button" class="btn btn-ghost btn-lg" id="rePrev">← ${esc(t("entry.prev"))}</button>
        <button type="button" class="btn btn-warn btn-lg" id="reAB">AB ${esc(t("entry.absent"))}</button>
        <button type="button" class="btn btn-ghost btn-lg" id="reSkip">${esc(t("entry.skip"))} →</button>
        <button type="submit" class="btn btn-primary btn-lg re-next">${esc(t("entry.saveNext"))} ✓</button>
      </div>
    </form>

    <div class="card">
      <div class="row space wrap"><b>${esc(t("entry.allRolls"))}</b>
        <label class="check small"><input type="checkbox" id="reOnlyEmpty" ${e.onlyEmpty ? "checked" : ""}/> ${esc(t("entry.onlyEmpty"))}</label></div>
      <div class="re-strip" id="reStrip">
        ${e.order.map((id, i) => `<button type="button" class="re-chip" data-i="${i}" title="${esc(stName(byId.get(id)))}">${fmt(byId.get(id)?.roll ?? "")}</button>`).join("")}
      </div>
      <div class="legend"><span class="sw chip-done"></span>${esc(t("entry.legendDone"))} <span class="sw chip-ab"></span>${esc(t("absent"))} <span class="sw chip-empty"></span>${esc(t("entry.legendEmpty"))}</div>
    </div>`;

  const input = root.querySelector("#reInput");
  const msg = root.querySelector("#reMsg");

  const show = () => {
    const id = e.order[e.idx];
    const st = byId.get(id);
    const v = cls.marks[id]?.[sub.id];
    root.querySelector("#reRoll").textContent = fmt(st.roll);
    root.querySelector("#reName").textContent = stName(st);
    input.value = v === undefined ? "" : v;
    input.classList.remove("bad");
    msg.className = "re-msg";
    msg.textContent = v === undefined ? t("entry.pressEnter") : t("entry.already", { v: fmt(v) });
    const done = e.order.filter((sid) => (cls.marks[sid]?.[sub.id] ?? "") !== "").length;
    root.querySelector("#reBar").style.width = `${(done / e.order.length) * 100}%`;
    root.querySelector("#reCount").textContent = t("entry.count", { i: fmt(e.idx + 1), n: fmt(e.order.length), d: fmt(done) });
    root.querySelectorAll(".re-chip").forEach((c) => {
      const sid = e.order[+c.dataset.i];
      const val = cls.marks[sid]?.[sub.id];
      c.className = "re-chip" + (val === "AB" ? " ab" : val !== undefined && val !== "" ? " done" : "") + (+c.dataset.i === e.idx ? " current" : "");
    });
    root.querySelector(".re-chip.current")?.scrollIntoView({ block: "nearest", inline: "center" });
    root.querySelector(".re-card").classList.remove("pop");
    void root.querySelector(".re-card").offsetWidth;
    root.querySelector(".re-card").classList.add("pop");
    input.focus();
    input.select();
    if (e.speak) UI.speak(`${t("rollNo")} ${st.roll}`);
  };

  const go = (i) => {
    if (i >= e.order.length) { e.finished = true; return viewRollEntry(root, cls); }
    e.idx = Math.max(0, i);
    show();
  };

  const save = (raw) => {
    const id = e.order[e.idx];
    const v = parseMark(raw);
    if (v === null) return error(t("entry.notNumber"));
    if (typeof v === "number" && v > sub.max) return error(t("entry.overMax", { m: fmt(sub.max) }));
    if (v === "") return true; // empty = leave as it is
    const cur = cls.marks[id]?.[sub.id];
    if (cur !== v) {
      App.pushUndo(cls);
      cls.marks[id] = cls.marks[id] || {};
      cls.marks[id][sub.id] = v;
      App.save();
    }
    return true;
  };
  const error = (text) => {
    input.classList.add("bad");
    msg.className = "re-msg err";
    msg.textContent = "⚠️ " + text;
    root.querySelector(".re-card").classList.remove("shake");
    void root.querySelector(".re-card").offsetWidth;
    root.querySelector(".re-card").classList.add("shake");
    if (navigator.vibrate) navigator.vibrate(150);
    input.focus();
    input.select();
    return false;
  };

  root.querySelector("#reForm").addEventListener("submit", (ev) => {
    ev.preventDefault();
    if (save(input.value)) go(e.idx + 1);
  });
  input.addEventListener("keydown", (ev) => {
    if (ev.key === "ArrowUp" || (ev.key === "Enter" && ev.shiftKey)) { ev.preventDefault(); go(e.idx - 1); }
    else if (ev.key === "ArrowDown") { ev.preventDefault(); go(e.idx + 1); }
    else if (ev.key === "Escape") { e.mode = null; App.render(); }
  });
  input.addEventListener("input", () => {
    if (/^[aA]$/.test(input.value)) input.value = "AB";
    const v = parseMark(input.value);
    input.classList.toggle("bad", v === null || (typeof v === "number" && v > sub.max));
  });
  root.querySelector("#reAB").addEventListener("click", () => { if (save("AB")) go(e.idx + 1); });
  root.querySelector("#reSkip").addEventListener("click", () => go(e.idx + 1));
  root.querySelector("#rePrev").addEventListener("click", () => go(e.idx - 1));
  root.querySelector("#reBack").addEventListener("click", () => { e.mode = null; App.render(); });
  root.querySelector("#reSpeak").addEventListener("change", (ev) => { e.speak = ev.target.checked; input.focus(); });
  root.querySelector("#reOnlyEmpty").addEventListener("change", (ev) => {
    e.onlyEmpty = ev.target.checked;
    startRollEntry(cls);
    App.render();
  });
  root.querySelectorAll(".re-chip").forEach((c) => c.addEventListener("click", () => go(+c.dataset.i)));
  show();
}

function viewRollSummary(root, cls, sub) {
  const e = Entry.state();
  const rows = [...cls.students].sort(sortByRoll);
  const empty = rows.filter((st) => (cls.marks[st.id]?.[sub.id] ?? "") === "");
  const ab = rows.filter((st) => cls.marks[st.id]?.[sub.id] === "AB");
  const done = rows.length - empty.length;
  root.innerHTML = `
    <div class="card re-summary">
      <div class="empty big">${empty.length ? "📝" : "🎉"}<h2>${esc(empty.length ? t("entry.almost") : t("entry.allDone"))}</h2>
      <p>${esc(sub.name)} · ${esc(classLabel(cls))}</p></div>
      <div class="stats">
        <div class="stat stat-green"><div class="stat-label">${esc(t("entry.legendDone"))}</div><div class="stat-val">${fmt(done)}</div></div>
        <div class="stat"><div class="stat-label">${esc(t("absent"))}</div><div class="stat-val">${fmt(ab.length)}</div></div>
        <div class="stat stat-red"><div class="stat-label">${esc(t("entry.legendEmpty"))}</div><div class="stat-val">${fmt(empty.length)}</div></div>
      </div>
      ${empty.length ? `<p><b>${esc(t("entry.emptyList"))}</b> ${empty.map((st) => fmt(st.roll)).join(", ")}</p>` : ""}
      <div class="row gap wrap center-row">
        ${empty.length ? `<button class="btn btn-primary btn-lg" id="sumFill">✍️ ${esc(t("entry.fillEmpty"))}</button>` : ""}
        <button class="btn btn-ghost btn-lg" id="sumAgain">↺ ${esc(t("entry.checkAgain"))}</button>
        <button class="btn btn-ghost btn-lg" id="sumMenu">${esc(t("entry.otherSubject"))}</button>
        <a class="btn btn-success btn-lg" href="#results">📊 ${esc(t("nav.results"))}</a>
      </div>
    </div>`;
  root.querySelector("#sumFill")?.addEventListener("click", () => { e.onlyEmpty = true; startRollEntry(cls); App.render(); });
  root.querySelector("#sumAgain").addEventListener("click", () => { e.onlyEmpty = false; startRollEntry(cls); e.idx = 0; App.render(); });
  root.querySelector("#sumMenu").addEventListener("click", () => { e.mode = null; App.render(); });
}

/* ---------- upload a file of roll numbers and marks ---------- */
const MarksImport = {
  rollAliases: ["roll", "roll no", "rollno", "roll number", "r no", "rno", "हजेरी क्र", "हजेरी क्रमांक", "हजेरी", "अ क्र", "क्रमांक"],
  markAliases: ["marks", "mark", "obtained", "marks obtained", "score", "गुण", "मिळालेले गुण", "प्राप्त गुण"],

  /** Returns [{roll, value, conf?}] */
  async parse(file, sub, onProgress) {
    const name = file.name.toLowerCase();
    if (name.endsWith(".pdf") || file.type === "application/pdf") return MarksImport.parsePdf(file, sub, onProgress);
    if (/\.(txt)$/.test(name)) return MarksImport.fromLines((await file.text()).split(/\r?\n/).map((l) => l.split(/[\s,;\t]+/)));
    await loadXLSX();
    const wb = XLSX.read(await file.arrayBuffer(), { type: "array" });
    let out = [];
    for (const sn of wb.SheetNames) {
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[sn], { header: 1, defval: "", raw: false });
      out = out.concat(MarksImport.fromSheet(rows, sub));
    }
    return out;
  },

  /** Table with headers: Roll No | ... | Marks (or the subject name). Several Roll/Marks blocks side by side also work. */
  fromSheet(rows, sub) {
    const norm = (h) => normHeader(h);
    const names = [sub.name, sub.short, sub.subject?.name, sub.comp?.name].filter(Boolean).map(norm);
    let hi = -1, pairs = [];
    for (let i = 0; i < Math.min(rows.length, 15); i++) {
      const h = rows[i].map(norm);
      const rollCols = h.map((x, k) => (MarksImport.rollAliases.includes(x) ? k : -1)).filter((k) => k >= 0);
      if (!rollCols.length) continue;
      const markCols = h.map((x, k) => (names.includes(x) || MarksImport.markAliases.includes(x) || names.some((n) => x.startsWith(n + " ")) ? k : -1)).filter((k) => k >= 0);
      pairs = rollCols.map((rc, j) => {
        const next = rollCols[j + 1] ?? Infinity;
        const mc = markCols.find((k) => k > rc && k < next);
        if (mc !== undefined) return [rc, mc];
        // no marks header: the first column after Roll No (skipping names) that holds numbers
        for (let k = rc + 1; k < Math.min(next, h.length); k++) {
          const nums = rows.slice(i + 1, i + 30).filter((r) => parseMark(r[k]) !== null && String(r[k]).trim() !== "").length;
          if (nums >= 1 && !FIELD_ALIASES.name.includes(h[k]) && !FIELD_ALIASES.gr.includes(h[k])) return [rc, k];
        }
        return null;
      }).filter(Boolean);
      if (pairs.length) { hi = i; break; }
    }
    if (hi < 0) return MarksImport.fromLines(rows);
    const out = [];
    for (const r of rows.slice(hi + 1)) {
      for (const [rc, mc] of pairs) {
        const roll = fromMarathiDigits(String(r[rc] ?? "")).trim();
        if (!/^\d+$/.test(roll)) continue;
        out.push({ roll, value: String(r[mc] ?? "").trim() });
      }
    }
    return out;
  },

  /** No headers: every line is read as pairs  roll mark  roll mark … (words such as names are ignored) */
  fromLines(lines) {
    const out = [];
    for (const cells of lines) {
      // whole cells only: a cell such as "Name 11" is text, not a number
      const toks = cells
        .map((x) => fromMarathiDigits(String(x ?? "")).replace(/[,;:|]+$/, "").trim())
        .filter((x) => /^\d+(\.\d+)?$/.test(x) || /^(ab|a|abs|absent|गैरहजर)$/i.test(x));
      for (let k = 0; k + 1 < toks.length; k += 2) {
        if (!/^\d+$/.test(toks[k])) { k--; continue; }
        out.push({ roll: toks[k], value: toks[k + 1] });
      }
    }
    return out;
  },

  async parsePdf(file, sub, onProgress) {
    await loadPdfJs();
    const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false }).promise;
    let out = [];
    for (let p = 1; p <= pdf.numPages; p++) {
      const page = await pdf.getPage(p);
      const tc = await page.getTextContent();
      const items = tc.items.filter((it) => it.str && it.str.trim());
      if (items.length >= 3) {
        // group text pieces into lines by their vertical position
        const lines = [];
        for (const it of items.sort((a, b) => b.transform[5] - a.transform[5] || a.transform[4] - b.transform[4])) {
          const y = it.transform[5];
          let line = lines.find((l) => Math.abs(l.y - y) < Math.max(3, (it.height || 10) * 0.5));
          if (!line) { line = { y, parts: [] }; lines.push(line); }
          line.parts.push(it);
        }
        lines.sort((a, b) => b.y - a.y);
        const rows = lines.map((l) => l.parts.sort((a, b) => a.transform[4] - b.transform[4]).map((it) => it.str.trim()));
        const fromSheet = MarksImport.fromSheet(rows, sub);
        out = out.concat(fromSheet.length ? fromSheet : MarksImport.fromLines(rows));
      } else {
        // scanned page (a photo inside the PDF): read it with the handwriting reader
        const vp0 = page.getViewport({ scale: 1 });
        const scale = Math.min(3, 2000 / Math.max(vp0.width, vp0.height));
        const vp = page.getViewport({ scale });
        const c = document.createElement("canvas");
        c.width = Math.round(vp.width); c.height = Math.round(vp.height);
        const ctx = c.getContext("2d");
        ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
        await page.render({ canvasContext: ctx, viewport: vp }).promise;
        OCR.image = c;
        const { rows } = await OCR.recognizeTable({ subjects: 1, autoRotate: true, onProgress: (x) => onProgress && onProgress(Math.round(((p - 1) * 100 + x) / pdf.numPages)) });
        out = out.concat(rows.map((r) => ({ roll: String(r.roll), value: String(r.values[0] ?? ""), conf: Math.min(r.conf[0] ?? 100, r.corrected ? 40 : 100), scanned: true })));
      }
      onProgress && onProgress(Math.round((p / pdf.numPages) * 100));
    }
    return out;
  },
};

function viewUpload(root, cls) {
  const e = Entry.state();
  const sub = Entry.subject(cls);
  const rows = e.uploadRows;
  root.innerHTML = `
    <div class="re-top">
      <button class="btn btn-ghost" id="upBack">← ${esc(t("entry.menu"))}</button>
      <div class="re-title"><b>${esc(t("entry.wayUpload"))} – ${esc(sub.name)}</b><span class="muted">${esc(classLabel(cls))} · ${esc(t("outOf"))} ${fmt(sub.max)}</span></div>
    </div>
    ${rows ? renderUploadReview(cls, sub, rows) : `
    <div class="card">
      <label class="drop-zone" id="dropZone">
        <input type="file" id="upFile" accept=".pdf,.xlsx,.xls,.csv,.ods,.txt,application/pdf" hidden />
        <span class="dz-icon">📄</span>
        <b>${esc(t("entry.choose"))}</b>
        <span class="muted">${esc(t("entry.formats"))}</span>
      </label>
      <div class="progress hidden" id="upProg"><div class="bar"></div><span></span></div>
      <h3 class="mt">${esc(t("entry.fileFormat"))}</h3>
      <div class="format-grid">
        <table class="table compact fmt-sample"><thead><tr><th>${esc(t("rollNo"))}</th><th>${esc(t("name"))}</th><th>${esc(sub.name)}</th></tr></thead>
          <tbody><tr><td>1</td><td class="left">Aarav</td><td>35</td></tr><tr><td>2</td><td class="left">Sai</td><td>AB</td></tr><tr><td>3</td><td class="left">Isha</td><td>28</td></tr></tbody></table>
        <ul class="muted small">
          <li>${esc(t("entry.fmt1"))}</li>
          <li>${esc(t("entry.fmt2"))}</li>
          <li>${esc(t("entry.fmt3"))}</li>
          <li>${esc(t("entry.fmt4"))}</li>
        </ul>
      </div>
      <button class="btn btn-ghost" id="upTemplate">⬇️ ${esc(t("entry.template"))}</button>
    </div>`}`;

  root.querySelector("#upBack").addEventListener("click", () => { e.mode = null; e.uploadRows = null; App.render(); });
  root.querySelector("#upTemplate")?.addEventListener("click", () => subjectTemplate(cls, sub));
  const handle = async (file) => {
    const prog = root.querySelector("#upProg");
    prog.classList.remove("hidden");
    const bar = prog.querySelector(".bar"), label = prog.querySelector("span");
    label.textContent = t("entry.reading");
    try {
      const parsed = await MarksImport.parse(file, sub, (p) => { bar.style.width = p + "%"; label.textContent = t("ocr.reading", { p }); });
      if (!parsed.length) { prog.classList.add("hidden"); return UI.toast(t("entry.nothing"), "err"); }
      e.uploadRows = buildUploadRows(cls, sub, parsed);
      e.uploadFile = file.name;
      App.render();
    } catch (err) {
      console.error(err);
      prog.classList.add("hidden");
      UI.toast(t("entry.failed") + " " + (err.message || ""), "err");
    }
  };
  root.querySelector("#upFile")?.addEventListener("change", (ev) => ev.target.files[0] && handle(ev.target.files[0]));
  const dz = root.querySelector("#dropZone");
  if (dz) {
    dz.addEventListener("dragover", (ev) => { ev.preventDefault(); dz.classList.add("over"); });
    dz.addEventListener("dragleave", () => dz.classList.remove("over"));
    dz.addEventListener("drop", (ev) => { ev.preventDefault(); dz.classList.remove("over"); ev.dataTransfer.files[0] && handle(ev.dataTransfer.files[0]); });
  }
  if (rows) bindUploadReview(root, cls, sub);
}

function buildUploadRows(cls, sub, parsed) {
  const seen = new Map();
  for (const p of parsed) seen.set(String(+p.roll), p); // last one wins for duplicates
  const byRoll = new Map(cls.students.map((s) => [String(+s.roll || s.roll), s]));
  return [...seen.values()]
    .sort((a, b) => +a.roll - +b.roll)
    .map((p) => {
      const st = byRoll.get(String(+p.roll));
      const v = parseMark(p.value);
      return { roll: String(+p.roll), value: v === null ? p.value : v, raw: p.value, sid: st?.id || null, conf: p.conf ?? 100, include: !!st && v !== null && v !== "" && !(typeof v === "number" && v > sub.max) };
    });
}

function uploadStatus(cls, sub, r) {
  const st = cls.students.find((s) => s.id === r.sid);
  const v = parseMark(r.value);
  if (!st) return { cls: "bad", text: t("ocr.notFound") };
  if (v === null || v === "") return { cls: "bad", text: t("entry.notNumber") };
  if (typeof v === "number" && v > sub.max) return { cls: "bad", text: t("entry.overMax", { m: fmt(sub.max) }) };
  if (r.conf < 60) return { cls: "low", text: t("ocr.lowConf") };
  const cur = cls.marks[st.id]?.[sub.id];
  if (cur !== undefined && cur !== v) return { cls: "warn", text: t("entry.replaces", { v: fmt(cur) }) };
  return { cls: "ok", text: "✓" };
}

function renderUploadReview(cls, sub, rows) {
  const stats = { ok: 0, bad: 0, low: 0, warn: 0 };
  rows.forEach((r) => stats[uploadStatus(cls, sub, r).cls]++);
  const missing = cls.students.filter((s) => !rows.some((r) => r.sid === s.id));
  const nSave = rows.filter((r) => r.include).length;
  return `
    <div class="card">
      <div class="ok-banner">📄 ${esc(Entry.state().uploadFile || "")} · ${esc(t("entry.found", { n: fmt(rows.length) }))}</div>
      <div class="chips-row">
        <span class="chip-stat ok">✓ ${fmt(stats.ok)} ${esc(t("entry.ready"))}</span>
        ${stats.warn ? `<span class="chip-stat warn">↺ ${fmt(stats.warn)} ${esc(t("entry.willReplace"))}</span>` : ""}
        ${stats.low ? `<span class="chip-stat low">? ${fmt(stats.low)} ${esc(t("ocr.lowConf"))}</span>` : ""}
        ${stats.bad ? `<span class="chip-stat bad">⚠ ${fmt(stats.bad)} ${esc(t("entry.problems"))}</span>` : ""}
        ${missing.length ? `<span class="chip-stat">○ ${fmt(missing.length)} ${esc(t("entry.notInFile"))}</span>` : ""}
      </div>
      <div class="table-wrap">
        <table class="table up-table">
          <thead><tr><th class="chk"><input type="checkbox" id="upAll" ${rows.every((r) => r.include) ? "checked" : ""}/></th><th>${esc(t("rollNo"))}</th><th class="left">${esc(t("name"))}</th><th>${esc(sub.name)} <small>/${fmt(sub.max)}</small></th><th class="left">${esc(t("entry.status"))}</th></tr></thead>
          <tbody>
            ${rows.map((r, i) => {
              const st = cls.students.find((s) => s.id === r.sid);
              const s = uploadStatus(cls, sub, r);
              return `<tr data-i="${i}" class="${r.include ? "" : "dim"}">
                <td class="chk"><input type="checkbox" data-inc ${r.include ? "checked" : ""} ${st ? "" : "disabled"}/></td>
                <td><b>${fmt(r.roll)}</b></td>
                <td class="left">${st ? esc(stName(st)) : "–"}</td>
                <td><input class="cell-input ${s.cls === "bad" && st ? "bad" : s.cls === "low" ? "low" : ""}" data-v value="${esc(r.value)}" inputmode="decimal"/></td>
                <td class="left"><span class="st-${s.cls}">${esc(s.text)}</span></td>
              </tr>`;
            }).join("")}
          </tbody>
        </table>
      </div>
      ${missing.length ? `<p class="muted small">${esc(t("entry.notInFile"))}: ${missing.map((s) => fmt(s.roll)).join(", ")}</p>` : ""}
      <div class="row gap wrap mt">
        <button class="btn btn-ghost" id="upOther">📄 ${esc(t("entry.otherFile"))}</button>
        <button class="btn btn-success btn-lg grow" id="upSave" ${nSave ? "" : "disabled"}>✔ ${esc(t("entry.saveN", { n: fmt(nSave) }))}</button>
      </div>
    </div>`;
}

function bindUploadReview(root, cls, sub) {
  const e = Entry.state();
  const rows = e.uploadRows;
  const rerender = () => App.render();
  root.querySelectorAll("tr[data-i]").forEach((tr) => {
    const r = rows[+tr.dataset.i];
    tr.querySelector("[data-inc]").addEventListener("change", (ev) => { r.include = ev.target.checked; rerender(); });
    const inp = tr.querySelector("[data-v]");
    inp.addEventListener("change", () => {
      const v = parseMark(inp.value);
      r.value = v === null ? inp.value : v;
      r.conf = 100;
      r.include = !!r.sid && v !== null && v !== "" && !(typeof v === "number" && v > sub.max);
      rerender();
    });
    inp.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") { ev.preventDefault(); inp.blur(); }
    });
  });
  root.querySelector("#upAll").addEventListener("change", (ev) => { rows.forEach((r) => { if (r.sid) r.include = ev.target.checked; }); rerender(); });
  root.querySelector("#upOther").addEventListener("click", () => { e.uploadRows = null; rerender(); });
  root.querySelector("#upSave").addEventListener("click", () => {
    App.pushUndo(cls);
    let n = 0;
    for (const r of rows) {
      if (!r.include || !r.sid) continue;
      const v = parseMark(r.value);
      if (v === null || v === "" || (typeof v === "number" && v > sub.max)) continue;
      cls.marks[r.sid] = cls.marks[r.sid] || {};
      cls.marks[r.sid][sub.id] = v;
      n++;
    }
    App.save();
    e.uploadRows = null;
    e.mode = null;
    App.render();
    UI.toast(t("entry.savedN", { n: fmt(n), s: sub.name }), "ok", { label: "↶ " + t("undo"), onClick: () => App.doUndo() });
  });
}

/** Blank sheet for one subject: Roll No | Name | <Subject> */
async function subjectTemplate(cls, sub) {
  await loadXLSX();
  const head = [t("rollNo"), t("name"), sub.name];
  const data = [...cls.students].sort(sortByRoll).map((s) => [num(s.roll), s.name, cls.marks[s.id]?.[sub.id] ?? ""]);
  const ws = XLSX.utils.aoa_to_sheet([head, ...data]);
  ws["!cols"] = [{ wch: 10 }, { wch: 30 }, { wch: 14 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Marks");
  const out = XLSX.write(wb, { type: "array", bookType: "xlsx" });
  UI.download(`${fileTag(cls)}_${sub.name}.xlsx`.replace(/[^\p{L}\p{M}\p{N}_.-]+/gu, "_"), new Blob([out], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
}

/* ---------- library loading (local copy first, CDN as a fallback) ---------- */
function loadScript(src) {
  return new Promise((res, rej) => {
    const s = document.createElement("script");
    s.src = src;
    s.onload = res;
    s.onerror = () => { s.remove(); rej(new Error("load " + src)); };
    document.head.appendChild(s);
  });
}
async function loadXLSX() {
  if (typeof XLSX !== "undefined") return;
  try { await loadScript("vendor/xlsx.full.min.js"); } catch { await loadScript("https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js"); }
}
async function loadPdfJs() {
  if (typeof pdfjsLib !== "undefined") return;
  await loadScript("vendor/pdfjs/pdf.min.js");
  pdfjsLib.GlobalWorkerOptions.workerSrc = "vendor/pdfjs/pdf.worker.min.js";
}
