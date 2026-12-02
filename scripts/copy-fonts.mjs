// Copies the canvas (Excalidraw) fonts into public/fonts so the app works fully offline.
import fs from "node:fs";
const src = new URL("../node_modules/@excalidraw/excalidraw/dist/prod/fonts/", import.meta.url);
const dst = new URL("../public/fonts/", import.meta.url);
if (!fs.existsSync(src)) {
  console.error("Excalidraw fonts not found — run `npm install` first.");
  process.exit(1);
}
fs.cpSync(src, dst, { recursive: true });
console.log("Canvas fonts ready in public/fonts");
