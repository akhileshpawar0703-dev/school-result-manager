/* Sending a file to another teacher, in plain steps:
   📱 WhatsApp / other app · 📧 e-mail · 💾 save the file.
   With e-mail, when the other teacher uses this app online (their Gmail or mobile number is registered), a class
   list or marks go straight into their app ("Inbox" below) – no file to download or open. Otherwise the file goes
   by e-mail: the phone's share sheet (Gmail), or on a computer the file is saved and Gmail opens ready to send. */

const Send = {
  /** called by UI.shareFile: ask how to send */
  choose(filename, blob, text, payload) {
    const native = typeof Native !== "undefined" && Native.isApp();
    let canShare = native;
    try { canShare = canShare || !!(navigator.canShare && navigator.canShare({ files: [new File([blob], filename, { type: blob.type })] })); } catch (e) { /* no */ }
    const m = UI.modal({
      title: t("send.how"),
      body: `<p class="muted small">📄 ${esc(filename)}</p>
        <div class="send-grid">
          ${canShare ? `<button class="send-card" data-send="app"><span class="sc-ic wa">${icon("phone")}</span><b>${esc(t("send.app"))}</b><small>${esc(t("send.appHelp"))}</small></button>` : ""}
          <button class="send-card" data-send="email"><span class="sc-ic em">✉️</span><b>${esc(t("send.email"))}</b><small>${esc(t(payload && Cloud.account() ? "send.emailHelpOnline" : "send.emailHelp"))}</small></button>
          <button class="send-card" data-send="save"><span class="sc-ic sv">💾</span><b>${esc(t("send.save"))}</b><small>${esc(t("send.saveHelp"))}</small></button>
        </div>`,
    });
    m.querySelector('[data-send="app"]')?.addEventListener("click", () => { m.close(); Send.viaApp(filename, blob, text); });
    m.querySelector('[data-send="save"]').addEventListener("click", () => { m.close(); UI.download(filename, blob); UI.toast(t("share.downloaded")); });
    m.querySelector('[data-send="email"]').addEventListener("click", () => { m.close(); Send.askEmail(filename, blob, text, payload, canShare); });
  },

  async viaApp(filename, blob, text) {
    if (typeof Native !== "undefined" && Native.isApp()) return Native.saveAndShare(filename, blob);
    try {
      await navigator.share({ files: [new File([blob], filename, { type: blob.type })], title: filename, text });
    } catch (e) {
      if (e?.name !== "AbortError") { UI.download(filename, blob); UI.toast(t("share.downloaded")); }
    }
  },

  recent() {
    return (App.state.settings.recentTo || []).slice(0, 8);
  },
  remember(v) {
    const s = App.state.settings;
    s.recentTo = [v, ...(s.recentTo || []).filter((x) => x !== v)].slice(0, 8);
    App.save();
  },

  askEmail(filename, blob, text, payload, canShare) {
    const online = !!(payload && Cloud.account());
    const m = UI.modal({
      title: "✉️ " + t("send.email"),
      body: `<div class="form-row"><label for="sdTo">${esc(t(online ? "send.toOnline" : "send.to"))}</label>
          <input id="sdTo" class="input-lg" type="text" inputmode="email" autocomplete="email" list="sdRecent" placeholder="${online ? "name@gmail.com / 98XXXXXXXX" : "name@gmail.com"}" />
          <datalist id="sdRecent">${Send.recent().map((x) => `<option value="${esc(x)}"></option>`).join("")}</datalist></div>
        ${Send.recent().length ? `<div class="chip-grid">${Send.recent().map((x) => `<button class="chip sm" data-to="${esc(x)}">${esc(x)}</button>`).join("")}</div>` : ""}
        ${online ? `<p class="muted small">⚡ ${esc(t("send.onlineNote"))}</p>` : ""}
        <p class="auth-err" id="sdErr"></p>`,
      actions: [
        { label: t("cancel"), cls: "btn-ghost" },
        {
          label: "📤 " + t("send.send"), cls: "btn-primary", onClick: async (w) => {
            const v = w.querySelector("#sdTo").value.trim();
            const bad = (msg) => { w.querySelector("#sdErr").textContent = msg; w.querySelector("#sdTo").classList.add("invalid"); return false; };
            const isMobile = !!Cloud.mobileOf(v) && !v.includes("@");
            const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
            if (!isEmail && !(online && isMobile)) return bad(t(online ? "ss.errEmail" : "auth.errEmail"));
            // a teacher who uses the app online: straight into their app
            if (online) {
              let found = null;
              try { found = await Cloud.lookup(v); } catch (e) { if (isMobile) return bad(Cloud.errText(e)); }
              if (found?.uid && found.uid !== Cloud.account().cloud.uid) {
                try {
                  await Inbox.send(found.uid, payload, text || filename);
                } catch (e) {
                  return bad(Cloud.errText(e));
                }
                Send.remember(v);
                UI.toast(t("send.delivered", { t: found.name || v }));
                return;
              }
              if (isMobile) return bad(t("send.notFound"));
            }
            Send.remember(v);
            Send.byMail(v, filename, blob, text, canShare);
          },
        },
      ],
    });
    m.querySelectorAll("[data-to]").forEach((b) => b.addEventListener("click", () => { m.querySelector("#sdTo").value = b.dataset.to; m.querySelector("#sdTo").classList.remove("invalid"); }));
    m.querySelector("#sdTo").addEventListener("input", (e) => e.target.classList.remove("invalid"));
    setTimeout(() => m.querySelector("#sdTo")?.focus(), 60);
  },

  /** a real e-mail with the file attached */
  async byMail(to, filename, blob, text, canShare) {
    const subject = `${t("appName")}: ${text || filename}`;
    const body = t("send.mailBody", { from: App.state.settings.teacherName || "", what: text || filename, file: filename });
    if (canShare) {
      // phone: the share sheet (choose Gmail); the address is copied to paste in "To"
      try { await navigator.clipboard?.writeText(to); } catch (e) { /* not allowed */ }
      UI.toast(t("send.phoneHint", { to }), "ok");
      return Send.viaApp(filename, blob, `${subject}\n\n${body}`);
    }
    // computer: save the file, then open Gmail (or the e-mail program) with everything filled in
    UI.download(filename, blob);
    const gmail = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(to)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    const mailto = `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    UI.modal({
      title: "✉️ " + t("send.email"),
      body: `<ol class="steps-list">
          <li>✅ ${esc(t("send.step1", { file: filename }))}</li>
          <li>${esc(t("send.step2"))}</li>
          <li>${esc(t("send.step3"))}</li>
          <li>${esc(t("send.step4"))}</li>
        </ol>
        <div class="row gap wrap mt">
          <a class="btn btn-primary btn-lg" href="${esc(gmail)}" target="_blank" rel="noopener">✉️ ${esc(t("send.openGmail"))}</a>
          <a class="btn btn-ghost btn-lg" href="${esc(mailto)}">📧 ${esc(t("send.openMailApp"))}</a>
        </div>`,
      actions: [{ label: t("close"), cls: "btn-ghost" }],
    });
  },
};

/* ================= things other teachers sent straight into this app ================= */
const Inbox = {
  items: [],
  last: 0,
  key() {
    return `srm_inbox_seen:${Auth.current?.id || ""}`;
  },
  seen() {
    try { return JSON.parse(localStorage.getItem(Inbox.key()) || "[]"); } catch (e) { return []; }
  },
  async send(uid, payload, title) {
    const me = Cloud.account().cloud.uid;
    await Cloud.commit([{
      set: `inbox/${uid}/items/${Date.now()}_${me}`,
      data: { fromUid: me, from: App.state.settings.teacherName || Auth.current.name || "", title: String(title || ""), type: payload.type, payload: JSON.stringify(payload), sentAt: Date.now() },
    }]);
  },
  /** look for new things (after saving online, and when the home page opens) */
  async check({ force = false } = {}) {
    if (!Cloud.account() || !navigator.onLine) return;
    if (!force && Date.now() - Inbox.last < 30000) return;
    Inbox.last = Date.now();
    let list;
    try { list = await Cloud.listDocs(`inbox/${Cloud.account().cloud.uid}/items`); } catch (e) { return console.warn("inbox", e); }
    list.sort((a, b) => (b.sentAt || 0) - (a.sentAt || 0));
    const before = new Set(Inbox.items.map((x) => x._id));
    const seen = new Set(Inbox.seen());
    const fresh = list.filter((x) => !before.has(x._id) && !seen.has(x._id));
    Inbox.items = list;
    if (fresh.length) {
      const x = fresh[0];
      UI.toast(t("inbox.new", { from: x.from || "", what: x.title || "" }), "ok", { label: t("inbox.open"), onClick: () => Inbox.open(x._id) });
    }
    Inbox.paint();
  },
  async open(id) {
    const x = Inbox.items.find((i) => i._id === id);
    if (!x) return;
    let p;
    try { p = JSON.parse(x.payload); } catch (e) { return UI.toast(t("share.notShare"), "err"); }
    const seen = Inbox.seen();
    if (!seen.includes(id)) localStorage.setItem(Inbox.key(), JSON.stringify([id, ...seen].slice(0, 200)));
    Inbox.paint();
    if (p.type === "srm-marks") Share.receiveMarks(p);
    else Share.receiveClass(p);
  },
  async remove(id) {
    Inbox.items = Inbox.items.filter((i) => i._id !== id);
    Inbox.paint();
    try { await Cloud.commit([{ del: `inbox/${Cloud.account().cloud.uid}/items/${id}` }]); } catch (e) { console.warn(e); }
  },
  html() {
    if (!Inbox.items.length) return "";
    const seen = new Set(Inbox.seen());
    const when = (ms) => new Date(ms || 0).toLocaleString(currentLang() === "mr" ? "mr-IN" : "en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
    return `<section class="inbox card" id="inboxCard">
      <h3>📩 ${esc(t("inbox.title"))}</h3>
      <ul>${Inbox.items.map((x) => `<li class="${seen.has(x._id) ? "done" : "new"}">
        <span class="ib-ic">${x.type === "srm-marks" ? "📊" : "👥"}</span>
        <div><b>${esc(x.title || "")}</b><small>${esc(t("inbox.from", { from: x.from || "", when: when(x.sentAt) }))}</small></div>
        <button class="btn ${seen.has(x._id) ? "btn-ghost" : "btn-primary"} btn-sm" data-ib-open="${esc(x._id)}">${esc(seen.has(x._id) ? t("inbox.again") : t("inbox.open"))}</button>
        <button class="btn btn-ghost btn-sm" data-ib-del="${esc(x._id)}" title="${esc(t("delete"))}">✕</button></li>`).join("")}</ul>
    </section>`;
  },
  bind(root) {
    root.querySelectorAll("[data-ib-open]").forEach((b) => b.addEventListener("click", () => Inbox.open(b.dataset.ibOpen)));
    root.querySelectorAll("[data-ib-del]").forEach((b) => b.addEventListener("click", () => Inbox.remove(b.dataset.ibDel)));
  },
  paint() {
    const old = document.getElementById("inboxCard");
    const slot = document.getElementById("inboxSlot");
    const html = Inbox.html();
    if (old) { if (html) { old.outerHTML = html; } else old.remove(); }
    else if (slot && html) slot.innerHTML = html;
    const now = document.getElementById("inboxCard");
    if (now) Inbox.bind(now);
  },
};
