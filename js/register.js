/* School register: the full UDISE+ student data, kept separately from the class lists used for marks.
 * Sorted by class automatically. Each student has a details page with every UDISE+ field.
 */

const Register = {
  list() {
    return (App.state.register = App.state.register || []);
  },

  /** sorted by class (I, II … / 1, 2 …), section, then the order of the uploaded list */
  sorted(list = Register.list()) {
    return [...list].sort((a, b) => {
      const la = classLevel(a.class), lb = classLevel(b.class);
      if (la !== lb) return (la ?? 99) - (lb ?? 99);
      return String(a.section || "").localeCompare(String(b.section || "")) || (a.order ?? 0) - (b.order ?? 0);
    });
  },

  classes() {
    const m = new Map();
    for (const r of Register.sorted()) {
      const k = classKey(r.class, r.section);
      if (!m.has(k)) m.set(k, { key: k, name: r.class, section: r.section, n: 0 });
      m.get(k).n++;
    }
    return [...m.values()];
  },

  /** Add parsed students; returns nothing, but sets st.regId on each parsed student */
  add(students, meta = {}) {
    const reg = Register.list();
    let order = reg.length ? Math.max(...reg.map((r) => r.order || 0)) + 1 : 0;
    for (const st of students) {
      const k = classKey(st.class, st.section);
      let rec = reg.find((r) => (st.pen && r.pen === st.pen) || (normPersonName(r.name) === normPersonName(st.name) && classKey(r.class, r.section) === k));
      if (!rec) {
        rec = { id: uid(), order: order++ };
        reg.push(rec);
      }
      for (const f of ["class", "section", "name", "gender", "father", "mother", "aadhaarName", "dob", "gr", "pen", "contact", "roll"]) if (st[f]) rec[f] = st[f];
      for (const f of ["name", "father", "mother"]) {
        if (st[f + "Mr"] && (!rec[f + "Mr"] || rec[f + "MrAuto"])) { rec[f + "Mr"] = st[f + "Mr"]; rec[f + "MrAuto"] = st[f + "MrAuto"]; }
      }
      rec.extra = { ...(rec.extra || {}), ...(st.extra || {}) };
      if (meta.source) rec.source = meta.source;
      st.regId = rec.id;
    }
  },

  byId(id) {
    return Register.list().find((r) => r.id === id) || null;
  },
};

/* ---------- Marathi names: edit + learn ---------- */
function setMarathi(rec, field, value) {
  value = value.trim();
  const regId = rec.regId || (Register.byId(rec.id) ? rec.id : null);
  const targets = new Set([rec]);
  if (regId) {
    const r = Register.byId(regId);
    if (r) targets.add(r);
    for (const c of App.state.classes) for (const s of c.students) if (s.regId === regId) targets.add(s);
  }
  for (const t2 of targets) { t2[field + "Mr"] = value; t2[field + "MrAuto"] = false; }
  const learned = Translit.learn(rec[field], value);
  App.save();
  if (!learned.length) return;
  // other students whose automatic Marathi name contains the corrected words
  const others = [];
  const all = [...Register.list(), ...App.state.classes.flatMap((c) => c.students)];
  for (const s of all) {
    for (const f of ["name", "father", "mother"]) {
      if (!s[f] || !s[f + "MrAuto"]) continue;
      const words = String(s[f]).toUpperCase().split(/\s+/);
      if (learned.some((w) => words.includes(w))) { others.push([s, f]); break; }
    }
  }
  if (!others.length) return;
  UI.toast(t("mr.learned", { w: learned.join(", ") }), "ok", {
    label: t("mr.applyAll", { n: fmt(new Set(others.map((o) => o[0].regId || o[0].id)).size) }),
    onClick: () => {
      for (const s of all) fillMarathi(s);
      App.save();
      App.render();
    },
  });
}

function convertAllMarathi(list) {
  let n = 0;
  for (const s of list) {
    const before = s.nameMr;
    fillMarathi(s);
    if (s.nameMr !== before) n++;
  }
  // keep classes and register in step
  for (const c of App.state.classes) for (const s of c.students) {
    const r = s.regId && Register.byId(s.regId);
    if (r) for (const f of ["name", "father", "mother"]) if (r[f + "Mr"] && (!s[f + "Mr"] || s[f + "MrAuto"])) { s[f + "Mr"] = r[f + "Mr"]; s[f + "MrAuto"] = r[f + "MrAuto"]; }
  }
  App.save();
  return n;
}

