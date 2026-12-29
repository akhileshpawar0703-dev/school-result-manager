/* "Me" – which classes the teacher works with, asked in plain words, not in settings.
 *   • after uploading the school list: one screen with big class buttons + subject chips
 *   • any class whose role is not known yet: a one-line question the first time it is opened
 */

/** classes the teacher works with first, the rest after */
function myClasses() {
  return App.state.classes.filter((c) => !c.notMine);
}

function roleText(c) {
  if (c.role !== "subject") return "👩‍🏫 " + t("cls.roleClassShort");
  const subs = c.subjects.filter((x) => c.mySubjects.includes(x.id)).map((x) => x.name);
  return "📘 " + (subs.length ? subs.join(", ") : t("cls.roleSubjectShort"));
}

/* ---------- the one-time question for a class ---------- */
function roleAskHtml(cls) {
  return lostTermsHtml(cls) + roleAskOnly(cls);
}

/* ---------- a सत्र taken out by mistake: shown on the home and marks pages until it is brought back ---------- */
function lostTermsHtml(cls) {
  if (!cls || cls.notMine) return "";
  const lost = lostTerms(cls);
  if (!lost.length) return "";
  return `<div class="card trm-lost lost-banner">
    <div><b>♻️ ${esc(t("trm.lostTitle"))}</b></div>
    <p class="muted">${esc(t("trm.lostBody"))}</p>
    <div class="row gap wrap">${lost.map((x) => `<button class="btn btn-primary btn-lg" data-trback="${esc(x.id)}">♻️ ${esc(t("trm.bringBack", { t: x.name }))} · ${esc(t("trm.marks", { n: fmt(x.count) }))}</button>`).join("")}</div>
  </div>`;
}
function bindLostTerms(root, cls) {
  root.querySelectorAll(".lost-banner [data-trback]").forEach((b) => b.addEventListener("click", () => {
    const term = restoreTerm(cls, b.dataset.trback);
    if (!term) return;
    App.save();
    App.render();
    UI.toast(t("trm.backDone", { t: term.name }));
  }));
}

function roleAskOnly(cls) {
  if (!cls || cls.roleSet) return "";
  const ui = (App.ui.roleAsk = App.ui.roleAsk || {});
  const open = ui[cls.id];
  return `
    <div class="role-ask card">
      <div class="ra-q">👩‍🏫 <b>${esc(classLabel(cls))}:</b> ${esc(t("me.askClass"))}</div>
      ${open ? `
        <p class="muted small">${esc(t("me.tickSubjects"))}</p>
        <div class="chip-grid">${cls.subjects.map((x) => `<label class="chip ${cls.mySubjects.includes(x.id) ? "on" : ""}"><input type="checkbox" data-ra-sub="${x.id}" ${cls.mySubjects.includes(x.id) ? "checked" : ""}/> ${esc(x.name)}</label>`).join("")}</div>
        <div class="row gap wrap mt"><button class="btn btn-primary btn-lg" id="raSave">✔ ${esc(t("save"))}</button><button class="btn btn-ghost" id="raBack">← ${esc(t("back"))}</button></div>` : `
        <div class="row gap wrap">
          <button class="btn btn-primary btn-lg" id="raYes">✔ ${esc(t("me.yesClass"))}</button>
          <button class="btn btn-ghost btn-lg" id="raNo">📘 ${esc(t("me.noSubject"))}</button>
        </div>`}
    </div>`;
}

function bindRoleAsk(root, cls) {
  if (cls) bindLostTerms(root, cls);
  if (!cls || cls.roleSet) return;
  const ui = App.ui.roleAsk;
  root.querySelector("#raYes")?.addEventListener("click", () => {
    cls.role = "class"; cls.roleSet = true; cls.notMine = false;
    App.save(); App.render(); UI.toast(t("me.savedClass", { c: classLabel(cls) }));
  });
  root.querySelector("#raNo")?.addEventListener("click", () => { ui[cls.id] = true; App.render(); });
  root.querySelector("#raBack")?.addEventListener("click", () => { ui[cls.id] = false; App.render(); });
  root.querySelectorAll("[data-ra-sub]").forEach((c) => c.addEventListener("change", () => c.closest(".chip").classList.toggle("on", c.checked)));
  root.querySelector("#raSave")?.addEventListener("click", () => {
    const ids = [...root.querySelectorAll("[data-ra-sub]:checked")].map((x) => x.dataset.raSub);
    if (!ids.length) return UI.toast(t("cls.tickMine"), "err");
    cls.role = "subject"; cls.mySubjects = ids; cls.roleSet = true; cls.notMine = false;
    App.save(); App.render(); UI.toast(t("saved"));
  });
}

/* ---------- "My classes & subjects" screen ---------- */
function meOptions() {
  const s = App.state;
  const lang = s.settings.lang;
  const opts = [];
  const seen = new Set();
  for (const c of s.classes) {
    const k = classKey(c.name, c.division);
    seen.add(k);
    opts.push({ key: "c:" + c.id, cls: c, name: c.name, section: c.division, n: c.students.length, subjects: c.subjects.map((x) => ({ id: x.id, name: x.name })) });
  }
  // classes found in the school register that have no class list yet
  for (const g of typeof Register !== "undefined" ? Register.classes() : []) {
    if (seen.has(g.key)) continue;
    opts.push({ key: "r:" + g.key, cls: null, regKey: g.key, name: g.name, section: g.section, n: g.n, subjects: defaultSubjectNames(classLevel(g.name), lang).map((n) => ({ id: "n:" + n, name: n })) });
  }
  return opts.sort((a, b) => (classLevel(a.name) ?? 99) - (classLevel(b.name) ?? 99) || String(a.section).localeCompare(String(b.section)));
}

