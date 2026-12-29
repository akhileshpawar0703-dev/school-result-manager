/* Main application: routing, views, events */

const DEFAULT_SUBJECTS = {
  en: ["Marathi", "Hindi", "English", "Mathematics", "Science", "Social Science"],
  mr: ["मराठी", "हिंदी", "इंग्रजी", "गणित", "विज्ञान", "इतिहास व भूगोल"],
};

const App = {
  state: null,
  view: "dashboard",
  ui: { search: "", resultFilter: "all", sel: { students: new Set(), results: new Set(), classes: new Set() } },
  undo: {},

  init() {
    App.state = Store.load();
    document.querySelectorAll(".lang-toggle button").forEach((b) =>
      b.addEventListener("click", () => {
        App.state.settings.lang = b.dataset.lang;
        App.save();
        App.render();
      })
    );
    document.getElementById("classSelect").addEventListener("change", (e) => {
      if (e.target.value === "__add") {
        e.target.value = App.state.activeClassId || "";
        return openClassModal();
      }
      if (e.target.value === "__me") {
        e.target.value = App.state.activeClassId || "";
        App.ui.me = null;
        location.hash = "#me";
        return;
      }
      App.state.activeClassId = e.target.value;
      App.ui.search = "";
      App.clearSel();
      App.save();
      App.render();
    });
    document.getElementById("menuToggle").addEventListener("click", () => document.getElementById("sidebar").classList.toggle("open"));
    document.querySelectorAll("[data-size]").forEach((b) =>
      b.addEventListener("click", () => {
        const s = App.state.settings;
        s.fontScale = Math.min(1.4, Math.max(0.85, Math.round(((s.fontScale || 1) + +b.dataset.size * 0.1) * 100) / 100));
        App.save();
        App.applyFontScale();
      })
    );
    document.getElementById("helpBtn").addEventListener("click", () => openHelp());
    document.getElementById("acctBtn").addEventListener("click", () => Auth.openMenu());
    document.getElementById("sideLogout").addEventListener("click", () => Auth.logout());
    // big radio cards: highlight the chosen one
    document.addEventListener("change", (e) => {
      if (!e.target.matches(".role-card input[type=radio]")) return;
      e.target.closest(".role-pick")?.querySelectorAll(".role-card").forEach((c) => c.classList.toggle("on", c.querySelector("input").checked));
    });
    App.applyFontScale();
    window.addEventListener("hashchange", App.route);
    document.addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && App.view === "marks" && !e.target.matches("input[type=text]:not(.mark-input), textarea")) {
        e.preventDefault();
        App.doUndo();
      }
    });
    // "add to home screen" offered by the browser: kept for Settings → App
    // a "⋯ More" menu closes when tapping anywhere else
    document.addEventListener("click", (e) => { document.querySelectorAll("details.more-menu[open]").forEach((d) => { if (!d.contains(e.target) || e.target.closest(".more-list .btn")) d.open = false; }); });
    window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); App.installPrompt = e; });
    App.route();
    Cloud.init();
  },

  route() {
    const v = (location.hash || "#dashboard").slice(1);
    App.view = ["dashboard", "register", "students", "marks", "ocr", "results", "share", "settings", "import", "me"].includes(v) ? v : "dashboard";
    document.getElementById("sidebar").classList.remove("open");
    App.render();
    window.scrollTo(0, 0);
  },

  /** auto: a change the app made by itself (marks that came from a subject teacher), not the teacher's own typing */
  save({ auto = false } = {}) {
    Auth.sync(App.state.settings);
    if (Store.save(App.state)) {
      Cloud.changed({ auto });
      const dot = document.getElementById("savedDot");
      if (dot) {
        dot.classList.add("show");
        clearTimeout(App._savedT);
        App._savedT = setTimeout(() => dot.classList.remove("show"), 1600);
      }
    }
  },

  applyFontScale() {
    document.documentElement.style.fontSize = `${Math.round((App.state.settings.fontScale || 1) * 100)}%`;
  },

  clearSel() {
    Object.values(App.ui.sel).forEach((s) => s.clear());
  },

  activeClass() {
    return App.state.classes.find((c) => c.id === App.state.activeClassId) || null;
  },

  pushUndo(cls) {
    const st = (App.undo[cls.id] = App.undo[cls.id] || []);
    st.push(JSON.stringify({ marks: cls.marks, remarks: cls.remarks }));
    if (st.length > 50) st.shift();
  },

  doUndo() {
    const cls = App.activeClass();
    if (!cls) return;
    const st = App.undo[cls.id];
    if (!st || !st.length) return;
    const snap = JSON.parse(st.pop());
    cls.marks = snap.marks;
    cls.remarks = snap.remarks;
    App.save();
    App.render();
    UI.toast(t("undo") + " ✓");
  },

  render() {
    const s = App.state;
    applyI18n();
    document.querySelectorAll(".lang-toggle button").forEach((b) => b.classList.toggle("active", b.dataset.lang === s.settings.lang));
    document.querySelectorAll(".sidebar a").forEach((a) => a.classList.toggle("active", a.dataset.view === App.view));
    document.getElementById("brandSchool").textContent = s.settings.schoolName || t("appTagline");
    const acc = Auth.current;
    if (acc) document.getElementById("acctBtn").innerHTML = `${Auth.avatar(acc)}<span class="acct-name">${esc(acc.name.split(" ")[0])}</span>`;
    Cloud.paint();
    document.body.classList.toggle("lang-mr", s.settings.lang === "mr");
    Auth.applyTheme(s.settings.theme);

    const sel = document.getElementById("classSelect");
    sel.innerHTML =
      (s.classes.length ? "" : `<option value="">${esc(t("selectClass"))}</option>`) +
      myClasses().map((c) => `<option value="${c.id}" ${c.id === s.activeClassId ? "selected" : ""}>${c.roleSet ? (c.role === "subject" ? "📘 " : "👩‍🏫 ") : ""}${esc(classLabel(c))}</option>`).join("") +
      (s.classes.some((c) => c.notMine) ? `<optgroup label="${esc(t("me.others"))}">${s.classes.filter((c) => c.notMine).map((c) => `<option value="${c.id}" ${c.id === s.activeClassId ? "selected" : ""}>${esc(classLabel(c))}</option>`).join("")}</optgroup>` : "") +
      `<option value="__me">👩‍🏫 ${esc(t("me.title"))}</option>` +
      `<option value="__add">＋ ${esc(t("addClass"))}</option>`;

    const root = document.getElementById("view");
    document.body.classList.remove("focus-mode", "re-typing");
    const cls = App.activeClass();
    // a new teacher: a few questions first (about you, your classes, your subjects)
    if (!s.classes.length && !s.settings.setupDone && !s.settings.wizardDone && !(s.register || []).length && App.view === "dashboard") return viewSetup(root);
    const needsClass = ["students", "marks", "ocr", "results"].includes(App.view);
    if (needsClass && !cls) {
      root.innerHTML = noClassHtml();
      root.querySelector("[data-add-class]")?.addEventListener("click", () => openClassModal());
      root.querySelector("[data-wizard]")?.addEventListener("click", () => { App.wizard = null; viewWizard(root); });
      return;
    }
    const views = { dashboard: viewDashboard, students: viewStudents, marks: viewMarks, ocr: viewOcr, results: viewResults, settings: viewSettings, import: viewImport, register: viewRegister, share: viewShare, me: viewMe };
    views[App.view](root, cls);
    if (App.view === "dashboard" && typeof Inbox !== "undefined") { Inbox.paint(); Inbox.check(); }
    // a page that just opened slides in softly (not every small redraw)
    if (App._lastView !== App.view) {
      App._lastView = App.view;
      root.classList.remove("view-enter");
      void root.offsetWidth;
      root.classList.add("view-enter");
    }
  },
};

function classLabel(c) {
  return `${c.name}${c.division ? " – " + c.division : ""}${c.exam ? " · " + c.exam : ""}`;
}

function noClassHtml() {
  return `<div class="card empty big">🏫<p>${esc(t("noClass"))}</p><p class="muted small">${esc(t("imp.hint"))}</p>
    <div class="row gap wrap" style="justify-content:center">
      <a class="btn btn-primary btn-lg" href="#import">📥 ${esc(t("imp.title"))}</a>
      <button class="btn btn-ghost btn-lg" data-wizard>✨ ${esc(t("wiz.title"))}</button>
      <button class="btn btn-ghost" data-add-class>＋ ${esc(t("addClass"))}</button>
    </div></div>`;
}

/* ================= Help ================= */
function openHelp() {
  const text = t("help." + App.view);
  const m = UI.modal({
    title: `${t("help")} – ${t("nav." + App.view)}`,
    body: `<div class="help-text">${text.split(/(?<=[.।!?])\s+/).map((x) => `<p>${esc(x)}</p>`).join("")}</div>`,
    actions: [
      { label: t("listen"), cls: "btn-ghost", onClick: () => { UI.speak(text); return false; } },
      { label: t("close"), cls: "btn-primary", onClick: () => { if ("speechSynthesis" in window) speechSynthesis.cancel(); } },
    ],
  });
  return m;
}

/* ================= First-time setup wizard ================= */
const WIZ_SUBJECTS = {
  en: ["Marathi", "Hindi", "English", "Mathematics", "Science", "History", "Geography", "Social Science", "Environmental Studies", "Physical Education", "Art", "Work Experience"],
  mr: ["मराठी", "हिंदी", "इंग्रजी", "गणित", "विज्ञान", "इतिहास", "भूगोल", "इतिहास व भूगोल", "परिसर अभ्यास", "शारीरिक शिक्षण", "कला", "कार्यानुभव"],
};

function viewWizard(root) {
  const s = App.state;
  const lang = s.settings.lang;
  const W = (App.wizard = App.wizard || {
    step: 0,
    className: "", division: "", exam: "",
    subjects: null,
    extra: "",
    pattern: null,
    role: "class",
    names: "",
  });
  const steps = ["start", "class", "subjects", "students", "done"];
  const st = steps[W.step];
  const level = classLevel(W.className);
  if (!W.subjects) W.subjects = new Set(defaultSubjectNames(level, lang));
  if (!W.pattern) W.pattern = PATTERN_PRESETS.find((p) => [p.ak, p.sa].join() === patternFor(level).join())?.id || "5-6";
  const subjList = [...new Set([...defaultSubjectNames(level, lang), ...WIZ_SUBJECTS[lang], ...defaultSubjectNames(null, lang), ...W.subjects])];
  let body = "";
  if (st === "start") {
    body = `<h3>👋 ${esc(t("wiz.startQ"))}</h3>
      <div class="big-choices">
        <a class="big-choice" href="#import"><span>📥</span>${esc(t("wiz.startImport"))}<small>${esc(t("wiz.startImportHelp"))}</small></a>
        <button class="big-choice" id="wOwn"><span>✍️</span>${esc(t("wiz.startOwn"))}<small>${esc(t("wiz.startOwnHelp"))}</small></button>
      </div>`;
  } else if (st === "class") {
    body = `<h3>📚 ${esc(t("wiz.class"))}</h3>
      <div class="form-row"><label>${esc(t("className"))} *</label><input id="wClass" class="input-lg" value="${esc(W.className)}" /></div>
      <div class="form-row"><label>${esc(t("division"))}</label><input id="wDiv" class="input-lg" value="${esc(W.division)}" placeholder="A" /></div>
      <h3 class="mt">👩‍🏫 ${esc(t("cls.role"))}</h3>
      <div class="role-pick">
        <label class="role-card ${W.role !== "subject" ? "on" : ""}"><input type="radio" name="wrole" value="class" ${W.role !== "subject" ? "checked" : ""}/><b>${esc(t("cls.roleClass"))}</b><small>${esc(t("cls.roleClassHelp"))}</small></label>
        <label class="role-card ${W.role === "subject" ? "on" : ""}"><input type="radio" name="wrole" value="subject" ${W.role === "subject" ? "checked" : ""}/><b>${esc(t("cls.roleSubject"))}</b><small>${esc(t("cls.roleSubjectHelp"))}</small></label>
      </div>`;
  } else if (st === "subjects") {
    body = `<h3>📖 ${esc(t("wiz.subjects"))}</h3><p class="muted">${esc(t("wiz.subjectsHelp"))}</p>
      <div class="chip-grid">${subjList.map((n) => `<label class="chip ${W.subjects.has(n) ? "on" : ""}"><input type="checkbox" data-sub="${esc(n)}" ${W.subjects.has(n) ? "checked" : ""}/> ${esc(n)}</label>`).join("")}</div>
      <div class="row gap wrap mt"><input id="wExtra" placeholder="${esc(t("otherSubject"))}" /><button class="btn btn-ghost" id="wAddSub">＋ ${esc(t("add"))}</button></div>
      <div class="form-row mt"><label>${esc(t("wiz.pattern"))}</label>
        <select id="wPattern" class="input-lg">${PATTERN_PRESETS.map((p) => `<option value="${p.id}" ${p.id === W.pattern ? "selected" : ""}>${esc(t("cls.preset", { s: p.id, a: p.ak, b: p.sa }))}</option>`).join("")}</select></div>
      <p class="muted small">${esc(t("wiz.patternHelp"))}</p>
      ${W.role === "subject" ? `<p class="note">☑ ${esc(t("wiz.mineHelp"))}</p>` : ""}`;
  } else if (st === "students") {
    body = `<h3>👨‍🎓 ${esc(t("wiz.students"))}</h3><p class="muted">${esc(t("wiz.studentsHelp"))}</p>
      <textarea id="wNames" rows="10" class="names-box" placeholder="Aarav Patil&#10;Sai Deshmukh&#10;…">${esc(W.names)}</textarea>`;
  } else {
    body = `<div class="empty big">🎉<h3>${esc(t("wiz.done"))}</h3><p>${esc(t("wiz.doneText"))}</p></div>
      <div class="big-choices">
        <a class="big-choice" href="#marks"><span>✍️</span>${esc(t("home.step2"))}</a>
        <a class="big-choice" href="#ocr"><span>📷</span>${esc(t("home.step3"))}</a>
      </div>`;
  }
  root.innerHTML = `
    <div class="wizard card">
      <div class="wiz-head"><h2>✨ ${esc(t("wiz.title"))}</h2><span class="muted">${esc(t("wiz.step", { a: fmt(W.step + 1), b: fmt(steps.length) }))}</span></div>
      <div class="wiz-progress"><div style="width:${((W.step + 1) / steps.length) * 100}%"></div></div>
      <div class="wiz-body">${body}</div>
      ${st !== "done" ? `<div class="wiz-foot">
        ${W.step > 0 ? `<button class="btn btn-ghost btn-lg" id="wBack">← ${esc(t("back"))}</button>` : `<button class="btn btn-ghost" id="wSkip">${esc(t("skip"))}</button>`}
        <button class="btn btn-primary btn-lg" id="wNext">${esc(st === "students" ? t("finish") : t("next"))} →</button>
      </div>` : ""}
    </div>`;

  const collect = () => {
    if (st === "class") {
      const was = W.className;
      W.className = root.querySelector("#wClass").value.trim();
      W.division = root.querySelector("#wDiv").value.trim();
      W.role = root.querySelector('input[name="wrole"]:checked')?.value || "class";
      if (was !== W.className) { W.subjects = null; W.pattern = null; }
    } else if (st === "subjects") {
      W.pattern = root.querySelector("#wPattern").value;
    } else if (st === "students") {
      W.names = root.querySelector("#wNames").value;
    }
  };
  root.querySelector("#wOwn")?.addEventListener("click", () => { W.step++; viewWizard(root); });
  root.querySelectorAll("[data-sub]").forEach((c) => c.addEventListener("change", () => {
    c.checked ? W.subjects.add(c.dataset.sub) : W.subjects.delete(c.dataset.sub);
    c.closest(".chip").classList.toggle("on", c.checked);
  }));
  root.querySelector("#wAddSub")?.addEventListener("click", () => {
    collect();
    const v = root.querySelector("#wExtra").value.trim();
    if (v) W.subjects.add(v);
    viewWizard(root);
  });
  root.querySelector("#wSkip")?.addEventListener("click", () => { s.settings.wizardDone = true; App.save(); App.render(); });
  root.querySelector("#wBack")?.addEventListener("click", () => { collect(); W.step--; viewWizard(root); });
  root.querySelector("#wNext")?.addEventListener("click", () => {
    collect();
    if (st === "class" && !W.className) { root.querySelector("#wClass").classList.add("invalid"); root.querySelector("#wClass").focus(); return; }
    if (st === "subjects" && !W.subjects.size) return UI.toast(t("wiz.subjectsHelp"), "err");
    if (st === "students") {
      const c = newClass({
        name: W.className, division: W.division, exam: W.exam,
        subjects: [...W.subjects].map((n) => { const p = PATTERN_PRESETS.find((x) => x.id === W.pattern); return makeSubject(n, classLevel(W.className), lang, p ? [p.ak, p.sa] : null); }),
        role: W.role,
        mySubjects: [],
      });
      if (c.role === "subject") c.mySubjects = c.subjects.map((x) => x.id);
      c.roleSet = true;
      addNamesToClass(c, W.names, 1);
      s.classes.push(c);
      s.activeClassId = c.id;
      s.settings.wizardDone = true;
      App.save();
      document.getElementById("classSelect").innerHTML = `<option>${esc(classLabel(c))}</option>`;
    }
    W.step++;
    viewWizard(root);
    if (steps[W.step] === "done") App.wizard = null;
  });
  setTimeout(() => root.querySelector(".wiz-body input, .wiz-body textarea")?.focus(), 50);
}