/** Inline Marathi-name inputs inside a table */
function bindMarathiInputs(root, getRec) {
  root.querySelectorAll("input.mr-input").forEach((inp) => {
    inp.addEventListener("focus", () => inp.select());
    inp.addEventListener("keydown", (e) => {
      if (e.key === "Enter") { e.preventDefault(); inp.blur(); const all = [...root.querySelectorAll("input.mr-input")]; all[all.indexOf(inp) + 1]?.focus(); }
    });
    inp.addEventListener("change", () => {
      const rec = getRec(inp.dataset.id);
      if (!rec) return;
      setMarathi(rec, "name", inp.value);
      inp.classList.remove("auto");
    });
  });
}

/* ---------- student details ---------- */
const PROFILE_LABELS = () => ({
  nameMr: t("nameMr"), name: t("nameEn"), aadhaarName: t("aadhaarName"), gender: t("gender"), dob: t("dob"),
  fatherMr: t("fatherName") + " (मराठी)", father: t("fatherName"), motherMr: t("motherName") + " (मराठी)", mother: t("motherName"),
  pen: "PEN", gr: t("grNo"), contact: t("contact"),
});

function openProfile({ regId, cls, st }) {
  const rec = regId ? Register.byId(regId) : null;
  const base = { ...(rec || {}), ...(st || {}) };
  if (rec) for (const f of ["nameMr", "fatherMr", "motherMr"]) if (!base[f] && rec[f]) base[f] = rec[f];
  const labels = PROFILE_LABELS();
  const row = (k, v) => (v ? `<div class="pf-row"><span>${esc(labels[k] || k)}</span><b>${esc(k === "gender" ? t(v) : v)}</b></div>` : "");
  const places = rec ? App.state.classes.filter((c) => c.students.some((s) => s.regId === rec.id)) : cls ? [cls] : [];
  const extra = Object.entries(rec?.extra || st?.extra || {});
  let marks = "";
  for (const c of places) {
    const s2 = c.students.find((x) => (rec && x.regId === rec.id) || x === st);
    if (!s2 || !c.subjects.length) continue;
    const r = computeResults({ ...c, students: [s2] }, App.state.settings)[0];
    marks += `<div class="pf-marks"><b>${esc(classLabel(c))}</b> · ${esc(t("rollNo"))} ${fmt(s2.roll)}
      <div class="table-wrap"><table class="table compact"><thead><tr><th class="left">${esc(t("subject"))}</th>${c.terms.map((tm) => `<th>${esc(tm.name)}</th>`).join("")}</tr></thead>
      <tbody>${c.subjects.map((x) => `<tr><td class="left">${esc(x.name)}</td>${c.terms.map((tm) => { const sr = r.terms[tm.id].subjects[x.id]; return `<td>${sr.entered ? `${fmt(sr.total)}/${fmt(sr.max)} <b>${esc(sr.grade)}</b>` : "–"}</td>`; }).join("")}</tr>`).join("")}
      <tr class="p-total"><td class="left"><b>${esc(t("total"))}</b></td>${c.terms.map((tm) => { const tr = r.terms[tm.id]; return `<td>${tr.complete ? `${fmt(tr.percent)}% <b>${esc(tr.grade)}</b>` : "–"}</td>`; }).join("")}</tr></tbody></table></div>
      ${r.status !== "incomplete" ? `<div>${esc(t("result"))}: ${statusBadge(r.status)} ${fmt(r.percent)}% · ${esc(r.grade)}</div>` : ""}</div>`;
  }
  const classTxt = rec ? `${rec.class || ""}${rec.section ? " – " + rec.section : ""}` : cls ? classLabel(cls) : "";
  const m = UI.modal({
    title: t("profile.title"),
    wide: true,
    body: `
      <div class="pf-head">
        <div class="pf-avatar">${esc((stName(base) || "?").trim().charAt(0))}</div>
        <div><div class="pf-name">${esc(base.nameMr || base.name)}</div>${base.nameMr && base.name ? `<div class="muted">${esc(base.name)}</div>` : ""}
          <div class="muted small">${esc(t("class"))} ${esc(classTxt)}${base.roll ? ` · ${esc(t("rollNo"))} ${fmt(base.roll)}` : ""}</div></div>
      </div>
      <div class="pf-grid">${Object.keys(labels).filter((k) => k !== "name" && k !== "nameMr").map((k) => row(k, base[k])).join("")}</div>
      ${extra.length ? `<h4>${esc(t("profile.more"))}</h4><div class="pf-grid">${extra.map(([k, v]) => `<div class="pf-row"><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join("")}</div>` : ""}
      ${marks ? `<h4>${esc(t("profile.marks"))}</h4>${marks}` : ""}
      <h4>${esc(t("profile.mrNames"))}</h4>
      <div class="grid-3 pf-edit">
        <div class="form-row"><label>${esc(t("nameMr"))}</label><input id="pfName" value="${esc(base.nameMr || "")}" /></div>
        <div class="form-row"><label>${esc(t("fatherName"))} (मराठी)</label><input id="pfFather" value="${esc(base.fatherMr || "")}" /></div>
        <div class="form-row"><label>${esc(t("motherName"))} (मराठी)</label><input id="pfMother" value="${esc(base.motherMr || "")}" /></div>
      </div>`,
    actions: [
      ...(cls && st ? [{ label: "🖨 " + t("printOne"), cls: "btn-ghost", onClick: () => { Print.reportCards(cls, [st.id]); return false; } }] : []),
      { label: t("close"), cls: "btn-ghost" },
      {
        label: t("save"), cls: "btn-primary",
        onClick: (mm) => {
          const target = st || rec;
          const vals = { name: mm.querySelector("#pfName").value, father: mm.querySelector("#pfFather").value, mother: mm.querySelector("#pfMother").value };
          for (const [f, v] of Object.entries(vals)) if (v.trim() !== (base[f + "Mr"] || "")) setMarathi(target, f, v);
          App.render();
          UI.toast(t("saved"));
        },
      },
    ],
  });
  return m;
}

/* ---------- School register page ---------- */
function viewRegister(root) {
  const s = App.state;
  const ui = (App.ui.reg = App.ui.reg || { cls: "all", q: "", limit: 300 });
  const sel = (App.ui.sel.register = App.ui.sel.register || new Set());
  const all = Register.sorted();
  const classes = Register.classes();
  if (ui.cls !== "all" && !classes.some((c) => c.key === ui.cls)) ui.cls = "all";
  const q = ui.q.toLowerCase();
  const list = all.filter((r) => (ui.cls === "all" || classKey(r.class, r.section) === ui.cls) &&
    (!q || [r.name, r.nameMr, r.father, r.mother, r.pen, r.gr].some((v) => String(v || "").toLowerCase().includes(q))));
  const inClass = new Map();
  for (const c of s.classes) for (const st of c.students) if (st.regId) inClass.set(st.regId, (inClass.get(st.regId) || []).concat(c));
  const shown = list.slice(0, ui.limit);
  const noMr = all.filter((r) => !r.nameMr).length;

  root.innerHTML = `
    <div class="page-head">
      <div><h2>📋 ${esc(t("reg.title"))}</h2>
        <p class="muted">${s.settings.udise ? `UDISE ${esc(s.settings.udise)} · ` : ""}${esc(s.settings.academicYear)} · ${esc(t("reg.count", { n: fmt(all.length), c: fmt(classes.length) }))}</p></div>
      <div class="row gap wrap">
        <a class="btn btn-primary" href="#import">📥 ${esc(t("reg.upload"))}</a>
        ${all.length ? `<button class="btn btn-ghost" id="regMr">अ ${esc(t("mr.convertAll"))}${noMr ? ` (${fmt(noMr)})` : ""}</button>
        <button class="btn btn-ghost" id="regExport">📤 ${esc(t("exportExcel"))}</button>` : ""}
      </div>
    </div>
    ${!all.length ? `<div class="card empty big">📋<p>${esc(t("reg.empty"))}</p><a class="btn btn-primary btn-lg" href="#import">📥 ${esc(t("reg.upload"))}</a></div>` : `
    <p class="muted small">${esc(t("reg.help"))}</p>
    <div class="class-chips">
      <button class="cchip ${ui.cls === "all" ? "on" : ""}" data-c="all">${esc(t("filterAll"))} <small>${fmt(all.length)}</small></button>
      ${classes.map((c) => `<button class="cchip ${ui.cls === c.key ? "on" : ""}" data-c="${esc(c.key)}">${esc(c.name)}${c.section ? " – " + esc(c.section) : ""} <small>${fmt(c.n)}</small></button>`).join("")}
    </div>
    <div class="toolbar"><input type="search" id="regSearch" class="search" placeholder="${esc(t("search"))}" value="${esc(ui.q)}" />
      ${(() => { const c = ui.cls !== "all" && App.state.classes.find((x) => classKey(x.name, x.division) === ui.cls); return c && c.students.length > 1 ? `<button class="btn btn-ghost" id="regRoll" data-cid="${c.id}">🔢 ${esc(t("roll.button"))} – ${esc(classLabel(c))}</button>` : ""; })()}
    </div>
    ${selectionBar(sel.size, [
      { id: "regMakeClass", label: "🏫 " + t("reg.makeClass"), cls: "btn-primary" },
      { id: "regDelete", label: "🗑 " + t("deleteSelected"), cls: "btn-danger" },
    ])}
    <div class="card no-pad"><div class="table-wrap">
      <table class="table selectable reg-table">
        <thead><tr><th class="chk"><input type="checkbox" id="selAll" ${shown.length && shown.every((r) => sel.has(r.id)) ? "checked" : ""}/></th>
          <th>${esc(t("class"))}</th><th class="left">${esc(t("nameMr"))} ✏️</th><th class="left">${esc(t("nameEn"))}</th><th>${esc(t("gender"))}</th>
          <th class="left">${esc(t("fatherName"))}</th><th class="left">${esc(t("motherName"))}</th><th>${esc(t("reg.forMarks"))}</th><th></th></tr></thead>
        <tbody>${shown.map((r) => `
          <tr class="${sel.has(r.id) ? "sel" : ""}" data-row="${r.id}">
            <td class="chk"><input type="checkbox" data-sel="${r.id}" ${sel.has(r.id) ? "checked" : ""}/></td>
            <td class="nowrap"><b>${esc(r.class || "")}</b>${r.section ? " – " + esc(r.section) : ""}</td>
            <td class="left"><input class="mr-input ${r.nameMrAuto ? "auto" : ""}" data-id="${r.id}" value="${esc(r.nameMr || "")}" placeholder="${esc(t("nameMr"))}" /></td>
            <td class="left small">${esc(r.name)}</td>
            <td>${r.gender ? esc(t(r.gender)) : ""}</td>
            <td class="left">${esc(stField(r, "father"))}</td><td class="left">${esc(stField(r, "mother"))}</td>
            <td class="small">${(inClass.get(r.id) || []).map((c) => `<span class="pill-ok">✓ ${esc(c.name)}${c.division ? "-" + esc(c.division) : ""}</span>`).join(" ") || "–"}</td>
            <td><button class="icon-btn" data-profile="${r.id}" title="${esc(t("profile.title"))}">👁</button></td>
          </tr>`).join("")}</tbody>
      </table>
    </div></div>
    ${list.length > shown.length ? `<button class="btn btn-ghost btn-block mt" id="regMore">${esc(t("reg.more", { n: fmt(list.length - shown.length) }))}</button>` : ""}
    <p class="muted small mt">✏️ ${esc(t("mr.help"))}</p>`}`;

  root.querySelectorAll("[data-c]").forEach((b) => b.addEventListener("click", () => { ui.cls = b.dataset.c; ui.limit = 300; sel.clear(); App.render(); }));
  const search = root.querySelector("#regSearch");
  search?.addEventListener("input", () => {
    ui.q = search.value;
    const pos = search.selectionStart;
    App.render();
    const s2 = document.getElementById("regSearch");
    s2.focus();
    s2.setSelectionRange(pos, pos);
  });
  root.querySelector("#regMore")?.addEventListener("click", () => { ui.limit += 500; App.render(); });
  root.querySelector("#regRoll")?.addEventListener("click", (e) => openRollModal(App.state.classes.find((x) => x.id === e.currentTarget.dataset.cid)));
  root.querySelector("#regMr")?.addEventListener("click", () => {
    const n = convertAllMarathi(Register.list());
    App.render();
    UI.toast(t("mr.converted", { n: fmt(n) }));
  });
  root.querySelector("#regExport")?.addEventListener("click", () => exportRegister(list));
  root.querySelectorAll("[data-profile]").forEach((b) => b.addEventListener("click", () => openProfile({ regId: b.dataset.profile })));
  bindMarathiInputs(root, (id) => Register.byId(id));
  if (all.length) bindSelection(root, sel, shown.map((r) => r.id));
  root.querySelector("#regDelete")?.addEventListener("click", () => {
    const ids = [...sel];
    UI.confirm(t("confirmDeleteN", { n: fmt(ids.length) }), () => {
      const snap = JSON.stringify(App.state.register);
      App.state.register = App.state.register.filter((r) => !ids.includes(r.id));
      sel.clear();
      App.save();
      App.render();
      UI.toast(t("deletedN", { n: fmt(ids.length) }), "ok", { label: "↶ " + t("undo"), onClick: () => { App.state.register = JSON.parse(snap); App.save(); App.render(); } });
    });
  });
  root.querySelector("#regMakeClass")?.addEventListener("click", () => makeClassesFromRegister([...sel].map(Register.byId).filter(Boolean)));
}

/** Create / update classes (for marks) from register students */
function makeClassesFromRegister(recs) {
  UI.modal({
    title: t("reg.makeClass"),
    wide: true,
    body: `<p class="muted">${esc(t("reg.makeHelp", { n: fmt(recs.length) }))}</p>
      <p class="note">📚 ${esc(t("imp.subjectsAuto"))}</p>
      <div class="form-row"><label>${esc(t("imp.rollOrder"))}</label><select id="mcOrder">
        ${[["file", t("imp.orderFile")], ["alpha", t("imp.orderAlpha")], ["surname", t("imp.orderSurname")], ["girls", t("imp.orderGirls")], ["boys", t("imp.orderBoys")]].map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join("")}
      </select></div>`,
    actions: [
      { label: t("cancel"), cls: "btn-ghost" },
      {
        label: t("save"), cls: "btn-primary",
        onClick: (m) => {
          const snap = JSON.stringify({ classes: App.state.classes, activeClassId: App.state.activeClassId });
          const parsed = { hasClass: true, students: recs.map((r) => ({ ...r, regId: r.id, extra: r.extra || {} })) };
          const groups = SchoolImport.groups(parsed);
          const res = SchoolImport.apply(groups, { order: m.querySelector("#mcOrder").value, titleCase: false });
          if (res.touched[0]) App.state.activeClassId = res.touched[0].id;
          App.ui.sel.register?.clear();
          App.save();
          App.render();
          UI.toast(t("imp.done", { a: fmt(res.added), u: fmt(res.updated), c: fmt(res.touched.length) }), "ok", {
            label: "↶ " + t("undo"), onClick: () => { Object.assign(App.state, JSON.parse(snap)); App.save(); App.render(); },
          });
        },
      },
    ],
  });
}

async function exportRegister(list) {
  await loadXLSX();
  const extraKeys = [...new Set(list.flatMap((r) => Object.keys(r.extra || {})))];
  const head = [t("class"), t("division"), t("nameMr"), t("nameEn"), t("gender"), t("fatherName"), t("fatherName") + " (मराठी)", t("motherName"), t("motherName") + " (मराठी)", t("aadhaarName"), t("dob"), "PEN", t("grNo"), t("contact"), ...extraKeys];
  const rows = list.map((r) => [r.class, r.section, r.nameMr || "", r.name, r.gender ? t(r.gender) : "", r.father || "", r.fatherMr || "", r.mother || "", r.motherMr || "", r.aadhaarName || "", r.dob || "", r.pen || "", r.gr || "", r.contact || "", ...extraKeys.map((k) => r.extra?.[k] ?? "")]);
  const ws = XLSX.utils.aoa_to_sheet([head, ...rows]);
  ws["!cols"] = head.map((h, i) => ({ wch: [2, 3, 5, 7, 9].includes(i) ? 28 : 12 }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Register");
  saveWorkbook(wb, `school_register_${App.state.settings.academicYear || ""}.xlsx`);
}