function viewMe(root) {
  const opts = meOptions();
  const st = (App.ui.me = App.ui.me || null) || (App.ui.me = {
    classT: new Set(opts.filter((o) => o.cls && !o.cls.notMine && o.cls.role !== "subject" && o.cls.roleSet).map((o) => o.key)),
    subs: Object.fromEntries(opts.filter((o) => o.cls && o.cls.role === "subject" && !o.cls.notMine).map((o) => [o.key, new Set(o.cls.mySubjects)])),
  });
  const label = (o) => `${o.name}${o.section ? " – " + o.section : ""}`;
  if (!opts.length) {
    root.innerHTML = noClassHtml();
    root.querySelector("[data-add-class]")?.addEventListener("click", () => openClassModal());
    return;
  }
  root.innerHTML = `
    <div class="page-head">
      <div><h2>👩‍🏫 ${esc(t("me.title"))}</h2><p class="muted">${esc(t("me.intro"))}</p></div>
    </div>

    <section class="card hub-step">
      <div class="hub-num">1</div>
      <div class="grow">
        <h3>${esc(t("me.q1"))}</h3>
        <div class="me-classes">
          ${opts.map((o) => `<button class="me-class ${st.classT.has(o.key) ? "on" : ""}" data-ct="${esc(o.key)}"><b>${esc(label(o))}</b><small>${fmt(o.n)} ${esc(t("nav.students"))}</small>${st.classT.has(o.key) ? `<span class="me-tick">✔</span>` : ""}</button>`).join("")}
          <button class="me-class ${st.classT.size ? "" : "on none"}" data-ct="none"><b>${esc(t("me.noneClass"))}</b><small>${esc(t("me.noneClassHelp"))}</small></button>
        </div>
      </div>
    </section>

    <section class="card hub-step">
      <div class="hub-num">2</div>
      <div class="grow">
        <h3>${esc(t("me.q2"))}</h3>
        <p class="muted small">${esc(t("me.q2help"))}</p>
        <div class="me-rows">
          ${opts.filter((o) => !st.classT.has(o.key)).map((o) => {
            const set = st.subs[o.key] || new Set();
            return `<div class="me-row ${set.size ? "on" : ""}">
              <div class="me-row-name"><b>${esc(label(o))}</b>${set.size ? `<small>${fmt(set.size)} ✔</small>` : ""}</div>
              <div class="chip-grid">${o.subjects.map((x) => `<label class="chip sm ${set.has(x.id) ? "on" : ""}"><input type="checkbox" data-sub data-k="${esc(o.key)}" data-s="${esc(x.id)}" ${set.has(x.id) ? "checked" : ""}/> ${esc(x.name)}</label>`).join("")}</div>
            </div>`;
          }).join("")}
        </div>
      </div>
    </section>

    <div class="imp-go"><button class="btn btn-success btn-lg btn-block" id="meSave">✔ ${esc(t("me.save"))}</button></div>`;

  root.querySelectorAll("[data-ct]").forEach((b) => b.addEventListener("click", () => {
    const k = b.dataset.ct;
    if (k === "none") st.classT.clear();
    else if (st.classT.has(k)) st.classT.delete(k);
    else { st.classT.add(k); delete st.subs[k]; }
    App.render();
  }));
  root.querySelectorAll("[data-sub]").forEach((c) => c.addEventListener("change", () => {
    const k = c.dataset.k, id = c.dataset.s;
    const set = (st.subs[k] = st.subs[k] || new Set());
    c.checked ? set.add(id) : set.delete(id);
    c.closest(".chip").classList.toggle("on", c.checked);
    c.closest(".me-row").classList.toggle("on", set.size > 0);
  }));
  root.querySelector("#meSave").addEventListener("click", () => saveMe(opts, st));
}

function saveMe(opts, st) {
  const s = App.state;
  if (!st.classT.size && !Object.values(st.subs).some((x) => x.size)) return UI.toast(t("me.pickSomething"), "err");
  const snap = JSON.stringify({ classes: s.classes, activeClassId: s.activeClassId });
  let first = null;
  for (const o of opts) {
    const isCT = st.classT.has(o.key);
    const subs = st.subs[o.key] || new Set();
    if (!isCT && !subs.size) {
      if (o.cls) { o.cls.notMine = true; o.cls.roleSet = true; }
      continue;
    }
    let cls = o.cls;
    if (!cls) {
      // make the class list from the school register
      const recs = Register.list().filter((r) => classKey(r.class, r.section) === o.regKey);
      const res = SchoolImport.apply(SchoolImport.groups({ hasClass: true, students: recs.map((r) => ({ ...r, regId: r.id, extra: r.extra || {} })) }), { order: "file" });
      cls = res.touched[0];
      if (!cls) continue;
    }
    cls.notMine = false;
    cls.roleSet = true;
    if (isCT) { cls.role = "class"; cls.mySubjects = []; }
    else {
      cls.role = "subject";
      cls.mySubjects = cls.subjects.filter((x) => subs.has(x.id) || subs.has("n:" + x.name)).map((x) => x.id);
    }
    if (!first || (isCT && first.role !== "class")) first = cls;
  }
  sortClasses(s.classes);
  if (first) s.activeClassId = first.id;
  App.ui.me = null;
  App.save();
  location.hash = "#dashboard";
  App.render();
  UI.toast(t("me.saved"), "ok", { label: "↶ " + t("undo"), onClick: () => { Object.assign(s, JSON.parse(snap)); App.save(); App.render(); } });
}
