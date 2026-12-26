/* First-time setup, right after a new registration: big buttons, one question per page.
   1. About you – name, mobile number (and a PIN when the login was with Gmail), your school: online accounts pick it
      from the list (+ school code) and the school's student names come with it; a new school is added here.
   2. Class teacher of which class?  3. Which subjects in which other classes?  4. Ready – classes are made. */

const SETUP_STDS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"];
const SETUP_DIVS = ["", "A", "B", "C", "D", "E"];

function stdLabel(n) {
  if (currentLang() !== "mr") {
    const v = +n;
    return `${v}${v === 1 ? "st" : v === 2 ? "nd" : v === 3 ? "rd" : "th"}`;
  }
  const v = +n;
  const suf = v === 1 ? "ली" : v === 2 || v === 3 ? "री" : v === 4 ? "थी" : "वी";
  return `${fmt(v)} ${suf}`;
}

function setupState() {
  const s = App.state;
  const acc = Auth.account(Auth.current?.id) || {};
  return (App.setup = App.setup || {
    step: 0,
    name: s.settings.teacherName || acc.name || "",
    mobile: acc.cloud?.mobile || s.settings.mobile || "",
    pin: "", pin2: "",
    school: s.settings.schoolName || acc.school || "",
    udise: s.settings.udise || "",
    ct: null, // {std, div} | "none" | null
    rows: [], // [{std, div, subs: Set}]
    sc: { q: "", results: [] }, // school picker (online accounts)
  });
}

