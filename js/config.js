/* Settings for whoever hosts this app. None of these values is a secret; they are safe to keep here.
   Step-by-step help: README → "Online login (Firebase) – one-time setup".

   firebase.apiKey, firebase.projectId: from the Firebase console → Project settings → Your apps → Web app.
     Filled in, the login page offers "Gmail" and "mobile number + PIN"; each teacher's data is saved online
     (Firestore, free Spark plan) and opens on any phone or computer, and subject teachers' marks reach the
     class teacher's result by themselves. Empty: accounts stay on each device (4-digit PIN).

   firebase.googleClientId: for "Sign in with Google" – Firebase console → Authentication → Sign-in method →
     Google → Web SDK configuration → Web client ID. Empty: only mobile number + PIN.

   webUrl: the address of the web app. */
const SRM_CONFIG = {
  firebase: {
    apiKey: "AIzaSyCI7RKp61c8Q1jcYYrwXQgcfh89qr2UUBQ",
    projectId: "school-result-manager-47427",
    googleClientId: "402633944536-pdei4pn3efihkb2pomlntd9amp1pv9s7.apps.googleusercontent.com",
  },
  webUrl: "https://akhileshpawar0703-dev.github.io/school-result-manager/",
};
