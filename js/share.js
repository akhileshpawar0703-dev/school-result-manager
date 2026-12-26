/* Sharing between teachers – no server needed, files go by WhatsApp / email / Bluetooth.
 *
 *  Class teacher  ──(class list file: students + subjects + सत्र)──►  subject teachers
 *  Subject teacher ──(marks file: his subjects' marks)──────────────►  class teacher  → merged into the full result
 *  Any teacher    ──(pattern file: subjects + parts + max marks)────►  other class teachers
 *
 * Every file is a normal Excel file people can open and read; a hidden sheet "srm" carries the data
 * so the app can load it back exactly. Plain .json files work too.
 */

const Share = {
  meta() {
    const s = App.state.settings;
    return { app: "School Result Manager", v: 1, sentAt: new Date().toISOString(), from: s.teacherName || "", school: { name: s.schoolName || "", udise: s.udise || "", year: s.academicYear || "" } };
  },

  classPayload(cls, withStudents = true) {
    const g = typeof Cloud !== "undefined" && Cloud.account();
    const c = g && Auth.account(g.id)?.cloud;
    return {
      ...Share.meta(),
      type: withStudents ? "srm-class" : "srm-pattern",
      // the class teacher's online login: subject teachers' marks then come back by themselves
      ...(withStudents && c && isClassTeacher(cls) ? { ct: { name: App.state.settings.teacherName || g.name || "", uid: c.uid, key: c.mobile || c.gmail || "" } } : {}),
      class: {
        id: cls.id, name: cls.name, division: cls.division, exam: cls.exam,
        terms: cls.terms, subjects: cls.subjects,
        students: withStudents ? cls.students.map((s) => ({ id: s.id, roll: s.roll, name: s.name, nameMr: s.nameMr || "", gender: s.gender || "", father: s.father || "", fatherMr: s.fatherMr || "", mother: s.mother || "", motherMr: s.motherMr || "", dob: s.dob || "", pen: s.pen || "", gr: s.gr || "" })) : [],
      },
    };
  },

  marksPayload(cls, subjectIds, termIds) {
    const marks = {};
    for (const st of cls.students) {
      const m = cls.marks[st.id] || {};
      const out = {};
      for (const [k, v] of Object.entries(m)) {
        const [tid, sid] = k.split(":");
        if (subjectIds.includes(sid) && termIds.includes(tid)) out[k] = v;
      }
      if (Object.keys(out).length) marks[st.id] = out;
    }
    return {
      ...Share.meta(),
      type: "srm-marks",
      class: { id: cls.id, name: cls.name, division: cls.division },
      terms: cls.terms.filter((x) => termIds.includes(x.id)),
      subjects: cls.subjects.filter((x) => subjectIds.includes(x.id)),
      students: cls.students.map((s) => ({ id: s.id, roll: s.roll, name: s.name })),
      marks,
    };
  },

  /** readable Excel + hidden data sheet */
  async workbook(payload, sheets) {
    await loadXLSX();
    const wb = XLSX.utils.book_new();
    for (const [name, ws] of sheets) XLSX.utils.book_append_sheet(wb, ws, name);
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["School Result Manager – do not edit"], [JSON.stringify(payload)]]), "srm");
    wb.Workbook = { Sheets: [...sheets.map(() => ({ Hidden: 0 })), { Hidden: 1 }] };
    const out = XLSX.write(wb, { type: "array", bookType: "xlsx" });
    return new Blob([out], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  },

  safe(n) {
    return n.replace(/[^\p{L}\p{M}\p{N}_.-]+/gu, "_");
  },

  /* ----- class teacher: send class list to subject teachers / pattern to other class teachers ----- */
  shareClass(cls) {
    UI.modal({
      title: t("share.classTitle"),
      body: `<p class="muted">${esc(t("share.classHelp"))}</p>
        <div class="role-pick">
          <label class="role-card on"><input type="radio" name="what" value="class" checked/><b>👥 ${esc(t("share.withStudents"))}</b><small>${esc(t("share.withStudentsHelp"))}</small></label>
          <label class="role-card"><input type="radio" name="what" value="pattern"/><b>📚 ${esc(t("share.patternOnly"))}</b><small>${esc(t("share.patternOnlyHelp"))}</small></label>
        </div>`,
      actions: [
        { label: t("cancel"), cls: "btn-ghost" },
        {
          label: "📤 " + t("share.share"), cls: "btn-primary",
          onClick: async (m) => {
            const withStudents = m.querySelector('input[name="what"]:checked').value === "class";
            const payload = Share.classPayload(cls, withStudents);
            await loadXLSX();
            const ws = withStudents
              ? XLSX.utils.aoa_to_sheet([[t("rollNo"), t("nameMr"), t("nameEn"), t("gender")], ...[...cls.students].sort(sortByRoll).map((x) => [num(x.roll), x.nameMr || "", x.name, x.gender ? t(x.gender) : ""])])
              : XLSX.utils.aoa_to_sheet([[t("subject"), t("cls.parts"), t("total")], ...cls.subjects.map((x) => [x.name, x.components.map((c) => `${c.name} ${c.max}`).join(" + "), subjectMax(x)])]);
            ws["!cols"] = [{ wch: 10 }, { wch: 28 }, { wch: 28 }, { wch: 10 }];
            const blob = await Share.workbook(payload, [[withStudents ? "Students" : "Subjects", ws]]);
            const name = Share.safe(`${withStudents ? "class" : "pattern"}_${cls.name}${cls.division ? "_" + cls.division : ""}_${App.state.settings.academicYear}.xlsx`);
            UI.shareFile(name, blob, `${classLabel(cls)} – ${withStudents ? t("share.withStudents") : t("share.patternOnly")}`, payload);
          },
        },
      ],
      onOpen: (m) => m.querySelectorAll(".role-card input").forEach((r) => r.addEventListener("change", () => m.querySelectorAll(".role-card").forEach((c) => c.classList.toggle("on", c.querySelector("input").checked)))),
    });
  },

  /* ----- subject teacher: send my marks to the class teacher ----- */
  sendMarks(cls) {
    const mine = mySubjectsOf(cls);
    const chip = (g, id, label) => `<label class="chip on"><input type="checkbox" data-g="${g}" value="${id}" checked/> ${esc(label)}</label>`;
    UI.modal({
      title: t("share.sendMarks"),
      wide: true,
      body: `<p class="muted">${esc(t("share.sendHelp"))}</p>
        <div class="form-row"><label>${esc(t("teacherName"))}</label><input id="smName" value="${esc(App.state.settings.teacherName || "")}" /></div>
        <h4>${esc(t("subjects"))}</h4><div class="chip-grid">${mine.map((x) => chip("s", x.id, x.name)).join("")}</div>
        <h4>${esc(t("res.term"))}</h4><div class="chip-grid">${cls.terms.map((x) => chip("t", x.id, x.name)).join("")}</div>`,
      actions: [
        { label: t("cancel"), cls: "btn-ghost" },
        {
          label: "📤 " + t("share.share"), cls: "btn-primary",
          onClick: async (m) => {
            const nm = m.querySelector("#smName").value.trim();
            if (nm && nm !== App.state.settings.teacherName) { App.state.settings.teacherName = nm; App.save(); }
            const subjectIds = [...m.querySelectorAll('[data-g="s"]:checked')].map((x) => x.value);
            const termIds = [...m.querySelectorAll('[data-g="t"]:checked')].map((x) => x.value);
            if (!subjectIds.length || !termIds.length) { UI.toast(t("ml.pick"), "err"); return false; }
            const fields = [...new Set(cls.subjects.filter((x) => subjectIds.includes(x.id)).flatMap((x) => x.components.map((c) => c.id))), "total", "grade"];
            await exportMarkList(cls, { subjectIds, termIds, fields }, true);
          },
        },
      ],
      onOpen: (m) => m.querySelectorAll("[data-g]").forEach((c) => c.addEventListener("change", () => c.closest(".chip").classList.toggle("on", c.checked))),
    });
  },

  /* ----- open a file received from another teacher ----- */
  async openFile(file) {
    let payload = null;
    try {
      if (/\.json$/i.test(file.name)) payload = JSON.parse(await file.text());
      else {
        await loadXLSX();
        const wb = XLSX.read(await file.arrayBuffer(), { type: "array" });
        const ws = wb.Sheets.srm;
        if (ws) payload = JSON.parse(XLSX.utils.sheet_to_json(ws, { header: 1 })[1][0]);
      }
    } catch (e) {
      console.error(e);
    }
    if (!payload || !/^srm-/.test(payload.type || "")) return UI.toast(t("share.notShare"), "err");
    if (payload.type === "srm-marks") return Share.receiveMarks(payload);
    return Share.receiveClass(payload);
  },

  receiveClass(p) {
    const s = App.state;
    const src = p.class;
    const pattern = p.type === "srm-pattern";
    // the same class made earlier by this teacher (for example in the first-time setup) is used, not doubled
    const existing = s.classes.find((c) => c.id === src.id) || (pattern ? null : s.classes.find((c) => classKey(c.name, c.division) === classKey(src.name, src.division)));
    const subjChips = src.subjects.map((x) => `<label class="chip"><input type="checkbox" data-mine value="${x.id}"/> ${esc(x.name)}</label>`).join("");
    UI.modal({
      title: pattern ? t("share.gotPattern") : t("share.gotClass"),
      wide: true,
      body: `
        <div class="ok-banner">📩 ${esc(src.name)}${src.division ? " – " + esc(src.division) : ""} · ${esc(p.from || "")} ${p.school?.name ? "· " + esc(p.school.name) : ""}<br/>
          ${pattern ? esc(t("share.patternInfo", { s: fmt(src.subjects.length) })) : esc(t("share.classInfo", { n: fmt(src.students.length), s: fmt(src.subjects.length) }))}</div>
        ${pattern ? `
          <div class="form-row"><label>${esc(t("share.applyTo"))}</label>
            <select id="pTarget"><option value="">＋ ${esc(t("addClass"))}</option>${s.classes.map((c) => `<option value="${c.id}">${esc(classLabel(c))}</option>`).join("")}</select></div>
          <div class="grid-2" id="pNew"><div class="form-row"><label>${esc(t("className"))} *</label><input id="pName" /></div><div class="form-row"><label>${esc(t("division"))}</label><input id="pDiv" /></div></div>
          <p class="muted small">${esc(t("share.patternNote"))}</p>` : existing ? `
          <p>${esc(t("share.updateExisting", { c: classLabel(existing) }))}</p>` : `
          <h4>${esc(t("share.whoAmI"))}</h4>
          <div class="role-pick">
            <label class="role-card on"><input type="radio" name="r" value="subject" checked/><b>${esc(t("cls.roleSubject"))}</b><small>${esc(t("share.tickBelow"))}</small></label>
            <label class="role-card"><input type="radio" name="r" value="class"/><b>${esc(t("cls.roleClass"))}</b><small>${esc(t("cls.roleClassHelp"))}</small></label>
          </div>
          <h4>${esc(t("share.mySubjects"))}</h4><div class="chip-grid">${subjChips}</div>`}`,
      actions: [
        { label: t("cancel"), cls: "btn-ghost" },
        {
          label: t("save"), cls: "btn-primary",
          onClick: (m) => {
            const snap = JSON.stringify({ classes: s.classes, activeClassId: s.activeClassId });
            let target;
            if (pattern) {
              const id = m.querySelector("#pTarget").value;
              target = s.classes.find((c) => c.id === id);
              const subjects = JSON.parse(JSON.stringify(src.subjects)).map((x) => ({ ...x, id: uid() }));
              if (target) {
                // keep marks only for subjects that still exist
                target.subjects = subjects;
                target.terms = JSON.parse(JSON.stringify(src.terms));
              } else {
                const name = m.querySelector("#pName").value.trim();
                if (!name) { m.querySelector("#pName").classList.add("invalid"); return false; }
                target = newClass({ name, division: m.querySelector("#pDiv").value.trim(), subjects, terms: JSON.parse(JSON.stringify(src.terms)) });
                s.classes.push(target);
                sortClasses(s.classes);
              }
            } else if (existing) {
              target = existing;
              if (target.id !== src.id && !target.students.length && !Object.keys(target.marks || {}).length) {
                // an empty class of mine: take the class teacher's list, keep "which subjects I teach"
                const mine = target.role === "subject" ? target.subjects.filter((x) => target.mySubjects.includes(x.id)).map((x) => normHead(x.name)) : [];
                const was = target.id;
                Object.assign(target, { id: src.id, students: JSON.parse(JSON.stringify(src.students)), subjects: JSON.parse(JSON.stringify(src.subjects)), terms: JSON.parse(JSON.stringify(src.terms)) });
                if (target.role === "subject") target.mySubjects = target.subjects.filter((x) => mine.includes(normHead(x.name))).map((x) => x.id);
                for (const st of target.students) if (!st.nameMr) fillMarathi(st);
                if (s.activeClassId === was) s.activeClassId = target.id;
              } else Share.mergeClass(target, src);
              if (p.ct?.uid && target.role === "subject") target.ct = { name: p.ct.name || "", uid: p.ct.uid, key: p.ct.key || "" };
            } else {
              const role = m.querySelector('input[name="r"]:checked').value;
              const mine = [...m.querySelectorAll("[data-mine]:checked")].map((x) => x.value);
              if (role === "subject" && !mine.length) { UI.toast(t("cls.tickMine"), "err"); return false; }
              target = normalizeClass({ ...JSON.parse(JSON.stringify(src)), role, roleSet: true, mySubjects: role === "subject" ? mine : [], marks: {}, remarks: {}, shared: { from: p.from, at: p.sentAt }, ct: role === "subject" ? p.ct || null : null, links: [], v: 2 }, s.settings.lang);
              for (const st of target.students) if (!st.nameMr) fillMarathi(st);
              s.classes.push(target);
              sortClasses(s.classes);
            }
            s.activeClassId = target.id;
            App.save();
            location.hash = pattern ? "#dashboard" : "#marks";
            App.render();
            UI.toast(t("saved"), "ok", { label: "↶ " + t("undo"), onClick: () => { Object.assign(s, JSON.parse(snap)); App.save(); App.render(); } });
          },
        },
      ],
      onOpen: (m) => {
        m.querySelectorAll(".role-card input").forEach((r) => r.addEventListener("change", () => m.querySelectorAll(".role-card").forEach((c) => c.classList.toggle("on", c.querySelector("input").checked))));
        m.querySelectorAll("[data-mine]").forEach((c) => c.addEventListener("change", () => c.closest(".chip").classList.toggle("on", c.checked)));
        m.querySelector("#pTarget")?.addEventListener("change", (e) => (m.querySelector("#pNew").style.display = e.target.value ? "none" : ""));
      },
    });
  },

  /** update students / subjects / सत्र from the class teacher's newer file; my marks stay */
  mergeClass(target, src) {
    for (const sub of src.subjects) {
      const mine = target.subjects.find((x) => x.id === sub.id) || target.subjects.find((x) => normHead(x.name) === normHead(sub.name));
      if (mine) Object.assign(mine, { name: sub.name, components: sub.components, kind: sub.kind, inTotal: sub.inTotal, passPercent: sub.passPercent });
      else target.subjects.push(JSON.parse(JSON.stringify(sub)));
    }
    for (const tm of src.terms) if (!target.terms.some((x) => x.id === tm.id)) target.terms.push({ ...tm });
    for (const st of src.students) {
      const mine = target.students.find((x) => x.id === st.id) || target.students.find((x) => String(x.roll) === String(st.roll) && x.id !== st.id && !src.students.some((y) => y.id === x.id));
      if (mine && mine.id !== st.id) {
        // the same roll number, made separately: the marks follow the class teacher's student id
        for (const k of ["marks", "remarks"]) if (target[k]?.[mine.id]) { target[k][st.id] = target[k][mine.id]; delete target[k][mine.id]; }
      }
      if (mine) Object.assign(mine, st);
      else target.students.push({ ...st });
    }
    target.students.sort(sortByRoll);
  },

  /** which of my classes a marks file is for */
  classFor(p) {
    const s = App.state;
    return s.classes.find((c) => c.id === p.class.id) || s.classes.find((c) => classKey(c.name, c.division) === classKey(p.class.name, p.class.division)) || null;
  },

  /** what a marks file would change in a class: students matched by id (else roll), subjects by id (else name).
      clear: marks the sender has emptied (only for the सत्र + subjects listed in p.full, sent by the automatic Drive file) */
  planMarks(p, cls) {
    const byRoll = new Map(cls.students.map((x) => [String(x.roll), x]));
    const stMap = new Map();
    for (const st of p.students) {
      const mine = cls.students.find((x) => x.id === st.id) || byRoll.get(String(st.roll));
      if (mine) stMap.set(st.id, mine.id);
    }
    const subMap = new Map();
    const missingSubs = [];
    for (const sub of p.subjects) {
      const mine = cls.subjects.find((x) => x.id === sub.id) || cls.subjects.find((x) => normHead(x.name) === normHead(sub.name));
      if (mine) subMap.set(sub.id, mine.id);
      else missingSubs.push(sub);
    }
    const termMap = new Map(p.terms.map((tm) => [tm.id, (cls.terms.find((x) => x.id === tm.id) || cls.terms.find((x) => x.name === tm.name) || {}).id]));
    let count = 0, conflicts = 0, unknown = 0, changed = 0;
    const plan = [];
    const keys = new Set();
    for (const [sid, m] of Object.entries(p.marks)) {
      const mySid = stMap.get(sid);
      if (!mySid) { unknown++; continue; }
      for (const [k, v] of Object.entries(m)) {
        const [tid, subId, cid] = k.split(":");
        const mySub = subMap.get(subId) || subId;
        const myT = termMap.get(tid);
        if (!myT) continue;
        const key = colKey(myT, mySub, cid);
        const cur = cls.marks[mySid]?.[key];
        if (cur !== undefined && cur !== v) conflicts++;
        if (cur !== v) changed++;
        plan.push([mySid, key, v]);
        keys.add(mySid + "|" + key);
        count++;
      }
    }
    const clear = [];
    for (const ts of p.full || []) {
      const [tid, subId] = ts.split(":");
      const myT = termMap.get(tid), mySub = cls.subjects.find((x) => x.id === subMap.get(subId));
      if (!myT || !mySub) continue;
      for (const mySid of stMap.values()) {
        for (const c of mySub.components) {
          const key = colKey(myT, mySub.id, c.id);
          if (!keys.has(mySid + "|" + key) && cls.marks[mySid]?.[key] !== undefined) clear.push([mySid, key]);
        }
      }
    }
    return { cls, plan, clear, missingSubs, count, conflicts, unknown, changed: changed + clear.length + missingSubs.length };
  },

  /** put the planned marks into the class (call App.pushUndo first) */
  applyMarks(info, from, { mirror = false } = {}) {
    const { cls, plan, missingSubs } = info;
    for (const sub of missingSubs) cls.subjects.push(JSON.parse(JSON.stringify(sub)));
    for (const [sid, key, v] of plan) { cls.marks[sid] = cls.marks[sid] || {}; cls.marks[sid][key] = v; }
    if (mirror) for (const [sid, key] of info.clear) delete cls.marks[sid]?.[key];
    // remember who teaches these subjects (shown on the सर्वंकष मूल्यमापन तक्ता)
    if (from) for (const id of new Set(plan.map(([, key]) => key.split(":")[1]))) { const x = cls.subjects.find((y) => y.id === id); if (x) x.teacher = from; }
  },

  receiveMarks(p) {
    const s = App.state;
    const cls = Share.classFor(p);
    if (!cls) return UI.toast(t("share.noClass", { c: `${p.class.name} ${p.class.division}` }), "err");
    const info = Share.planMarks(p, cls);
    const { count, conflicts, unknown, missingSubs } = info;
    const subNames = p.subjects.map((x) => x.name).join(", ");
    UI.modal({
      title: t("share.gotMarks"),
      body: `
        <div class="ok-banner">📩 ${esc(p.from || "")} · ${esc(classLabel(cls))}<br/><b>${esc(subNames)}</b> · ${p.terms.map((x) => esc(x.name)).join(", ")}</div>
        <div class="chips-row">
          <span class="chip-stat ok">✓ ${fmt(count)} ${esc(t("share.marks"))}</span>
          ${conflicts ? `<span class="chip-stat warn">↺ ${fmt(conflicts)} ${esc(t("entry.willReplace"))}</span>` : ""}
          ${unknown ? `<span class="chip-stat bad">⚠ ${fmt(unknown)} ${esc(t("ocr.notFound"))}</span>` : ""}
          ${missingSubs.length ? `<span class="chip-stat">＋ ${esc(t("share.newSubjects", { s: missingSubs.map((x) => x.name).join(", ") }))}</span>` : ""}
        </div>`,
      actions: [
        { label: t("cancel"), cls: "btn-ghost" },
        {
          label: "✔ " + t("share.loadMarks", { n: fmt(count) }), cls: "btn-success",
          onClick: () => {
            App.pushUndo(cls);
            const snapSubs = JSON.stringify(cls.subjects);
            Share.applyMarks(info, p.from);
            s.activeClassId = cls.id;
            App.save();
            location.hash = "#results";
            App.render();
            UI.toast(t("share.loaded", { n: fmt(count), s: subNames }), "ok", { label: "↶ " + t("undo"), onClick: () => { cls.subjects = JSON.parse(snapSubs); App.doUndo(); } });
          },
        },
      ],
    });
  },
};

