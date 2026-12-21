# School Result Manager | शाळा निकाल व्यवस्थापक

A simple, professional web app for school teachers to manage student records and prepare exam results — in **English and Marathi**.

Two platforms from one codebase:

| | How to get it |
|---|---|
| 🌐 **Web app** | Opens in any browser (laptop, tablet, phone). Published automatically to GitHub Pages. Can be added to the phone home screen. |
| 📱 **Android app** | `ResultManager.apk` on the **Releases** page, built automatically by GitHub Actions on every update. Works offline. |

No server of its own: data stays on the device, and – with Google login – in each teacher's own Google Drive.

![Results](docs/results.png)

## Features

**Sign in first, then the dashboard**
- Welcome screen with language choice (English / मराठी) → **create account once**: name, school, date of birth, a 4-digit PIN.
- Every time after: tap your name, type the PIN on a big number pad → straight to the dashboard.
- Several teachers can share one computer or phone: each has their own classes and marks. A new teacher can reuse
  the school student list already on that device.
- Forgot PIN → confirm the date of birth → make a new PIN. 5 wrong tries → 30-second wait.
- Optional "Keep me signed in on this device". Account menu (top right): change details, change PIN, switch teacher, sign out.
- Data saved before sign-in existed moves into the first account automatically.

**Student records**
- **Two ways to upload a student list** (Excel, CSV or PDF):
  - 🏫 *Whole school list (UDISE+)* – e.g. the UDISE+ *List of All Students*
    (`Class | Section | Name | Gender | Father Name | Mother Name | Name As per AADHAAR`).
    Students are **sorted into their classes automatically** (V – A, V – B, VI – A …).
  - 👥 *One class list* – choose the class first, then upload the list of that class.
- **School register (UDISE+)** – a separate page that keeps every UDISE+ detail of every student,
  sorted by class with class buttons, search, a **student details page** (all UDISE+ fields + marks),
  Excel export, and "make class list for marks" for chosen students. Class lists for marks are linked to it.
- **Names in Marathi** – `AARAV SUNIL PATIL → आरव सुनील पाटील` automatically for the student, father and mother.
  ~700 common Maharashtrian first names and surnames are built in; other names get a first guess using
  Marathi spelling rules. Correct a name once and the app remembers the spelling for every student
  ("use it for all"). Choose whether names are shown in Marathi or English (Settings).
- PDF lists: columns found from the headings, wrapped names and headings joined, repeated headings skipped
- Roll numbers: as in the list, A→Z, by surname, girls first or boys first; classes already in the app are
  updated (no duplicates, nothing deleted); Undo after loading
- Search, sort, add one or many students, tick several to delete / print, printable class list

**School formats (as used in Maharashtra schools)**
- **आकारिक संकलित निकाल पत्रक** – अ.क्र. | विद्यार्थ्यांचे नाव | रजि.नंबर | सत्र | every subject: आकारिक, संकलित, एकूण,
  श्रेणी | एकूण | टक्केवारी | श्रेणी, with a row of maximum marks, two rows (सत्र) per student, श्रेणी count per सत्र
  (मुले / मुली / एकूण) and signatures. Print / PDF, and Excel.
- **सर्वंकष मूल्यमापन तक्ता** (per subject and सत्र) – the 8 आकारिक tools (दैनंदिन निरीक्षण, तोंडी काम, प्रात्य./प्रयोग,
  उपक्रम/कृती, प्रकल्प, चाचणी, स्वाध्याय/वर्गकार्य, इतर) + एकूण (अ), संकलित लेखी / तोंडी + एकूण (ब), एकूण (अ+ब), श्रेणी,
  maximum-marks row and the श्रेणी count. Fill it in the app like Excel (Marks entry → "सर्वंकष तक्ता"), print it, or export it.
- **Marks entry by parts:** choose subject → **आकारिक** or **संकलित** → then what to fill: the 8 आकारिक tools
  (tools a subject does not use are greyed) or **लेखी / तोंडी**. एकूण (अ), एकूण (ब), एकूण and श्रेणी are worked out
  automatically and shown while typing; after one part, "पुढचा भाग" goes on to the next.