/** Add names (one per line; "12 Name" or "12<TAB>Name" also accepted) */
function addNamesToClass(cls, text, startRoll) {
  let roll = startRoll;
  let n = 0;
  for (let line of String(text).split(/\r?\n/)) {
    line = line.trim();
    if (!line) continue;
    let r = null;
    const m = fromMarathiDigits(line).match(/^(\d+)[\s.,)\t-]+(.+)$/);
    if (m) { r = m[1]; line = m[2].trim(); }
    if (!r) {
      while (cls.students.some((s) => String(s.roll) === String(roll))) roll++;
      r = String(roll++);
    }
    if (cls.students.some((s) => String(s.roll) === r)) continue;
    const nm = line.replace(/\t.*/, "");
    const rec = { id: uid(), roll: r, name: nm };
    if (/[\u0900-\u097F]/.test(nm) && !/[A-Za-z]/.test(nm)) { rec.nameMr = nm; rec.nameMrAuto = false; } else fillMarathi(rec);
    cls.students.push(rec);
    n++;
  }
  cls.students.sort(sortByRoll);
  return n;
}

/* ================= Dashboard ================= */
/** "Me" summary: my classes and what I do there */
function meCardHtml() {
  const mine = myClasses().filter((c) => c.roleSet);
  if (!mine.length) return "";
  return `<div class="card me-card">
    <div class="me-card-list">${mine.map((c) => `<span class="me-pill ${c.role === "subject" ? "sub" : "ct"}"><b>${esc(c.name)}${c.division ? " – " + esc(c.division) : ""}</b> ${esc(roleText(c))}</span>`).join("")}</div>
    <button class="btn btn-ghost btn-sm" id="meEdit">✏️ ${esc(t("me.change"))}</button>
  </div>`;
}


function viewDashboard(root, cls) {
  const s = App.state;
  let statsHtml = "", stepsHtml = "";
  if (cls) {
    const rows = computeResults(cls, s.settings);
    const st = computeStats(cls, rows, s.settings);
    statsHtml = `
      <div class="stats">
        <div class="stat"><div class="stat-label">${esc(t("totalStudents"))}</div><div class="stat-val">${fmt(st.total)}</div></div>
        <div class="stat"><div class="stat-label">${esc(t("marksEntered"))}</div><div class="stat-val">${fmt(st.complete)} / ${fmt(st.total)}</div></div>
        <div class="stat stat-green"><div class="stat-label">${esc(t("passPercent"))}</div><div class="stat-val">${fmt(st.passPercent)}%</div></div>
        <div class="stat"><div class="stat-label">${esc(t("subjects"))}</div><div class="stat-val">${fmt(cls.subjects.length)}</div></div>
      </div>`;
    const done1 = cls.students.length > 0;
    const done2 = st.total > 0 && st.complete === st.total;
    const anyMarks = rows.some((r) => r.entered > 0);
    const tiles = [
      { n: 1, href: "#students", icon: "students", label: t("home.step1"), done: done1 },
      { n: 2, href: "#marks", icon: "marks", label: t("home.step2"), done: done2 },
      { n: 3, href: "#ocr", icon: "camera", label: t("home.step3"), done: done2 },
      isClassTeacher(cls) ? { n: 4, href: "#results", icon: "print", label: t("home.step4"), done: false } : { n: 4, href: "#share", icon: "share", label: t("home.sendMarks"), done: false },
    ];
    const nextN = !done1 ? 1 : !anyMarks ? 2 : !done2 ? 2 : 4;
    stepsHtml = `<div class="home-steps">${tiles.map((x) => `
      <a href="${x.href}" class="home-step ${x.done ? "done" : ""} ${x.n === nextN ? "next" : ""}">
        <span class="hs-num">${x.done ? "✓" : fmt(x.n)}</span>
        <span class="hs-icon c${x.n}">${icon(x.icon)}</span>
        <span class="hs-label">${esc(x.label)}</span>
        ${x.n === nextN ? `<span class="hs-tag">${esc(t("home.next"))} →</span>` : x.done ? `<span class="hs-tag ok">${esc(t("home.done"))}</span>` : ""}
      </a>`).join("")}</div>`;
  }
  root.innerHTML = `
    <section class="dash-hero">
      <div class="dh-text">
        <p class="dh-hi">${esc(t(new Date().getHours() < 12 ? "dash.morning" : new Date().getHours() < 17 ? "dash.afternoon" : "dash.evening"))} 🙏</p>
        <h2>${esc(s.settings.teacherName || t("welcome"))}</h2>
        <p class="dh-sub">${cls ? `${esc(classLabel(cls))} · ` : ""}${esc(t("academicYear"))} ${fmt(s.settings.academicYear)}${s.settings.schoolName ? ` · ${esc(s.settings.schoolName)}` : ""}</p>
        <div class="row gap wrap">
          <button class="btn btn-primary" data-add-class>＋ ${esc(t("addClass"))}</button>
          <button class="btn btn-ghost" id="dashHelp">❓ ${esc(t("help"))}</button>
        </div>
      </div>
      <div class="dh-art" aria-hidden="true">${ART.school(t("auth.schoolSign"))}</div>
    </section>
    ${School.bannerHtml()}
    <div id="inboxSlot">${Inbox.html()}</div>
    ${roleAskHtml(cls)}
    ${cls ? meCardHtml() + stepsHtml + statsHtml : (s.register || []).length ? `<div class="card empty big">👩‍🏫<p>${esc(t("me.intro"))}</p><a class="btn btn-primary btn-lg" href="#me">${esc(t("me.title"))}</a></div>` : noClassHtml()}
    ${(s.register || []).length ? `<a class="card reg-link" href="#register">📋 <b>${esc(t("reg.title"))}</b> · ${esc(t("reg.count", { n: fmt(s.register.length), c: fmt(Register.classes().length) }))} →</a>` : ""}
    ${s.classes.length > 1 ? `
    <h3 class="section-title">${esc(t("classesCount"))}</h3>
    <div class="class-list">
      ${s.classes.map((c) => `
        <div class="class-card ${c.id === s.activeClassId ? "active" : ""}" data-pick="${c.id}">
          <div><b>${esc(c.name)} ${esc(c.division)}</b><div class="muted small">${esc(c.exam)}</div></div>
          <div class="muted small">${fmt(c.students.length)} ${esc(t("nav.students"))} · ${fmt(c.subjects.length)} ${esc(t("subjects"))}</div>
          <button class="icon-btn" data-edit-class="${c.id}" title="${esc(t("edit"))}">✏️</button>
        </div>`).join("")}
    </div>` : ""}
    <p class="muted small center mt">🔒 ${esc(t(Auth.current?.cloud ? "cl.dataNote" : "dataNote"))}</p>`;
  root.querySelectorAll("[data-add-class]").forEach((b) => b.addEventListener("click", () => openClassModal()));
  root.querySelector("[data-wizard]")?.addEventListener("click", () => { App.wizard = null; viewWizard(root); });
  School.bindBanner(root);
  root.querySelector("#dashHelp").addEventListener("click", openHelp);
  bindRoleAsk(root, cls);
  root.querySelector("#meEdit")?.addEventListener("click", () => { App.ui.me = null; location.hash = "#me"; });
  root.querySelectorAll("[data-pick]").forEach((el) =>
    el.addEventListener("click", (e) => {
      if (e.target.closest("[data-edit-class]")) return;
      App.state.activeClassId = el.dataset.pick;
      App.clearSel();
      App.save();
      App.render();
    })
  );
  root.querySelectorAll("[data-edit-class]").forEach((b) => b.addEventListener("click", () => openClassModal(App.state.classes.find((c) => c.id === b.dataset.editClass))));
}

