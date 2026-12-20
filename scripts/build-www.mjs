// Copies the web app into www/ (used by the Android app and the GitHub Pages deploy).
import { cpSync, rmSync, mkdirSync, existsSync } from "node:fs";

const files = ["index.html", "manifest.webmanifest", "sw.js", "css", "js", "icons", "models", "vendor", "LICENSE"];
rmSync("www", { recursive: true, force: true });
mkdirSync("www");
for (const f of files) if (existsSync(f)) cpSync(f, `www/${f}`, { recursive: true });
console.log("www/ ready");
