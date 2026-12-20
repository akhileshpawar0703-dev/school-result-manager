/* Settings for whoever hosts this app.

   googleClientId: turns on "Sign in with Google" and saving each teacher's data in their own Google Drive.
   Make one at https://console.cloud.google.com → APIs & Services → Credentials → Create OAuth client ID →
   "Web application", with your site (for example https://<user>.github.io) under "Authorized JavaScript origins".
   See README → "Google login and Google Drive". The client ID is not a secret; it is safe to keep here.
   Leave it empty to hide Google login (accounts then stay on each device with a PIN). */
const SRM_CONFIG = {
  googleClientId: "",
};
