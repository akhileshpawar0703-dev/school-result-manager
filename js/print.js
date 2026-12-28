/* Printing: full result sheet, progress report cards, class list, mark lists.
 * In the browser use "Save as PDF" in the print window to get a PDF; in the Android app the print
 * service offers "Save as PDF" too. */

const Print = {
  run(html, landscape = false, paper) {
    const area = document.getElementById("printArea");
    const size = paper || "A4";
    const many = (html.match(/<th/g) || []).length;
    area.innerHTML = `<style>@page{size:${size} ${landscape ? "landscape" : "portrait"};margin:${many > 60 ? 6 : 10}mm}</style>${html}`;
    setTimeout(() => {
      if (typeof Native !== "undefined" && Native.isApp()) {
        Native.print(App.state.settings.schoolName || "Result").catch((e) => { console.error(e); window.print(); });
      } else window.print();
    }, 150);
  },

  header(cls, title) {
    const s = App.state.settings;
    return `
      <div class="p-head">
        <div class="p-school">${esc(s.schoolName || t("appName"))}</div>
        ${s.schoolAddress || s.udise ? `<div class="p-addr">${esc(s.schoolAddress || "")}${s.schoolAddress && s.udise ? " · " : ""}${s.udise ? "UDISE: " + fmt(s.udise) : ""}</div>` : ""}
        <div class="p-title">${esc(title)}</div>
        <div class="p-meta">
          <span>${esc(t("class"))}: <b>${esc(cls.name)} ${esc(cls.division)}</b></span>
          ${cls.exam ? `<span>${esc(cls.exam)}</span>` : ""}
          <span>${esc(t("academicYear"))}: <b>${fmt(s.academicYear)}</b></span>
          ${s.teacherName ? `<span>${esc(t("classTeacher"))}: <b>${esc(s.teacherName)}</b></span>` : ""}
        </div>
      </div>`;
  },

  /** आकारिक संकलित निकाल पत्रक: title, school, class teacher | इयत्ता, the table, श्रेणी counts per सत्र (मुले / मुली), signatures */
  resultSheet(cls) {
    const s = App.state.settings;
    const rows = computeResults(cls, s).sort((a, b) => sortByRoll(a.student, b.student));
    const spec = buildResultSpec(cls, rows);
    const tt = resultTitles(cls);
    const cols = spec.head[2].length + 6;
    const html = `
      <div class="p-page p-wide p-fmt ${cols > 40 ? "p-xs" : cols > 26 ? "p-sm" : ""}">
        <div class="f-title">${esc(tt.title)}</div>
        <div class="f-school">${esc(tt.school)}</div>
        <div class="f-row"><span>${esc(tt.teacher)}</span><span>${esc(tt.std)}</span></div>
        ${specToHtml(spec, "p-table p-result p-format")}
        <div class="p-gcs">${cls.terms.map((tm) => gradeCountHtml(cls, rows, tm.id, null, tm.name)).join("")}</div>
        ${Print.signatures([t("classTeacher"), t("headmaster")])}
      </div>`;
    Print.run(html, true, s.paper);
  },

  /** सर्वंकष मूल्यमापन तक्ता: one page per subject and सत्र */
  evalSheets(cls, subjectIds, termIds) {
    const s = App.state.settings;
    const rows = computeResults(cls, s).sort((a, b) => sortByRoll(a.student, b.student));
    const pages = [];
    for (const sub of cls.subjects.filter((x) => subjectIds.includes(x.id))) {
      // own columns with every सत्र chosen: one वार्षिक sheet (सत्र side by side, (अ+ब), सरासरी)
      const year = sub.custom && termIds.length > 1 && cls.terms.every((x) => termIds.includes(x.id));
      for (const term of year ? [{ id: "year", name: t("cfg.year") }] : cls.terms.filter((x) => termIds.includes(x.id))) {
        const tt = evalTitles(cls, sub, term);
        pages.push(`
          <div class="p-page p-fmt p-eval">
            <div class="f-school">${esc(tt.school)}</div>
            <div class="f-title2">${esc(tt.title)}</div>
            <div class="f-line">${esc(tt.line)}</div>
            ${specToHtml(buildEvalSpec(cls, sub, term, rows), "p-table p-result p-format p-evaltable")}
            ${term.id === "year" ? "" : `<div class="p-gcs">${gradeCountHtml(cls, rows, term.id, sub.id)}</div>`}
            ${Print.signatures([t("ml.subjectTeacher"), t("headmaster")])}
          </div>`);
      }
    }
    Print.run(pages.join(""), false, "A4");
  },

  /** chosen subjects / सत्र / columns, one row per student */
  markList(cls, opts) {
    const s = App.state.settings;
    const rows = computeResults(cls, s).sort((a, b) => sortByRoll(a.student, b.student));
    const spec = buildMarkListSpec(cls, rows, opts);
    const width = spec.body[0]?.cells.length || 0;
    const html = `
      <div class="p-page ${width > 30 ? "p-xs" : width > 18 ? "p-sm" : ""}">
        ${Print.header(cls, markListName(cls, opts).title)}
        ${specToHtml(spec, "p-table p-result")}
        ${Print.signatures([t("ml.subjectTeacher"), t("classTeacher")])}
      </div>`;
    Print.run(html, width > 10, s.paper);
  },

  signatures(labels) {
    const s = App.state.settings;
    const names = { [t("classTeacher")]: s.teacherName, [t("headmaster")]: s.headmasterName };
    return `<div class="p-signs">${labels.map((l) => `<div><div class="p-line"></div>${esc(l)}${names[l] ? `<br/><small>${esc(names[l])}</small>` : ""}</div>`).join("")}</div>`;
  },

  /** progress report: subjects as rows, for every सत्र the parts + एकूण + श्रेणी */
  reportCard(cls, r) {
    const st = r.student;
    const s = App.state.settings;
    const remark = cls.remarks?.[st.id] || "";
    const maxParts = Math.max(...cls.subjects.map((x) => partGroups(x).length));
    const partHeads = (sub) => partGroups(sub);
    // columns per term: up to maxParts parts + एकूण + श्रेणी
    const head1 = `<tr><th rowspan="2" class="left">${esc(t("subject"))}</th>${cls.terms.map((tm) => `<th colspan="${maxParts + 2}">${esc(tm.name)}</th>`).join("")}</tr>`;
    const names = [];
    for (let k = 0; k < maxParts; k++) {
      const nm = [...new Set(cls.subjects.map((x) => partGroups(x)[k]?.name).filter(Boolean))].join(" / ");
      names.push(nm);
    }
    const head2 = `<tr>${cls.terms.map(() => names.map((n) => `<th>${esc(n)}</th>`).join("") + `<th>${esc(t("total"))}</th><th>${esc(t("grade"))}</th>`).join("")}</tr>`;
    const body = cls.subjects.map((sub) => `<tr><td class="left"><b>${esc(sub.name)}</b><div class="p-max">${sub.custom ? esc(String(subjectMaxLabel(sub, cls.terms))) : `${partGroups(sub).map((c) => fmt(c.max)).join(" + ")} = ${fmt(subjectMax(sub))}`}</div></td>
      ${cls.terms.map((tm) => {
        const sr = r.terms[tm.id].subjects[sub.id];
        const parts = [];
        for (let k = 0; k < maxParts; k++) {
          const c = partHeads(sub)[k];
          parts.push(c ? `<td>${sr.groups[c.id] === undefined ? "" : fmt(sr.groups[c.id])}</td>` : `<td class="p-na">–</td>`);
        }
        return parts.join("") + `<td><b>${sr.entered ? fmt(sr.total) : ""}</b></td><td><b>${esc(sr.grade)}</b></td>`;
      }).join("")}</tr>`).join("");
    const totals = `<tr class="p-total"><td class="left">${esc(t("total"))}</td>${cls.terms.map((tm) => {
      const tr = r.terms[tm.id];
      return `<td colspan="${maxParts}">${tr.entered ? `${fmt(tr.total)} / ${fmt(tr.max)}` : ""}</td><td>${tr.complete ? fmt(tr.percent) + "%" : ""}</td><td>${esc(tr.grade)}</td>`;
    }).join("")}</tr>`;
    return `
      <div class="p-page p-card">
        ${Print.header(cls, t("reportCard"))}
        <table class="p-info">
          <tr><td>${esc(t("name"))}</td><td colspan="3"><b>${esc(stName(st))}</b>${st.nameMr && st.name && stName(st) !== st.name ? `<br/><small>${esc(st.name)}</small>` : ""}</td></tr>
          <tr><td>${esc(t("rollNo"))}</td><td><b>${fmt(st.roll)}</b></td><td>${esc(t("grNo"))}</td><td>${fmt(st.gr || "")}</td></tr>
          <tr><td>${esc(t("fatherName"))}</td><td>${esc(stField(st, "father"))}</td><td>${esc(t("motherName"))}</td><td>${esc(stField(st, "mother"))}</td></tr>
          <tr><td>${esc(t("dob"))}</td><td>${fmt(st.dob || "")}</td><td>${st.pen ? "PEN" : ""}</td><td>${fmt(st.pen || "")}</td></tr>
        </table>
        <table class="p-table p-cardtable"><thead>${head1}${head2}</thead><tbody>${body}${totals}</tbody></table>
        <div class="p-result-box">
          <div><small>${esc(t("percentage"))}</small><b>${r.status === "incomplete" ? "-" : fmt(r.percent, { digits: 2 }) + "%"}</b></div>
          <div><small>${esc(t("grade"))}</small><b>${esc(r.grade || "-")}</b></div>
          <div><small>${esc(t("result"))}</small><b class="${r.status === "fail" ? "p-fail" : ""}">${esc(statusLabel(r.status))}</b></div>
          ${s.showRank !== false ? `<div><small>${esc(t("rank"))}</small><b>${r.rank ? fmt(r.rank) : "-"}</b></div>` : ""}
        </div>
        <div class="p-remarks"><b>${esc(t("remarks"))}:</b> ${esc(remark)}</div>
        ${Print.signatures([t("classTeacher"), t("parentSign"), t("headmaster")])}
      </div>`;
  },

  /** Class list: roll, names (Marathi + English), gender, parents */
  studentList(cls) {
    const rows = [...cls.students].sort(sortByRoll);
    const html = `
      <div class="p-page">
        ${Print.header(cls, t("studentList"))}
        <table class="p-table">
          <thead><tr><th>${esc(t("rollNo"))}</th><th class="left">${esc(t("nameMr"))}</th><th class="left">${esc(t("nameEn"))}</th><th>${esc(t("gender"))}</th><th class="left">${esc(t("fatherName"))}</th><th class="left">${esc(t("motherName"))}</th><th>${esc(t("dob"))}</th></tr></thead>
          <tbody>${rows.map((s) => `<tr><td>${fmt(s.roll)}</td><td class="left">${esc(s.nameMr || "")}</td><td class="left">${esc(s.name)}</td><td>${s.gender ? esc(t(s.gender)) : ""}</td>
            <td class="left">${esc(stField(s, "father"))}</td><td class="left">${esc(stField(s, "mother"))}</td><td>${fmt(s.dob || "")}</td></tr>`).join("")}</tbody>
        </table>
        <div class="p-summary"><span>${esc(t("totalStudents"))}: <b>${fmt(rows.length)}</b></span>
          <span>${esc(t("male"))}: <b>${fmt(rows.filter((s) => s.gender === "male").length)}</b></span>
          <span>${esc(t("female"))}: <b>${fmt(rows.filter((s) => s.gender === "female").length)}</b></span></div>
        ${Print.signatures([t("classTeacher"), t("headmaster")])}
      </div>`;
    Print.run(html, false);
  },

  reportCards(cls, studentIds) {
    const s = App.state.settings;
    let rows = computeResults(cls, s).sort((a, b) => sortByRoll(a.student, b.student));
    if (studentIds) rows = rows.filter((r) => studentIds.includes(r.student.id));
    const wide = cls.terms.length * (Math.max(...cls.subjects.map((x) => partGroups(x).length)) + 2) > 10;
    Print.run(rows.map((r) => Print.reportCard(cls, r)).join(""), wide, "A4");
  },
};
