/* Teachers of one school working together through Google Drive.

   Subject teacher: for every class where the class teacher's Gmail is known, the app keeps one file
   ("SRM गुण – 7 अ – <name>.json") in the teacher's own Drive folder, updates it a few seconds after every change
   and shares it (view only) with the class teacher. Google e-mails the class teacher about it once.

   Class teacher: connects those files once (Google's own file window). From then on every change comes into
   the result by itself – no file to send or open. If Google lets the app see the shared files directly,
   they are connected without even that step.

   Only the drive.file permission is used: the app sees only the files it made, or files the teacher picked. */

const SS_QUERY = "SRM";

const SchoolSync = {
  out: {},        // classId -> {state: ok | wait | err, at, err}
  lastIn: 0,
  lastFind: 0,
  busy: false,
  again: false,
  againForce: false,
  _pk: null,
  _tick: null,

  /** Google login is set up and this teacher uses it */
  on() {
    return GDrive.available() && !!GDrive.account();
  },
  live() {
    return SchoolSync.on() && !!GDrive.token && Date.now() < GDrive.exp && navigator.onLine;
  },
  me() {
    return (GDrive.account()?.google?.email || "").toLowerCase();
  },
  validEmail(e) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e || "");
  },
  time(ms) {
    if (!ms) return "";
    const d = new Date(ms);
    const lang = currentLang() === "mr" ? "mr-IN" : "en-IN";
    const today = new Date().toDateString() === d.toDateString();
    return today ? d.toLocaleTimeString(lang, { hour: "2-digit", minute: "2-digit" }) : d.toLocaleString(lang, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  },

  /* ================= subject teacher: my marks go to the class teacher ================= */

  /** the class teacher's Gmail, when my marks of this class should go there */
  sendsTo(cls) {
    const e = cls.ct?.email || "";
    return cls.role === "subject" && SchoolSync.validEmail(e) && e !== SchoolSync.me() ? e : "";
  },
  memoKey() {
    return `srm_outbox:${Auth.current?.id || ""}`;
  },
  memo() {
    try { return JSON.parse(localStorage.getItem(SchoolSync.memoKey()) || "{}"); } catch (e) { return {}; }
  },
  setMemo(m) {
    try { localStorage.setItem(SchoolSync.memoKey(), JSON.stringify(m)); } catch (e) { /* storage full: sent again next time */ }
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
    return { ...p, auto: true, fromEmail: GDrive.account().google.email, ct: cls.ct.email, full };
  },
  fileName(cls) {
    return `SRM गुण – ${classLabel(cls)} – ${App.state.settings.teacherName || GDrive.account().name || ""}.json`.replace(/[\\/]/g, "-");
  },
  mailText(cls) {
    return t("ss.mail", { from: App.state.settings.teacherName || "", c: classLabel(cls), s: mySubjectsOf(cls).map((x) => x.name).join(", "), url: SRM_CONFIG.webUrl || location.origin + location.pathname });
  },
  async findOut(classId) {
    const q = `appProperties has { key='srmOut' and value='${classId}' } and trashed=false`;
    const r = await GDrive.api(`${GAPI}/drive/v3/files?q=${GDrive.qs(q)}&fields=files(id)&spaces=drive`);
    return r.files?.[0]?.id || null;
  },

  /** write my marks file of this class and share it with the class teacher. "shared" the first time. */
  async publish(cls) {
    const to = SchoolSync.sendsTo(cls);
    if (!to) return false;
    const p = SchoolSync.payload(cls);
    const hash = sha256(JSON.stringify({ ...p, sentAt: 0 }));
    const memo = SchoolSync.memo();
    const m = memo[cls.id] || { perms: {} };
    m.perms = m.perms || {};
    if (m.id && m.hash === hash && m.perms[to]) {
      SchoolSync.out[cls.id] = { state: "ok", at: m.at };
      return false;
    }
    SchoolSync.out[cls.id] = { state: "wait", at: m.at };
    SchoolSync.paint();
    const meta = { name: SchoolSync.fileName(cls), appProperties: { srmOut: cls.id, srmKind: "marks", updatedAt: String(Date.now()) } };
    const data = JSON.stringify(p);
    let id = m.id || (await SchoolSync.findOut(cls.id));
    if (id) {
      try {
        await GDrive.multipart(`${GAPI}/upload/drive/v3/files/${id}?uploadType=multipart&fields=id`, "PATCH", meta, data);
      } catch (e) {
        if (e.code !== 404) throw e;
        id = null; // deleted in Drive: make it again
      }
    }
    if (!id) {
      const f = await GDrive.multipart(`${GAPI}/upload/drive/v3/files?uploadType=multipart&fields=id`, "POST",
        { ...meta, mimeType: "application/json", parents: [await GDrive.folderId()] }, data);
      id = f.id;
      m.perms = {};
      m.listed = id; // a new file: nobody has it yet
    }
    let first = false;
    if (!m.perms[to] && m.listed !== id) {
      // made on another device of mine, or memory lost: see who already has it (no second e-mail to the class teacher)
      const r = await GDrive.api(`${GAPI}/drive/v3/files/${id}/permissions?fields=permissions(id,emailAddress,role)`);
      for (const x of r?.permissions || []) if (x.role !== "owner" && x.emailAddress) m.perms[x.emailAddress.toLowerCase()] = x.id;
      m.listed = id;
    }
    if (!m.perms[to]) {
      const r = await GDrive.api(`${GAPI}/drive/v3/files/${id}/permissions?sendNotificationEmail=true&emailMessage=${encodeURIComponent(SchoolSync.mailText(cls))}&fields=id`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "user", role: "reader", emailAddress: to }),
      });
      m.perms[to] = r?.id || "1";
      first = true;
    }
    // the class teacher's Gmail was changed: the old address no longer sees my marks
    for (const [email, pid] of Object.entries(m.perms)) {
      if (email === to) continue;
      try { await GDrive.api(`${GAPI}/drive/v3/files/${id}/permissions/${pid}`, { method: "DELETE" }); } catch (e) { if (e.code !== 404) console.warn("unshare", e); }
      delete m.perms[email];
    }
    Object.assign(m, { id, hash, at: Date.now() });
    memo[cls.id] = m;
    SchoolSync.setMemo(memo);
    SchoolSync.out[cls.id] = { state: "ok", at: m.at };
    return first ? "shared" : true;
  },

  /* ================= class teacher: subject teachers' marks come in ================= */

  /** while the teacher is typing or a window is open, wait: the screen must not change under their hands */
  typing() {
    const a = document.activeElement;
    return !!(document.querySelector("#modalRoot .modal-backdrop") ||
      (a && a.matches && a.matches("input:not([type=checkbox]):not([type=radio]):not([type=search]):not([type=file]), textarea, select")));
  },
  metaUrl(id) {
    return `${GAPI}/drive/v3/files/${id}?fields=id,name,modifiedTime,trashed,owners(displayName,emailAddress)`;
  },

  /** use one subject teacher's file in a class. Returns what changed, or null. */
  take(cls, p, link, meta, undo) {
    if (p?.type !== "srm-marks" || !Array.isArray(p.subjects)) { link.warn = "bad"; return null; }
    const ud = App.state.settings.udise;
    if (p.school?.udise && ud && p.school.udise !== ud) { link.warn = "udise"; link.mt = meta.modifiedTime; return null; }
    const info = Share.planMarks(p, cls);
    Object.assign(link, {
      mt: meta.modifiedTime,
      from: p.from || meta.owners?.[0]?.displayName || "",
      email: (p.fromEmail || meta.owners?.[0]?.emailAddress || "").toLowerCase(),
      subjects: p.subjects.map((x) => x.name),
      unknown: info.unknown,
      lost: false,
      warn: "",
    });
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
  done(results, undo, before, { quiet = false } = {}) {
    const got = results.filter((r) => r && r.n);
    if (!got.length && SchoolSync.linksNow() === before) return;
    App.save({ auto: true });
    if (!SchoolSync.typing()) App.render();
    if (!got.length) return;
    const names = got.map((r) => `${r.link.subjects.join(", ")} (${r.link.from || r.link.email})`).join(" · ");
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
    if (!quiet) SchoolSync.paint();
  },

  /** look at every connected file; bring in what changed */
  async checkIn({ force = false } = {}) {
    if (SchoolSync.typing()) return false;
    const undo = new Map();
    const results = [];
    const before = SchoolSync.linksNow();
    let touched = false;
    for (const cls of App.state.classes) {
      if (!isClassTeacher(cls) || !cls.links.length) continue;
      for (const link of cls.links) {
        let meta;
        try {
          meta = await GDrive.api(SchoolSync.metaUrl(link.id));
        } catch (e) {
          if (e.code === 404 || e.code === 403) { if (!link.lost) { link.lost = true; touched = true; } continue; }
          throw e;
        }
        if (meta.trashed) { if (!link.lost) { link.lost = true; touched = true; } continue; }
        if (!force && link.mt === meta.modifiedTime && !link.lost) continue;
        if (SchoolSync.typing()) return false; // try again later
        const r = SchoolSync.take(cls, await GDrive.download(link.id), link, meta, undo);
        touched = true;
        results.push(r);
      }
    }
    if (touched) SchoolSync.done(results, undo, before);
    return true;
  },

  /** connect files (picked in Google's window, or found by themselves) to my classes */
  async addFiles(ids, { quiet = false } = {}) {
    const undo = new Map();
    const results = [];
    const before = SchoolSync.linksNow();
    const other = [], bad = [];
    const me = SchoolSync.me();
    for (const id of ids) {
      try {
        const meta = await GDrive.api(SchoolSync.metaUrl(id));
        const p = await GDrive.download(id);
        if (p?.type !== "srm-marks" || !p.class) { bad.push(meta.name || id); continue; }
        if (quiet && p.ct && p.ct.toLowerCase() !== me) continue; // found by itself: only files meant for me
        const cls = Share.classFor(p);
        if (!cls || !isClassTeacher(cls)) { other.push(`${p.class.name}${p.class.division ? " " + p.class.division : ""} (${p.from || meta.owners?.[0]?.displayName || ""})`); continue; }
        let link = cls.links.find((l) => l.id === id);
        if (!link) { link = { id }; cls.links.push(link); }
        results.push(SchoolSync.take(cls, p, link, meta, undo) || { cls, n: 0, link });
      } catch (e) {
        console.warn("add", e);
        bad.push(id);
      }
    }
    if (results.length) SchoolSync.done(results, undo, before, { quiet });
    if (!quiet) {
      if (results.length && !results.some((r) => r.n)) UI.toast(t("ss.linked", { n: fmt(results.length) }));
      if (other.length) UI.toast(t("ss.otherClass", { c: other.join(", ") }), "err");
      if (bad.length) UI.toast(t("ss.badFile", { n: fmt(bad.length) }), "err");
    }
    return results.length;
  },

  /** files shared with me that the app may already see (no file window needed) */
  async findShared() {
    const q = "sharedWithMe and appProperties has { key='srmKind' and value='marks' } and trashed=false";
    const r = await GDrive.api(`${GAPI}/drive/v3/files?q=${GDrive.qs(q)}&fields=files(id)&pageSize=100`);
    const known = new Set(App.state.classes.flatMap((c) => c.links.map((l) => l.id)));
    const ids = (r.files || []).map((f) => f.id).filter((id) => !known.has(id));
    if (ids.length) await SchoolSync.addFiles(ids, { quiet: true });
  },

  /* ---------- Google's file window (Picker) ---------- */
  appId() {
    const c = typeof SRM_CONFIG !== "undefined" ? SRM_CONFIG : {};
    return String(c.googleProjectNumber || (String(c.googleClientId || "").match(/^(\d+)-/) || [])[1] || "");
  },
  loadPicker() {
    if (window.google?.picker?.PickerBuilder) return Promise.resolve(true);
    if (SchoolSync._pk) return SchoolSync._pk;
    SchoolSync._pk = new Promise((resolve) => {
      const go = () => window.gapi.load("picker", { callback: () => resolve(true), onerror: () => { SchoolSync._pk = null; resolve(false); } });
      if (window.gapi?.load) return go();
      const s = document.createElement("script");
      s.src = "https://apis.google.com/js/api.js";
      s.async = true;
      s.onload = go;
      s.onerror = () => { SchoolSync._pk = null; s.remove(); resolve(false); };
      document.head.appendChild(s);
    });
    return SchoolSync._pk;
  },

  /** class teacher: choose the subject teachers' files once (call from a tap) */
  async connect() {
    const acc = GDrive.account();
    if (!acc) return GDrive.link();
    if (!GDrive.token || Date.now() > GDrive.exp) {
      if (!GDrive.ready()) { GDrive.load().then((ok) => UI.toast(ok ? t("g.tapAgain") : t("g.errOffline"), ok ? "ok" : "err")); return; }
      try {
        const u = await GDrive.signIn({ hint: acc.google.email });
        if (u.sub !== acc.google.sub) { GDrive.token = null; return UI.toast(t("g.wrongUser", { email: u.email, want: acc.google.email }), "err"); }
        GDrive.sync();
      } catch (e) {
        return UI.toast(GDrive.errText(e), "err");
      }
    }
    UI.toast(t("ss.opening"));
    if (!(await SchoolSync.loadPicker())) return UI.toast(t("g.errOffline"), "err");
    const P = google.picker;
    const view = new P.DocsView(P.ViewId.DOCS).setOwnedByMe(false).setIncludeFolders(false).setQuery(SS_QUERY).setMode(P.DocsViewMode.LIST);
    const b = new P.PickerBuilder()
      .setOAuthToken(GDrive.token)
      .addView(view)
      .enableFeature(P.Feature.MULTISELECT_ENABLED)
      .setLocale(currentLang() === "mr" ? "mr" : "en")
      .setTitle(t("ss.pickTitle"))
      .setCallback((d) => {
        if (d[P.Response.ACTION] !== P.Action.PICKED) return;
        const ids = (d[P.Response.DOCUMENTS] || []).map((x) => x[P.Document.ID]).filter(Boolean);
        if (ids.length) SchoolSync.addFiles(ids);
      });
    if (SchoolSync.appId()) b.setAppId(SchoolSync.appId());
    if (SRM_CONFIG.googleApiKey) b.setDeveloperKey(SRM_CONFIG.googleApiKey);
    b.build().setVisible(true);
  },

  /* ================= when ================= */

  /** after every Drive save, every few minutes, and when the results open */
  async run({ force = false } = {}) {
    if (!SchoolSync.live()) return;
    if (SchoolSync.busy) { SchoolSync.again = true; SchoolSync.againForce = SchoolSync.againForce || force; return; }
    SchoolSync.busy = true;
    try {
      const shared = [];
      for (const cls of App.state.classes) {
        if (!SchoolSync.sendsTo(cls)) continue;
        try {
          if ((await SchoolSync.publish(cls)) === "shared") shared.push(cls);
        } catch (e) {
          console.warn("publish", e);
          SchoolSync.out[cls.id] = { state: "err", at: SchoolSync.out[cls.id]?.at, err: e.code === 400 ? t("ss.errEmail") : GDrive.errText(e) };
        }
      }
      for (const cls of shared) UI.toast(t("ss.sharedNow", { c: classLabel(cls), t: cls.ct.name || cls.ct.email }));
      const now = Date.now();
      const ct = App.state.classes.some((c) => isClassTeacher(c));
      const fresh = App.state.classes.some((c) => c.links.some((l) => !l.mt));
      if (ct && (force || fresh || now - SchoolSync.lastIn > 60000)) {
        SchoolSync.lastIn = now;
        if (force || now - SchoolSync.lastFind > 300000) {
          SchoolSync.lastFind = now;
          try { await SchoolSync.findShared(); } catch (e) { console.warn("find", e); }
        }
        if (!(await SchoolSync.checkIn({ force }))) SchoolSync.lastIn = 0; // was typing: look again soon
      }
    } catch (e) {
      console.warn("school sync", e);
    } finally {
      SchoolSync.busy = false;
      SchoolSync.paint();
      if (SchoolSync.again) {
        const f = SchoolSync.againForce;
        SchoolSync.again = SchoolSync.againForce = false;
        setTimeout(() => SchoolSync.run({ force: f }), 400);
      }
    }
  },

  init() {
    clearInterval(SchoolSync._tick);
    SchoolSync._tick = setInterval(() => { if (!document.hidden) SchoolSync.run(); }, 120000);
  },

  /* ================= on screen ================= */

  boxHtml(cls) {
    if (!cls || !GDrive.available()) return "";
    const classT = isClassTeacher(cls);
    if (!GDrive.account()) {
      return `<section class="ss-box off" data-ssbox="${cls.id}">
        <span class="ss-ic">☁️</span>
        <div class="ss-main"><b>${esc(t(classT ? "ss.inTitle" : "ss.outTitle"))}</b><small>${esc(t(classT ? "ss.offIn" : "ss.offOut"))}</small></div>
        <button class="btn btn-google btn-sm" data-ss="link"><span class="g-mark">☁️</span>${esc(t("g.link"))}</button></section>`;
    }
    const conn = SchoolSync.live() ? "" : `<p class="ss-status warn">⚠ ${esc(t("ss.notLive"))} <button class="link-btn" data-ss="reconnect">${esc(t("g.chipConnect"))}</button></p>`;
    if (classT) {
      const items = cls.links.map((l) => {
        const name = `${esc((l.subjects || []).join(", ") || "…")} · ${esc(l.from || l.email || "")}`;
        const st = l.lost ? `<span class="bad">⚠ ${esc(t("ss.lost"))}</span> <button class="link-btn" data-ssdel="${esc(l.id)}">${esc(t("ss.remove"))}</button>`
          : l.warn === "udise" ? `<span class="bad">⚠ ${esc(t("ss.udise"))}</span> <button class="link-btn" data-ssdel="${esc(l.id)}">${esc(t("ss.remove"))}</button>`
          : `<span class="ok">✓ ${esc(t("ss.cameAt", { time: SchoolSync.time(l.at) }))}</span>${l.unknown ? ` <span class="warn">${esc(t("ss.unknown", { n: fmt(l.unknown) }))}</span>` : ""}`;
        return `<li><b>${name}</b> ${st}</li>`;
      }).join("");
      return `<section class="ss-box" data-ssbox="${cls.id}">
        <div class="ss-head"><span class="ss-ic">📥</span>
          <div class="ss-main"><b>${esc(t("ss.inTitle"))}</b><small>${esc(t(cls.links.length ? "ss.inHelpOn" : "ss.inHelp"))}</small></div>
          <div class="ss-btns">
            <button class="btn btn-primary btn-sm" data-ss="connect">＋ ${esc(t("ss.connect"))}</button>
            ${cls.links.length ? `<button class="btn btn-ghost btn-sm" data-ss="check" title="${esc(t("ss.check"))}">⟳ ${esc(t("ss.check"))}</button>` : ""}
          </div></div>
        ${items ? `<ul class="ss-list">${items}</ul>` : ""}
        ${conn}</section>`;
    }
    const o = SchoolSync.out[cls.id] || {};
    const to = SchoolSync.sendsTo(cls);
    const memo = SchoolSync.memo()[cls.id];
    const st = !to ? (cls.ct?.email && cls.ct.email === SchoolSync.me() ? `<p class="ss-status warn">⚠ ${esc(t("ss.ownEmail"))}</p>` : `<p class="ss-status">${esc(t("ss.needEmail"))}</p>`)
      : o.state === "err" ? `<p class="ss-status bad">⚠ ${esc(o.err || t("g.error"))}</p>`
      : o.state === "wait" ? `<p class="ss-status">⏳ ${esc(t("ss.sending"))}</p>`
      : (o.at || memo?.at) ? `<p class="ss-status ok">✓ ${esc(t("ss.sentAt", { time: SchoolSync.time(o.at || memo.at), t: cls.ct.name || cls.ct.email }))}</p>`
      : `<p class="ss-status">⏳ ${esc(t("ss.willSend"))}</p>`;
    return `<section class="ss-box" data-ssbox="${cls.id}">
      <div class="ss-head"><span class="ss-ic">🔄</span>
        <div class="ss-main"><b>${esc(t("ss.outTitle"))}</b><small>${esc(t("ss.outHelp"))}</small></div></div>
      <div class="ss-row">
        <label for="ssEmail">${esc(t("ss.ctEmail"))}${cls.ct?.name ? ` (${esc(cls.ct.name)})` : ""}</label>
        <input id="ssEmail" type="email" inputmode="email" autocomplete="off" placeholder="name@gmail.com" value="${esc(cls.ct?.email || "")}" />
        <button class="btn btn-ghost btn-sm" data-ss="email">${esc(t("save"))}</button>
      </div>
      ${to ? st + conn : st}</section>`;
  },

  bindBox(root, cls) {
    const box = root.querySelector(`[data-ssbox="${cls?.id}"]`);
    if (!box) return;
    box.querySelector('[data-ss="link"]')?.addEventListener("click", () => GDrive.link());
    box.querySelector('[data-ss="reconnect"]')?.addEventListener("click", () => GDrive.reconnect());
    box.querySelector('[data-ss="connect"]')?.addEventListener("click", () => SchoolSync.connect());
    box.querySelector('[data-ss="check"]')?.addEventListener("click", async (e) => {
      e.target.disabled = true;
      if (!SchoolSync.live()) return GDrive.reconnect();
      await SchoolSync.run({ force: true });
      UI.toast(t("ss.checked"));
    });
    box.querySelectorAll("[data-ssdel]").forEach((b) => b.addEventListener("click", () => {
      cls.links = cls.links.filter((l) => l.id !== b.dataset.ssdel);
      App.save();
      App.render();
    }));
    const input = box.querySelector("#ssEmail");
    const saveEmail = () => {
      const v = input.value.trim().toLowerCase();
      if (v && !SchoolSync.validEmail(v)) { input.classList.add("invalid"); return UI.toast(t("ss.errEmail"), "err"); }
      if (v && v === SchoolSync.me()) { input.classList.add("invalid"); return UI.toast(t("ss.ownEmail"), "err"); }
      cls.ct = v ? { name: cls.ct?.email === v ? cls.ct.name || "" : "", email: v } : null;
      input.blur();
      App.save();
      App.render();
      UI.toast(v ? t("ss.emailSaved") : t("saved"));
    };
    box.querySelector('[data-ss="email"]')?.addEventListener("click", saveEmail);
    input?.addEventListener("keydown", (e) => { if (e.key === "Enter") saveEmail(); });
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
