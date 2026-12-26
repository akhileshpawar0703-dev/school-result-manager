/* Teachers of one school working together online (Firebase).

   Subject teacher: for every class where the class teacher is known (from the class file the class teacher sent,
   or typed once as the class teacher's mobile number / Gmail), the app keeps one document
   marks/<my id>_<class id> with my subjects' marks, updated a few seconds after every change.
   Only that class teacher (and I) can read it – Firestore's rules (firestore.rules) check this.

   With the school joined (school.js) the class teacher is found by itself – nobody types a mobile number.

   Class teacher: every subject teacher's save also touches pings/<class teacher> (one tiny document). The class
   teacher's app looks at it every 30 seconds while open (and when the app comes back to the screen) and brings
   the new marks into the class result by itself – no button, nothing to connect, no file to open. */

const SchoolSync = {
  out: {},        // classId -> {state: ok | wait | err, at, err}
  lastIn: 0,
  busy: false,
  again: false,
  againForce: false,
  _tick: null,

  on() {
    return Cloud.available() && !!Cloud.account();
  },
  live() {
    return SchoolSync.on() && navigator.onLine && Cloud.status !== "login";
  },
  me() {
    return Cloud.account()?.cloud?.uid || "";
  },
  time(ms) {
    if (!ms) return "";
    const d = new Date(ms);
    const lang = currentLang() === "mr" ? "mr-IN" : "en-IN";
    const today = new Date().toDateString() === d.toDateString();
    return today ? d.toLocaleTimeString(lang, { hour: "2-digit", minute: "2-digit" }) : d.toLocaleString(lang, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  },

  /* ================= subject teacher: my marks go to the class teacher ================= */
  /** the class teacher's online id, when my marks of this class should go there */
  sendsTo(cls) {
    const u = cls.ct?.uid || "";
    return cls.role === "subject" && u && u !== SchoolSync.me() ? u : "";
  },
  memoKey() {
    return `srm_outbox:${Auth.current?.id || ""}`;
  },
  memo() {
    try { return JSON.parse(localStorage.getItem(SchoolSync.memoKey()) || "{}"); } catch (e) { return {}; }
  },
  setMemo(m) {
    try { localStorage.setItem(SchoolSync.memoKey(), JSON.stringify(m)); } catch (e) { /* sent again next time */ }
  },
  payload(cls) {
    const subs = mySubjectsOf(cls).map((x) => x.id);
    const p = Share.marksPayload(cls, subs, cls.terms.map((x) => x.id));
    // सत्र + subject where I have started giving marks: there my sheet decides (a mark I empty is emptied there too)
    const full = [];
    for (const tm of cls.terms) for (const id of subs) {
      const pre = `${tm.id}:${id}:`;
      if (cls.students.some((st) => Object.keys(cls.marks[st.id] || {}).some((k) => k.startsWith(pre)))) full.push(`${tm.id}:${id}`);
    }
    return { ...p, auto: true, ct: cls.ct.uid, full };
  },
  docId(cls) {
    return `${SchoolSync.me()}_${cls.id}`.replace(/\//g, "-");
  },
  /** write my marks of this class for the class teacher. "shared" the first time. */
  async publish(cls) {
    const to = SchoolSync.sendsTo(cls);
    if (!to) return false;
    const p = SchoolSync.payload(cls);
    const hash = sha256(JSON.stringify({ ...p, sentAt: 0 }));
    const memo = SchoolSync.memo();
    const m = memo[cls.id] || {};
    if (m.hash === hash && m.to === to) {
      SchoolSync.out[cls.id] = { state: "ok", at: m.at };
      return false;
    }
    SchoolSync.out[cls.id] = { state: "wait", at: m.at };
    SchoolSync.paint();
    await Cloud.commit([{
      set: `marks/${SchoolSync.docId(cls)}`,
      data: {
        fromUid: SchoolSync.me(), from: App.state.settings.teacherName || Auth.current.name || "", to,
        classKey: classKey(cls.name, cls.division), className: classLabel(cls), udise: App.state.settings.udise || "",
        subjects: mySubjectsOf(cls).map((x) => x.name).join(", "), payload: JSON.stringify(p), updatedAt: Date.now(),
      },
    }]);
    // "new marks for you" – separately, so marks are saved even if the Firebase rules are older than this app
    Cloud.commit([{ set: `pings/${to}`, data: { at: Date.now(), from: SchoolSync.me() } }]).catch(() => {});
    const first = m.to !== to;
    memo[cls.id] = { hash, to, at: Date.now() };
    SchoolSync.setMemo(memo);
    SchoolSync.out[cls.id] = { state: "ok", at: memo[cls.id].at };
    return first ? "shared" : true;
  },

  /* ================= class teacher: subject teachers' marks come in ================= */
  /** while the teacher is typing or a window is open, wait: the screen must not change under their hands */
  typing() {
    const a = document.activeElement;
    return !!(document.querySelector("#modalRoot .modal-backdrop") ||
      (a && a.matches && a.matches("input:not([type=checkbox]):not([type=radio]):not([type=search]):not([type=file]), textarea, select")));
  },
  /** use one subject teacher's marks in a class. Returns what changed, or null. */
  take(cls, p, link, doc, undo) {
    if (p?.type !== "srm-marks" || !Array.isArray(p.subjects)) { link.warn = "bad"; return null; }
    const ud = App.state.settings.udise;
    if (p.school?.udise && ud && p.school.udise !== ud) { link.warn = "udise"; link.mt = doc.updatedAt; return null; }
    const info = Share.planMarks(p, cls);
    Object.assign(link, { mt: doc.updatedAt, from: p.from || doc.from || "", subjects: p.subjects.map((x) => x.name), unknown: info.unknown, lost: false, warn: "" });
    if (!info.changed) { link.at = link.at || Date.now(); return { cls, n: 0, link }; }
    if (!undo.has(cls.id)) undo.set(cls.id, JSON.stringify({ marks: cls.marks, subjects: cls.subjects }));
    // the first time only adds marks; after that this teacher's sheet decides for his / her subjects
    Share.applyMarks(info, p.from || link.from, { mirror: !!link.got });
    link.got = true;
    link.at = Date.now();
    return { cls, n: info.changed, link };
  },
  linksNow() {
    return JSON.stringify(App.state.classes.map((c) => c.links));
  },
  /** after marks came in: save (only if something changed), show, and offer undo */
  done(results, undo, before) {
    const got = results.filter((r) => r && r.n);
    if (!got.length && SchoolSync.linksNow() === before) return;
    App.save({ auto: true });
    if (!SchoolSync.typing()) App.render();
    if (!got.length) return;
    const names = got.map((r) => `${r.link.subjects.join(", ")} (${r.link.from})`).join(" · ");
    const classes = [...new Set(got.map((r) => classLabel(r.cls)))].join(", ");
    UI.toast(t("ss.came", { s: names, c: classes }), "ok", {
      label: "↶ " + t("undo"),
      onClick: () => {
        for (const [id, snap] of undo) {
          const c = App.state.classes.find((x) => x.id === id);
          if (!c) continue;
          const o = JSON.parse(snap);
          c.marks = o.marks;
          c.subjects = o.subjects;
        }
        App.save({ auto: true });
        App.render();
        UI.toast(t("undo") + " ✓");
      },
    });
    SchoolSync.paint();
  },
  /** every marks document addressed to me; bring in what changed */
  async checkIn({ force = false } = {}) {
    if (SchoolSync.typing()) return false;
    const docs = await Cloud.where("marks", "to", SchoolSync.me());
    if (SchoolSync.typing()) return false;
    const undo = new Map();
    const results = [];
    const before = SchoolSync.linksNow();
    const seen = new Set();
    for (const doc of docs) {
      let p;
      try { p = JSON.parse(doc.payload || "null"); } catch (e) { continue; }
      if (!p?.class) continue;
      const cls = Share.classFor(p);
      if (!cls || !isClassTeacher(cls)) continue;
      seen.add(doc._id);
      let link = cls.links.find((l) => l.id === doc._id);
      if (!link) { link = { id: doc._id }; cls.links.push(link); }
      if (!force && link.mt === doc.updatedAt && !link.lost) continue;
      results.push(SchoolSync.take(cls, p, link, doc, undo));
    }
    // a teacher who no longer sends to me (or removed the class)
    for (const cls of App.state.classes) for (const l of cls.links) if (!seen.has(l.id) && !l.lost) l.lost = true;
    SchoolSync.done(results, undo, before);
    return true;
  },

  /* ================= when ================= */
  /** after every save to the cloud, when a subject teacher sent marks (ping), and when the results open */
  async run({ force = false, fresh = false, look = false } = {}) {
    if (!SchoolSync.live()) return;
    if (SchoolSync.busy) { SchoolSync.again = true; SchoolSync.againForce = SchoolSync.againForce || force; SchoolSync.againLook = SchoolSync.againLook || look; return; }
    SchoolSync.busy = true;
    try {
      if (School.on()) await School.tick({ force });
      const shared = [];
      for (const cls of App.state.classes) {
        if (cls.role === "subject" && !cls.ct?.uid && cls.ct?.key) await SchoolSync.resolve(cls).catch(() => {});
        if (!SchoolSync.sendsTo(cls)) continue;
        try {
          if ((await SchoolSync.publish(cls)) === "shared") shared.push(cls);
        } catch (e) {
          console.warn("publish", e);
          SchoolSync.out[cls.id] = { state: "err", at: SchoolSync.out[cls.id]?.at, err: Cloud.errText(e) };
        }
      }
      for (const cls of shared) UI.toast(t("ss.sharedNow", { c: classLabel(cls), t: cls.ct.name || cls.ct.key }));
      const now = Date.now();
      // marks addressed to me: when told (ping), when the result opens, and every 10 minutes just in case
      if (App.state.classes.some((c) => isClassTeacher(c)) && (force || look || now - SchoolSync.lastIn > (fresh ? 10000 : 600000))) {
        SchoolSync.lastIn = now;
        if (!(await SchoolSync.checkIn({ force }))) SchoolSync.lastIn = 0; // was typing: look again soon
      }
    } catch (e) {
      console.warn("school sync", e);
    } finally {
      SchoolSync.busy = false;
      SchoolSync.paint();
      if (SchoolSync.again) {
        const f = SchoolSync.againForce, l = SchoolSync.againLook;
        SchoolSync.again = SchoolSync.againForce = SchoolSync.againLook = false;
        setTimeout(() => SchoolSync.run({ force: f, look: l }), 400);
      }
    }
  },
  /** every 30 s while the app is on the screen: two tiny reads (my ping, the school's version) */
  async poll() {
    if (!SchoolSync.live() || document.hidden || SchoolSync.busy) return;
    const now = Date.now();
    if (now - (SchoolSync._polled || 0) < 8000) return;
    SchoolSync._polled = now;
    try {
      let look = false;
      if (App.state.classes.some((c) => !c.notMine && isClassTeacher(c))) {
        let p = null;
        try { p = await Cloud.getDoc(`pings/${SchoolSync.me()}`); SchoolSync.noPing = false; } catch (e) { if (/403/.test(e.code)) SchoolSync.noPing = true; }
        const k = `srm_ping:${Auth.current?.id || ""}`;
        // Firebase rules not updated yet (no pings): look at the marks themselves every minute, as before
        if (SchoolSync.noPing && now - SchoolSync.lastIn > 60000) look = true;
        else if (p?.at && String(p.at) !== localStorage.getItem(k)) {
          look = true;
          try { localStorage.setItem(k, String(p.at)); } catch (e) { /* looks again next time */ }
        }
      }
      if (look) await SchoolSync.run({ look: true });
      else if (School.on()) await School.tick();
    } catch (e) { console.warn("poll", e); }
  },
  init() {
    clearInterval(SchoolSync._tick);
    SchoolSync._tick = setInterval(() => SchoolSync.poll(), 30000);
    if (!SchoolSync._vis) {
      SchoolSync._vis = true;
      document.addEventListener("visibilitychange", () => { if (!document.hidden) setTimeout(() => SchoolSync.poll(), 300); });
      window.addEventListener("online", () => setTimeout(() => SchoolSync.poll(), 1000));
    }
    setTimeout(() => SchoolSync.poll(), 2500);
  },

  /** the class teacher's mobile number / Gmail → their online id */
  async resolve(cls) {
    const found = await Cloud.lookup(cls.ct.key);
    if (!found?.uid) { cls.ct.missing = true; return false; }
    cls.ct = { name: found.name || cls.ct.name || "", uid: found.uid, key: cls.ct.key };
    App.save();
    return true;
  },

  /* ================= on screen ================= */
  boxHtml(cls) {
    if (!cls || !Cloud.available()) return "";
    const classT = isClassTeacher(cls);
    if (!Cloud.account()) {
      return `<section class="ss-box off" data-ssbox="${cls.id}">
        <span class="ss-ic">☁️</span>
        <div class="ss-main"><b>${esc(t(classT ? "ss.inTitle" : "ss.outTitle"))}</b><small>${esc(t(classT ? "ss.offIn" : "ss.offOut"))}</small></div>
        <button class="btn btn-google btn-sm" data-ss="attach">☁️ ${esc(t("cl.attachTitle"))}</button></section>`;
    }
    const conn = navigator.onLine ? "" : `<p class="ss-status warn">⚠ ${esc(t("cl.offline"))}</p>`;
    if (classT) {
      const items = cls.links.map((l) => {
        const name = `${esc((l.subjects || []).join(", ") || "…")} · ${esc(l.from || "")}`;
        const st = l.lost ? `<span class="bad">⚠ ${esc(t("ss.lost"))}</span> <button class="link-btn" data-ssdel="${esc(l.id)}">${esc(t("ss.remove"))}</button>`
          : l.warn === "udise" ? `<span class="bad">⚠ ${esc(t("ss.udise"))}</span>`
          : `<span class="ok">✓ ${esc(t("ss.cameAt", { time: SchoolSync.time(l.at) }))}</span>${l.unknown ? ` <span class="warn">${esc(t("ss.unknown", { n: fmt(l.unknown) }))}</span>` : ""}`;
        return `<li><b>${name}</b> ${st}</li>`;
      }).join("");
      const me = Auth.account(Auth.current.id).cloud;
      return `<section class="ss-box" data-ssbox="${cls.id}">
        <div class="ss-head"><span class="ss-ic">📥</span>
          <div class="ss-main"><b>${esc(t("ss.inTitle"))}</b><small>${esc(t(cls.links.length ? "ss.inHelpOn" : School.on() ? "ss.inHelpSchool" : "ss.inHelp", { key: me.mobile ? "+91 " + me.mobile : me.gmail || "" }))}</small></div></div>
        ${items ? `<ul class="ss-list">${items}</ul>` : ""}
        ${conn}</section>`;
    }
    const o = SchoolSync.out[cls.id] || {};
    const to = SchoolSync.sendsTo(cls);
    const memo = SchoolSync.memo()[cls.id];
    const who = cls.ct?.name || cls.ct?.key || "";
    const st = !to ? (cls.ct?.uid && cls.ct.uid === SchoolSync.me() ? `<p class="ss-status warn">⚠ ${esc(t("ss.ownEmail"))}</p>`
        : cls.ct?.missing ? `<p class="ss-status warn">⚠ ${esc(t("ss.notFound"))}</p>` : `<p class="ss-status">${esc(t("ss.needEmail"))}</p>`)
      : o.state === "err" ? `<p class="ss-status bad">⚠ ${esc(o.err || t("g.error"))}</p>`
      : o.state === "wait" ? `<p class="ss-status">⏳ ${esc(t("ss.sending"))}</p>`
      : (o.at || memo?.at) ? `<p class="ss-status ok">✓ ${esc(t("ss.sentAt", { time: SchoolSync.time(o.at || memo.at), t: who }))}</p>`
      : `<p class="ss-status">⏳ ${esc(t("ss.willSend"))}</p>`;
    if (School.on()) {
      const st2 = !to ? `<p class="ss-status">⏳ ${esc(t("ss.ctNotYet", { c: classLabel(cls) }))}</p>` : st;
      return `<section class="ss-box" data-ssbox="${cls.id}">
        <div class="ss-head"><span class="ss-ic">🔄</span>
          <div class="ss-main"><b>${esc(t("ss.outTitle"))}</b><small>${esc(to ? t("ss.outSchool", { t: who }) : t("ss.outHelp"))}</small></div></div>
        ${st2}${to ? conn : ""}</section>`;
    }
    return `<section class="ss-box" data-ssbox="${cls.id}">
      <div class="ss-head"><span class="ss-ic">🔄</span>
        <div class="ss-main"><b>${esc(t("ss.outTitle"))}</b><small>${esc(t("ss.outHelp"))}</small></div></div>
      <div class="ss-row">
        <label for="ssEmail">${esc(t("ss.ctEmail"))}${cls.ct?.name ? ` (${esc(cls.ct.name)})` : ""}</label>
        <input id="ssEmail" type="text" inputmode="email" autocomplete="off" placeholder="98XXXXXXXX / name@gmail.com" value="${esc(cls.ct?.key || "")}" />
        <button class="btn btn-ghost btn-sm" data-ss="email">${esc(t("save"))}</button>
      </div>
      ${st}${to ? conn : ""}</section>`;
  },

  bindBox(root, cls) {
    const box = root.querySelector(`[data-ssbox="${cls?.id}"]`);
    if (!box) return;
    box.querySelector('[data-ss="attach"]')?.addEventListener("click", () => Auth.attachCloud());
    box.querySelector('[data-ss="check"]')?.addEventListener("click", async (e) => {
      e.target.disabled = true;
      await SchoolSync.run({ force: true });
      UI.toast(t("ss.checked"));
    });
    box.querySelectorAll("[data-ssdel]").forEach((b) => b.addEventListener("click", () => {
      cls.links = cls.links.filter((l) => l.id !== b.dataset.ssdel);
      App.save();
      App.render();
    }));
    const input = box.querySelector("#ssEmail");
    const saveKey = async () => {
      const raw = input.value.trim();
      if (!raw) { cls.ct = null; App.save(); App.render(); return UI.toast(t("saved")); }
      const k = Cloud.dirKey(raw);
      if (!k) { input.classList.add("invalid"); return UI.toast(t("ss.errEmail"), "err"); }
      const key = k.startsWith("m91") ? k.slice(3) : k.slice(1);
      const me = Auth.account(Auth.current.id).cloud;
      if (key === me.mobile || key === me.gmail) { input.classList.add("invalid"); return UI.toast(t("ss.ownEmail"), "err"); }
      input.blur();
      let found = null;
      try { found = await Cloud.lookup(key); } catch (e) { return UI.toast(Cloud.errText(e), "err"); }
      if (found?.uid === SchoolSync.me()) return UI.toast(t("ss.ownEmail"), "err");
      cls.ct = found?.uid ? { name: found.name || "", uid: found.uid, key } : { name: "", uid: "", key, missing: true };
      App.save();
      App.render();
      UI.toast(found?.uid ? t("ss.emailSaved", { t: found.name || key }) : t("ss.notFound"), found?.uid ? "ok" : "err");
    };
    box.querySelector('[data-ss="email"]')?.addEventListener("click", saveKey);
    input?.addEventListener("keydown", (e) => { if (e.key === "Enter") saveKey(); });
    input?.addEventListener("input", () => input.classList.remove("invalid"));
  },

  /** redraw the boxes on screen (status changed) */
  paint() {
    document.querySelectorAll("[data-ssbox]").forEach((box) => {
      if (box.contains(document.activeElement)) return;
      const cls = App.state?.classes.find((c) => c.id === box.dataset.ssbox);
      if (!cls) return;
      const tmp = document.createElement("div");
      tmp.innerHTML = SchoolSync.boxHtml(cls);
      const fresh = tmp.firstElementChild;
      if (!fresh) return box.remove();
      box.replaceWith(fresh);
      SchoolSync.bindBox(fresh.parentElement, cls);
    });
  },
};