function viewSetup(root) {
  const s = App.state;
  const W = setupState();
  const acc = Auth.account(Auth.current?.id) || {};
  const needPin = !!(acc.cloud && !acc.cloud.mobile);
  const online = !!(acc.cloud && Cloud.available());
  const steps = ["me", "ct", "subj", "done"];
  const st = steps[W.step];
  const lang = s.settings.lang;
  const divLabel = (d) => d || t("setup.noDiv");
  let body = "";

  if (st === "me") {
    body = `
      <div class="setup-hero"><span class="su-ic">👋</span><div><h3>${esc(t("setup.meTitle"))}</h3><p class="muted">${esc(t("setup.meHelp"))}</p></div></div>
      <div class="form-row"><label for="suName">${esc(t("auth.name"))} *</label><input id="suName" class="input-lg" autocomplete="name" value="${esc(W.name)}" /></div>
      ${acc.cloud?.mobile ? `<p class="note ok">📱 +91 ${esc(acc.cloud.mobile)} ✓</p>` : `
        <div class="form-row"><label for="suMobile">📱 ${esc(t("cl.mobile"))} *</label>
          <div class="mobile-in"><span>+91</span><input id="suMobile" class="input-lg" type="tel" inputmode="numeric" maxlength="16" placeholder="98XXXXXXXX" value="${esc(W.mobile)}" /></div></div>
        ${needPin ? `<div class="grid-2">
          <div class="form-row"><label for="suPin">🔑 ${esc(t("cl.pin"))} *</label><input id="suPin" class="pin-input pin6" type="password" inputmode="numeric" maxlength="6" placeholder="••••••" value="${esc(W.pin)}" /></div>
          <div class="form-row"><label for="suPin2">${esc(t("auth.pinAgain"))} *</label><input id="suPin2" class="pin-input pin6" type="password" inputmode="numeric" maxlength="6" placeholder="••••••" value="${esc(W.pin2)}" /></div>
        </div><p class="muted small">💡 ${esc(t("setup.pinWhy"))}</p>` : ""}`}
      ${online ? (School.id() ? `<p class="note ok">🏫 ${esc(s.settings.schoolName)} · UDISE ${esc(School.id())} ✓</p>` : `<div id="suSchoolBox">${School.pickerHtml(W.sc)}</div>`) : `
      <div class="form-row"><label for="suSchool">🏫 ${esc(t("auth.school"))} *</label><input id="suSchool" class="input-lg" value="${esc(W.school)}" /></div>
      <div class="form-row"><label for="suUdise">${esc(t("setup.udise"))}</label><input id="suUdise" class="input-lg" inputmode="numeric" maxlength="11" placeholder="27XXXXXXXXX" value="${esc(W.udise)}" /></div>
      <p class="muted small">${esc(t("setup.udiseHelp"))}</p>`}
      ${!online || W.sc.mode === "new" ? `<a class="big-choice su-import" href="#import"><span>📥</span>${esc(t("setup.importFirst"))}<small>${esc(t("setup.importFirstHelp"))}</small></a>` : ""}`;
  } else if (st === "ct") {
    const sel = W.ct && W.ct !== "none" ? W.ct : null;
    const regCls = typeof Register !== "undefined" ? Register.classes() : [];
    const regStds = new Set(regCls.map((g) => String(classLevel(g.name))));
    const divsOf = (n) => { const d = regCls.filter((g) => String(classLevel(g.name)) === n).map((g) => String(g.section || "").toUpperCase()); return d.length ? [...new Set(d)] : SETUP_DIVS; };
    const taken = (n, d) => (School.on() ? School.classTeacher(classKey(n, d)) : null);
    body = `
      <div class="setup-hero"><span class="su-ic">👩‍🏫</span><div><h3>${esc(t("setup.ctTitle"))}</h3><p class="muted">${esc(t("setup.ctHelp"))}</p></div></div>
      <p class="auth-label">${esc(t("setup.pickStd"))}</p>
      <div class="std-grid">${SETUP_STDS.map((n) => `<button class="std-btn ${sel?.std === n ? "on" : ""} ${regStds.size && !regStds.has(n) ? "dim" : ""}" data-std="${n}"><small>${esc(t("setup.std"))}</small><b>${esc(stdLabel(n))}</b></button>`).join("")}</div>
      ${sel ? `<p class="auth-label">${esc(t("setup.pickDiv"))}</p>
        <div class="div-row">${divsOf(sel.std).map((d) => { const tk = taken(sel.std, d); return `<button class="div-btn ${sel.div === d ? "on" : ""}" data-div="${d}">${esc(divLabel(d))}${tk ? `<small class="div-taken">👩‍🏫 ${esc(tk.name)}</small>` : ""}</button>`; }).join("")}</div>
        ${taken(sel.std, sel.div) ? `<p class="note warn">⚠ ${esc(t("sc.ctTaken", { t: taken(sel.std, sel.div).name }))}</p>` : ""}
        <p class="note ok">✔ ${esc(t("setup.ctPicked", { c: `${stdLabel(sel.std)}${sel.div ? " – " + sel.div : ""}` }))}${regCls.length ? " · " + esc(t("sc.namesReady", { n: fmt((App.state.register || []).filter((r) => classKey(r.class, r.section) === classKey(sel.std, sel.div)).length) })) : ""}</p>` : ""}
      <button class="big-none ${W.ct === "none" ? "on" : ""}" id="suNone">🙅 ${esc(t("setup.ctNone"))}</button>`;
  } else if (st === "subj") {
    const rowHtml = (r, i) => {
      const level = classLevel(r.std);
      const names = School.subjectNames(classKey(r.std, r.div)) || defaultSubjectNames(level, lang);
      return `<div class="su-row ${r.subs.size ? "on" : ""}">
        <div class="su-row-head">
          <select data-rstd="${i}" class="input-lg">${SETUP_STDS.map((n) => `<option value="${n}" ${r.std === n ? "selected" : ""}>${esc(t("setup.std"))} ${esc(stdLabel(n))}</option>`).join("")}</select>
          <select data-rdiv="${i}" class="input-lg">${SETUP_DIVS.map((d) => `<option value="${d}" ${r.div === d ? "selected" : ""}>${esc(divLabel(d))}</option>`).join("")}</select>
          <button class="btn btn-ghost btn-sm" data-rdel="${i}" title="${esc(t("delete"))}">✕</button>
        </div>
        <div class="chip-grid">${names.map((n) => `<label class="chip ${r.subs.has(n) ? "on" : ""}"><input type="checkbox" data-rsub="${i}" value="${esc(n)}" ${r.subs.has(n) ? "checked" : ""}/> ${esc(n)}</label>`).join("")}</div>
      </div>`;
    };
    body = `
      <div class="setup-hero"><span class="su-ic">📘</span><div><h3>${esc(t("setup.subjTitle"))}</h3><p class="muted">${esc(t(W.ct && W.ct !== "none" ? "setup.subjHelpCt" : "setup.subjHelp"))}</p></div></div>
      ${W.rows.map(rowHtml).join("")}
      <button class="btn btn-ghost btn-lg btn-block su-add" id="suAddRow">＋ ${esc(t(W.rows.length ? "setup.addRowMore" : "setup.addRow"))}</button>
      ${!W.rows.length ? `<p class="muted small center">${esc(t("setup.subjNone"))}</p>` : ""}`;
  } else {
    const list = setupPlan(W);
    body = `
      <div class="setup-hero"><span class="su-ic">🎉</span><div><h3>${esc(t("setup.doneTitle"))}</h3><p class="muted">${esc(t("setup.doneHelp"))}</p></div></div>
      <ul class="su-plan">${list.map((x) => `<li><span>${x.role === "class" ? "👩‍🏫" : "📘"}</span><div><b>${esc(t("setup.std"))} ${esc(stdLabel(x.std))}${x.div ? " – " + esc(x.div) : ""}</b>
        <small>${esc(x.role === "class" ? t("setup.planCt") : x.subs.join(", "))}</small></div></li>`).join("") || `<li><span>ℹ️</span><div><small>${esc(t("setup.planEmpty"))}</small></div></li>`}</ul>
      <p class="note">💡 ${esc(t("setup.nextHelp"))}</p>`;
  }

  document.body.classList.add("focus-mode"); // only the questions on a phone: no menu to wander off to
  root.innerHTML = `
    <div class="wizard card setup">
      <div class="wiz-head"><h2>✨ ${esc(t("setup.title"))}</h2><span class="muted">${esc(t("wiz.step", { a: fmt(W.step + 1), b: fmt(steps.length) }))}</span></div>
      <div class="wiz-progress"><div style="width:${((W.step + 1) / steps.length) * 100}%"></div></div>
      <div class="wiz-body">${body}</div>
      <p class="auth-err" id="suErr" role="alert"></p>
      <div class="wiz-foot">
        ${W.step > 0 ? `<button class="btn btn-ghost btn-lg" id="suBack">← ${esc(t("back"))}</button>` : `<button class="btn btn-ghost" id="suSkip">${esc(t("setup.later"))}</button>`}
        <button class="btn btn-primary btn-lg" id="suNext">${esc(st === "done" ? "✔ " + t("setup.make") : t("next") + " →")}</button>
      </div>
    </div>`;

  const $ = (id) => root.querySelector("#" + id);
  const bad = (msg, id) => {
    $("suErr").textContent = msg;
    if (id && $(id)) { $(id).classList.add("invalid"); $(id).focus(); }
    return false;
  };
  const collect = () => {
    if (st !== "me") return;
    W.name = $("suName").value.trim().replace(/\s+/g, " ");
    if ($("suMobile")) W.mobile = Auth.cleanMobile($("suMobile").value);
    if ($("suPin")) { W.pin = $("suPin").value; W.pin2 = $("suPin2").value; }
    if ($("suSchool")) { W.school = $("suSchool").value.trim(); W.udise = $("suUdise").value.replace(/\D/g, ""); }
    if ($("suSchoolBox")) School.collect(root, W.sc);
  };
  if ($("suSchoolBox")) {
    const box = $("suSchoolBox");
    const draw = () => { collect(); viewSetup(root); };
    School.bindPicker(box, W.sc, draw);
  }
  root.querySelectorAll("input").forEach((el) => el.addEventListener("input", () => { el.classList.remove("invalid"); $("suErr").textContent = ""; }));
  $("suMobile")?.addEventListener("input", (e) => { e.target.value = Auth.cleanMobile(e.target.value); });
  root.querySelectorAll(".pin6").forEach((el) => el.addEventListener("input", () => { el.value = el.value.replace(/\D/g, "").slice(0, 6); }));
  root.querySelectorAll("[data-std]").forEach((b) => b.addEventListener("click", () => {
    W.ct = { std: b.dataset.std, div: W.ct && W.ct !== "none" ? W.ct.div : "" };
    const regDivs = (typeof Register !== "undefined" ? Register.classes() : []).filter((g) => String(classLevel(g.name)) === b.dataset.std).map((g) => String(g.section || "").toUpperCase());
    if (regDivs.length && !regDivs.includes(W.ct.div)) W.ct.div = regDivs.length === 1 ? regDivs[0] : "";
    viewSetup(root);
  }));
  root.querySelectorAll("[data-div]").forEach((b) => b.addEventListener("click", () => { W.ct.div = b.dataset.div; viewSetup(root); }));
  $("suNone")?.addEventListener("click", () => { W.ct = "none"; viewSetup(root); });
  $("suAddRow")?.addEventListener("click", () => {
    const last = W.rows[W.rows.length - 1];
    W.rows.push({ std: last ? last.std : W.ct && W.ct !== "none" ? W.ct.std : "5", div: "", subs: new Set() });
    viewSetup(root);
  });
  root.querySelectorAll("[data-rstd]").forEach((sel) => sel.addEventListener("change", () => { const r = W.rows[+sel.dataset.rstd]; r.std = sel.value; r.subs = new Set([...r.subs].filter((n) => (School.subjectNames(classKey(r.std, r.div)) || defaultSubjectNames(classLevel(r.std), lang)).includes(n))); viewSetup(root); }));
  root.querySelectorAll("[data-rdiv]").forEach((sel) => sel.addEventListener("change", () => { const r = W.rows[+sel.dataset.rdiv]; r.div = sel.value; if (School.subjectNames(classKey(r.std, r.div))) viewSetup(root); }));
  root.querySelectorAll("[data-rdel]").forEach((b) => b.addEventListener("click", () => { W.rows.splice(+b.dataset.rdel, 1); viewSetup(root); }));
  root.querySelectorAll("[data-rsub]").forEach((c) => c.addEventListener("change", () => {
    const r = W.rows[+c.dataset.rsub];
    c.checked ? r.subs.add(c.value) : r.subs.delete(c.value);
    c.closest(".chip").classList.toggle("on", c.checked);
    c.closest(".su-row").classList.toggle("on", r.subs.size > 0);
  }));
  $("suSkip")?.addEventListener("click", () => {
    s.settings.setupDone = true;
    s.settings.wizardDone = true;
    App.setup = null;
    App.save();
    App.render();
  });
  $("suBack")?.addEventListener("click", () => { collect(); W.step--; viewSetup(root); });
  $("suNext").addEventListener("click", async (e) => {
    collect();
    $("suErr").textContent = "";
    if (st === "me") {
      if (W.name.length < 2) return bad(t("auth.errName"), "suName");
      if ($("suMobile") && !Cloud.mobileOf(W.mobile)) return bad(t("cl.errMobile"), "suMobile");
      if (needPin) {
        if (!/^\d{6}$/.test(W.pin)) return bad(t("cl.errPin"), "suPin");
        if (W.pin !== W.pin2) return bad(t("auth.errPin2"), "suPin2");
      }
      if (!online) {
        if (W.school.length < 2) return bad(t("setup.errSchool"), "suSchool");
        if (W.udise && W.udise.length !== 11) return bad(t("setup.errUdise"), "suUdise");
      }
      if (needPin) {
        // the Gmail login also gets mobile number + PIN (Android app, colleagues find the teacher by number)
        e.target.disabled = true;
        try {
          await Cloud.setPin(W.mobile, W.pin);
          const a = Auth.account(Auth.current.id);
          Auth.update(a.id, { cloud: { ...a.cloud, mobile: W.mobile, pinHash: Auth.hash(W.pin, a.salt) } });
          const d = Auth.db(); d.lastMobile = W.mobile; Auth.saveDb(d);
          localStorage.removeItem(`srm_dir:${a.id}`);
        } catch (err) {
          if (Cloud.enumBlocked(err)) {
            // a Firebase setting blocks it – do not stop the teacher: Gmail login works, PIN can be added later
            s.settings.teacherMobile = W.mobile;
            UI.toast(t("setup.pinLater"), "warn");
          } else {
            e.target.disabled = false;
            return bad(/EMAIL_EXISTS/.test(err.code) ? t("setup.mobileTaken") : Cloud.errText(err), /EMAIL_EXISTS/.test(err.code) ? "suMobile" : null);
          }
        }
      }
      s.settings.teacherName = W.name;
      if (online && !School.id()) {
        // join the school (or add it): its student names come here now
        e.target.disabled = true;
        $("suErr").textContent = "⏳ " + t("sc.joining");
        try {
          const r = await School.submit(root, W.sc);
          if (r.created) W.newCode = r.code;
        } catch (err) {
          e.target.disabled = false;
          return bad(err.message || Cloud.errText(err), err.field);
        }
        $("suErr").textContent = "";
        W.school = s.settings.schoolName;
        W.udise = s.settings.udise;
      }
      s.settings.schoolName = W.school || s.settings.schoolName;
      s.settings.udise = W.udise || s.settings.udise || "";
      if (W.mobile) s.settings.mobile = W.mobile;
      Auth.update(Auth.current.id, { name: W.name, school: W.school });
      Auth.current = Auth.account(Auth.current.id);
      App.save();
    }
    if (st === "ct" && !W.ct) return bad(t("setup.errCt"));
    if (st === "ct" && W.ct !== "none") W.rows = W.rows.filter((r) => !(r.std === W.ct.std && r.div === W.ct.div));
    if (st === "subj" && W.rows.some((r) => !r.subs.size)) return bad(t("setup.errSubj"));
    if (st === "done") return setupMake(W);
    W.step++;
    viewSetup(root);
  });
  setTimeout(() => root.querySelector(".wiz-body input:not([type=checkbox])")?.focus(), 60);
}

