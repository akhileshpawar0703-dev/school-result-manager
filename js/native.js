/* Phone app (Android, built with Capacitor) support.
 * In the browser nothing here changes anything. Inside the app:
 *  - downloads (Excel, CSV, backup) are saved and the Android "Share / Save to" sheet opens
 *  - printing uses Android's print service (print to paper or save as PDF)
 */
const Native = {
  isApp() {
    return !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  },
  plugin(name) {
    const C = window.Capacitor;
    if (!C) return null;
    if (C.Plugins && C.Plugins[name]) return C.Plugins[name];
    return C.registerPlugin ? C.registerPlugin(name) : null;
  },
  blobToBase64(blob) {
    return new Promise((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(String(r.result).split(",")[1]);
      r.onerror = rej;
      r.readAsDataURL(blob);
    });
  },
  async saveAndShare(filename, blob) {
    const fs = Native.plugin("Filesystem");
    const share = Native.plugin("Share");
    const data = await Native.blobToBase64(blob);
    const res = await fs.writeFile({ path: filename, data, directory: "CACHE" });
    try {
      await share.share({ title: filename, url: res.uri, dialogTitle: filename });
    } catch (e) {
      // user closed the share sheet – also keep a copy in Documents
      try { await fs.writeFile({ path: filename, data, directory: "DOCUMENTS" }); UI.toast("📁 Documents/" + filename); } catch (_) {}
    }
  },
  async print(name) {
    const p = Native.plugin("Printer");
    if (!p) throw new Error("Printer plugin missing");
    await p.print({ name });
  },
};

document.addEventListener("DOMContentLoaded", () => {
  if (!Native.isApp()) return;
  document.body.classList.add("native-app");
  const webDownload = UI.download;
  UI.download = (filename, content, mime = "text/plain") => {
    const blob = content instanceof Blob ? content : new Blob([content], { type: mime });
    Native.saveAndShare(filename, blob).catch((e) => {
      console.error(e);
      webDownload(filename, blob, mime);
    });
  };
});
