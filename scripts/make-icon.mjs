// Renders public/favicon.svg (the plum logo) into build/icon.png for the desktop app.
import { Resvg } from "@resvg/resvg-js";
import fs from "node:fs";
const svg = fs.readFileSync(new URL("../public/favicon.svg", import.meta.url), "utf8");
const png = new Resvg(svg, { fitTo: { mode: "width", value: 512 } }).render().asPng();
fs.mkdirSync(new URL("../build/", import.meta.url), { recursive: true });
fs.writeFileSync(new URL("../build/icon.png", import.meta.url), png);
console.log("build/icon.png written", png.length, "bytes");