/* ================= Share page ================= */
function viewShare(root, cls) {
  const classT = isClassTeacher(cls);
  // school joined: class lists and marks go by themselves – files only for teachers outside the app
  const auto = typeof School !== "undefined" && School.on();
  root.innerHTML = `
    <div class="page-head">
      <div><h2>📤 ${esc(t("nav.share"))}</h2><p class="muted">${cls ? esc(classLabel(cls)) + " · " + esc(classT ? t("cls.roleClass") : t("cls.roleSubject")) : ""}</p></div>
      <button class="btn btn-ghost" id="shHelp">❓ ${esc(t("help"))}</button>
    </div>
    ${auto ? `<section class="card share-auto"><span>✅</span><div><b>${esc(t("share.autoTitle"))}</b><p>${esc(t("share.autoHelp", { s: App.state.settings.schoolName || "" }))}</p></div></section>
      ${cls ? SchoolSync.boxHtml(cls) : ""}
      <div id="inboxSlot">${Inbox.html()}</div>
      ${cls && classT ? `<div class="way-grid"><button class="way-card" id="shMarkList"><span>📄</span><div><b>${esc(t("ml.button"))}</b><small>${esc(t("ml.card"))}</small></div></button></div>` : ""}
      <details class="set-sub mt"><summary>📎 ${esc(t("share.byFile"))}</summary><p class="muted small">${esc(t("share.byFileHelp"))}</p>` : `
    <div class="share-flow">
      <div><span>👩‍🏫</span><b>${esc(t("cls.roleClass"))}</b></div><i>→ ${esc(t("share.flow1"))} →</i>
      <div><span>👨‍🏫</span><b>${esc(t("cls.roleSubject"))}</b></div><i>→ ${esc(t("share.flow2"))} →</i>
      <div><span>📊</span><b>${esc(t("res.full"))}</b></div>
    </div>`}
    <div class="way-grid">
      ${cls && classT ? `
      <button class="way-card" id="shClass"><span>👥</span><div><b>${esc(t("share.classTitle"))}</b><small>${esc(t("share.classCard"))}</small></div></button>` : ""}
      ${cls && !classT ? `
      <button class="way-card" id="shMarks"><span>📤</span><div><b>${esc(t("share.sendMarks"))}</b><small>${esc(t("share.sendCard"))}</small></div></button>` : ""}
      <label class="way-card file-card"><input type="file" id="shOpen" accept=".xlsx,.json,application/json" hidden /><span>📩</span><div><b>${esc(t("share.open"))}</b><small>${esc(classT ? t("share.openCardClass") : t("share.openCard"))}</small></div></label>
      ${cls && classT && !auto ? `
      <button class="way-card" id="shMarkList"><span>📄</span><div><b>${esc(t("ml.button"))}</b><small>${esc(t("ml.card"))}</small></div></button>` : ""}
    </div>
    ${auto ? `</details>` : `
    ${cls ? SchoolSync.boxHtml(cls) : ""}
    <div id="inboxSlot">${Inbox.html()}</div>
    <p class="note mt">💡 ${esc(t("share.tip"))}</p>`}`;
  if (cls) SchoolSync.bindBox(root, cls);
  Inbox.paint();
  Inbox.check();
  root.querySelector("#shHelp").addEventListener("click", openHelp);
  root.querySelector("#shClass")?.addEventListener("click", () => Share.shareClass(cls));
  root.querySelector("#shMarks")?.addEventListener("click", () => Share.sendMarks(cls));
  root.querySelector("#shMarkList")?.addEventListener("click", () => openMarkListModal(cls));
  root.querySelector("#shOpen").addEventListener("change", (e) => e.target.files[0] && Share.openFile(e.target.files[0]));
}