/* ================= Class modal ================= */
function openClassModal(existing, opts = {}) {
  const s = App.state;
  const lang = s.settings.lang;
  const cn = COMP_NAMES[lang] || COMP_NAMES.en;
  const draft = existing
    ? JSON.parse(JSON.stringify({ name: existing.name, division: existing.division, exam: existing.exam, role: existing.role, mySubjects: existing.mySubjects, terms: existing.terms, subjects: existing.subjects }))
    : { name: "", division: "", exam: "", role: "class", mySubjects: [], terms: defaultTerms(lang), subjects: null };
  let openSub = opts.openSubject ? draft.subjects.findIndex((x) => x.id === opts.openSubject) : null; // subject whose parts are being edited
  if (openSub === -1) openSub = null;

  const typeOf = (sub) => {
    const ids = sub.components.map((c) => c.id).join(",");
    if (sub.components.length && hasTools(sub) && sub.components.every((c) => partGroup(c))) return "tools";
    return ids === "ak,sa" ? "aksa" : ids === "ak,sw,so" || ids === "ak,so,sw" ? "split" : ids === "ak" ? "ak" : "custom";
  };
  const grpMax = (sub, g) => sub.components.filter((c) => partGroup(c) === g).reduce((n, c) => n + (+c.max || 0), 0);
  const presetFromName = () => {
    const lv = classLevel(draft.name);
    return PATTERN_PRESETS.find((p) => [p.ak, p.sa].join() === patternFor(lv).join())?.id || "5-6";
  };
  const comp = (sub, id) => sub.components.find((c) => c.id === id);
  const saMax = (sub) => grpMax(sub, "sa");
  /** a class of इ. 7–8 still on the old 50 + 50 */
  const oldPattern = () => {
    const lv = classLevel(draft.name);
    if (lv === null || lv > 8) return false;
    const [a, b] = patternFor(lv);
    return draft.subjects.some((x) => x.kind !== "co" && grpMax(x, "ak") && saMax(x) && (grpMax(x, "ak") !== a || saMax(x) !== b));
  };
  const grTable = () => {
    const lv = classLevel(draft.name);
    const rows = [["1-2", 70, 30], ["3-4", 60, 40], ["5-6", 50, 50], ["7-8", 40, 60]];
    const hit = (id) => { const [a, b] = id.split("-").map(Number); return lv !== null && lv >= a && lv <= b; };
    return `<details class="gr-table" ${lv !== null && lv <= 8 && oldPattern() ? "open" : ""}>
      <summary>📋 ${esc(t("gr.title"))}</summary>
      <div class="table-wrap"><table class="table compact">
        <thead><tr><th>${esc(t("gr.std"))}</th><th>${esc(cn.ak)}</th><th>${esc(t("gr.oral"))}</th><th>${esc(t("gr.written"))}</th><th>${esc(t("gr.saTotal"))}</th><th>${esc(t("total"))}</th></tr></thead>
        <tbody>${rows.map(([id, a, b]) => `<tr class="${hit(id) ? "hit" : ""}"><td>${esc(t("gr.stdN", { s: id }))}</td><td>${a}</td><td>${SA_ORAL}</td><td>${b - SA_ORAL}</td><td>${b}</td><td>100</td></tr>`).join("")}
          <tr><td>${esc(t("gr.co"))}</td><td>100</td><td>–</td><td>–</td><td>–</td><td>100</td></tr></tbody>
      </table></div>
      <ul class="small muted gr-notes"><li>${esc(t("gr.n1"))}</li><li>${esc(t("gr.n2"))}</li><li>${esc(t("gr.n3"))}</li><li>${esc(t("gr.n4"))}</li></ul>
    </details>`;
  };
  const fillDefaults = () => {
    const lv = classLevel(draft.name);
    draft.subjects = defaultSubjectNames(lv, lang).map((n) => makeSubject(n, lv, lang));
  };
  if (!draft.subjects) fillDefaults();

  const subjRows = () => draft.subjects.map((sub, i) => {
    const ty = typeOf(sub);
    const ak = sub.components.find((c) => c.id === "ak"), sa = sub.components.find((c) => c.id === "sa");
    const mine = draft.role === "subject";
    return `
      <tr data-i="${i}">
        ${mine ? `<td class="chk"><input type="checkbox" data-mine ${draft.mySubjects.includes(sub.id) ? "checked" : ""} title="${esc(t("cls.iTeach"))}"/></td>` : ""}
        <td><input data-f="name" value="${esc(sub.name)}" /></td>
        <td><select data-f="type">
          <option value="tools" ${ty === "tools" ? "selected" : ""}>${esc(t(sub.kind === "co" ? "cls.typeToolsCo" : "cls.typeTools"))}</option>
          ${ty === "aksa" ? `<option value="aksa" selected>${esc(cn.ak)} + ${esc(cn.sa)} (${esc(t("cls.oldWay"))})</option>` : ""}
          ${ty === "split" ? `<option value="split" selected>${esc(t("cls.splitType", { a: cn.ak }))} (${esc(t("cls.oldWay"))})</option>` : ""}
          ${ty === "ak" ? `<option value="ak" selected>${esc(t("cls.onlyAk", { a: cn.ak }))} (${esc(t("cls.oldWay"))})</option>` : ""}
          ${ty === "custom" ? `<option value="custom" selected>${esc(t("cls.custom"))}</option>` : ""}
        </select></td>
        <td>${ty === "tools" ? `<button class="tools-sum" data-parts="${i}" title="${esc(t("cls.parts"))}">${sub.components.filter((c) => partGroup(c) === "ak").map((c) => `${esc(partShort(c, lang))} ${fmt(c.max)}`).join(" · ")} = <b>${fmt(grpMax(sub, "ak"))}</b></button>`
          : ty !== "custom" && ak ? `<input data-f="akmax" type="number" min="0" value="${ak.max}" />` : ""}</td>
        <td>${ty === "tools" ? (saMax(sub) ? `<small class="nowrap">${sub.components.filter((c) => partGroup(c) === "sa").map((c) => `${esc(partShort(c, lang))} ${fmt(c.max)}`).join(" + ")} = <b>${fmt(saMax(sub))}</b></small>` : "–")
          : ty === "aksa" && sa ? `<input data-f="samax" type="number" min="0" value="${sa.max}" />`
          : ty === "split" ? `<span class="nowrap split-in"><input data-f="somax" type="number" min="0" value="${comp(sub, "so").max}" title="${esc(cn.so)}" /> + <input data-f="swmax" type="number" min="0" value="${comp(sub, "sw").max}" title="${esc(cn.sw)}" /></span>`
          : ty === "custom" ? `<small>${sub.components.map((c) => esc(c.name) + " " + c.max).join(" + ")}</small>` : "–"}</td>
        <td class="nowrap"><b>${subjectMax(sub)}</b></td>
        <td class="nowrap"><button class="icon-btn" data-parts="${i}" title="${esc(t("cls.parts"))}">⚙️</button><button class="icon-btn" data-rm="${i}" title="${esc(t("delete"))}">🗑</button></td>
      </tr>
      ${openSub === i && ty === "tools" ? `<tr class="parts-row"><td colspan="${mine ? 7 : 6}">
        <div class="parts-box tools-box">
          <b>${esc(sub.name)} – ${esc(t("cls.toolsTitle"))}</b> <small class="muted">${esc(t("cls.toolsHelp"))}</small>
          <div class="tools-grid">${AK_TOOLS.map((tl) => { const c = comp(sub, tl.id); return `<label class="tool-in"><span>${esc(toolLabel(tl.id, lang))}</span><input data-tool="${tl.id}" type="number" min="0" value="${c ? c.max : ""}" placeholder="–" /></label>`; }).join("")}</div>
          <div class="small">${esc(cn.ak)}: <b data-aksum>${fmt(grpMax(sub, "ak"))}</b></div>
          ${sub.components.filter((c) => partGroup(c) === "sa").length ? `<b class="mt">${esc(cn.sa)}</b>
          <div class="tools-grid">${sub.components.map((c, k) => partGroup(c) === "sa" ? `<label class="tool-in"><input data-pn="${k}" value="${esc(c.name)}" /><input data-pm="${k}" type="number" min="0" value="${c.max}" /></label>` : "").join("")}</div>` : ""}
          <label class="small">${esc(t("fmt.subjectTeacher"))} <input data-steacher value="${esc(sub.teacher || "")}" style="width:180px" /></label>
          <label class="check"><input type="checkbox" data-intotal ${sub.inTotal !== false ? "checked" : ""}/> ${esc(t("cls.inTotal"))}</label>
          <label class="small">${esc(t("cls.passPct"))} <input data-pass type="number" min="0" max="100" value="${sub.passPercent ?? ""}" placeholder="${s.settings.subjectPassPercent ?? 33}" style="width:70px" /></label>
        </div></td></tr>` : ""}
      ${openSub === i && ty !== "tools" ? `<tr class="parts-row"><td colspan="${mine ? 7 : 6}">
        <div class="parts-box">
          <b>${esc(sub.name)} – ${esc(t("cls.parts"))}</b>
          ${sub.components.map((c, k) => `<div class="part"><input data-pn="${k}" value="${esc(c.name)}" /><input data-pm="${k}" type="number" min="0" value="${c.max}" />
            ${sub.components.length > 1 ? `<button class="icon-btn" data-prm="${k}">✕</button>` : ""}</div>`).join("")}
          <button class="btn btn-ghost btn-sm" data-padd>＋ ${esc(t("cls.addPart"))}</button>
          <label class="small">${esc(t("fmt.subjectTeacher"))} <input data-steacher value="${esc(sub.teacher || "")}" style="width:180px" /></label>
          <label class="check"><input type="checkbox" data-intotal ${sub.inTotal !== false ? "checked" : ""}/> ${esc(t("cls.inTotal"))}</label>
          <label class="small">${esc(t("cls.passPct"))} <input data-pass type="number" min="0" max="100" value="${sub.passPercent ?? ""}" placeholder="${s.settings.subjectPassPercent ?? 33}" style="width:70px" /></label>
        </div></td></tr>` : ""}`;
  }).join("");

  const others = s.classes.filter((c) => c !== existing && c.subjects.length);
  const body = () => `
    <div class="grid-3">
      <div class="form-row"><label>${esc(t("className"))} *</label><input id="cName" value="${esc(draft.name)}" placeholder="V / 5 / पाचवी" /></div>
      <div class="form-row"><label>${esc(t("division"))}</label><input id="cDiv" value="${esc(draft.division)}" placeholder="A" /></div>
      <div class="form-row"><label>${esc(t("cls.label"))}</label><input id="cExam" value="${esc(draft.exam)}" placeholder="${esc(s.settings.academicYear)}" /></div>
    </div>

    <h4>👩‍🏫 ${esc(t("cls.role"))}</h4>
    <div class="role-pick">
      <label class="role-card ${draft.role !== "subject" ? "on" : ""}"><input type="radio" name="role" value="class" ${draft.role !== "subject" ? "checked" : ""}/>
        <b>${esc(t("cls.roleClass"))}</b><small>${esc(t("cls.roleClassHelp"))}</small></label>
      <label class="role-card ${draft.role === "subject" ? "on" : ""}"><input type="radio" name="role" value="subject" ${draft.role === "subject" ? "checked" : ""}/>
        <b>${esc(t("cls.roleSubject"))}</b><small>${esc(t("cls.roleSubjectHelp"))}</small></label>
    </div>

    <h4>📅 ${esc(t("cls.terms"))}</h4>
    <div class="terms-edit">
      ${draft.terms.map((tm, i) => `<div class="term-chip"><input data-term="${i}" value="${esc(tm.name)}" placeholder="${esc((defaultTerms(lang)[i] || {}).name || t("cls.terms"))}" />${draft.terms.length > 1 ? `<button class="icon-btn" data-trm="${i}" title="${esc(t("trm.remove"))}">✕</button>` : ""}</div>`).join("")}
      <button class="btn btn-ghost btn-sm" id="addTerm">＋ ${esc(t("cls.addTerm"))}</button>
    </div>
    ${(() => {
      if (!existing) return "";
      const gone = lostTerms(existing, lang).filter((x) => !draft.terms.some((d) => d.id === x.id));
      return gone.length ? `<div class="note warn trm-lost">♻️ ${esc(t("trm.lostEdit"))}
        <div class="row gap wrap mt">${gone.map((x) => `<button class="btn btn-primary btn-sm" data-trback="${esc(x.id)}">♻️ ${esc(x.name)} · ${esc(t("trm.marks", { n: fmt(x.count) }))}</button>`).join("")}</div></div>` : "";
    })()}

    <div class="row space wrap mt"><h4>📚 ${esc(t("subjects"))}</h4>
      <div class="row gap wrap">
        <select id="cPreset">${PATTERN_PRESETS.map((p) => `<option value="${p.id}" ${p.id === presetFromName() ? "selected" : ""}>${esc(t("cls.preset", { s: p.id, a: p.ak, b: p.sa }))}</option>`).join("")}</select>
        <button class="btn btn-ghost btn-sm" id="applyPreset">${esc(t("cls.applyPreset"))}</button>
        ${others.length ? `<select id="cCopy"><option value="">${esc(t("copySubjectsFrom"))}…</option>${others.map((c) => `<option value="${c.id}">${esc(classLabel(c))}</option>`).join("")}</select>` : ""}
      </div>
    </div>
    ${oldPattern() ? `<p class="note small">⚠️ ${esc(t("gr.fix", { s: classLevel(draft.name), a: patternFor(classLevel(draft.name))[0], b: patternFor(classLevel(draft.name))[1] }))}</p>` : ""}
    ${draft.role === "subject" ? `<p class="note small">☑ ${esc(t("cls.tickMine"))}</p>` : ""}
    <div class="table-wrap"><table class="table compact subj-table">
      <thead><tr>${draft.role === "subject" ? `<th>${esc(t("cls.mine"))}</th>` : ""}<th>${esc(t("subject"))}</th><th>${esc(t("cls.type"))}</th><th>${esc(cn.ak)}</th><th>${esc(cn.sa)}</th><th>${esc(t("total"))}</th><th></th></tr></thead>
      <tbody id="subjBody">${subjRows()}</tbody>
    </table></div>
    <div class="row gap wrap"><button class="btn btn-ghost btn-sm" id="addSubj">＋ ${esc(t("addSubject"))}</button>
      <button class="btn btn-ghost btn-sm" id="resetSubj">↺ ${esc(t("cls.defaults"))}</button></div>
    ${grTable()}`;

  /** read everything typed so far into draft */
  const read = (m) => {
    draft.name = m.querySelector("#cName").value.trim();
    draft.division = m.querySelector("#cDiv").value.trim();
    draft.exam = m.querySelector("#cExam").value.trim();
    draft.role = m.querySelector('input[name="role"]:checked')?.value || "class";
    m.querySelectorAll("[data-term]").forEach((inp) => (draft.terms[+inp.dataset.term].name = inp.value.trim()));
    m.querySelectorAll("#subjBody tr[data-i]").forEach((tr) => {
      const sub = draft.subjects[+tr.dataset.i];
      sub.name = tr.querySelector('[data-f="name"]').value.trim();
      const ak = tr.querySelector('[data-f="akmax"]'), sa = tr.querySelector('[data-f="samax"]');
      if (ak) sub.components.find((c) => c.id === "ak").max = +ak.value || 0;
      if (sa) sub.components.find((c) => c.id === "sa").max = +sa.value || 0;
      const so = tr.querySelector('[data-f="somax"]'), sw = tr.querySelector('[data-f="swmax"]');
      if (so) comp(sub, "so").max = +so.value || 0;
      if (sw) comp(sub, "sw").max = +sw.value || 0;
      const mine = tr.querySelector("[data-mine]");
      if (mine) {
        draft.mySubjects = draft.mySubjects.filter((x) => x !== sub.id);
        if (mine.checked) draft.mySubjects.push(sub.id);
      }
    });
    const pr = m.querySelector(".parts-row");
    if (pr && openSub !== null) {
      const sub = draft.subjects[openSub];
      pr.querySelectorAll("[data-pn]").forEach((inp) => (sub.components[+inp.dataset.pn].name = inp.value.trim()));
      pr.querySelectorAll("[data-pm]").forEach((inp) => (sub.components[+inp.dataset.pm].max = +inp.value || 0));
      if (pr.querySelector("[data-tool]")) {
        // आकारिक tools: a tool with marks is used, an empty one is not
        const tools = [...pr.querySelectorAll("[data-tool]")].filter((inp) => +inp.value > 0).map((inp) => ({ id: inp.dataset.tool, name: comp(sub, inp.dataset.tool)?.name || toolLabel(inp.dataset.tool, lang), max: +inp.value }));
        if (tools.length) sub.components = [...tools, ...sub.components.filter((c) => partGroup(c) === "sa")];
      }
      sub.inTotal = pr.querySelector("[data-intotal]").checked;
      const tch = pr.querySelector("[data-steacher]")?.value.trim();
      if (tch) sub.teacher = tch; else delete sub.teacher;
      const pv = pr.querySelector("[data-pass]").value;
      sub.passPercent = pv === "" ? null : +pv;
    }
  };
  const redraw = (m) => {
    m.querySelector(".modal-body").innerHTML = body();
    bind(m);
  };
  const bind = (m) => {
    m.querySelectorAll('input[name="role"]').forEach((r) => r.addEventListener("change", () => { read(m); redraw(m); }));
    m.querySelector("#addTerm").addEventListener("click", () => {
      read(m);
      const n = draft.terms.length + 1;
      draft.terms.push({ id: "t" + Date.now().toString(36), name: (lang === "mr" ? "सत्र " : "Term ") + n });
      redraw(m);
    });
    m.querySelectorAll("[data-trm]").forEach((b) => b.addEventListener("click", () => {
      read(m);
      const i = +b.dataset.trm;
      const tm = draft.terms[i];
      const n = existing ? termMarkCount(existing, tm.id) : 0;
      const name = tm.name || (defaultTerms(lang)[i] || {}).name || "";
      if (!n) { draft.terms.splice(i, 1); redraw(m); return; }
      // a सत्र with marks: say so plainly, "keep" is the big button; the marks are kept even if it is taken out
      UI.modal({
        title: "⚠️ " + t("trm.askTitle", { t: name }),
        body: `<p>${esc(t("trm.askBody", { t: name, n: fmt(n) }))}</p><p class="muted small">${esc(t("trm.askSafe"))}</p>`,
        actions: [
          { label: t("trm.remove"), cls: "btn-danger", onClick: () => { draft.terms.splice(i, 1); redraw(m); } },
          { label: "✔ " + t("trm.keep"), cls: "btn-primary" },
        ],
      });
    }));
    m.querySelectorAll("[data-trback]").forEach((b) => b.addEventListener("click", () => {
      read(m);
      const lost = lostTerms(existing, lang).find((x) => x.id === b.dataset.trback);
      if (!lost) return;
      const norm = (x) => String(x || "").replace(/\s+/g, "").toLowerCase();
      if (!draft.terms.some((x) => x.id === lost.id || norm(x.name) === norm(lost.name))) draft.terms.splice(Math.min(lost.pos, draft.terms.length), 0, { id: lost.id, name: lost.name });
      else { const d = draft.terms.find((x) => norm(x.name) === norm(lost.name)); if (d && d.id !== lost.id) d.back = lost.id; }
      redraw(m);
      UI.toast(t("trm.backSave", { t: lost.name }));
    }));
    m.querySelectorAll('[data-f="type"]').forEach((sel) => sel.addEventListener("change", () => {
      read(m);
      const sub = draft.subjects[+sel.closest("tr").dataset.i];
      const [pa, ps] = patternFor(classLevel(draft.name));
      const ak = grpMax(sub, "ak") || pa;
      const sa = saMax(sub) || ps;
      const akN = sub.kind !== "co" && ak === 100 ? pa : ak;
      const saN = sub.kind !== "co" && ak === 100 ? ps : sa;
      if (sel.value === "tools") sub.components = subjectComponents(sub.name, "tools", akN, saN, lang);
      else if (sel.value === "aksa") sub.components = patternComponents(akN, saN, lang, false);
      else if (sel.value === "split") sub.components = patternComponents(akN, saN, lang, true);
      else if (sel.value === "ak") sub.components = [{ id: "ak", name: cn.ak, max: 100 }];
      else openSub = +sel.closest("tr").dataset.i;
      redraw(m);
    }));
    m.querySelectorAll("[data-parts]").forEach((b) => b.addEventListener("click", () => { read(m); openSub = openSub === +b.dataset.parts ? null : +b.dataset.parts; redraw(m); }));
    m.querySelectorAll("[data-tool]").forEach((inp) => inp.addEventListener("input", () => {
      const sum = [...m.querySelectorAll("[data-tool]")].reduce((n, x) => n + (+x.value || 0), 0);
      const el = m.querySelector("[data-aksum]");
      if (el) el.textContent = fmt(sum);
    }));
    m.querySelectorAll("[data-prm]").forEach((b) => b.addEventListener("click", () => { read(m); draft.subjects[openSub].components.splice(+b.dataset.prm, 1); redraw(m); }));
    m.querySelector("[data-padd]")?.addEventListener("click", () => {
      read(m);
      draft.subjects[openSub].components.push({ id: "c" + Date.now().toString(36), name: t("cls.newPart"), max: 10 });
      redraw(m);
    });
    m.querySelectorAll("[data-rm]").forEach((b) => b.addEventListener("click", () => { read(m); draft.subjects.splice(+b.dataset.rm, 1); openSub = null; redraw(m); }));
    m.querySelector("#addSubj").addEventListener("click", () => {
      read(m);
      draft.subjects.push(makeSubject("", classLevel(draft.name), lang));
      redraw(m);
      m.querySelector("#subjBody tr[data-i]:last-of-type [data-f='name']")?.focus();
    });
    m.querySelector("#resetSubj").addEventListener("click", () => { read(m); fillDefaults(); openSub = null; redraw(m); });
    m.querySelector("#applyPreset").addEventListener("click", () => {
      read(m);
      const p = PATTERN_PRESETS.find((x) => x.id === m.querySelector("#cPreset").value);
      for (const sub of draft.subjects) {
        if (typeOf(sub) === "custom") continue;
        sub.components = sub.kind === "co" ? subjectComponents(sub.name, "tools", 100, 0, lang) : subjectComponents(sub.name, "tools", p.ak, p.sa, lang);
      }
      redraw(m);
    });
    m.querySelector("#cCopy")?.addEventListener("change", (e) => {
      const src = s.classes.find((c) => c.id === e.target.value);
      if (!src) return;
      read(m);
      draft.subjects = JSON.parse(JSON.stringify(src.subjects)).map((x) => ({ ...x, id: uid() }));
      draft.terms = JSON.parse(JSON.stringify(src.terms));
      redraw(m);
    });
    // class name decides the default subjects for a new class
    if (!existing) m.querySelector("#cName").addEventListener("change", () => {
      read(m);
      if (!draft.touched) { fillDefaults(); redraw(m); m.querySelector("#cDiv").focus(); }
    });
    m.querySelectorAll("#subjBody input, #subjBody select").forEach((el) => el.addEventListener("input", () => (draft.touched = true)));
  };

  const actions = [{ label: t("cancel"), cls: "btn-ghost" }];
  if (existing) {
    actions.unshift({
      label: t("deleteClass"),
      cls: "btn-danger-ghost",
      onClick: () => {
        UI.confirm(t("confirmDelete"), () => {
          s.classes = s.classes.filter((c) => c !== existing);
          s.activeClassId = s.classes[0]?.id || null;
          App.save();
          App.render();
          UI.toast(t("deleted"));
        });
      },
    });
  }
  actions.push({
    label: t("save"),
    cls: "btn-primary",
    onClick: (m) => {
      read(m);
      if (!draft.name) {
        m.querySelector("#cName").classList.add("invalid");
        m.querySelector("#cName").focus();
        return false;
      }
      const subjects = draft.subjects.filter((x) => x.name && x.components.length);
      // an empty name never takes a सत्र out (it gets its usual name back)
      const terms = draft.terms.map((x, i) => ({ id: x.id, name: x.name || (defaultTerms(lang)[i] || {}).name || (lang === "mr" ? "सत्र " : "Term ") + (i + 1) }));
      if (existing) {
        // सत्र taken out: remember the name and place, the marks stay (they can be brought back)
        existing.terms.forEach((tm, i) => { if (!terms.some((x) => x.id === tm.id) && termMarkCount(existing, tm.id)) rememberTerm(existing, tm, i); });
        // a सत्र brought back into one made again with the same name
        draft.terms.forEach((d, i) => { if (d.back) terms[i].back = d.back; });
      }
      const data = { name: draft.name, division: draft.division, exam: draft.exam, role: draft.role, mySubjects: draft.mySubjects.filter((id) => subjects.some((x) => x.id === id)), subjects, terms, roleSet: true, notMine: false };
      let target = existing;
      if (existing) {
        const back = terms.filter((x) => x.back);
        for (const x of terms) delete x.back;
        const removed = existing.terms.filter((tm) => !terms.some((x) => x.id === tm.id) && termMarkCount(existing, tm.id));
        Object.assign(existing, data);
        for (const x of back) restoreTerm(existing, x.back);
        if (existing.oldTerms) existing.oldTerms = existing.oldTerms.filter((x) => !existing.terms.some((y) => y.id === x.id));
        if (existing.oldTerms && !existing.oldTerms.length) delete existing.oldTerms;
        if (removed.length) setTimeout(() => UI.toast(t("trm.removedToast", { t: removed.map((x) => x.name).join(", ") }), "ok", { label: "↶ " + t("undo"), onClick: () => { for (const x of removed) restoreTerm(existing, x.id); App.save(); App.render(); UI.toast(t("trm.backDone", { t: removed.map((x) => x.name).join(", ") })); } }), 400);
      }
      else {
        target = newClass(data);
        s.classes.push(target);
        sortClasses(s.classes);
        s.activeClassId = target.id;
      }
      App.save();
      App.render();
      UI.toast(t("saved"));
      if (opts.onSaved) opts.onSaved(target);
    },
  });

  const m = UI.modal({ title: existing ? t("editClass") : t("addClass"), body: body(), wide: true, actions });
  bind(m);
  return m;
}

