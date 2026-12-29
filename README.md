# School Result Manager | शाळा निकाल व्यवस्थापक

A simple, professional web app for school teachers to manage student records and prepare exam results — in **English and Marathi**.

Two platforms from one codebase:

| | How to get it |
|---|---|
| 🌐 **Web app** | Opens in any browser (laptop, tablet, phone). Published automatically to GitHub Pages. Can be added to the phone home screen. |
| 📱 **Android app** | `ResultManager.apk` on the **Releases** page, built automatically by GitHub Actions on every update. Works offline. |

No server of its own: data stays on the device, and – with an online login – in each teacher's own Firebase account (free).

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

**Login – use it from anywhere** (online login with Firebase's free plan, once `js/config.js` is filled in)
- The login page has **Gmail** (Google's "Sign in with Google" button) and **mobile number + 6-digit PIN**.
  No SMS is sent, so nothing costs money. *नवीन नोंदणी* (new registration): Gmail, or name, school, mobile number
  and a PIN chosen by the teacher.
- Log in on any phone or computer and all classes, students and marks come down. The login stays on that device
  (Firebase renews its key by itself – nothing to tap); *Log out* asks for it again.
- *"This is not my own phone / computer"*: the teacher's data is taken off that device at logout (after saving online).
- Without internet, a mobile number + PIN used on that device before still opens it; changes go online later.
- *My account*: add Gmail to a mobile login (then a forgotten PIN can be replaced after a Gmail login), add a
  mobile number + PIN to a Gmail login (needed in the Android app, where Google's sign-in page cannot open),
  change the PIN, remove the account from this device (it stays online).
- Accounts kept only on a device (from before): *My account → Save online*, with a new or an existing online login.
- Without the Firebase settings everything works as before: accounts on each device with a 4-digit PIN, and
  *already registered* explains how to bring the data with a backup file.
- **Saving**: every change is saved on the device at once and online a few seconds later (☁️ status in the top bar).
  Changed by hand on two devices at once → the teacher chooses which copy to keep; the other is kept as a backup.
  Marks that came in by themselves from subject teachers never cause this question.
- **Daily backup**: one copy a day online (the last 10 days are kept). *Settings → Online backups* → *Use this copy*.

**First-time setup** (right after a new registration – Gmail, mobile number or on this device)
- One question per page with big buttons: *About you* (name, mobile number – with a Gmail login also a 6-digit PIN,
  so the teacher can log in with the number too and colleagues find them by it – school, UDISE);
  *Class teacher of which class?* (standard 1–10, division); *Subjects in other classes* (standard, division, subject
  chips); *Ready* shows the classes that will be made. The classes get the usual subjects of that standard.
- A class list from the class teacher later fills the same class (no second copy).

**Sending to another teacher** (class list, marks, mark lists): *WhatsApp / other app*, *E-mail*, *Save the file*.
- E-mail to a teacher who uses the app online (their Gmail or mobile number): it arrives straight in their app –
  📩 card on their home page and a message, *Open* → the usual window. Otherwise a real e-mail: on a phone the share
  sheet (Gmail), on a computer the file is saved and Gmail opens with address and message filled in (4 short steps).
  Recently used addresses are offered.

**Subject teachers' marks reach the class teacher's result by themselves** (online login)
- The class file a class teacher sends carries the class teacher's online id. A subject teacher can also type the
  class teacher's mobile number or Gmail once (*Result* or *Share* page).
- Subject teacher: a few seconds after every change, the app writes one document per class with their subjects'
  marks, addressed to the class teacher. Only those two can read it (Firestore rules).
- Class teacher: nothing to connect. When the result opens, after each save and every 2 minutes, the app brings in
  new and changed marks, with ↶ undo. A mark the subject teacher empties is emptied too. A different UDISE is not
  mixed in, and nothing changes while the teacher is typing.
- Students match by id (from the class file), else roll number; subjects by id, else name.
- Sending files by WhatsApp / e-mail still works as before.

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

## Online login (Firebase) – one-time setup

Free (Spark plan, no card). About 10 minutes, once, by whoever runs the app:

1. <https://console.firebase.google.com> → **Add project** (e.g. *school-result-manager*). Google Analytics is not needed.
2. **Build → Authentication → Get started → Sign-in method**: turn on **Email/Password** (used for mobile number +
   PIN; no e-mails are sent) and **Google** (choose a support e-mail).
3. Still in Authentication → **Settings → Authorized domains** → *Add domain* → `akhileshpawar0703-dev.github.io`.
4. **Build → Firestore Database → Create database** → a nearby location (e.g. `asia-south1`, Mumbai) → production mode.
   Then **Rules** → paste the whole file `firestore.rules` from this repository → **Publish**.
5. **Project settings (⚙️) → General → Your apps → Web (</>)** → register the app (no hosting). Copy `apiKey` and
   `projectId` into `js/config.js` → `firebase`.
6. For the Gmail button: **Authentication → Sign-in method → Google → Web SDK configuration → Web client ID** →
   `js/config.js` → `firebase.googleClientId`. Then <https://console.cloud.google.com/apis/credentials> (same
   project) → that OAuth client (*Web client (auto created by Google Service)*) → **Authorized JavaScript origins** →
   add `https://akhileshpawar0703-dev.github.io` → Save.

None of these values is a secret: the rules in `firestore.rules` decide who can read what. The free plan has daily
limits (reads, writes, 1 GB of data) that are far above what a school needs. Mobile number + PIN and Gmail both work in the
Android app too (Gmail there uses the phone's own Google sign-in – see "Android app: Gmail login" below).

## Own columns for each subject (इ. ९ वी / १० वी formats)

- Marks page → choose the सत्र → ⚙️ on any subject: rename, add, delete and reorder columns; "out of" marks,
  "counts as" (रूपांतर, e.g. typed out of 10 counts out of 5), a heading above columns (लेखी, अंतर्गत, इतिहास …),
  "note only" columns (time, distance – not in the total), and which सत्र a column belongs to.
- New इ. ९ वी / १० वी classes get ready formats (भाषा, गणित, विज्ञान व तंत्रज्ञान, सामाजिक शास्त्रे,
  आरोग्य व शारीरिक शिक्षण, जलसुरक्षा, संरक्षणशास्त्र); existing 9th/10th classes: "इ. ९–१० नमुने वापरा".
- ⚙️ has two tabs: 📝 simple form, and 📊 Excel table – a small spreadsheet: tap a cell and type in the
  formula bar (or just start typing); drag (phone: ⬚ Select more) to pick cells → Merge / Unmerge; insert or
  delete columns (left/right) and heading rows (above/below); move columns; arrows, Enter, Tab, Delete.
  The last heading row is the column names; the row "किती पैकी / सूत्र" takes a number (out of),
  a formula (=A+B, =A-B, =(A+B)/2, =SUM(A:D), =AVERAGE, =ROUND, =MAX, =MIN) or "नोंद"; a formula column can
  be the term total (★). Example rows work out live. Sheet, PDF and Excel use exactly these merged headings.
- A सत्र removed by mistake: removing a सत्र that has marks asks first ("नको, ठेवा" is the big button), Save
  shows ↶ Undo, and the marks are never deleted. While they are kept, the home and marks pages show
  "♻️ … परत आणा" – one tap brings the सत्र back with all its marks (a सत्र made again with the same name is
  joined to it). An empty सत्र name no longer removes the सत्र.
- 📥 "तुमचा Excel नमुना आणा": upload the subject's Excel sheet a school already uses – the columns, merged
  headings, out of (max row, or "१० गुण" in a heading), formulas, converted columns, a column after the terms
  (e.g. नोंदवही → last term only) and whether the year shows सरासरी are made by themselves (preview first).
  Only the format is read; student names and marks in the file are not taken.
- The subject sheet (screen, PDF, Excel with formulas) shows one सत्र or वार्षिक: both सत्र side by side,
  (अ+ब), सरासरी and श्रेणी. The final result keeps its layout, without आकारिक / संकलित for these subjects.

## One school, many teachers

- The first teacher of a school adds it while signing up (name + UDISE) and gets a **6-digit school code**
  (Settings → My school shows it again, with a button to send it on WhatsApp).
- Other teachers type the school name or UDISE while signing up, pick it, type the code once – the school register's
  student names come to their classes by themselves. Teachers who registered earlier use **Join your school**
  on the dashboard or in Settings.
- The class teacher's class list goes to the subject teachers of that class by itself (same students, same roll numbers).
- A subject teacher's marks reach the class teacher by themselves within about half a minute – nobody types a mobile
  number and there is no "check" button.
- Only the school's own teachers can read its register, class lists and teachers list (see `firestore.rules`).
  After updating the app, paste the whole `firestore.rules` again in Firebase → Firestore Database → Rules → Publish.

## Android app: Gmail login and updates – one-time setup

The app signs every build with one fixed key, so a new APK installs as an update and Google recognises the app.
1. GitHub → repository **Settings → Secrets and variables → Actions → New repository secret**:
   name `ANDROID_KEYSTORE_B64`, value = the base64 text of the signing key (keep a safe copy – a different key means
   every phone must uninstall the app before installing again).
2. Google Cloud console (the Firebase project) → **APIs & Services → Credentials → Create credentials → OAuth client ID
   → Android**: package name `com.akhileshpawar.resultmanager`, SHA-1 of that key
   (`keytool -list -v -keystore <file> -storepass android` shows it; the build log of "Signing key" prints it too).
3. Run the "Android app (APK)" workflow again (Actions → Run workflow) or push any change.

## Data & privacy

All data is stored in the browser of the device you use (localStorage), separately for each teacher account. With an online login it is also saved in the teacher's own account in Firebase (Firestore), which only that teacher can read (marks a subject teacher sends: only that subject teacher and the class teacher); nothing goes to any other server. OCR runs on the device too.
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
js/cloud.js         Firebase login (Gmail, mobile + PIN), saving online, daily backups
js/cloudauth.js     the online login screens and account options
js/art.js           the school drawing and floating background of the login page
js/icons.js         line icons (Lucide, ISC licence)
js/schoolsync.js    subject teachers' marks → class teacher's result (Firestore)
firestore.rules     who may read / write what online
js/xlformat.js      Excel files in the school formats (ExcelJS: borders, colours, rotated headings, formulas)
js/config.js        Firebase settings (empty = accounts on each device only)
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