- Every class follows this format: classes made earlier with only आकारिक / संकलित totals change by themselves when
  no marks are typed yet; with marks, one button changes them (with a warning and undo).
- **Roll numbers:** Students (or School register → class) → "हजेरी क्रमांक लावा": by name, by surname, boys first /
  girls first, or keep the order; move anyone up / down; choose the first number. Marks stay with each student.
- The निकाल पत्रक fills itself from the सर्वंकष sheets; tap a subject name in the result to open its sheet.
- The Excel result file works like a school workbook: first sheet निकाल पत्रक, then one सर्वंकष sheet per subject and
  सत्र; आकारिक / संकलित in the निकाल पत्रक are formulas pointing at those sheets, totals / टक्केवारी / श्रेणी are formulas too.
- Usual tool marks per subject are pre-filled (languages तोंडी 10, उपक्रम 5, चाचणी 20, स्वाध्याय 5; गणित with प्रकल्प;
  विज्ञान with प्रयोग and संकलित प्रात्यक्षिक; कला / शा.शि. 30-50-20; माहिती तंत्रज्ञान 20-50-30; स्काउट-गाईड 30-40-30) and
  can be changed per subject (⚙). Grades in Marathi letters (अ१ … इ२).

**Result pattern (Maharashtra CCE, fully customizable)**
- Two **सत्र** per year (प्रथम सत्र, द्वितीय सत्र) – rename them or add more
- Every subject is made of **parts**: आकारिक मूल्यमापन + संकलित मूल्यमापन → एकूण → श्रेणी
- कला, कार्यानुभव, शारीरिक शिक्षण: only आकारिक → एकूण → श्रेणी
- Patterns by standard as in the CCE GR of 20 Aug 2010 (per सत्र, आकारिक + संकलित):
  1–2: 70+30, 3–4: 60+40, 5–6: 50+50, **7–8: 40+60** (9–10: 20+80), and the usual subjects of each standard
- Optional: संकलित in two parts as in the GR table – **तोंडी/प्रात्यक्षिक 10 + लेखी** (20 / 30 / 40 / 50)
- Class settings show the official गुणदान तक्ता and warn when a class does not follow it
- **इ. 5 वी व 8 वी** (GR 7 Dec 2023): the second-term संकलित is the annual exam; each subject needs at least 35 %
  (18 of 50, 21 of 60). The result shows "वार्षिक परीक्षा: उत्तीर्ण" or "पुनर्परीक्षा: <subjects>"
- Change any subject's parts, maximum marks, pass %, and whether it counts in the grand total
- Maharashtra 9-point grades A-1 … E-2 (editable)

**Login – use it from anywhere** (Google login: web app, once a Google client ID is set)
- The first screen has two big choices: **🆕 नवीन नोंदणी** (new registration) and **🔑 मी आधीच नोंदणी केली आहे**
  (already registered). Both open Google's sign-in.
- New registration: *Register with Google* (name and school, then a 4-digit PIN for this device), or the form with
  name, **e-mail (Gmail)**, school, date of birth and PIN. With "also save in this Gmail's Google Drive" ticked,
  Google's window opens from the same tap and the data goes to Drive. If that Google account already has data,
  the app says so and opens it.
- Already registered, on any phone or computer: sign in with the same Google account and all classes, students and
  marks come down from Drive. If that Google account has no data yet, the app offers *another Google account* or
  *register with this one*.
- *"This is not my own phone / computer"*: the teacher's data is taken off that device at logout (after saving to Drive).
- The teacher's data is saved in their own Drive, in a folder **School Result Manager**
  (file `school-result-data.json`). The app asks only for the `drive.file` permission: it sees only the files it made,
  and files the teacher picks in Google's own file window.
- Without Google login (no client ID, or the Android app): *already registered* explains how to bring the data with a
  backup file (Settings → Download Backup on the old device → open it here); the Android app shows the website address.
- A 4-digit PIN for quick opening on each device; it works without internet, and changes go to Drive when online
  (☁️ status in the top bar: ✓ saved / • / Offline).
- **Nothing to press to stay in step**: Google gives a key for one hour and browsers let Google's window open only
  from a tap, so when the key is missing or about to run out, the next tap anywhere in the app renews it
  (the window opens and closes by itself). Every change is saved on the device at once and in Drive a few seconds later.