/* ================= Students ================= */
function viewStudents(root, cls) {
  const sel = App.ui.sel.students;
  for (const id of [...sel]) if (!cls.students.some((s) => s.id === id)) sel.delete(id);
  const q = App.ui.search.toLowerCase();
  let list = cls.students.filter((s) => !q || String(s.roll).includes(q) || [s.name, s.nameMr, s.gr, s.father, s.mother, s.pen].some((v) => String(v || "").toLowerCase().includes(q)));
  list = SortState.students ? sortRows("students", list, { roll: (s) => +s.roll || s.roll, name: (s) => s.name, nameMr: (s) => s.nameMr || "", gender: (s) => s.gender }) : [...list].sort(sortByRoll);
  const th = (col, label) => `<th class="sortable" data-sort="${col}">${esc(label)}${sortIndicator("students", col)}</th>`;
  const allSel = list.length > 0 && list.every((s) => sel.has(s.id));

  root.innerHTML = `
    <div class="page-head">
      <div><h2>${esc(t("nav.students"))}</h2><p class="muted">${esc(classLabel(cls))} · ${esc(t("totalStudents"))}: ${fmt(cls.students.length)}</p></div>
      <div class="row gap wrap">
        <button class="btn btn-primary btn-lg" id="addStudent">＋ ${esc(t("addStudent"))}</button>
        ${cls.students.length ? "" : `<a class="btn btn-ghost btn-lg" href="#import">📥 ${esc(t("imp.button"))}</a>`}
      </div>
    </div>
    <div class="toolbar">
      <input type="search" id="search" class="search" placeholder="${esc(t("search"))}" value="${esc(App.ui.search)}" />
      <div class="spacer"></div>
      <details class="more-menu"><summary class="btn btn-ghost">⋯ ${esc(t("more"))}</summary>
        <div class="more-list">
          <button class="btn btn-ghost" id="addMany">📋 ${esc(t("addMany"))}</button>
          <a class="btn btn-ghost" href="#import">📥 ${esc(t("imp.button"))}</a>
          ${cls.students.length > 1 ? `<button class="btn btn-ghost" id="rollOrder">🔢 ${esc(t("roll.button"))}</button>` : ""}
          ${cls.students.length ? `<button class="btn btn-ghost" id="mrAll">अ ${esc(t("mr.convertAll"))}</button>
          <button class="btn btn-ghost" id="printList">🖨 ${esc(t("printList"))}</button>` : ""}
          <button class="btn btn-ghost" id="exportBtn">📤 ${esc(t("exportExcel"))}</button>
        </div></details>
    </div>
    ${selectionBar(sel.size, [
      { id: "selPrint", label: "🖨 " + t("printSelected"), cls: "btn-ghost" },
      { id: "selClear", label: "🧹 " + t("clearMarksSelected"), cls: "btn-ghost" },
      { id: "selDelete", label: "🗑 " + t("deleteSelected"), cls: "btn-danger" },
    ])}
    ${cls.students.length ? `
    <div class="card no-pad"><div class="table-wrap">
      <table class="table selectable">
        <thead><tr><th class="chk"><input type="checkbox" id="selAll" ${allSel ? "checked" : ""} title="${esc(t("selectAll"))}"/></th>${th("roll", t("rollNo"))}${th("nameMr", t("nameMr") + " ✏️")}${th("name", t("nameEn"))}${th("gender", t("gender"))}<th class="left">${esc(t("fatherName"))}</th><th class="left">${esc(t("motherName"))}</th><th class="right">${esc(t("actions"))}</th></tr></thead>
        <tbody>
          ${list.map((s) => `<tr class="${sel.has(s.id) ? "sel" : ""}" data-row="${s.id}">
            <td class="chk"><input type="checkbox" data-sel="${s.id}" ${sel.has(s.id) ? "checked" : ""}/></td>
            <td><b>${esc(s.roll)}</b></td>
            <td class="left"><input class="mr-input ${s.nameMrAuto ? "auto" : ""}" data-id="${s.id}" value="${esc(s.nameMr || "")}" placeholder="${esc(t("nameMr"))}" /></td>
            <td class="left small">${esc(s.name)}</td><td>${s.gender ? esc(t(s.gender)) : ""}</td>
            <td class="left">${esc(stField(s, "father"))}</td><td class="left">${esc(stField(s, "mother"))}</td>
            <td class="right nowrap"><button class="icon-btn" data-profile="${s.id}" title="${esc(t("profile.title"))}">👁</button><button class="icon-btn" data-edit="${s.id}" title="${esc(t("edit"))}">✏️</button><button class="icon-btn" data-del="${s.id}" title="${esc(t("delete"))}">🗑</button></td>
          </tr>`).join("")}
        </tbody>
      </table>
    </div></div>` : `<div class="card empty big">👨‍🎓<p>${esc(t("noStudents"))}</p><button class="btn btn-primary btn-lg" id="addMany2">📋 ${esc(t("addMany"))}</button></div>`}`;

  bindSearch(root);
  root.querySelectorAll("[data-sort]").forEach((h) => h.addEventListener("click", () => { toggleSort("students", h.dataset.sort); App.render(); }));
  root.querySelector("#addStudent").addEventListener("click", () => openStudentModal(cls));
  root.querySelector("#rollOrder")?.addEventListener("click", () => openRollModal(cls));
  root.querySelector("#addMany").addEventListener("click", () => openAddManyModal(cls));
  root.querySelector("#addMany2")?.addEventListener("click", () => openAddManyModal(cls));
  root.querySelectorAll("[data-edit]").forEach((b) => b.addEventListener("click", () => openStudentModal(cls, cls.students.find((s) => s.id === b.dataset.edit))));
  root.querySelectorAll("[data-del]").forEach((b) => b.addEventListener("click", () => deleteStudents(cls, [b.dataset.del], false)));
  bindSelection(root, sel, list.map((s) => s.id));
  root.querySelector("#selDelete")?.addEventListener("click", () => deleteStudents(cls, [...sel], true));
  root.querySelector("#selPrint")?.addEventListener("click", () => Print.reportCards(cls, [...sel]));
  root.querySelector("#selClear")?.addEventListener("click", () => {
    UI.confirm(t("confirmDelete"), () => {
      App.pushUndo(cls);
      for (const id of sel) delete cls.marks[id];
      const n = sel.size;
      App.save();
      App.render();
      UI.toast(t("marksCleared", { n }), "ok", { label: t("undo"), onClick: () => App.doUndo() });
    });
  });
  bindMarathiInputs(root, (id) => cls.students.find((x) => x.id === id));
  root.querySelectorAll("[data-profile]").forEach((b) => b.addEventListener("click", () => { const st = cls.students.find((x) => x.id === b.dataset.profile); openProfile({ regId: st.regId, cls, st }); }));
  root.querySelector("#mrAll")?.addEventListener("click", () => { const n = convertAllMarathi(cls.students); App.render(); UI.toast(t("mr.converted", { n: fmt(n) })); });
  root.querySelector("#printList")?.addEventListener("click", () => Print.studentList(cls));
  root.querySelector("#exportBtn").addEventListener("click", () => Excel.exportStudents(cls));
}

