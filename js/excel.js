/* Excel / CSV import and export (uses SheetJS) */

const FIELD_ALIASES = {
  roll: ["roll", "roll no", "rollno", "roll number", "r.no", "rno", "हजेरी क्र", "हजेरी क्रमांक", "हजेरी", "क्रमांक", "अ.क्र"],
  name: ["name", "student name", "student", "full name", "नाव", "विद्यार्थ्याचे नाव", "विद्यार्थी"],
  gr: ["gr", "gr no", "grno", "gr number", "general register", "जनरल रजि क्र", "जनरल रजिस्टर", "जी.आर"],
  gender: ["gender", "sex", "लिंग"],
  dob: ["dob", "date of birth", "birth date", "जन्मतारीख", "जन्म दिनांक"],
  mother: ["mother", "mother name", "mother's name", "mothers name", "आईचे नाव", "आई"],
  father: ["father", "father name", "father's name", "fathers name", "वडिलांचे नाव"],
  contact: ["contact", "contact no", "mobile", "phone", "mobile no", "संपर्क", "संपर्क क्र", "मोबाईल"],
};

function normHeader(h) {
  return fromMarathiDigits(String(h ?? "")).toLowerCase().replace(/[.:_\-]/g, " ").replace(/\s+/g, " ").trim();
}

/** Save a workbook through UI.download (works in the browser and in the phone app) */
function saveWorkbook(wb, name) {
  const out = XLSX.write(wb, { type: "array", bookType: "xlsx" });
  UI.download(name, new Blob([out], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
}

const Excel = {
  templateHeaders(cls) {
    return [t("rollNo"), t("name"), t("nameMr"), t("grNo"), t("gender"), t("dob"), t("fatherName"), t("motherName"), t("contact")];
  },

  async downloadTemplate(cls) {
    await loadXLSX();
    const ws = XLSX.utils.aoa_to_sheet([Excel.templateHeaders(cls), [1, "Sample Student", "", "", "", "", "", "", ""]]);
    ws["!cols"] = Excel.templateHeaders(cls).map((h, i) => ({ wch: i === 1 ? 28 : Math.max(10, String(h).length + 2) }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Students");
    saveWorkbook(wb, `template_${cls.name}${cls.division ? "_" + cls.division : ""}.xlsx`);
  },

  async exportStudents(cls) {
    await loadXLSX();
    const head = Excel.templateHeaders(cls);
    const data = [...cls.students].sort(sortByRoll).map((s) => {
      return [num(s.roll), s.name, s.nameMr || "", s.gr || "", s.gender ? t(s.gender) : "", s.dob || "", stField(s, "father"), stField(s, "mother"), s.contact || ""];
    });
    const ws = XLSX.utils.aoa_to_sheet([head, ...data]);
    ws["!cols"] = head.map((h, i) => ({ wch: i === 1 ? 28 : Math.max(10, String(h).length + 2) }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Students");
    saveWorkbook(wb, `students_${fileTag(cls)}.xlsx`);
  },
};

function num(v) {
  const n = Number(v);
  return v !== "" && isFinite(n) ? n : v;
}
function fileTag(cls) {
  return `${cls.name}${cls.division ? "_" + cls.division : ""}_${cls.exam || ""}`.replace(/[^\p{L}\p{N}_-]+/gu, "_");
}