- **Daily backup**: one copy a day in the Drive folder (the last 10 days are kept), plus a copy whenever two devices
  differed. *Settings → Backups in Google Drive* lists them; *Use this copy* goes back to one (today's data is kept first).
- Changed by hand on two devices at once → the teacher chooses which copy to keep; the other is kept as a backup file
  in Drive. Marks that came in by themselves from subject teachers never cause this question (they are brought in again).
- Existing PIN accounts: *My account → Save in Google Drive*. Forgot PIN → sign in with Google again.
- The Android app keeps PIN accounts only (Google does not allow its sign-in page inside an app's web view).

**Subject teachers' marks reach the class teacher's result by themselves** (Google login)
- The class file a class teacher sends carries the class teacher's Gmail. A subject teacher can also type it once
  (*Result* or *Share* page → "वर्गशिक्षकांचा Gmail").
- Subject teacher: a few seconds after every change, the app updates one file per class in their Drive
  (*SRM गुण – 7 – A – <name>.json*, only their subjects) and shares it, view only, with the class teacher.
  Google e-mails the class teacher once. The box shows "✓ sent · 10:32". Changing the Gmail moves the sharing.
- Class teacher: *Result → "विषय शिक्षकांचे गुण – आपोआप" → ＋ जोडा* once, tick the "SRM गुण" files in Google's
  file window. From then on new and changed marks come into the result by themselves (when the result opens, after each
  save, and every 2 minutes), with ↶ undo. A mark the subject teacher empties is emptied too.
  When Google lets the app see shared files directly, they are connected without the file window.
- Students match by id (from the class file), else roll number; subjects by id, else name.
  A file from a school with a different UDISE is not mixed in. Nothing changes while the teacher is typing.
- The connected files are saved with the class teacher's data, so their other devices get the marks too.
- Sending files by WhatsApp / e-mail still works as before (no Google needed).

**Look and feel**
- Animated login page: an original drawing of a school (children walking in, waving flag, swaying trees, drifting
  clouds), floating school icons in the background, cards and buttons that slide in. Stands still when the phone asks
  for less motion.
- A welcome banner with the school picture on the home page, coloured line icons (Lucide) in the menu and home page.
- **Colours** (Settings → रंगसंगती): blue, green, purple, saffron, maroon – also used on the login page.

**Class teacher and subject teachers – no settings needed**
- After uploading the school list, one simple screen **"My classes & subjects"**: tap the class you are
  class teacher of, and tap the subjects you teach in other classes. Only those class lists are made.
- Any class whose role is not known yet asks once, in one line: *"Are you the class teacher of this class?"*
  → **Yes** / **No, I teach some subjects** (tap the subjects).
- From then on the app shows **only your classes** (with 👩‍🏫 class teacher / 📘 your subjects), marks entry
  starts with big class cards, and subject teachers see only their subjects. "Change my classes" any time.
- **Sharing (WhatsApp / email, no server):**
  1. class teacher → *Send class to subject teachers* (students + subjects in one Excel file)
  2. subject teacher → *Open a file from a teacher*, enters marks → *Send marks to class teacher*
  3. class teacher opens that file → preview → the marks go straight into the full result (Undo possible)
  - *Only subjects & marks pattern* can be shared with class teachers of other classes
  - the files are normal, readable Excel files; a hidden sheet lets the app load them back exactly

**Marks entry – simple steps**
1. class 2. **सत्र** 3. **subject** and part (**आकारिक / संकलित**) 4. a way:
- ⌨️ **One by one** – big Roll No and name; type the marks, press **Enter** → next Roll No, until the class is done.
  `AB` for absent, Previous / Skip, jump to any roll, only-empty mode, read Roll No aloud, over-maximum refused.
- 📄 **Upload file** – **PDF, Excel or CSV** with Roll No and marks (scanned PDFs read with the handwriting reader),
  check list before saving, Undo. "Download a ready sheet" gives an Excel file with the class's roll numbers.
- 📷 **Scan photo** – see below.
- 📊 **All subjects table** – spreadsheet grid for one सत्र (parts + total + grade per subject).

**Results, printing, exports**
- **Full result**: two rows per student (one per सत्र), each subject = parts + एकूण + श्रेणी, then the term total,
  %, grade and the result of the completed सत्र together; rank (optional); subject analysis per सत्र
- **Print** (or *Save as PDF*) the result sheet on A4 / Legal / A3 landscape, and progress reports
  (subjects × सत्र, one page per student)
- **Mark lists**: choose subjects, सत्र and columns (आकारिक, संकलित, एकूण, श्रेणी) → Excel, PDF or Share
- Full result as Excel with merged headings + an Analysis sheet

**OCR – scan handwritten marks sheets**
- Photograph a register page and the app reads **Roll No + marks** for every student
- Understands tables with **repeating blocks across the page**, e.g.
  `Roll | History | Geography | Roll | History | Geography | Roll | History | Geography`
- Turns sideways photos upright automatically, removes the printed and hand-drawn lines, handles red and blue pen
- Built-in **handwritten-digit reader** (a small neural network that runs in the browser, offline, nothing uploaded)
- Uses the 1, 2, 3… order of roll numbers to fix misread rolls
- Shows coloured boxes on the photo so you can see what was read; a review table highlights
  uncertain values (yellow) and marks above the maximum (red) before anything is saved
- Marathi digits (०-९) are read with Tesseract.js (best on neat, well-spaced writing)

**Easy for every teacher**
- First-time **setup wizard**: language → school → class → subjects → paste student names
- Home screen with 4 big numbered steps that show what to do next
- **Help (?) on every page**, with a 🔊 *Listen* button that reads it aloud
- **A− / A+** bigger text, big buttons, bottom navigation bar on phones
- **Add many students** at once by pasting names (roll numbers added automatically)
- **Tick several students** (or Shift-click a range, or Select all) to delete, clear marks or print their report cards
- Every delete has an **Undo** button; everything saves automatically

**Other**
- Full English / मराठी interface with one click
- Backup to a file and restore (to move data to another device)
- Works on mobile; can be installed as an app and opens offline after the first visit

## Screenshots

| Marks entry | Marathi interface | Report card |
|---|---|---|
| ![](docs/marks-entry.png) | ![](docs/dashboard-marathi.png) | ![](docs/report-card.png) |

## How to use

1. **Create your account** – name, school, date of birth and a 4-digit PIN (only once).
2. **Upload the school list (UDISE+)** or **make one class yourself**, then tap your classes and subjects.
3. **Students** – check names (Marathi names are made automatically), add or remove students.
4. **Marks Entry** – type, paste from Excel, or use **Scan Marks (OCR)**.
5. **Results** – check ranks and grades, then print or export.

### Tips for OCR
- One student per line: Roll No, then the marks of each subject. Several blocks side by side are fine.
- In *Columns after Roll No*, pick the subjects in the same order as on the paper (e.g. History, Geography).
- Set the correct maximum marks for the subjects, so impossible values are highlighted in red.
- Use a dark pen and write digits clearly, with space between roll no and marks.
- Take the photo straight from above, in good light, without shadows.
- Always check the review table before saving. Handwriting recognition is helpful but not perfect.

See [`docs/sample-marks-sheet.jpg`](docs/sample-marks-sheet.jpg) for a simple layout; register pages with several Roll | Subject blocks side by side work too.

## Run it

**Web app:** every push to `main` publishes it with GitHub Pages
(*Settings → Pages → Source: GitHub Actions*). Or locally:

```bash
python3 -m http.server 8000      # open http://localhost:8000
```

**Android app:** every push to `main` builds `ResultManager.apk` (workflow *Android app (APK)*) and puts it on the
repository's **Releases** page. On the phone: download it, open it, allow *Install unknown apps*.
To build it yourself (Node 24, JDK 21, Android SDK):

```bash
npm install
npm run apk        # -> android/app/build/outputs/apk/debug/app-debug.apk
```

In the app, Excel/CSV exports and backups open Android's **Share / Save** sheet, and printing uses Android's print
service (printer or *Save as PDF*). The APK is a debug-signed build, fine for installing directly on phones;
publishing on Google Play needs a release signing key.

## Google login and Google Drive – one-time setup

Google login (and everything that needs it: open from anywhere, subject teachers' marks arriving by themselves)
appears only when `js/config.js` has a Google OAuth client ID. About 10 minutes, once, by whoever runs the app:

1. Open <https://console.cloud.google.com> with the Google account that should own the app, and create a project
   (for example *School Result Manager*).
2. **APIs & Services → Library** → enable **Google Drive API** and **Google Picker API**.
3. **Google Auth Platform** (OAuth consent screen) → *Get started*: app name, support e-mail, audience **External**.
4. **Data access** → add the scope `.../auth/drive.file` (non-sensitive) → Save.
5. **Audience** → **Publish app** (otherwise only the test users you list can sign in). With only non-sensitive
   scopes no Google review is needed.
6. **Clients** → *Create client* → **Web application** → *Authorized JavaScript origins*:
   `https://akhileshpawar0703-dev.github.io` (add `http://localhost:8080` for testing) → Create.
   Copy the client ID (`123456789012-….apps.googleusercontent.com`) into `js/config.js` → `googleClientId`.
7. **APIs & Services → Credentials → Create credentials → API key**. Restrict it: *Application restrictions* →
   Websites → `https://akhileshpawar0703-dev.github.io/*`; *API restrictions* → Google Picker API.
   Copy it into `js/config.js` → `googleApiKey` (used by the file window where a class teacher connects
   subject teachers' files).
8. `googleProjectNumber` can stay empty: it is the number at the start of the client ID.

None of these values is a secret. Google login works on the website (also when added to the home screen);
Google does not allow its sign-in page inside the Android app.

## Data & privacy

All data is stored in the browser of the device you use (localStorage), separately for each teacher account. With Google login it is also saved in the teacher's own Google Drive; nothing goes to any other server. OCR runs on the device too.
The PIN is stored only as a salted hash. It stops other people from opening a teacher's data in the app; it is not encryption of the stored data. Clearing browser data deletes it — **use Settings → Download Backup regularly.**

## Tech

Plain HTML, CSS and JavaScript (no build step for the web) · [Capacitor](https://capacitorjs.com/) for Android · [SheetJS](https://sheetjs.com/) for Excel · [pdf.js](https://mozilla.github.io/pdf.js/) for PDF · [Tesseract.js](https://github.com/naptha/tesseract.js) for Marathi-digit OCR.

```
index.html          app shell
css/style.css       styles + print layout
js/i18n.js          English / Marathi text
js/store.js         data storage
js/calc.js          totals per part / subject / सत्र, grades, result, ranks, statistics
js/app.js           screens and interaction
js/ocr.js           scan screen + Tesseract (Marathi digits)
js/tableocr.js      handwritten table reader (line removal, digits, layout)
models/             handwritten digit network (trained on MNIST)
js/excel.js         Excel / CSV import & export
js/print.js         result sheet & report cards
js/entry.js         marks entry: one-by-one, file upload (PDF / Excel / CSV)
js/resultview.js    full result (2 rows per student), mark lists, Excel/PDF exports
js/share.js         sharing class files / marks / patterns between teachers
js/me.js            "My classes & subjects" screen and the one-line role question
js/auth.js          welcome, sign-up, PIN sign-in, forgot PIN, accounts per teacher
js/gdrive.js        Google sign-in and saving to / reading from the teacher's Google Drive; daily backups
js/art.js           the school drawing and floating background of the login page
js/icons.js         line icons (Lucide, ISC licence)
js/schoolsync.js    subject teachers' marks → class teacher's result through shared Drive files (Picker once)
js/xlformat.js      Excel files in the school formats (ExcelJS: borders, colours, rotated headings, formulas)
js/config.js        Google client ID, API key (empty = no Google login)
js/schoolimport.js  student list upload (UDISE+ whole school or one class; Excel / CSV / PDF)
js/register.js      school register (UDISE+ details), student details page, Marathi name editing
js/translit.js      English -> Marathi names (built-in name list + spelling rules + learned corrections)
js/native.js        Android app: share files, native printing
android/            Android app project (Capacitor) incl. PrinterPlugin.java
vendor/pdfjs/       PDF reader (pdf.js)
sw.js               offline support
```

## License

MIT