/** Bar shown when rows are ticked */
function selectionBar(n, buttons) {
  if (!n) return "";
  return `<div class="sel-bar"><b>☑ ${esc(t("selected", { n: fmt(n) }))}</b><div class="spacer"></div>
    ${buttons.map((b) => `<button class="btn ${b.cls}" id="${b.id}">${esc(b.label)}</button>`).join("")}
    <button class="btn btn-ghost" id="selCancel">✕ ${esc(t("clearSelection"))}</button></div>`;
}

/** Checkbox behaviour: click, shift-click range, select all, click on row */
function bindSelection(root, sel, ids) {
  let last = App.ui.lastSel ?? null;
  root.querySelectorAll("[data-sel]").forEach((c) =>
    c.addEventListener("click", (e) => {
      const id = c.dataset.sel;
      if (e.shiftKey && last !== null) {
        const a = ids.indexOf(last), b = ids.indexOf(id);
        if (a >= 0 && b >= 0) for (let i = Math.min(a, b); i <= Math.max(a, b); i++) c.checked ? sel.add(ids[i]) : sel.delete(ids[i]);
      } else c.checked ? sel.add(id) : sel.delete(id);
      App.ui.lastSel = id;
      App.render();
    })
  );
  root.querySelectorAll("tr[data-row]").forEach((tr) =>
    tr.addEventListener("click", (e) => {
      if (e.target.closest("button, input, a")) return;
      const id = tr.dataset.row;
      sel.has(id) ? sel.delete(id) : sel.add(id);
      App.ui.lastSel = id;
      App.render();
    })
  );
  root.querySelector("#selAll")?.addEventListener("change", (e) => {
    ids.forEach((id) => (e.target.checked ? sel.add(id) : sel.delete(id)));
    App.render();
  });
  root.querySelector("#selCancel")?.addEventListener("click", () => { sel.clear(); App.render(); });
}

function bindSearch(root) {
  const search = root.querySelector("#search");
  if (!search) return;
  search.addEventListener("input", () => {
    App.ui.search = search.value;
    const pos = search.selectionStart;
    App.render();
    const s2 = document.getElementById("search");
    s2.focus();
    s2.setSelectionRange(pos, pos);
  });
}

/** Delete students with an Undo button instead of a scary dialog */
function deleteStudents(cls, ids, ask) {
  const run = () => {
    const snapshot = JSON.stringify({ students: cls.students, marks: cls.marks, remarks: cls.remarks });
    cls.students = cls.students.filter((s) => !ids.includes(s.id));
    for (const id of ids) { delete cls.marks[id]; delete cls.remarks[id]; App.ui.sel.students.delete(id); App.ui.sel.results.delete(id); }
    App.save();
    App.render();
    UI.toast(t("deletedN", { n: fmt(ids.length) }), "ok", {
      label: "↶ " + t("undo"),
      onClick: () => {
        Object.assign(cls, JSON.parse(snapshot));
        App.save();
        App.render();
      },
    });
  };
  if (ask && ids.length > 1) UI.confirm(t("confirmDeleteN", { n: fmt(ids.length) }), run);
  else run();
}

function openAddManyModal(cls) {
  UI.modal({
    title: t("addMany"),
    wide: true,
    body: `<p class="muted">${esc(t("addManyHelp"))}</p>
      <div class="form-row" style="max-width:200px"><label>${esc(t("startRoll"))}</label><input id="mStart" type="number" min="1" value="${nextRoll(cls)}" /></div>
      <textarea id="mNames" rows="12" class="names-box" placeholder="Aarav Patil&#10;Sai Deshmukh&#10;Ananya Jadhav"></textarea>`,
    actions: [
      { label: t("cancel"), cls: "btn-ghost" },
      {
        label: t("save"),
        cls: "btn-primary",
        onClick: (m) => {
          const n = addNamesToClass(cls, m.querySelector("#mNames").value, +m.querySelector("#mStart").value || 1);
          App.save();
          App.render();
          UI.toast(t("addedN", { n: fmt(n) }));
        },
      },
    ],
  });
}

function openStudentModal(cls, st) {
  const isNew = !st;
  const d = st || { roll: nextRoll(cls), name: "", gr: "", gender: "", dob: "", mother: "", contact: "" };
  const body = `
    <div class="grid-2">
      <div class="form-row"><label>${esc(t("rollNo"))} *</label><input id="sRoll" value="${esc(d.roll)}" inputmode="numeric" /></div>
      <div class="form-row"><label>${esc(t("grNo"))}</label><input id="sGr" value="${esc(d.gr || "")}" /></div>
    </div>
    <div class="form-row"><label>${esc(t("nameEn"))} *</label><input id="sName" value="${esc(d.name)}" /></div>
    <div class="form-row"><label>${esc(t("nameMr"))}</label><input id="sNameMr" value="${esc(d.nameMr || "")}" placeholder="${esc(t("mr.autoIfEmpty"))}" /></div>
    <div class="grid-2">
      <div class="form-row"><label>${esc(t("gender"))}</label>
        <select id="sGender"><option value=""></option>${["male", "female", "other"].map((g) => `<option value="${g}" ${d.gender === g ? "selected" : ""}>${esc(t(g))}</option>`).join("")}</select></div>
      <div class="form-row"><label>${esc(t("dob"))}</label><input id="sDob" type="date" value="${esc(toIsoDate(d.dob))}" /></div>
    </div>
    <div class="grid-2">
      <div class="form-row"><label>${esc(t("fatherName"))}</label><input id="sFather" value="${esc(d.father || "")}" /></div>
      <div class="form-row"><label>${esc(t("motherName"))}</label><input id="sMother" value="${esc(d.mother || "")}" /></div>
    </div>
    <div class="grid-2">
      <div class="form-row"><label>${esc(t("contact"))}</label><input id="sContact" value="${esc(d.contact || "")}" inputmode="tel" /></div>
      <div class="form-row"><label>PEN</label><input id="sPen" value="${esc(d.pen || "")}" /></div>
    </div>`;

  const saveStudent = (m, addAnother) => {
    const roll = fromMarathiDigits(m.querySelector("#sRoll").value.trim());
    const name = m.querySelector("#sName").value.trim();
    if (!roll || !name) { UI.toast(t("requiredFields"), "err"); return false; }
    if (cls.students.some((x) => x !== st && String(x.roll) === roll)) { UI.toast(t("duplicateRoll"), "err"); return false; }
    const data = {
      roll, name,
      gr: m.querySelector("#sGr").value.trim(),
      gender: m.querySelector("#sGender").value,
      dob: fromIsoDate(m.querySelector("#sDob").value),
      father: m.querySelector("#sFather").value.trim(),
      mother: m.querySelector("#sMother").value.trim(),
      pen: m.querySelector("#sPen").value.trim(),
      contact: m.querySelector("#sContact").value.trim(),
    };
    const mrTyped = m.querySelector("#sNameMr").value.trim();
    let rec = st;
    if (st) Object.assign(st, data);
    else { rec = { id: uid(), ...data }; cls.students.push(rec); }
    if (mrTyped && mrTyped !== (rec.nameMr || "")) { rec.nameMr = mrTyped; rec.nameMrAuto = false; Translit.learn(rec.name, mrTyped); }
    else if (!mrTyped || rec.nameMrAuto) { rec.nameMr = ""; fillMarathi(rec); }
    cls.students.sort(sortByRoll);
    App.save();
    App.render();
    UI.toast(t("saved"));
    if (addAnother) setTimeout(() => openStudentModal(cls), 50);
  };

  UI.modal({
    title: isNew ? t("addStudent") : t("editStudent"),
    body,
    actions: [
      { label: t("cancel"), cls: "btn-ghost" },
      ...(isNew ? [{ label: t("save") + " ＋", cls: "btn-ghost", onClick: (m) => saveStudent(m, true) }] : []),
      { label: t("save"), cls: "btn-primary", onClick: (m) => saveStudent(m, false) },
    ],
    onOpen: (m) => {
      setTimeout(() => m.querySelector(isNew ? "#sName" : "#sName").focus(), 40);
      m.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && e.target.tagName === "INPUT") {
          e.preventDefault();
          if (saveStudent(m, isNew) !== false) m.close();
        }
      });
    },
  });
}

function nextRoll(cls) {
  const nums = cls.students.map((s) => parseInt(s.roll, 10)).filter((n) => !isNaN(n));
  return String(nums.length ? Math.max(...nums) + 1 : 1);
}
function toIsoDate(v) {
  if (!v) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
  const m = String(v).match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/);
  return m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : "";
}
function fromIsoDate(v) {
  if (!v) return "";
  const [y, m, d] = v.split("-");
  return `${d}/${m}/${y}`;
}

