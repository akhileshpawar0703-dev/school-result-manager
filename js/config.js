/* Settings for whoever hosts this app. None of these values is a secret; they are safe to keep here.
   Step-by-step help: README → "Google login and Google Drive".

   googleClientId: turns on Google login. Each teacher's data is then saved in their own Google Drive, so they can
     open it on any phone or computer ("मी आधीच नोंदणी केली आहे"), and subject teachers' marks reach the
     class teacher's result by themselves. Make it at https://console.cloud.google.com → Google Auth Platform →
     Clients → Create client → "Web application", with your site (for example https://<user>.github.io)
     under "Authorized JavaScript origins". Leave it empty to hide Google login (accounts then stay on each device).

   googleApiKey: for Google's file window, where a class teacher connects the subject teachers' marks files once.
     APIs & Services → Credentials → Create credentials → API key (restrict it to the "Google Picker API" and your site).

   googleProjectNumber: the Cloud project number. Leave it empty: it is the first part of the client ID.

   webUrl: the address of the web app (used in the e-mail a class teacher gets, and shown in the Android app,
     because Google login works only on the website). */
const SRM_CONFIG = {
  googleClientId: "",
  googleApiKey: "",
  googleProjectNumber: "",
  webUrl: "https://akhileshpawar0703-dev.github.io/school-result-manager/",
};
