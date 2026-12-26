/* One school, many teachers (Firebase).

   schools/<UDISE>                    name, UDISE, who added it, v (changes whenever something below changes)
   schools/<UDISE>/secret/code        the school code (6 digits) – a teacher needs it to join; only members see it
   schools/<UDISE>/members/<uid>      each teacher: name, class teacher of which class, which subjects where
   schools/<UDISE>/blobs/register     the school register (all students, from UDISE+) – every teacher gets it
   schools/<UDISE>/classes/<class>    each class teacher's class list (students, subjects, सत्र)

   A new teacher picks the school while signing up, types the school code once, and the student names are there.
   A subject teacher's marks go to the class teacher found here – nobody types a mobile number.
   Firestore's rules (firestore.rules) let only the school's teachers read any of this. */

const School = {
  members: [],   // the school's teachers (last read)
  classes: {},   // class key -> class teacher's list document
  _v: null,
  busy: false,

  id() {
    return App.state?.settings?.schoolId || "";
  },
  on() {
    return Cloud.available() && !!Cloud.account() && !!School.id();
  },
  path(x = "") {
    return `schools/${School.id()}${x ? "/" + x : ""}`;
  },
  me() {
    return Cloud.account()?.cloud?.uid || "";
  },
  docKey(k) {
    return String(k).replace(/[^A-Za-z0-9]/g, "_");
  },
  /** words of the name and their beginnings, for finding the school while typing */
  words(name) {
    const out = new Set();
    for (const w of String(name).toLowerCase().split(/[\s,.()\-–/]+/).filter((x) => x.length >= 2)) {
      for (let i = 2; i <= Math.min(w.length, 20); i++) out.add(w.slice(0, i));
    }
    return [...out].slice(0, 200);
  },

  /* ---------- memo of what was sent / received (this device) ---------- */
  memoKey() {
    return `srm_school:${Auth.current?.id || ""}`;
  },
  memo() {
    try { return JSON.parse(localStorage.getItem(School.memoKey()) || "{}"); } catch (e) { return {}; }
  },
  setMemo(m) {
    try { localStorage.setItem(School.memoKey(), JSON.stringify(m)); } catch (e) { /* sent again next time */ }
  },

  /* ---------- find, add, join ---------- */
  async search(q) {
    q = String(q || "").trim();
    const digits = q.replace(/\D/g, "");
    const out = new Map();
    const add = (d) => { if (d?.udise) out.set(d.udise, d); };
    if (/^\d{11}$/.test(digits)) add(await Cloud.getDoc(`schools/${digits}`).catch(() => null));
    const typed = q.toLowerCase().split(/[\s,.()\-–/]+/).filter((w) => w.length >= 2 && !/^\d+$/.test(w));
    if (typed.length) {
      const longest = typed.reduce((a, b) => (b.length > a.length ? b : a)).slice(0, 20);
      const found = await Cloud.query({ from: "schools", where: [["words", "ARRAY_CONTAINS", longest]], limit: 30 });
      // every typed word must start one of the name's words
      for (const d of found) if (typed.every((w) => (d.words || []).includes(w.slice(0, 20)))) add(d);
    }
    return [...out.values()].slice(0, 10);
  },
  roles() {
    const ct = [], subj = [];
    for (const c of App.state.classes) {
      if (c.notMine) continue;
      const k = classKey(c.name, c.division);
      if (isClassTeacher(c)) ct.push(k);
      else subj.push({ k, s: mySubjectsOf(c).map((x) => x.name) });
    }
    return { ct, subj };
  },
  memberData(code) {
    const a = Auth.account(Auth.current.id);
    return { uid: School.me(), name: App.state.settings.teacherName || a.name || "", mobile: a.cloud?.mobile || App.state.settings.teacherMobile || "", code, joinedAt: Date.now(), updatedAt: Date.now(), ...School.roles() };
  },
  newCode() {
    const a = new Uint32Array(1);
    crypto.getRandomValues(a);
    return String(100000 + (a[0] % 900000));
  },
  async create(name, udise) {
    const code = School.newCode();
    const now = Date.now();
    try {
      await Cloud.commit([
        { set: `schools/${udise}`, create: true, data: { name, udise, words: School.words(name), by: School.me(), byName: App.state.settings.teacherName || "", createdAt: now, v: now } },
        { set: `schools/${udise}/secret/code`, data: { code } },
        { set: `schools/${udise}/members/${School.me()}`, data: School.memberData(code) },
      ]);
    } catch (e) {
      if (/409|ALREADY_EXISTS|400/.test(e.code + " " + e.message)) throw Cloud.err("SCHOOL_EXISTS", t("sc.exists"));
      throw e;
    }
    School.joined(udise, name, code);
    return code;
  },
  async join(udise, code) {
    try {
      await Cloud.commit([{ set: `schools/${udise}/members/${School.me()}`, data: School.memberData(code) }]);
    } catch (e) {
      if (/403|PERMISSION/.test(e.code + " " + e.message)) throw Cloud.err("BAD_CODE", t("sc.badCode"));
      throw e;
    }
    const doc = await Cloud.getDoc(`schools/${udise}`);
    School.joined(udise, doc?.name || "", code);
    await School.bump().catch(() => {});
  },
  joined(udise, name, code) {
    const st = App.state.settings;
    Object.assign(st, { schoolId: udise, schoolName: name || st.schoolName, udise, schoolCode: code });
    School.setMemo({});
    School._v = null;
    Auth.update(Auth.current.id, { school: name || st.schoolName });
    App.save();
  },
  async leave() {
    await Cloud.commit([{ del: School.path(`members/${School.me()}`) }]).catch(() => {});
    App.state.settings.schoolId = "";
    App.state.settings.schoolCode = "";
    School.members = [];
    School.classes = {};
    School.setMemo({});
    App.save();
  },
  async code() {
    const st = App.state.settings;
    if (st.schoolCode) return st.schoolCode;
    const d = await Cloud.getDoc(School.path("secret/code")).catch(() => null);
    if (d?.code) { st.schoolCode = d.code; App.save({ auto: true }); }
    return d?.code || "";
  },
  /** tell the other teachers' apps that something changed */
  bump() {
    return Cloud.commit([{ set: School.path(), data: { v: Date.now() }, mask: ["v"] }]);
  },

  /* ---------- the school register ---------- */
  regHash() {
    return sha256(JSON.stringify(App.state.register || []));
  },
  async regBase(stamp) {
    try {
      const v = await Cloud.idb("readonly", (os) => os.get(Auth.current.id + ":reg"));
      return v && v.stamp === stamp ? JSON.parse(v.s) : null;
    } catch (e) { return null; }
  },
  saveRegBase(stamp, list) {
    Cloud.idb("readwrite", (os) => os.put({ stamp, s: JSON.stringify(list) }, Auth.current.id + ":reg")).catch(() => {});
  },
  /** bring the school's register here and send mine there; both sides' changes are kept */
  async syncRegister(meta) {
    const memo = School.memo();
    const mine = App.state.register || [];
    const localChanged = School.regHash() !== memo.regHash && !!(mine.length || memo.regHash);
    const remoteChanged = !!meta && meta.updatedAt !== memo.regBase;
    if (!localChanged && !remoteChanged) return false;
    let list = mine;
    if (remoteChanged) {
      const remote = (await Cloud.loadBlob(School.path("blobs/register"), meta))?.list || [];
      if (!localChanged || !mine.length) list = remote;
      else {
        const base = memo.regBase ? await School.regBase(memo.regBase) : null;
        list = base ? Cloud.merge3({ l: base }, { l: mine }, { l: remote }, false).l || [] : School.joinLists(remote, mine);
      }
    }
    const changedHere = JSON.stringify(list) !== JSON.stringify(mine);
    if (changedHere) App.state.register = list;
    let stamp = meta?.updatedAt || 0;
    if (localChanged) {
      stamp = Date.now();
      await Cloud.saveBlob(School.path("blobs/register"), { updatedAt: stamp, list }, { by: School.me() });
      await School.bump();
    }
    memo.regBase = stamp;
    memo.regHash = sha256(JSON.stringify(list));
    School.setMemo(memo);
    School.saveRegBase(stamp, list);
    return changedHere;
  },
  /** my register + the school's, made separately (different ids): the same student (PEN, or name + class) once */
  joinLists(remote, mine) {
    const out = JSON.parse(JSON.stringify(remote));
    const same = (a, b) => (a.pen && a.pen === b.pen) || (normPersonName(a.name) === normPersonName(b.name) && classKey(a.class, a.section) === classKey(b.class, b.section));
    let order = out.length ? Math.max(...out.map((r) => r.order || 0)) + 1 : 0;
    for (const r of mine) {
      const m = out.find((x) => same(x, r));
      if (m) {
        for (const f of ["nameMr", "fatherMr", "motherMr"]) if (r[f] && (!m[f] || m[f + "Auto"]) && !r[f + "Auto"]) m[f] = r[f];
        for (const c of App.state.classes) for (const st of c.students) if (st.regId === r.id) st.regId = m.id;
      } else out.push({ ...r, order: order++ });
    }
    return out;
  },

  /* ---------- class teachers' class lists ---------- */
  async publishClasses() {
    const memo = School.memo();
    memo.cls = memo.cls || {};
    let sent = false;
    for (const c of App.state.classes) {
      if (c.notMine || !isClassTeacher(c) || !c.students.length) continue;
      const k = classKey(c.name, c.division);
      const other = School.classes[k];
      if (other && other.by !== School.me()) continue; // another teacher is this class's class teacher
      const p = Share.classPayload(c);
      const h = sha256(JSON.stringify({ ...p, sentAt: 0 }));
      if (memo.cls[c.id] === h) continue;
      try {
        await Cloud.commit([{ set: School.path(`classes/${School.docKey(k)}`), data: { by: School.me(), byName: App.state.settings.teacherName || "", classKey: k, updatedAt: Date.now(), payload: JSON.stringify(p) } }]);
        memo.cls[c.id] = h;
        sent = true;
      } catch (e) { console.warn("class list", e); }
    }
    if (sent) { School.setMemo(memo); await School.bump().catch(() => {}); }
  },
  async publishMe() {
    const memo = School.memo();
    const data = { name: App.state.settings.teacherName || Auth.current?.name || "", mobile: Auth.account(Auth.current.id)?.cloud?.mobile || App.state.settings.teacherMobile || "", ...School.roles() };
    const h = sha256(JSON.stringify(data));
    if (memo.me === h) return;
    await Cloud.commit([{ set: School.path(`members/${School.me()}`), data: { ...data, updatedAt: Date.now() }, mask: [...Object.keys(data), "updatedAt"] }]);
    memo.me = h;
    School.setMemo(memo);
    await School.bump().catch(() => {});
  },

  /** subject names of a class as its class teacher has them (null if no list online yet) */
  subjectNames(k) {
    const d = School.classes[k];
    if (!d || d.by === School.me()) return null;
    try { const n = (JSON.parse(d.payload).class.subjects || []).map((x) => x.name); return n.length ? n : null; } catch (e) { return null; }
  },
  /** the class teacher of a class (from their class list, else from what they said in setup) */
  classTeacher(k) {
    const d = School.classes[k];
    if (d && d.by !== School.me()) return { uid: d.by, name: d.byName || School.members.find((m) => m._id === d.by)?.name || "" };
    const m = School.members.find((x) => x._id !== School.me() && (x.ct || []).includes(k));
    return m ? { uid: m._id, name: m.name || "" } : null;
  },
  /** my subject classes: the class teacher's newest list, and where my marks go. Returns true if something changed. */
  useClassLists() {
    let changed = false;
    for (const c of App.state.classes) {
      if (c.notMine || isClassTeacher(c)) continue;
      const k = classKey(c.name, c.division);
      const ct = School.classTeacher(k);
      if (ct && (c.ct?.uid !== ct.uid || (ct.name && c.ct?.name !== ct.name))) { c.ct = { name: ct.name, uid: ct.uid, key: "" }; changed = true; }
      const d = School.classes[k];
      if (!d || d.by === School.me() || c.schoolAt === d.updatedAt) continue;
      let p;
      try { p = JSON.parse(d.payload); } catch (e) { continue; }
      if (!p?.class) continue;
      School.adopt(c, p.class);
      c.schoolAt = d.updatedAt;
      changed = true;
    }
    return changed;
  },
  /** take the class teacher's list into my class: same students (same ids, so marks match), my marks stay */
  adopt(target, src) {
    const s = App.state;
    if (!target.students.length && !Object.keys(target.marks || {}).length) {
      const mine = target.role === "subject" ? target.subjects.filter((x) => target.mySubjects.includes(x.id)).map((x) => normHead(x.name)) : [];
      const was = target.id;
      Object.assign(target, { id: src.id, students: JSON.parse(JSON.stringify(src.students)), subjects: JSON.parse(JSON.stringify(src.subjects)), terms: JSON.parse(JSON.stringify(src.terms)) });
      if (target.role === "subject") target.mySubjects = target.subjects.filter((x) => mine.includes(normHead(x.name))).map((x) => x.id);
      for (const st of target.students) if (!st.nameMr) fillMarathi(st);
      if (s.activeClassId === was) s.activeClassId = target.id;
    } else Share.mergeClass(target, src);
  },
  /** my classes with no students yet: names from the class teacher's list, else from the school register */
  fillClasses() {
    const empty = App.state.classes.filter((c) => !c.notMine && !c.students.length);
    School._fill();
    return empty.filter((c) => c.students.length || App.state.classes.some((x) => x !== c && x.id === c.id && x.students.length)).length;
  },
  _fill() {
    let n = 0;
    for (const c of [...App.state.classes]) { // a copy: filling a class sorts the list
      if (c.notMine || c.students.length) continue;
      const k = classKey(c.name, c.division);
      const d = School.classes[k];
      let p = null;
      try { p = d && d.by !== School.me() ? JSON.parse(d.payload) : null; } catch (e) { p = null; }
      if (p?.class?.students?.length) {
        School.adopt(c, p.class);
        c.schoolAt = d.updatedAt;
        n++;
        continue;
      }
      const recs = (App.state.register || []).filter((r) => classKey(r.class, r.section) === k);
      if (!recs.length) continue;
      const groups = SchoolImport.groups({ hasClass: true, students: recs.map((r) => ({ ...r, regId: r.id, extra: r.extra || {} })) });
      for (const g of groups) { g.include = true; g.targets = [c]; }
      SchoolImport.apply(groups, { order: "file", titleCase: false });
      for (const st of c.students) if (!st.nameMr) fillMarathi(st); // Marathi names straight away
      n++;
    }
    return n;
  },

  /** everything at once – right after joining, and when another teacher changed something */
  async pullAll() {
    const [members, classes, regMeta] = await Promise.all([
      Cloud.listDocs(School.path("members")),
      Cloud.listDocs(School.path("classes")),
      Cloud.getDoc(School.path("blobs/register")),
    ]);
    if (!members.some((m) => m._id === School.me())) return "removed";
    School.members = members;
    School.classes = Object.fromEntries(classes.map((d) => [d.classKey, d]));
    const reg = await School.syncRegister(regMeta);
    return reg;
  },

  /** after every save (from SchoolSync.run) and every 30 s (poll): one small read when nothing changed */
  async tick({ force = false } = {}) {
    if (!School.on() || School.busy) return;
    School.busy = true;
    try {
      const doc = await Cloud.getDoc(School.path());
      if (!doc) return;
      const memo = School.memo();
      const localReg = School.regHash() !== memo.regHash && ((App.state.register || []).length || memo.regHash);
      let changed = false;
      if (force || doc.v !== School._v || localReg) {
        const r = await School.pullAll();
        if (r === "removed") {
          App.state.settings.schoolId = "";
          App.save();
          UI.toast(t("sc.removed"), "err");
          return;
        }
        School._v = doc.v;
        changed = !!r;
      }
      if (SchoolSync.typing()) { if (changed) App.save({ auto: true }); School._v = null; return; } // the screen must not change under the teacher's hands
      if (School.useClassLists()) changed = true;
      if (School.fillClasses()) changed = true;
      if (changed) { App.save({ auto: true }); App.render(); }
      await School.publishMe();
      await School.publishClasses();
    } catch (e) {
      console.warn("school", e);
    } finally {
      School.busy = false;
    }
  },

  /* ================= on screen ================= */
  /** school picker (sign-up and "join your school"); F = form state */
  pickerHtml(F) {
    if (F.mode === "new") {
      return `<div class="sc-pick">
        <p class="auth-label">🏫 ${esc(t("sc.newTitle"))}</p>
        <div class="form-row"><label for="scName">${esc(t("auth.school"))} *</label><input id="scName" class="input-lg" value="${esc(F.newName || "")}" /></div>
        <div class="form-row"><label for="scUdise">${esc(t("setup.udise"))} *</label><input id="scUdise" class="input-lg" inputmode="numeric" maxlength="11" placeholder="27XXXXXXXXX" value="${esc(F.newUdise || "")}" /></div>
        <p class="muted small">${esc(t("sc.newHelp"))}</p>
        <button class="link-btn" id="scBackFind">← ${esc(t("sc.backFind"))}</button></div>`;
    }
    if (F.pick) {
      return `<div class="sc-pick">
        <div class="sc-chosen"><span>🏫</span><div><b>${esc(F.pick.name)}</b><small>UDISE ${esc(F.pick.udise)}</small></div><button class="link-btn" id="scChange">${esc(t("sc.change"))}</button></div>
        <div class="form-row"><label for="scCode">🔑 ${esc(t("sc.code"))} *</label><input id="scCode" class="input-lg pin-input" inputmode="numeric" maxlength="6" placeholder="••••••" value="${esc(F.code || "")}" /></div>
        <p class="muted small">💡 ${esc(t("sc.codeHelp"))}</p></div>`;
    }
    const list = F.results || [];
    return `<div class="sc-pick">
      <div class="form-row"><label for="scFind">🏫 ${esc(t("sc.find"))} *</label>
        <input id="scFind" class="input-lg" type="search" autocomplete="off" placeholder="${esc(t("sc.findPh"))}" value="${esc(F.q || "")}" /></div>
      <div id="scResults" class="sc-results">${F.searching ? `<p class="muted small">⏳ ${esc(t("sc.searching"))}</p>`
        : list.map((d) => `<button class="sc-item" data-udise="${esc(d.udise)}"><span>🏫</span><div><b>${esc(d.name)}</b><small>UDISE ${esc(d.udise)}</small></div><span>›</span></button>`).join("")
        || (F.q && F.q.length >= 2 && F.searched ? `<p class="muted small">${esc(t("sc.none"))}</p>` : "")}</div>
      <button class="btn btn-ghost btn-block" id="scNew">＋ ${esc(t("sc.notHere"))}</button></div>`;
  },
  bindPicker(root, F, rerender) {
    const $ = (id) => root.querySelector("#" + id);
    let timer;
    const find = $("scFind");
    if (find) {
      find.addEventListener("input", () => {
        F.q = find.value;
        clearTimeout(timer);
        timer = setTimeout(async () => {
          if (F.q.trim().length < 2) { F.results = []; F.searched = false; return School.paintResults(root, F, rerender); }
          F.searching = true;
          School.paintResults(root, F, rerender);
          try { F.results = await School.search(F.q); } catch (e) { F.results = []; UI.toast(Cloud.errText(e), "err"); }
          F.searching = false;
          F.searched = true;
          School.paintResults(root, F, rerender);
        }, 350);
      });
    }
    School.bindResults(root, F, rerender);
    $("scNew")?.addEventListener("click", () => { F.mode = "new"; F.newName = F.newName || (F.q && !/^\d+$/.test(F.q.trim()) ? F.q.trim() : ""); F.newUdise = F.newUdise || (/^\d{11}$/.test((F.q || "").trim()) ? F.q.trim() : ""); rerender(); });
    $("scBackFind")?.addEventListener("click", () => { School.collect(root, F); F.mode = ""; rerender(); });
    $("scChange")?.addEventListener("click", () => { F.pick = null; F.code = ""; rerender(); });
    $("scCode")?.addEventListener("input", (e) => { e.target.value = e.target.value.replace(/\D/g, "").slice(0, 6); F.code = e.target.value; });
    $("scUdise")?.addEventListener("input", (e) => { e.target.value = e.target.value.replace(/\D/g, "").slice(0, 11); });
  },
  paintResults(root, F, rerender) {
    const box = root.querySelector("#scResults");
    if (!box) return;
    const tmp = document.createElement("div");
    tmp.innerHTML = School.pickerHtml(F);
    box.innerHTML = tmp.querySelector("#scResults").innerHTML;
    School.bindResults(root, F, rerender);
  },
  bindResults(root, F, rerender) {
    root.querySelectorAll("[data-udise]").forEach((b) => b.addEventListener("click", () => {
      F.pick = (F.results || []).find((d) => d.udise === b.dataset.udise);
      F.code = "";
      rerender();
      setTimeout(() => root.querySelector("#scCode")?.focus(), 50);
    }));
  },
  collect(root, F) {
    const v = (id) => root.querySelector("#" + id)?.value.trim();
    if (root.querySelector("#scName")) { F.newName = v("scName"); F.newUdise = v("scUdise").replace(/\D/g, ""); }
    if (root.querySelector("#scCode")) F.code = v("scCode");
  },
  /** join or add, from the picker. Returns {ok, code?, created?} or throws with a message for the teacher */
  async submit(root, F) {
    School.collect(root, F);
    if (F.mode === "new") {
      if ((F.newName || "").length < 3) throw Object.assign(new Error(t("setup.errSchool")), { field: "scName" });
      if (!/^\d{11}$/.test(F.newUdise || "")) throw Object.assign(new Error(t("setup.errUdise")), { field: "scUdise" });
      const code = await School.create(F.newName, F.newUdise);
      await School.pullAll().catch(() => {});
      return { ok: true, created: true, code };
    }
    if (!F.pick) throw Object.assign(new Error(t("sc.errPick")), { field: "scFind" });
    if (!/^\d{6}$/.test(F.code || "")) throw Object.assign(new Error(t("sc.errCode")), { field: "scCode" });
    await School.join(F.pick.udise, F.code);
    await School.pullAll();
    return { ok: true };
  },

  /** after adding a school: show the code to give to the other teachers */
  showCode(code) {
    const name = App.state.settings.schoolName || "";
    const msg = t("sc.shareMsg", { s: name, c: code, u: (window.SRM_CONFIG?.webUrl || "") });
    UI.modal({
      title: "🔑 " + t("sc.codeTitle"),
      body: `<p>${esc(t("sc.codeIntro"))}</p><div class="sc-code">${esc(code.slice(0, 3))} ${esc(code.slice(3))}</div>
        <p class="muted small">${esc(t("sc.codeKeep"))}</p>`,
      actions: [
        { label: "💬 " + t("sc.sendCode"), cls: "btn-primary", onClick: () => { School.sendCode(msg); return false; } },
        { label: t("voice.ok"), cls: "btn-ghost" },
      ],
    });
  },
  sendCode(msg) {
    if (navigator.share) return navigator.share({ text: msg }).catch(() => {});
    const share = Native.plugin?.("Share");
    if (Cloud.native() && share) return share.share({ text: msg }).catch(() => {});
    window.open("https://wa.me/?text=" + encodeURIComponent(msg), "_blank");
  },

  /** "join your school" for teachers who registered before (dashboard / settings) */
  openJoin() {
    const F = { q: "", results: [] };
    const m = UI.modal({
      title: "🏫 " + t("sc.joinTitle"),
      body: `<p class="muted">${esc(t("sc.joinHelp"))}</p><div id="scBox"></div><p class="auth-err" id="scErr" role="alert"></p>`,
      actions: [
        { label: t("cancel"), cls: "btn-ghost" },
        {
          label: t("sc.joinBtn"), cls: "btn-primary",
          onClick: async (wrap) => {
            const err = wrap.querySelector("#scErr");
            err.textContent = "";
            const btn = wrap.querySelector(".modal-foot .btn-primary");
            btn.disabled = true;
            try {
              const r = await School.submit(wrap, F);
              const n = School.fillClasses();
              School.useClassLists();
              App.save();
              App.render();
              UI.toast(t("sc.joined", { s: App.state.settings.schoolName }) + (n ? " · " + t("sc.filled", { n: fmt(n) }) : ""), "ok");
              if (r.created) School.showCode(r.code);
              SchoolSync.run({ force: true });
              return true;
            } catch (e) {
              btn.disabled = false;
              err.textContent = e.message || Cloud.errText(e);
              if (e.field) wrap.querySelector("#" + e.field)?.focus();
              return false;
            }
          },
        },
      ],
      onOpen: (wrap) => {
        const box = wrap.querySelector("#scBox");
        const draw = () => { box.innerHTML = School.pickerHtml(F); School.bindPicker(box, F, draw); };
        draw();
        setTimeout(() => box.querySelector("input")?.focus(), 60);
      },
    });
    return m;
  },

  /** settings card */
  settingsHtml(bare = false) {
    if (!Cloud.available()) return "";
    if (!Cloud.account()) return bare ? `<p class="muted">${esc(t("sc.needOnline"))}</p>` : "";
    if (bare) {
      const h = School.settingsHtml(false);
      return h.replace(/^\s*<section class="card sc-card"><h3>.*?<\/h3>/s, "").replace(/<\/section>\s*$/, "");
    }
    const st = App.state.settings;
    if (!School.id()) {
      return `<section class="card sc-card"><h3>🏫 ${esc(t("sc.mySchool"))}</h3>
        <p class="muted">${esc(t("sc.joinHelp"))}</p>
        <button class="btn btn-primary btn-lg" id="scJoin">🏫 ${esc(t("sc.joinTitle"))}</button></section>`;
    }
    const roleText = (m) => {
      const parts = [];
      for (const k of m.ct || []) parts.push("👩‍🏫 " + School.keyLabel(k));
      for (const x of m.subj || []) parts.push("📘 " + School.keyLabel(x.k) + (x.s?.length ? ` (${x.s.join(", ")})` : ""));
      return parts.join(" · ") || "—";
    };
    const list = School.members.slice().sort((a, b) => String(a.name).localeCompare(String(b.name)));
    return `<section class="card sc-card"><h3>🏫 ${esc(t("sc.mySchool"))}</h3>
      <p><b>${esc(st.schoolName || "")}</b> <span class="muted">· UDISE ${esc(st.udise || School.id())}</span></p>
      <div class="sc-coderow"><span>🔑 ${esc(t("sc.code"))}:</span> <b class="sc-code-sm" id="scCodeShow">${esc(st.schoolCode ? st.schoolCode.slice(0, 3) + " " + st.schoolCode.slice(3) : "…")}</b>
        <button class="btn btn-ghost btn-sm" id="scSendCode">💬 ${esc(t("sc.sendCode"))}</button></div>
      <p class="muted small">${esc(t("sc.codeKeep"))}</p>
      ${list.length ? `<h4>${esc(t("sc.teachers", { n: fmt(list.length) }))}</h4><ul class="sc-teachers">${list.map((m) => `<li><b>${esc(m.name || "")}${m._id === School.me() ? ` (${esc(t("sc.you"))})` : ""}</b><small>${esc(roleText(m))}</small></li>`).join("")}</ul>` : ""}
      <p class="muted small">✔ ${esc(t("sc.autoNote"))}</p>
      <button class="link-btn" id="scLeave">${esc(t("sc.leave"))}</button></section>`;
  },
  keyLabel(k) {
    const [lv, div] = String(k).split("|");
    const name = lv.startsWith("L") ? lv.slice(1) : lv;
    return `${/^\d+$/.test(name) ? stdLabel(name) : name}${div ? " – " + div : ""}`;
  },
  bindSettings(root) {
    root.querySelector("#scJoin")?.addEventListener("click", () => School.openJoin());
    root.querySelector("#scSendCode")?.addEventListener("click", async () => {
      const code = await School.code();
      if (!code) return UI.toast(t("g.error"), "err");
      School.sendCode(t("sc.shareMsg", { s: App.state.settings.schoolName || "", c: code, u: window.SRM_CONFIG?.webUrl || "" }));
    });
    root.querySelector("#scLeave")?.addEventListener("click", () => {
      UI.modal({
        title: t("sc.leave"),
        body: `<p>${esc(t("sc.leaveHelp"))}</p>`,
        actions: [{ label: t("cancel"), cls: "btn-ghost" }, { label: t("sc.leave"), cls: "btn-danger", onClick: async () => { await School.leave(); App.render(); } }],
      });
    });
    if (School.id() && !App.state.settings.schoolCode) School.code().then((c) => { const el = root.querySelector("#scCodeShow"); if (el && c) el.textContent = c.slice(0, 3) + " " + c.slice(3); });
    if (School.id() && !School.members.length) School.tick({ force: true }).then(() => { if (location.hash === "#settings" && !SchoolSync.typing()) App.render(); });
  },

  /** dashboard: teachers who registered before this feature */
  bannerHtml() {
    if (!Cloud.available() || !Cloud.account() || School.id() || App.state.settings.schoolBannerOff) return "";
    return `<section class="card sc-banner"><span class="sc-b-ic">🏫</span><div class="grow"><b>${esc(t("sc.bannerTitle"))}</b><small>${esc(t("sc.bannerHelp"))}</small></div>
      <button class="btn btn-primary" id="scBannerJoin">${esc(t("sc.joinBtn"))}</button><button class="icon-btn" id="scBannerOff" title="${esc(t("close"))}">✕</button></section>`;
  },
  bindBanner(root) {
    root.querySelector("#scBannerJoin")?.addEventListener("click", () => School.openJoin());
    root.querySelector("#scBannerOff")?.addEventListener("click", () => { App.state.settings.schoolBannerOff = true; App.save(); App.render(); });
  },
};