/* ================= Marks entry (spreadsheet-like grid) ================= */
function viewMarksTable(root, cls) {
  const s = App.state;
  if (!cls.terms.some((tm) => tm.id === App.ui.tableTerm)) App.ui.tableTerm = cls.terms[0].id;
  const termId = App.ui.tableTerm;
  const subjects = mySubjectsOf(cls);
  const cols = columnsOf(cls, { termId, subjectIds: subjects.map((x) => x.id) });
  const rows = computeResults(cls, s.settings).sort((a, b) => sortByRoll(a.student, b.student));
  const colIndex = new Map(cols.map((c, i) => [c.id, i]));

  root.innerHTML = `
    <div class="page-head">
      <div><h2>${esc(t("entry.wayTable"))}</h2><p class="muted">${esc(classLabel(cls))}</p></div>
      <div class="row gap wrap">
        <button class="btn btn-ghost" id="tblBack">← ${esc(t("entry.menu"))}</button>
        <button class="btn btn-ghost" id="undoBtn">↶ ${esc(t("undo"))}</button>
      </div>
    </div>
    <div class="toolbar">
      <div class="seg seg-lg">${cls.terms.map((tm) => `<button data-tterm="${tm.id}" class="${tm.id === termId ? "active" : ""}">${esc(tm.name)}</button>`).join("")}</div>
      <div class="spacer"></div>
      <select id="colSubject">${cols.map((c) => `<option value="${c.id}">${esc(c.short)}</option>`).join("")}</select>
      <button class="btn btn-ghost btn-sm" id="fillAB">${esc(t("fillDown"))}</button>
      <button class="btn btn-ghost btn-sm" id="clearCol">${esc(t("clearColumn"))}</button>
    </div>
    <div class="note">⌨️ ${esc(t("marksHelp"))}</div>
    <div class="card no-pad"><div class="table-wrap sheet-wrap">
      <table class="table sheet" id="sheet">
        <thead>
          <tr>
            <th class="sticky-1" rowspan="2">${esc(t("rollNo"))}</th><th class="sticky-2 left" rowspan="2">${esc(t("name"))}</th>
            ${subjects.map((x) => `<th colspan="${x.components.length + 2}" class="sub-h">${esc(x.name)}</th>`).join("")}
            ${isClassTeacher(cls) ? `<th rowspan="2">${esc(t("total"))}</th><th rowspan="2">%</th>` : ""}
          </tr>
          <tr>${subjects.map((x) => x.components.map((c) => `<th>${esc(c.name)}<div class="sub-max">${fmt(c.max)}</div></th>`).join("") + `<th class="tot-h">${esc(t("total"))}</th><th class="gr-h">${esc(t("grade"))}</th>`).join("")}</tr>
        </thead>
        <tbody>
          ${rows.map((r, ri) => {
            const tr = r.terms[termId];
            return `<tr data-sid="${r.student.id}">
            <td class="sticky-1"><b>${esc(r.student.roll)}</b></td>
            <td class="sticky-2 left name-cell">${esc(stName(r.student))}</td>
            ${subjects.map((x) => {
              const sr = tr.subjects[x.id];
              return x.components.map((c) => {
                const key = colKey(termId, x.id, c.id);
                const v = sr.comps[c.id];
                return `<td class="mark-td"><input class="mark-input" data-r="${ri}" data-c="${colIndex.get(key)}" data-col="${key}" value="${v === undefined ? "" : esc(v)}" inputmode="decimal" autocomplete="off" /></td>`;
              }).join("") + `<td class="calc" data-k="tot-${x.id}">${sr.entered ? fmt(sr.total) : ""}</td><td class="calc gr" data-k="gr-${x.id}">${esc(sr.grade)}</td>`;
            }).join("")}
            ${isClassTeacher(cls) ? `<td class="calc" data-k="total">${tr.entered ? fmt(tr.total) : ""}</td><td class="calc" data-k="pct">${tr.complete ? fmt(tr.percent) : ""}</td>` : ""}
          </tr>`;
          }).join("")}
        </tbody>
      </table>
    </div></div>`;

  const sheet = root.querySelector("#sheet");
  const refreshRow = (sid) => {
    const r = computeResults({ ...cls, students: cls.students.filter((x) => x.id === sid) }, s.settings)[0];
    const tr = r.terms[termId];
    const row = sheet.querySelector(`tr[data-sid="${sid}"]`);
    for (const x of subjects) {
      const sr = tr.subjects[x.id];
      row.querySelector(`[data-k="tot-${x.id}"]`).textContent = sr.entered ? fmt(sr.total) : "";
      row.querySelector(`[data-k="gr-${x.id}"]`).textContent = sr.grade;
    }
    const tot = row.querySelector('[data-k="total"]');
    if (tot) { tot.textContent = tr.entered ? fmt(tr.total) : ""; row.querySelector('[data-k="pct"]').textContent = tr.complete ? fmt(tr.percent) : ""; }
  };
  const commit = (inp, raw, { undo = true } = {}) => {
    const sid = inp.closest("tr").dataset.sid;
    const col = getColumn(cls, inp.dataset.col);
    const v = parseMark(raw);
    if (v === null || (typeof v === "number" && v > col.max)) {
      inp.classList.add("bad");
      inp.title = v === null ? "?" : t("overMax");
      return false;
    }
    inp.classList.remove("bad");
    inp.title = "";
    const cur = cls.marks[sid]?.[col.id];
    if ((cur ?? "") === v) { inp.value = v; return true; }
    if (undo) App.pushUndo(cls);
    cls.marks[sid] = cls.marks[sid] || {};
    if (v === "") delete cls.marks[sid][col.id];
    else cls.marks[sid][col.id] = v;
    inp.value = v;
    App.save();
    refreshRow(sid);
    return true;
  };
  const cellAt = (r, c) => sheet.querySelector(`input[data-r="${r}"][data-c="${c}"]`);
  const move = (inp, dr, dc) => {
    const n = cellAt(+inp.dataset.r + dr, +inp.dataset.c + dc);
    if (n) { n.focus(); n.select?.(); }
  };
  sheet.querySelectorAll("input.mark-input").forEach((inp) => {
    inp.addEventListener("focus", () => inp.select());
    inp.addEventListener("change", () => commit(inp, inp.value));
    inp.addEventListener("input", () => {
      const col = getColumn(cls, inp.dataset.col);
      const v = parseMark(inp.value);
      inp.classList.toggle("bad", v === null || (typeof v === "number" && v > col.max));
    });
    inp.addEventListener("keydown", (e) => {
      const atStart = inp.selectionStart === 0 && inp.selectionEnd === 0;
      const atEnd = inp.selectionStart === inp.value.length;
      const allSel = inp.selectionStart === 0 && inp.selectionEnd === inp.value.length;
      if (e.key === "Enter") { e.preventDefault(); move(inp, e.shiftKey ? -1 : 1, 0); }
      else if (e.key === "ArrowDown") { e.preventDefault(); move(inp, 1, 0); }
      else if (e.key === "ArrowUp") { e.preventDefault(); move(inp, -1, 0); }
      else if (e.key === "ArrowRight" && (atEnd || allSel)) { e.preventDefault(); move(inp, 0, 1); }
      else if (e.key === "ArrowLeft" && (atStart || allSel)) { e.preventDefault(); move(inp, 0, -1); }
    });
    inp.addEventListener("paste", (e) => {
      const text = (e.clipboardData || window.clipboardData).getData("text");
      if (!/[\t\n]/.test(text.trim())) return;
      e.preventDefault();
      App.pushUndo(cls);
      const lines = text.replace(/\r/g, "").replace(/\n$/, "").split("\n");
      const r0 = +inp.dataset.r, c0 = +inp.dataset.c;
      let bad = 0;
      lines.forEach((line, dr) => line.split("\t").forEach((val, dc) => {
        const target = cellAt(r0 + dr, c0 + dc);
        if (!target) return;
        target.value = val.trim();
        if (!commit(target, val.trim(), { undo: false })) bad++;
      }));
      if (bad) UI.toast(`${bad} ⚠`, "err");
    });
  });
  root.querySelectorAll("[data-tterm]").forEach((b) => b.addEventListener("click", () => { App.ui.tableTerm = b.dataset.tterm; App.render(); }));
  root.querySelector("#undoBtn").addEventListener("click", App.doUndo);
  root.querySelector("#tblBack").addEventListener("click", () => { Entry.state().mode = null; App.render(); });
  root.querySelector("#fillAB").addEventListener("click", () => {
    const key = root.querySelector("#colSubject").value;
    App.pushUndo(cls);
    for (const st of cls.students) {
      cls.marks[st.id] = cls.marks[st.id] || {};
      if (cls.marks[st.id][key] === undefined) cls.marks[st.id][key] = "AB";
    }
    App.save();
    App.render();
  });
  root.querySelector("#clearCol").addEventListener("click", () => {
    const key = root.querySelector("#colSubject").value;
    UI.confirm(t("confirmDelete"), () => {
      App.pushUndo(cls);
      for (const st of cls.students) if (cls.marks[st.id]) delete cls.marks[st.id][key];
      App.save();
      App.render();
    });
  });
}

/* ================= हजेरी क्रमांक (roll numbers): rearrange ================= */
/** by name / surname, boys or girls first, or keep the order and number again; move anyone up / down; marks stay with the student */
function openRollModal(cls) {
  const lang = currentLang() === "mr" ? "mr" : "en";
  const st = { by: "keep", group: "none", start: 1, order: [...cls.students].sort(sortByRoll).map((x) => x.id) };
  const byId = new Map(cls.students.map((x) => [x.id, x]));
  const nameKey = (x, by) => {
    const n = stName(x).replace(/^(कु\.|कुमारी|कु)\s*/, "").trim();
    if (by !== "surname") return n;
    const w = n.split(/\s+/);
    return w[w.length - 1] + " " + n;
  };
  const genderRank = (x) => (st.group === "none" ? 0 : x.gender === st.group ? 0 : x.gender ? 1 : 2);
  const sortNow = () => {
    let arr = st.order.map((id) => byId.get(id));
    if (st.by !== "keep" && st.by !== "manual") arr.sort((a, b) => nameKey(a, st.by).localeCompare(nameKey(b, st.by), lang));
    arr.sort((a, b) => genderRank(a) - genderRank(b)); // stable: keeps the name order inside each group
    st.order = arr.map((x) => x.id);
  };
  const opt = (name, val, label, cur) => `<label class="chip ${cur === val ? "on" : ""}"><input type="radio" name="${name}" value="${val}" ${cur === val ? "checked" : ""}/> ${esc(label)}</label>`;
  const listHtml = () => st.order.map((id, i) => {
    const x = byId.get(id);
    const nw = st.start + i;
    const changed = String(x.roll) !== String(nw);
    return `<div class="rn-row ${changed ? "changed" : ""}" data-i="${i}">
      <span class="rn-new">${fmt(nw)}</span><span class="rn-old">${changed ? `${esc(t("roll.was"))} ${fmt(x.roll)}` : "✓"}</span>
      <span class="rn-name">${esc(stName(x))}</span><span class="rn-g">${x.gender === "male" ? "👦" : x.gender === "female" ? "👧" : ""}</span>
      <span class="rn-btns"><button class="icon-btn" data-up="${i}" ${i ? "" : "disabled"} title="${esc(t("roll.up"))}">▲</button><button class="icon-btn" data-down="${i}" ${i < st.order.length - 1 ? "" : "disabled"} title="${esc(t("roll.down"))}">▼</button></span>
    </div>`;
  }).join("");
  const m = UI.modal({
    title: "🔢 " + t("roll.title"),
    wide: true,
    body: `
      <p class="muted">${esc(t("roll.help"))}</p>
      <h4>${esc(t("roll.orderBy"))}</h4>
      <div class="chip-grid" id="rnBy">${opt("rnBy", "keep", t("roll.keep"), st.by)}${opt("rnBy", "name", t("roll.byName"), st.by)}${opt("rnBy", "surname", t("roll.bySurname"), st.by)}</div>
      <h4>${esc(t("roll.groupBy"))}</h4>
      <div class="chip-grid" id="rnGroup">${opt("rnGroup", "none", t("roll.together"), st.group)}${opt("rnGroup", "male", t("roll.boysFirst"), st.group)}${opt("rnGroup", "female", t("roll.girlsFirst"), st.group)}</div>
      <div class="form-row mt" style="max-width:220px"><label>${esc(t("roll.start"))}</label><input type="number" id="rnStart" min="0" value="${st.start}" /></div>
      <div class="rn-list" id="rnList">${listHtml()}</div>`,
    actions: [
      { label: t("cancel"), cls: "btn-ghost" },
      {
        label: "✔ " + t("roll.save"), cls: "btn-primary", onClick: () => {
          const before = cls.students.map((x) => [x.id, x.roll]);
          st.order.forEach((id, i) => (byId.get(id).roll = String(st.start + i)));
          cls.students.sort(sortByRoll);
          App.save();
          App.render();
          UI.toast(t("roll.saved", { n: fmt(st.order.length) }), "ok", {
            label: "↶ " + t("undo"),
            onClick: () => { for (const [id, r] of before) { const x = cls.students.find((y) => y.id === id); if (x) x.roll = r; } cls.students.sort(sortByRoll); App.save(); App.render(); },
          });
        },
      },
    ],
  });
  const redraw = () => {
    m.querySelector("#rnList").innerHTML = listHtml();
    m.querySelectorAll('input[type="radio"]').forEach((r) => r.closest(".chip").classList.toggle("on", r.checked));
    bindList();
  };
  const bindList = () => {
    m.querySelectorAll("[data-up],[data-down]").forEach((b) => b.addEventListener("click", () => {
      const i = +(b.dataset.up ?? b.dataset.down);
      const j = b.dataset.up !== undefined ? i - 1 : i + 1;
      [st.order[i], st.order[j]] = [st.order[j], st.order[i]];
      st.by = "manual";
      m.querySelectorAll('input[name="rnBy"]').forEach((r) => (r.checked = false));
      redraw();
      m.querySelector(`[data-i="${j}"]`)?.scrollIntoView({ block: "nearest" });
    }));
  };
  m.querySelectorAll('input[name="rnBy"]').forEach((r) => r.addEventListener("change", () => { st.by = r.value; sortNow(); redraw(); }));
  m.querySelectorAll('input[name="rnGroup"]').forEach((r) => r.addEventListener("change", () => { st.group = r.value; sortNow(); redraw(); }));
  m.querySelector("#rnStart").addEventListener("input", (e) => { st.start = Math.max(0, parseInt(e.target.value, 10) || 0); redraw(); });
  bindList();
}