/** what will be made: [{std, div, role, subs}] */
function setupPlan(W) {
  const out = [];
  if (W.ct && W.ct !== "none") out.push({ std: W.ct.std, div: W.ct.div, role: "class", subs: [] });
  const seen = new Set(out.map((x) => classKey(x.std, x.div)));
  for (const r of W.rows) {
    const k = classKey(r.std, r.div);
    const same = out.find((x) => classKey(x.std, x.div) === k && x.role === "subject");
    if (seen.has(k) && !same) continue; // already the class teacher there
    if (same) { same.subs = [...new Set([...same.subs, ...r.subs])]; continue; }
    seen.add(k);
    out.push({ std: r.std, div: r.div, role: "subject", subs: [...r.subs] });
  }
  return out;
}

function setupMake(W) {
  const s = App.state;
  const lang = s.settings.lang;
  let first = null;
  for (const x of setupPlan(W)) {
    let cls = s.classes.find((c) => classKey(c.name, c.division) === classKey(x.std, x.div));
    if (!cls) {
      cls = newClass({ name: x.std, division: x.div, subjects: defaultSubjectNames(classLevel(x.std), lang), role: x.role, roleSet: true });
      s.classes.push(cls);
    }
    cls.role = x.role;
    cls.roleSet = true;
    cls.notMine = false;
    cls.mySubjects = x.role === "subject" ? cls.subjects.filter((sub) => x.subs.includes(sub.name)).map((sub) => sub.id) : [];
    if (!first || (x.role === "class" && first.role !== "class")) first = cls;
  }
  // student names: the class teacher's list, else the school register
  const filled = School.fillClasses();
  if (School.on()) School.useClassLists();
  sortClasses(s.classes);
  if (first) s.activeClassId = App.state.classes.find((c) => c === first)?.id || first.id;
  s.settings.setupDone = true;
  s.settings.wizardDone = true;
  App.setup = null;
  App.save();
  location.hash = "#dashboard";
  App.render();
  UI.toast(filled ? t("sc.madeFilled", { n: fmt(filled) }) : t("setup.made"), "ok");
  if (W.newCode) School.showCode(W.newCode);
  if (School.on()) SchoolSync.run({ force: true });
}