/* ================= सर्वंकष मूल्यमापन तक्ता: one subject, one सत्र, every part in one grid ================= */
function viewEvalEntry(root, cls) {
  const s = App.state;
  const subs = mySubjectsOf(cls);
  const sub = subs.find((x) => x.id === App.ui.tableSubject) || subs[0];
  App.ui.tableSubject = sub.id;
  const yearOk = sub.custom && cls.terms.length > 1; // own columns: both सत्र side by side, (अ+ब), सरासरी
  if (!cls.terms.some((tm) => tm.id === App.ui.tableTerm) && !(yearOk && App.ui.tableTerm === "year")) App.ui.tableTerm = cls.terms[0].id;
  const term = App.ui.tableTerm === "year" ? { id: "year", name: t("cfg.year") } : cls.terms.find((x) => x.id === App.ui.tableTerm);
  const rows = computeResults(cls, s.settings).sort((a, b) => sortByRoll(a.student, b.student));
  const spec = buildEvalSpec(cls, sub, term, rows);
  const tt = evalTitles(cls, sub, term);
  const headHtml = specToHtml({ head: spec.head, body: [] }, "x").replace(/^[\s\S]*?<thead>/, "").replace(/<\/thead>[\s\S]*$/, "");
  const bodyHtml = spec.body.map((r, ri) => {
    let ci = 0;
    return `<tr data-sid="${r.sid}">${r.cells.map((c) => {
      if (c.key) {
        const v = c.t;
        return `<td class="mark-td ${c.c || ""}"><input class="mark-input" data-r="${ri}" data-c="${ci++}" data-col="${c.key}" value="${v === undefined || v === "" ? "" : esc(v)}" inputmode="decimal" autocomplete="off" /></td>`;
      }
      return `<td class="${c.c || ""}"${c.k ? ` data-k="${c.k}"` : ""}>${c.t === "" || c.t === undefined ? "" : esc(typeof c.t === "number" ? fmt(c.t) : c.t)}</td>`;
    }).join("")}</tr>`;
  }).join("");

  root.innerHTML = `
    <div class="page-head">
      <div><h2>📋 ${esc(t(sub.custom ? "cfg.sheet" : "fmt.evalSheet"))}</h2><p class="muted">${esc(classLabel(cls))}</p></div>
      <div class="row gap wrap">
        <button class="btn btn-ghost" id="tblBack">← ${esc(t("entry.menu"))}</button>
        <button class="btn btn-ghost" id="undoBtn">↶ ${esc(t("undo"))}</button>
        <button class="btn btn-ghost" id="evX">📊 Excel</button>
        <button class="btn btn-ghost" id="evP">🖨 PDF</button>
      </div>
    </div>
    <div class="toolbar">
      <select id="evSub">${subs.map((x) => `<option value="${x.id}" ${x.id === sub.id ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select>
      <div class="seg seg-lg">${cls.terms.map((tm) => `<button data-tterm="${tm.id}" class="${tm.id === term.id ? "active" : ""}">${esc(tm.name)}</button>`).join("")}${yearOk ? `<button data-tterm="year" class="${term.id === "year" ? "active" : ""}">📅 ${esc(t("cfg.year"))}</button>` : ""}</div>
      <div class="spacer"></div>
      <button class="btn btn-ghost btn-sm" id="evParts">⚙️ ${esc(t(sub.custom ? "cfg.gear" : "fmt.changeTools"))}</button>
    </div>
    <div class="note">⌨️ ${esc(t("fmt.gridHelp"))}</div>
    <div class="card no-pad">
      <div class="eval-head"><b>${esc(tt.school)}</b><div>${esc(tt.title)}</div><div class="small">${esc(tt.line)}</div></div>
      <div class="table-wrap sheet-wrap"><table class="table sheet evaltable" id="sheet"><thead>${headHtml}</thead><tbody>${bodyHtml}</tbody></table></div>
    </div>`;

  const sheet = root.querySelector("#sheet");
  const refreshRow = (sid) => {
    const r = computeResults({ ...cls, students: cls.students.filter((x) => x.id === sid) }, s.settings)[0];
    const row = sheet.querySelector(`tr[data-sid="${sid}"]`);
    const put = (k, v) => { const el = row.querySelector(`[data-k="${k}"]`); if (el) el.textContent = v === undefined || v === "" ? "" : typeof v === "number" ? fmt(v) : v; };
    if (sub.custom) {
      // own columns: every worked-out cell of this row (रूपांतर, heading totals, सत्र / वार्षिक totals, सरासरी, श्रेणी)
      for (const c of buildEvalSpec(cls, sub, term, [r]).body[0].cells) if (c.k) put(c.k, c.t);
      return;
    }
    const sr = r.terms[term.id].subjects[sub.id];
    put("ak", sr.groups.ak);
    put("sa", sr.groups.sa);
    put("total", sr.entered ? sr.total : "");
    put("grade", sr.grade);
  };
  const commit = (inp, raw, { undo = true } = {}) => {
    const sid = inp.closest("tr").dataset.sid;
    const col = getColumn(cls, inp.dataset.col);
    const v = parseMark(raw);
    if (v === null || (typeof v === "number" && v > col.max)) {
      inp.classList.add("bad");
      inp.title = v === null ? "?" : t("overMax");
      return false;
    }
    inp.classList.remove("bad");
    inp.title = "";
    const cur = cls.marks[sid]?.[col.id];
    if ((cur ?? "") === v) { inp.value = v; return true; }
    if (undo) App.pushUndo(cls);
    cls.marks[sid] = cls.marks[sid] || {};
    if (v === "") delete cls.marks[sid][col.id];
    else cls.marks[sid][col.id] = v;
    inp.value = v;
    App.save();
    refreshRow(sid);
    return true;
  };
  const cellAt = (r, c) => sheet.querySelector(`input[data-r="${r}"][data-c="${c}"]`);
  const move = (inp, dr, dc) => { const n = cellAt(+inp.dataset.r + dr, +inp.dataset.c + dc); if (n) { n.focus(); n.select?.(); } };
  sheet.querySelectorAll("input.mark-input").forEach((inp) => {
    inp.addEventListener("focus", () => inp.select());
    inp.addEventListener("change", () => commit(inp, inp.value));
    inp.addEventListener("input", () => {
      const col = getColumn(cls, inp.dataset.col);
      const v = parseMark(inp.value);
      inp.classList.toggle("bad", v === null || (typeof v === "number" && v > col.max));
    });
    inp.addEventListener("keydown", (e) => {
      const atStart = inp.selectionStart === 0 && inp.selectionEnd === 0;
      const atEnd = inp.selectionStart === inp.value.length;
      const allSel = inp.selectionStart === 0 && inp.selectionEnd === inp.value.length;
      if (e.key === "Enter") { e.preventDefault(); commit(inp, inp.value); move(inp, e.shiftKey ? -1 : 1, 0); }
      else if (e.key === "ArrowDown") { e.preventDefault(); move(inp, 1, 0); }
      else if (e.key === "ArrowUp") { e.preventDefault(); move(inp, -1, 0); }
      else if (e.key === "ArrowRight" && (atEnd || allSel)) { e.preventDefault(); move(inp, 0, 1); }
      else if (e.key === "ArrowLeft" && (atStart || allSel)) { e.preventDefault(); move(inp, 0, -1); }
    });
    inp.addEventListener("paste", (e) => {
      const text = (e.clipboardData || window.clipboardData).getData("text");
      if (!/[\t\n]/.test(text.trim())) return;
      e.preventDefault();
      App.pushUndo(cls);
      const lines = text.replace(/\r/g, "").replace(/\n$/, "").split("\n");
      const r0 = +inp.dataset.r, c0 = +inp.dataset.c;
      let bad = 0;
      lines.forEach((line, dr) => line.split("\t").forEach((val, dc) => {
        const target = cellAt(r0 + dr, c0 + dc);
        if (!target) return;
        target.value = val.trim();
        if (!commit(target, val.trim(), { undo: false })) bad++;
      }));
      if (bad) UI.toast(`${bad} ⚠`, "err");
    });
  });
  root.querySelectorAll("[data-tterm]").forEach((b) => b.addEventListener("click", () => { App.ui.tableTerm = b.dataset.tterm; App.render(); }));
  root.querySelector("#evSub").addEventListener("change", (e) => { App.ui.tableSubject = e.target.value; App.render(); });
  root.querySelector("#undoBtn").addEventListener("click", App.doUndo);
  root.querySelector("#tblBack").addEventListener("click", () => { App.ui.tableSubject = null; Entry.state().mode = null; App.render(); });
  const termIds = term.id === "year" ? cls.terms.map((x) => x.id) : [term.id];
  root.querySelector("#evX").addEventListener("click", () => exportEvalSheets(cls, [sub.id], termIds));
  root.querySelector("#evP").addEventListener("click", () => Print.evalSheets(cls, [sub.id], termIds));
  root.querySelector("#evParts").addEventListener("click", () => (sub.custom ? Columns.open(cls, sub.id, term.id === "year" ? cls.terms[0].id : term.id) : openClassModal(cls, { openSubject: sub.id })));
  setTimeout(() => cellAt(0, 0)?.focus(), 60);
}

function statusBadge(status) {
  return `<span class="badge badge-${status}">${esc(statusLabel(status))}</span>`;
}

/* ================= OCR ================= */
function viewOcr(root, cls) {
  if (!cls.subjects.length || !cls.students.length) {
    root.innerHTML = `<div class="page-head"><h2>${esc(t("ocr.title"))}</h2></div><div class="card empty big">📷<p>${esc(!cls.subjects.length ? t("step2") : t("noStudents"))}</p></div>`;
    return;
  }
  root.innerHTML = renderOcrView(cls);
  bindOcrView(root, cls);
}

/* ================= Settings ================= */
const APK_URL = "https://github.com/akhileshpawar0703-dev/school-result-manager/releases/download/app-latest/ResultManager.apk";

/* Settings: every option of the app in one place, as big sections that open on tap, with a search box. */
function viewSettings(root) {
  const s = App.state.settings;
  const acc = Auth.current ? Auth.account(Auth.current.id) : null;
  const c = acc?.cloud;
  const online = !!(c && Cloud.available());
  const native = typeof Cloud !== "undefined" && Cloud.native();
  App.ui.setOpen = App.ui.setOpen || new Set();
  const gradeRows = () =>
    [...s.grades].sort((a, b) => b.min - a.min).map((g) => `
      <tr><td><input data-g="label" value="${esc(g.label)}" /></td><td><input data-g="min" type="number" min="0" max="100" value="${g.min}" /></td>
      <td><button class="icon-btn" data-rmg title="${esc(t("delete"))}">🗑</button></td></tr>`).join("");
  const row = (label, html) => `<div class="form-row"><label>${esc(label)}</label>${html}</div>`;
  const input = (k, extra = "") => `<input data-set="${k}" value="${esc(s[k] ?? "")}" ${extra} />`;
  const toggle = (k, label, def = false) => `<label class="set-toggle"><input type="checkbox" data-set="${k}" ${(s[k] ?? def) ? "checked" : ""}/><span class="sw"></span><span>${esc(label)}</span></label>`;

  const sections = [
    {
      id: "account", icon: "👤", title: t("set.secAccount"), desc: c?.mobile ? "+91 " + c.mobile + (c.gmail ? " · " + c.gmail : "") : c?.gmail || t("set.secAccountDesc"),
      keys: "account login pin mobile gmail logout password name खाते लॉगिन पिन मोबाईल नाव बाहेर पासवर्ड",
      body: Auth.current ? `
        <div class="acct-row">${Auth.avatar(Auth.current, "lg")}<div class="grow"><b>${esc(Auth.current.name)}</b><div class="muted">${esc(Auth.current.school || "")}</div>
          ${online ? `<div class="g-line">☁️ ${esc(t("cl.savedAs", { who: c.mobile ? "+91 " + c.mobile : c.gmail || "" }))}</div>` : `<div class="g-line">📱 ${esc(t("set.deviceOnly"))}</div>`}</div></div>
        <div class="set-btns">
          ${!c && Cloud.available() ? `<button class="btn btn-google btn-lg" id="stAttach">☁️ ${esc(t("cl.attachTitle"))}</button>` : ""}
          <button class="btn btn-ghost btn-lg" id="stEdit">✏️ ${esc(t("auth.editInfo"))}</button>
          ${c && !c.mobile ? `<button class="btn btn-ghost btn-lg" id="stMobile">📱 ${esc(t("cl.addMobile"))}</button>` : ""}
          ${!c || c.mobile ? `<button class="btn btn-ghost btn-lg" id="stPin">🔑 ${esc(t("auth.changePin"))}</button>` : ""}
          ${c && !c.gmail && Cloud.googleOk() ? `<button class="btn btn-ghost btn-lg" id="stGmail">✉️ ${esc(t("cl.addGmail"))}</button>` : ""}
          <button class="btn btn-ghost btn-lg" id="stSwitch">👥 ${esc(t("auth.switch"))}</button>
          <button class="btn btn-primary btn-lg" id="setLogout">🚪 ${esc(t("auth.logout"))}</button>
        </div>
        <button class="link-btn danger" id="stRemove">🗑 ${esc(t(c ? "cl.removeHere" : "auth.delete"))}</button>` : "",
    },
    {
      id: "school", icon: "🏫", title: t("set.secSchool"), desc: s.schoolName ? s.schoolName + (School.id() ? " · " + t("set.joined") : "") : t("set.secSchoolDesc"),
      keys: "school udise code teachers headmaster address year join शाळा कोड शिक्षक मुख्याध्यापक पत्ता वर्ष जोडा",
      body: `${School.settingsHtml(true)}
        <details class="set-sub" data-sub="schoolDetails"><summary>📝 ${esc(t("set.schoolDetails"))}</summary>
          ${row(t("schoolName"), input("schoolName"))}
          ${row(t("schoolAddress"), input("schoolAddress"))}
          <div class="grid-2">${row(t("udise"), input("udise", 'inputmode="numeric" maxlength="11"'))}${row(t("academicYear"), input("academicYear"))}</div>
          <div class="grid-2">${row(t("teacherName"), input("teacherName"))}${row(t("headmasterName"), input("headmasterName"))}</div>
        </details>`,
    },
    {
      id: "classes", icon: "📚", title: t("set.secClasses"), desc: App.state.classes.length ? App.state.classes.map(classLabel).join(", ") : t("set.secClassesDesc"),
      keys: "class classes subject division teacher role add delete वर्ग इयत्ता तुकडी विषय वर्गशिक्षक जोडा हटवा",
      body: `
        <a class="btn btn-primary btn-lg btn-block" href="#me">✏️ ${esc(t("set.changeMine"))}</a>
        <p class="muted small">${esc(t("set.changeMineHelp"))}</p>
        ${selectionBar(App.ui.sel.classes.size, [{ id: "selDelete", label: "🗑 " + t("deleteSelected"), cls: "btn-danger" }])}
        <ul class="plain-list">
          ${App.state.classes.map((cl) => `<li><label class="check grow"><input type="checkbox" data-sel="${cl.id}" ${App.ui.sel.classes.has(cl.id) ? "checked" : ""}/> ${esc(classLabel(cl))} <small class="muted">· ${esc(cl.role === "subject" ? t("cls.roleSubjectShort") : t("cls.roleClassShort"))}</small></label><button class="btn btn-ghost btn-sm" data-edit-class="${cl.id}">✏️ ${esc(t("edit"))}</button></li>`).join("")}
        </ul>
        <button class="btn btn-ghost" data-add-class>＋ ${esc(t("addClass"))}</button>`,
    },
    {
      id: "students", icon: "👨‍🎓", title: t("set.secStudents"), desc: t("set.secStudentsDesc"),
      keys: "students import udise excel pdf register list names marathi upload विद्यार्थी यादी रजिस्टर नावे मराठी अपलोड आयात",
      body: `<div class="set-btns">
          <a class="btn btn-ghost btn-lg" href="#import">📥 ${esc(t("set.importUdise"))}</a>
          <a class="btn btn-ghost btn-lg" href="#register">📋 ${esc(t("reg.title"))}${(App.state.register || []).length ? ` (${fmt(App.state.register.length)})` : ""}</a>
          <a class="btn btn-ghost btn-lg" href="#students">👨‍🎓 ${esc(t("set.studentsPage"))}</a>
        </div>
        ${row(t("nameLang"), `<select data-set="nameLang"><option value="mr" ${(s.nameLang || "mr") === "mr" ? "selected" : ""}>मराठी (आरव सुनील पाटील)</option><option value="en" ${s.nameLang === "en" ? "selected" : ""}>English (AARAV SUNIL PATIL)</option></select>`)}`,
    },
    {
      id: "marks", icon: "✏️", title: t("set.secMarks"), desc: t("set.secMarksDesc"),
      keys: "marks entry voice sound speak read aloud mute volume roll गुण आवाज वाचा हजेरी आवाज म्यूट",
      body: `${toggle("speakRoll", "🔊 " + t("entry.speak"))}
        <p class="muted small">${esc(t("set.speakHelp"))}</p>
        <div class="set-btns"><button class="btn btn-ghost" id="stVoiceTest">🔊 ${esc(t("set.voiceTest"))}</button><button class="btn btn-ghost" id="stVoiceHelp">❓ ${esc(t("set.voiceHow"))}</button></div>`,
    },
    {
      id: "results", icon: "🖨️", title: t("set.secResults"), desc: t("set.secResultsDesc"),
      keys: "result grade pass percent rank print marathi digits श्रेणी उत्तीर्ण टक्के क्रमांक निकाल छपाई मराठी आकडे",
      body: `${toggle("showRank", t("set.showRank"), true)}
        ${toggle("marathiGrades", t("set.marathiGrades"), true)}
        ${toggle("marathiDigits", t("marathiDigits"))}
        <div class="grid-2 mt">
          ${row(t("set.subjectPass"), `<input type="number" min="0" max="100" data-set="subjectPassPercent" value="${s.subjectPassPercent ?? 33}" />`)}
          ${row(t("overallPass"), `<input type="number" min="0" max="100" data-set="overallPassPercent" value="${s.overallPassPercent}" />`)}
        </div>
        <details class="set-sub" data-sub="grades"><summary>📊 ${esc(t("gradeScale"))}</summary>
          <table class="table compact"><thead><tr><th>${esc(t("gradeLabel"))}</th><th>${esc(t("minPercent"))}</th><th></th></tr></thead><tbody id="gradeBody">${gradeRows()}</tbody></table>
          <div class="row gap wrap"><button class="btn btn-ghost btn-sm" id="addGrade">＋ ${esc(t("addGrade"))}</button><button class="btn btn-primary btn-sm" id="saveGrades">${esc(t("save"))}</button>
          <button class="btn btn-ghost btn-sm" id="maGrades">↺ ${esc(t("set.mhGrades"))}</button></div>
        </details>`,
    },
    {
      id: "look", icon: "🌐", title: t("set.secLook"), desc: (s.lang === "en" ? "English" : "मराठी") + " · " + t("theme." + (s.theme || "blue")) + " · " + t("textSize"),
      keys: "language english marathi theme colour color look text size font big small भाषा इंग्रजी मराठी रंग रंगसंगती अक्षर आकार मोठे",
      body: `<p class="auth-label">${esc(t("language"))}</p>
        <div class="seg big"><button class="${s.lang === "mr" ? "active" : ""}" data-lang-pick="mr">मराठी</button><button class="${s.lang === "en" ? "active" : ""}" data-lang-pick="en">English</button></div>
        <p class="auth-label mt">🔠 ${esc(t("textSize"))}</p>
        <div class="seg big">${[[0.9, "अ"], [1, "अ"], [1.15, "अ"], [1.3, "अ"]].map(([v, l], i) => `<button class="${Math.abs((s.fontScale || 1) - v) < 0.05 ? "active" : ""}" data-font-pick="${v}" style="font-size:${0.85 + i * 0.2}rem">${l}</button>`).join("")}</div>
        <p class="auth-label mt">🎨 ${esc(t("theme.title"))}</p>
        <div class="theme-grid">${THEMES.map((th) => `
          <button class="theme-sw ${(s.theme || "blue") === th.id ? "on" : ""}" data-theme-pick="${th.id}" aria-pressed="${(s.theme || "blue") === th.id}">
            <span class="sw-dot th-${th.id}"><span></span></span><b>${esc(t("theme." + th.id))}</b></button>`).join("")}</div>`,
    },
    {
      id: "backup", icon: "☁️", title: t("set.secBackup"), desc: online ? t("set.secBackupOn") : t("set.secBackupOff"),
      keys: "backup restore online data delete reset download बॅकअप पुनर्संचय ऑनलाइन डेटा हटवा माहिती",
      body: `<p class="note ${online ? "ok" : ""}">🔒 ${esc(t(online ? "cl.dataNote" : "dataNote"))}</p>
        <div class="set-btns">
          ${online ? `<button class="btn btn-primary btn-lg" id="driveBackups">☁️ ${esc(t("cl.backupsTitle"))}</button>` : ""}
          <button class="btn ${online ? "btn-ghost" : "btn-primary"} btn-lg" id="backup">💾 ${esc(t("backupDownload"))}</button>
          <button class="btn btn-ghost btn-lg" id="restore">♻️ ${esc(t("backupRestore"))}</button>
        </div>
        ${online ? `<p class="muted small">🗓️ ${esc(t("cl.autoBackupNote"))}</p>` : ""}
        <details class="set-sub danger" data-sub="danger"><summary>⚠️ ${esc(t("set.dangerZone"))}</summary><button class="btn btn-danger-ghost" id="reset">⚠️ ${esc(t("resetAll"))}</button></details>`,
    },
    {
      id: "app", icon: "📱", title: t("set.secApp"), desc: native ? t("set.inApp") : t("set.secAppDesc"),
      keys: "app android apk install download update phone share link ॲप डाउनलोड इन्स्टॉल अपडेट फोन लिंक",
      body: `${native ? `<p class="note ok">✅ ${esc(t("set.inApp"))}</p>` : `<a class="btn btn-primary btn-lg btn-block" id="stApk" href="${APK_URL}" target="_blank" rel="noopener">⬇️ ${esc(t("set.getApk"))}</a>
          <p class="muted small">${esc(t("set.apkHelp"))}</p>`}
        ${!native && App.installPrompt ? `<button class="btn btn-ghost btn-lg btn-block" id="stInstall">➕ ${esc(t("set.installWeb"))}</button>` : ""}
        <div class="set-btns">
          <button class="btn btn-ghost btn-lg" id="stShareApp">💬 ${esc(t("set.shareApp"))}</button>
          <button class="btn btn-ghost btn-lg" id="stUpdate">🔄 ${esc(t(native ? "set.updateApk" : "set.update"))}</button>
        </div>`,
    },
    {
      id: "help", icon: "❓", title: t("set.secHelp"), desc: t("set.secHelpDesc"),
      keys: "help guide how question मदत मार्गदर्शन कसे प्रश्न",
      body: `<div class="set-btns"><button class="btn btn-primary btn-lg" id="stHelp">📖 ${esc(t("set.openHelp"))}</button></div>
        <ul class="set-faq">${["q1", "q2", "q3", "q4", "q5"].map((q) => `<li><details><summary>${esc(t("set.faq." + q))}</summary><p>${esc(t("set.faq." + q + "a"))}</p></details></li>`).join("")}</ul>`,
    },
  ].filter((x) => x.body);

  root.innerHTML = `
    <div class="page-head"><div><h2>⚙️ ${esc(t("nav.settings"))}</h2><p class="muted">${esc(t("set.intro"))}</p></div></div>
    <div class="set-find"><span>🔍</span><input id="setFind" type="search" autocomplete="off" placeholder="${esc(t("set.findPh"))}" /></div>
    <p class="muted center" id="setNone" hidden>${esc(t("set.none"))}</p>
    <div class="set-list">${sections.map((x) => `
      <details class="set-sec card" data-sec="${x.id}" data-keys="${esc(x.keys)}" ${App.ui.setOpen.has(x.id) ? "open" : ""}>
        <summary><span class="set-ic">${x.icon}</span><span class="set-t"><b>${esc(x.title)}</b><small>${esc(x.desc || "")}</small></span><span class="set-chev">›</span></summary>
        <div class="set-body">${x.body}</div>
      </details>`).join("")}</div>`;

  // sections stay open after a change is saved (the page is drawn again)
  root.querySelectorAll(".set-sec, .set-sub[data-sub]").forEach((d) => {
    const id = d.dataset.sec || "sub:" + d.dataset.sub;
    if (d.dataset.sub && App.ui.setOpen.has(id)) d.open = true;
    d.addEventListener("toggle", () => { d.open ? App.ui.setOpen.add(id) : App.ui.setOpen.delete(id); });
  });
  const find = root.querySelector("#setFind");
  find.addEventListener("input", () => {
    const q = find.value.trim().toLowerCase();
    let n = 0;
    root.querySelectorAll(".set-sec").forEach((d) => {
      const hit = !q || (d.dataset.keys + " " + d.textContent).toLowerCase().includes(q);
      d.hidden = !hit;
      if (hit) n++;
      if (q && hit) d.open = true;
    });
    root.querySelector("#setNone").hidden = n > 0;
  });
  const go = (id, fn) => root.querySelector("#" + id)?.addEventListener("click", fn);
  go("stAttach", () => Auth.attachCloud());
  go("stEdit", () => Auth.editInfo());
  go("stMobile", () => Auth.cloudPin({ add: true }));
  go("stPin", () => (c ? Auth.cloudPin() : Auth.changePin()));
  go("stGmail", () => Auth.linkGmail());
  go("stSwitch", () => Auth.logout());
  go("stRemove", () => Auth.deleteAccount());
  go("stVoiceTest", () => UI.speak(`${t("rollNo")} 12`, "Roll number 12"));
  go("stVoiceHelp", () => { UI._voiceTold = false; UI.voiceHelp(native, false); });
  go("stHelp", () => openHelp());
  go("stInstall", async () => { const pr = App.installPrompt; if (!pr) return; App.installPrompt = null; pr.prompt(); await pr.userChoice.catch(() => {}); App.render(); });
  go("stShareApp", () => School.sendCode(t("set.shareAppMsg", { u: (window.SRM_CONFIG?.webUrl || location.origin + location.pathname), a: APK_URL })));
  go("stUpdate", async () => {
    if (native) { window.open(APK_URL, "_blank"); return; }
    UI.toast(t("set.updating"));
    try { const r = await navigator.serviceWorker?.getRegistration(); await r?.update(); } catch (e) { /* reload anyway */ }
    setTimeout(() => location.reload(), 800);
  });
  root.querySelectorAll("[data-font-pick]").forEach((b) => b.addEventListener("click", () => { s.fontScale = +b.dataset.fontPick; App.save(); App.applyFontScale(); App.render(); }));
  root.querySelectorAll("[data-lang-pick]").forEach((b) => b.addEventListener("click", () => { s.lang = b.dataset.langPick; App.save(); App.render(); }));

  root.querySelectorAll("[data-set]").forEach((el) =>
    el.addEventListener("change", () => {
      const k = el.dataset.set;
      s[k] = el.type === "checkbox" ? el.checked : el.type === "number" ? +el.value : el.value.trim();
      App.save();
      App.render();
      UI.toast(t("saved"));
    })
  );
  const bindGradeRm = () => root.querySelectorAll("[data-rmg]").forEach((b) => (b.onclick = () => b.closest("tr").remove()));
  bindGradeRm();
  root.querySelector("#addGrade").addEventListener("click", () => {
    root.querySelector("#gradeBody").insertAdjacentHTML("beforeend", `<tr><td><input data-g="label" /></td><td><input data-g="min" type="number" min="0" max="100" /></td><td><button class="icon-btn" data-rmg>🗑</button></td></tr>`);
    bindGradeRm();
  });
  root.querySelector("#maGrades").addEventListener("click", () => { s.grades = DEFAULT_GRADES.map((g) => ({ ...g })); App.save(); App.render(); UI.toast(t("saved")); });
  root.querySelector("#saveGrades").addEventListener("click", () => {
    const grades = [...root.querySelectorAll("#gradeBody tr")]
      .map((tr) => ({ label: tr.querySelector('[data-g="label"]').value.trim(), min: +tr.querySelector('[data-g="min"]').value }))
      .filter((g) => g.label && isFinite(g.min));
    if (!grades.length) return;
    if (!grades.some((g) => g.min === 0)) grades.push({ label: grades.sort((a, b) => a.min - b.min)[0].label, min: 0 });
    s.grades = grades;
    App.save();
    App.render();
    UI.toast(t("saved"));
  });
  root.querySelector("[data-add-class]").addEventListener("click", () => openClassModal());
  root.querySelectorAll("[data-edit-class]").forEach((b) => b.addEventListener("click", () => openClassModal(App.state.classes.find((c) => c.id === b.dataset.editClass))));
  bindSelection(root, App.ui.sel.classes, App.state.classes.map((c) => c.id));
  root.querySelector("#selDelete")?.addEventListener("click", () => {
    const ids = [...App.ui.sel.classes];
    UI.confirm(t("confirmDeleteN", { n: fmt(ids.length) }), () => {
      const snap = JSON.stringify({ classes: App.state.classes, activeClassId: App.state.activeClassId });
      App.state.classes = App.state.classes.filter((c) => !ids.includes(c.id));
      if (!App.state.classes.some((c) => c.id === App.state.activeClassId)) App.state.activeClassId = App.state.classes[0]?.id || null;
      App.ui.sel.classes.clear();
      App.save();
      App.render();
      UI.toast(t("deletedN", { n: fmt(ids.length) }), "ok", {
        label: "↶ " + t("undo"),
        onClick: () => { Object.assign(App.state, JSON.parse(snap)); App.save(); App.render(); },
      });
    });
  });
  root.querySelector("#setAcct")?.addEventListener("click", () => Auth.openMenu());
  root.querySelector("#setLogout")?.addEventListener("click", () => Auth.logout());
  root.querySelector("#backup").addEventListener("click", () => {
    const d = new Date().toISOString().slice(0, 10);
    UI.download(`school-result-backup-${d}.json`, JSON.stringify(App.state, null, 2), "application/json");
  });
  root.querySelector("#driveBackups")?.addEventListener("click", () => Cloud.openBackups());
  School.bindSettings(root);
  root.querySelectorAll("[data-theme-pick]").forEach((b) => b.addEventListener("click", () => {
    s.theme = b.dataset.themePick;
    App.save();
    App.render();
    UI.toast(t("theme.saved"));
  }));
  root.querySelector("#restore").addEventListener("click", () =>
    UI.pickFile(".json,application/json", async (f) => {
      try {
        const data = JSON.parse(await f.text());
        if (!data.classes || !data.settings) throw new Error("Invalid backup file");
        App.state = Store.normalize(data);
        App.save();
        App.render();
        UI.toast(t("restored"));
      } catch (e) {
        UI.toast(e.message, "err");
      }
    })
  );
  root.querySelector("#reset").addEventListener("click", () =>
    UI.confirm(t("resetConfirm"), () => {
      const lang = s.lang;
      App.state = defaultState();
      App.state.settings.lang = lang;
      App.save();
      App.render();
    })
  );
}

document.addEventListener("DOMContentLoaded", () => Auth.start(App.init));

// Offline support
if ("serviceWorker" in navigator && location.protocol === "https:" && !window.Capacitor) {
  window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
}
