/**
 * Symbol library for the canvas. Everything here is drawn by hand as simple,
 * generic pictures (no company logos), so it works offline and can be resized.
 */
import { svgIcon } from "../dsl/common";

export interface SymbolItem {
  id: string;
  name: string;
  keywords?: string;
  /** Text symbols are inserted as editable text. */
  text?: string;
  /** Picture symbols are inserted as images. */
  svg?: string;
  w?: number;
  h?: number;
}
export interface SymbolCategory {
  id: string;
  name: string;
  items: SymbolItem[];
}

const INK = "#1e1e1e";
const S = `fill="none" stroke="${INK}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"`;
const svg = (w: number, h: number, inner: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="-4 -4 ${w + 8} ${h + 8}" font-family="Arial, Helvetica, sans-serif">${inner}</svg>`;
const p = (d: string, extra = "") => `<path d="${d}" ${S} ${extra}/>`;
const fillp = (d: string, fill = INK) => `<path d="${d}" fill="${fill}" stroke="${INK}" stroke-width="1.5" stroke-linejoin="round"/>`;
const circle = (cx: number, cy: number, r: number, fill = "none") => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" stroke="${INK}" stroke-width="2.5"/>`;
const text = (x: number, y: number, t: string, size = 14, fill = INK, weight = 700, anchor = "middle") =>
  `<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}" dominant-baseline="central">${t}</text>`;
const pic = (id: string, name: string, w: number, h: number, inner: string, keywords = ""): SymbolItem => ({ id, name, keywords, svg: svg(w, h, inner), w, h });

/* ------------------------------------------------------------------ */
/* Math & Greek                                                         */
/* ------------------------------------------------------------------ */

const MATH = "π √ ∛ ∑ ∏ ∫ ∬ ∮ ∂ ∇ ∞ ≈ ≠ ≡ ≤ ≥ ≪ ≫ ± ∓ × ÷ · ∝ ∈ ∉ ⊂ ⊆ ∪ ∩ ∅ ∀ ∃ ¬ ∧ ∨ ⊕ ⇒ ⇔ → ← ↔ ↑ ↓ ° ′ ″ ℝ ℕ ℤ ℚ ℂ ½ ¼ ¾ ² ³ ⁿ ‰ ∠ ⊥ ∥ △ ∴ ∵ ℏ ℓ".split(" ");
const GREEK = "α β γ δ ε ζ η θ ι κ λ μ ν ξ ο ρ σ τ υ φ χ ψ ω Γ Δ Θ Λ Ξ Π Σ Φ Ψ Ω".split(" ");
const UNITS = "Ω kΩ MΩ µF nF pF mH µH mA µA V mV kV W kW Hz kHz MHz GHz dB °C °F rpm MB GB TB bit/s".split(" ");
const FORMULAS = [
  "E = mc²",
  "V = I · R",
  "P = V · I",
  "F = m · a",
  "a² + b² = c²",
  "x = (−b ± √(b² − 4ac)) / 2a",
  "∫ f(x) dx",
  "∑ᵢ xᵢ",
  "lim x→∞",
  "f′(x) = dy/dx",
  "e^{iπ} + 1 = 0",
  "Q = C · V",
  "τ = R · C",
  "f = 1 / T",
  "ω = 2πf",
  "λ = c / f",
];

/* ------------------------------------------------------------------ */
/* Electronics                                                          */
/* ------------------------------------------------------------------ */

const twoLeads = (a: number, b: number, y = 30, w = 120) => p(`M0 ${y}H${a} M${b} ${y}H${w}`);
const electronics: SymbolItem[] = [
  pic("resistor-us", "Resistor (US)", 120, 60, p("M0 30H25 L30 16 L40 44 L50 16 L60 44 L70 16 L80 44 L90 16 L95 30H120"), "resistance ohm"),
  pic("resistor-iec", "Resistor (IEC)", 120, 60, twoLeads(30, 90) + `<rect x="30" y="20" width="60" height="20" ${S}/>`, "resistance ohm"),
  pic("potentiometer", "Potentiometer", 120, 70, twoLeads(30, 90) + `<rect x="30" y="20" width="60" height="20" ${S}/>` + p("M60 68 V44") + fillp("M60 42 L54 52 L66 52 Z"), "variable resistor pot"),
  pic("capacitor", "Capacitor", 120, 60, p("M0 30H52 M52 10V50 M68 10V50 M68 30H120"), "cap"),
  pic("capacitor-pol", "Capacitor (polarized)", 120, 60, p("M0 30H52 M52 10V50 M76 10 Q62 30 76 50 M68 30H120 M36 12H46 M41 7V17"), "electrolytic cap"),
  pic("inductor", "Inductor / coil", 120, 60, p("M0 34H20 A10 10 0 0 1 40 34 A10 10 0 0 1 60 34 A10 10 0 0 1 80 34 A10 10 0 0 1 100 34 H120"), "coil choke"),
  pic("diode", "Diode", 120, 60, p("M0 30H45 M75 30H120 M75 12V48") + fillp("M45 12 L75 30 L45 48 Z", "#fff"), "rectifier"),
  pic("zener", "Zener diode", 120, 60, p("M0 30H45 M75 30H120 M69 10 L75 12 V48 L81 50") + fillp("M45 12 L75 30 L45 48 Z", "#fff"), ""),
  pic("led", "LED", 120, 70, p("M0 40H45 M75 40H120 M75 22V58 M62 18 L74 6 M68 6H74V12 M74 22 L86 10 M80 10H86V16") + fillp("M45 22 L75 40 L45 58 Z", "#fff"), "light emitting diode"),
  pic("npn", "NPN transistor", 90, 100, circle(50, 50, 32) + p("M0 50H35 M35 30V70 M35 40 L65 22 V0 M35 60 L65 78 V100") + fillp("M61 76 L49 76 L55 66 Z"), "bjt transistor"),
  pic("pnp", "PNP transistor", 90, 100, circle(50, 50, 32) + p("M0 50H35 M35 30V70 M35 40 L65 22 V0 M35 60 L65 78 V100") + fillp("M39 62 L51 62 L45 72 Z"), "bjt transistor"),
  pic("nmos", "N-channel MOSFET", 90, 120, p("M0 60H28 M28 36V84 M38 30V44 M38 53V67 M38 76V90 M38 37H65V0 M38 83H65V120 M38 60H65V83") + fillp("M40 60 L52 54 L52 66 Z"), "mosfet fet transistor"),
  pic("ground", "Ground", 60, 50, p("M30 0V22 M4 22H56 M14 33H46 M24 44H36"), "gnd earth 0v"),
  pic("vcc", "Supply (VCC)", 60, 50, p("M30 50V14 M12 14H48") + text(30, 4, "VCC", 12), "power rail vdd"),
  pic("battery", "Battery", 120, 60, p("M0 30H50 M50 8V52 M64 18V42 M64 30H120 M34 10H42 M38 6V14"), "cell"),
  pic("dc-source", "DC voltage source", 120, 70, circle(60, 35, 26) + p("M0 35H34 M86 35H120 M46 35H56 M51 30V40 M64 35H74"), "power supply"),
  pic("ac-source", "AC source", 120, 70, circle(60, 35, 26) + p("M0 35H34 M86 35H120 M46 35 Q53 20 60 35 T74 35"), "alternating current sine"),
  pic("switch", "Switch", 120, 60, p("M0 40H32 M88 40H120 M38 38 L82 16") + circle(35, 40, 3.5, "#fff") + circle(85, 40, 3.5, "#fff"), "spst toggle"),
  pic("button", "Push button", 120, 60, p("M0 50H30 M90 50H120 M24 34H96 M60 34V10 M48 10H72") + circle(33, 50, 3.5, "#fff") + circle(87, 50, 3.5, "#fff"), "tactile switch"),
  pic("fuse", "Fuse", 120, 60, p("M0 30H120") + `<rect x="30" y="20" width="60" height="20" ${S}/>`, ""),
  pic("lamp", "Lamp", 120, 60, twoLeads(38, 82) + circle(60, 30, 22) + p("M44.5 14.5 L75.5 45.5 M75.5 14.5 L44.5 45.5"), "bulb light"),
  pic("motor", "Motor", 120, 70, twoLeads(34, 86, 35) + circle(60, 35, 26) + text(60, 36, "M", 24), "dc motor"),
  pic("speaker", "Speaker", 70, 70, p("M18 24H34V46H18Z M34 24 L54 8V62L34 46"), "buzzer audio"),
  pic("antenna", "Antenna", 80, 80, p("M12 4 L68 4 L40 36 Z M40 36V80"), "radio wireless rf"),
  pic("opamp", "Op-amp", 150, 120, p("M30 10 L30 110 L120 60 Z M0 35H30 M0 85H30 M120 60H150 M38 35H50 M38 85H50 M44 79V91"), "operational amplifier comparator"),
  pic("crystal", "Crystal", 120, 60, p("M0 30H40 M40 14V46 M80 14V46 M80 30H120") + `<rect x="48" y="10" width="24" height="40" ${S}/>`, "oscillator xtal clock"),
  pic("transformer", "Transformer", 120, 100, p("M10 10 A10 10 0 0 1 10 30 A10 10 0 0 1 10 50 A10 10 0 0 1 10 70 A10 10 0 0 1 10 90 M110 10 A10 10 0 0 0 110 30 A10 10 0 0 0 110 50 A10 10 0 0 0 110 70 A10 10 0 0 0 110 90 M50 6V94 M60 6V94"), ""),
  pic("relay", "Relay coil", 120, 70, twoLeads(30, 90, 35) + `<rect x="30" y="15" width="60" height="40" ${S}/>` + p("M30 55 L90 15"), ""),
];

/* ------------------------------------------------------------------ */
/* Logic gates                                                          */
/* ------------------------------------------------------------------ */

const IN2 = "M0 25H32 M0 55H32";
const OR_BODY = "M24 10 Q46 40 24 70 Q70 70 96 40 Q70 10 24 10 Z";
const gates: SymbolItem[] = [
  pic("and", "AND gate", 120, 80, p(`${IN2} M30 10 H60 A30 30 0 0 1 60 70 H30 Z M90 40H120`), "logic"),
  pic("nand", "NAND gate", 120, 80, p(`${IN2} M30 10 H60 A30 30 0 0 1 60 70 H30 Z M102 40H120`) + circle(96, 40, 6, "#fff"), "logic"),
  pic("or", "OR gate", 120, 80, p(`${IN2} ${OR_BODY} M96 40H120`), "logic"),
  pic("nor", "NOR gate", 120, 80, p(`${IN2} ${OR_BODY} M108 40H120`) + circle(102, 40, 6, "#fff"), "logic"),
  pic("xor", "XOR gate", 120, 80, p(`${IN2} ${OR_BODY} M14 10 Q36 40 14 70 M96 40H120`), "logic exclusive"),
  pic("not", "NOT gate", 120, 80, p("M0 40H30 M30 15 L30 65 L76 40 Z M88 40H120") + circle(82, 40, 6, "#fff"), "logic inverter"),
  pic("buffer", "Buffer", 120, 80, p("M0 40H30 M30 15 L30 65 L76 40 Z M76 40H120"), "logic"),
  pic("dff", "D flip-flop", 120, 120, `<rect x="25" y="10" width="70" height="100" ${S}/>` + p("M0 35H25 M0 85H25 M95 35H120 M95 85H120 M25 78 L35 85 L25 92") + text(38, 35, "D", 14, INK, 700, "start") + text(82, 35, "Q", 14, INK, 700, "end") + text(82, 85, "Q̄", 14, INK, 700, "end"), "latch register"),
];

/* ------------------------------------------------------------------ */
/* Boards & hardware                                                    */
/* ------------------------------------------------------------------ */

const rect = (x: number, y: number, w: number, h: number, fill: string, r = 4, stroke = INK) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="${stroke}" stroke-width="2"/>`;
const pins = (x: number, y: number, n: number, dx: number, dy: number, size = 6, fill = "#d4a017") =>
  Array.from({ length: n }, (_, i) => `<rect x="${x + i * dx}" y="${y + i * dy}" width="${size}" height="${size}" fill="${fill}" stroke="#5a4500" stroke-width="0.8"/>`).join("");
const hole = (cx: number, cy: number) => `<circle cx="${cx}" cy="${cy}" r="5" fill="#fff" stroke="#999" stroke-width="1.5"/>`;

const boards: SymbolItem[] = [
  pic(
    "rpi",
    "Raspberry Pi board",
    230,
    150,
    rect(0, 0, 230, 150, "#2e7d32", 10) +
      [hole(10, 10), hole(220, 10), hole(10, 140), hole(170, 140)].join("") +
      pins(22, 8, 20, 7.4, 0) +
      pins(22, 16, 20, 7.4, 0) +
      rect(70, 55, 46, 46, "#263238", 3) +
      text(93, 78, "SoC", 11, "#cfd8dc") +
      rect(130, 62, 26, 34, "#37474f", 2) +
      rect(186, 30, 44, 30, "#b0bec5", 2) +
      rect(186, 66, 44, 30, "#b0bec5", 2) +
      rect(186, 102, 44, 36, "#cfd8dc", 2) +
      text(98, 125, "Raspberry Pi", 15, "#fff"),
    "rpi raspberry pi sbc single board computer embedded linux"
  ),
  pic(
    "arduino",
    "Arduino Uno board",
    230,
    150,
    rect(0, 0, 230, 150, "#00838f", 10) +
      pins(80, 8, 18, 7.6, 0, 6, "#222") +
      pins(100, 136, 14, 7.6, 0, 6, "#222") +
      rect(-6, 20, 40, 34, "#b0bec5", 2) +
      rect(-6, 100, 34, 30, "#222", 3) +
      rect(80, 62, 120, 22, "#222", 2) +
      pins(84, 58, 14, 8.4, 0, 3, "#bbb") +
      pins(84, 85, 14, 8.4, 0, 3, "#bbb") +
      text(140, 112, "Arduino UNO", 15, "#fff"),
    "arduino uno microcontroller avr atmega"
  ),
  pic(
    "esp32",
    "ESP32 dev board",
    120,
    210,
    rect(0, 0, 120, 210, "#212121", 8) +
      rect(20, 14, 80, 74, "#9e9e9e", 3) +
      `<path d="M28 24 H42 V36 H56 V24 H70 V36 H84" fill="none" stroke="#424242" stroke-width="2.5"/>` +
      text(60, 62, "ESP32", 15, "#212121") +
      pins(6, 22, 18, 0, 10, 6) +
      pins(108, 22, 18, 0, 10, 6) +
      rect(40, 192, 40, 18, "#b0bec5", 2) +
      text(60, 150, "WiFi + BT", 11, "#bbb", 600),
    "esp32 esp8266 wifi bluetooth microcontroller iot"
  ),
  pic("mcu", "Microcontroller (QFP)", 140, 140,
    pins(30, 4, 8, 11, 0, 5, "#bbb") + pins(30, 131, 8, 11, 0, 5, "#bbb") + pins(4, 30, 8, 0, 11, 5, "#bbb") + pins(131, 30, 8, 0, 11, 5, "#bbb") +
      rect(14, 14, 112, 112, "#263238", 4) + `<circle cx="30" cy="30" r="5" fill="#455a64"/>` + text(70, 66, "MCU", 20, "#eceff1") + text(70, 88, "STM32 / AVR", 10, "#90a4ae", 600),
    "microcontroller stm32 chip ic qfp"),
  pic("dip", "IC chip (DIP)", 170, 90,
    pins(20, 0, 8, 18, 0, 9, "#bbb") + pins(20, 81, 8, 18, 0, 9, "#bbb") + rect(8, 9, 154, 72, "#263238", 4) + `<path d="M8 36 A9 9 0 0 1 8 54" fill="#455a64"/>` + text(85, 45, "IC", 18, "#eceff1"),
    "integrated circuit chip 555 dip"),
  pic("cpu", "CPU", 140, 140,
    rect(0, 0, 140, 140, "#b0bec5", 8) + rect(22, 22, 96, 96, "#cfd8dc", 4) + rect(40, 40, 60, 60, "#455a64", 3) + text(70, 70, "CPU", 18, "#fff") + `<path d="M6 6 L18 6 L6 18 Z" fill="#d4a017"/>`,
    "processor chip"),
  pic("gpu", "GPU graphics card", 250, 120,
    rect(0, 0, 250, 96, "#37474f", 8) +
      [60, 140].map((cx) => circle(cx, 48, 34, "#263238") + `<circle cx="${cx}" cy="48" r="8" fill="#546e7a"/>` + [0, 60, 120, 180, 240, 300].map((a) => `<path d="M${cx} ${48} L${cx + 30 * Math.cos((a * Math.PI) / 180)} ${48 + 30 * Math.sin((a * Math.PI) / 180)}" stroke="#78909c" stroke-width="5"/>`).join("")).join("") +
      rect(190, 18, 52, 60, "#263238", 4) + text(216, 48, "GPU", 16, "#76ff03") +
      pins(40, 98, 22, 8, 0, 6) + rect(36, 96, 182, 12, "none", 1, "#d4a017"),
    "graphics card nvidia amd video cuda ai"),
  pic("jetson", "AI dev kit (Jetson-style)", 230, 150,
    rect(0, 0, 230, 150, "#1b5e20", 10) + rect(40, 20, 120, 90, "#212121", 4) +
      Array.from({ length: 9 }, (_, i) => `<rect x="${48 + i * 12.5}" y="26" width="6" height="78" fill="#424242"/>`).join("") +
      rect(178, 20, 46, 30, "#b0bec5", 2) + rect(178, 58, 46, 30, "#b0bec5", 2) + pins(40, 124, 20, 7, 0, 6) + text(100, 138, "", 1) + text(100, 116, "AI module", 13, "#76ff03"),
    "jetson nvidia ai edge computer gpu embedded"),
  pic("ram", "RAM stick", 250, 70,
    rect(0, 0, 250, 56, "#2e7d32", 4) + Array.from({ length: 8 }, (_, i) => rect(10 + i * 30, 10, 22, 30, "#212121", 2)).join("") + pins(6, 58, 30, 8, 0, 6) + `<rect x="118" y="56" width="10" height="12" fill="#fff"/>`,
    "memory ddr dimm"),
  pic("sd", "SD card", 80, 100, `<path d="M18 0 H80 V100 H0 V18 Z" fill="#37474f" stroke="${INK}" stroke-width="2"/>` + pins(24, 4, 6, 9, 0, 6) + text(40, 60, "SD", 20, "#fff"), "microsd storage memory card"),
  pic("breadboard", "Breadboard", 250, 130,
    rect(0, 0, 250, 130, "#f5f5f5", 6) + `<path d="M8 8H242 M8 122H242" stroke="#e53935" stroke-width="2"/><path d="M8 18H242 M8 112H242" stroke="#1e88e5" stroke-width="2"/>` +
      Array.from({ length: 22 }, (_, c) => Array.from({ length: 10 }, (_, r) => `<rect x="${14 + c * 10.4}" y="${28 + r * 7.6 + (r >= 5 ? 8 : 0)}" width="3" height="3" fill="#9e9e9e"/>`).join("")).join(""),
    "prototype protoboard"),
  pic("sensor", "Sensor module", 130, 100, rect(0, 0, 130, 80, "#1565c0", 6) + circle(50, 38, 20, "#e0e0e0") + rect(84, 20, 30, 34, "#212121", 2) + pins(30, 84, 4, 20, 0, 8) + text(50, 70, "SENSOR", 10, "#fff"), "dht temperature humidity ultrasonic module"),
  pic("relay-module", "Relay module", 150, 100, rect(0, 0, 150, 90, "#1565c0", 6) + rect(20, 15, 60, 50, "#1e88e5", 4) + text(50, 40, "RELAY", 11, "#fff") + rect(100, 15, 40, 50, "#26a69a", 3) + text(75, 78, "5V  1-channel", 10, "#fff", 600), "relay switch module"),
  pic("lcd", "LCD 16×2 display", 230, 110,
    rect(0, 0, 230, 110, "#2e7d32", 6) + rect(18, 22, 194, 66, "#1a237e", 3) + `<text x="30" y="48" font-family="monospace" font-size="15" fill="#c5e1a5">Hello, world!</text><text x="30" y="72" font-family="monospace" font-size="15" fill="#c5e1a5">Temp: 24.5 C</text>` + pins(30, 4, 16, 10, 0, 6),
    "lcd screen display 1602 i2c"),
  pic("oled", "OLED display", 120, 110, rect(0, 0, 120, 110, "#1565c0", 6) + rect(10, 22, 100, 64, "#000", 2) + `<text x="18" y="48" font-family="monospace" font-size="11" fill="#4fc3f7">OLED 128x64</text><path d="M18 70 L40 58 L56 66 L76 50 L100 62" stroke="#4fc3f7" stroke-width="2" fill="none"/>` + pins(36, 4, 4, 13, 0, 7), "screen ssd1306 display"),
  pic("camera", "Camera module", 110, 110, rect(0, 0, 110, 110, "#2e7d32", 6) + circle(55, 50, 28, "#212121") + circle(55, 50, 14, "#37474f") + `<circle cx="49" cy="44" r="4" fill="#90caf9"/>` + rect(30, 92, 50, 18, "#d7ccc8", 1), "camera lens video"),
  pic("servo", "Servo motor", 150, 90, rect(0, 20, 110, 56, "#1e88e5", 6) + circle(30, 48, 16, "#fff") + p("M30 48 L30 8 M20 8H40") + `<path d="M110 40 C130 40 130 60 150 60" stroke="#e53935" stroke-width="3" fill="none"/><path d="M110 46 C128 46 128 66 150 66" stroke="#795548" stroke-width="3" fill="none"/><path d="M110 52 C126 52 126 72 150 72" stroke="#fb8c00" stroke-width="3" fill="none"/>`, "sg90 motor servo"),
  pic("stepper", "Stepper motor", 110, 110, rect(0, 0, 110, 110, "#90a4ae", 10) + circle(55, 55, 30, "#cfd8dc") + circle(55, 55, 7, "#455a64") + [14, 96].flatMap((x) => [14, 96].map((y) => `<circle cx="${x}" cy="${y}" r="5" fill="#455a64"/>`)).join(""), "nema motor"),
  pic("led-part", "LED (5 mm)", 60, 110, `<path d="M10 50 V25 A20 20 0 0 1 50 25 V50 Z" fill="#ef5350" stroke="${INK}" stroke-width="2"/>` + rect(6, 50, 48, 8, "#e53935", 1) + p("M20 58 V110 M40 58 V96"), "light diode part"),
  pic("usb", "USB port", 110, 60, rect(0, 0, 110, 60, "#cfd8dc", 6) + rect(14, 14, 82, 32, "#455a64", 3) + rect(24, 22, 62, 10, "#eceff1", 1), "usb connector"),
  pic("rj45", "Ethernet port (RJ45)", 90, 90, rect(0, 0, 90, 80, "#cfd8dc", 6) + `<path d="M15 15 H75 V55 H58 V68 H32 V55 H15 Z" fill="#263238"/>` + pins(22, 18, 8, 6, 0, 4), "network lan ethernet"),
  pic("cell", "Li-ion cell (18650)", 70, 160, rect(10, 10, 50, 150, "#43a047", 8) + rect(25, 0, 20, 12, "#bdbdbd", 2) + text(35, 60, "+", 22, "#fff") + text(35, 120, "3.7V", 13, "#fff"), "battery lithium 18650"),
  pic("header", "Pin header (2×10)", 170, 40, rect(0, 0, 170, 40, "#212121", 3) + pins(9, 6, 10, 16, 0, 8) + pins(9, 24, 10, 16, 0, 8), "gpio pins connector"),
];

/* ------------------------------------------------------------------ */
/* Linux & embedded systems                                             */
/* ------------------------------------------------------------------ */

const box = (x: number, y: number, w: number, h: number, fill: string, label: string, color = INK, size = 13) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="${fill}" stroke="${INK}" stroke-width="2"/>` + text(x + w / 2, y + h / 2, label, size, color);
const busLine = (y: number, label: string, color: string) => `<path d="M60 ${y} H190" stroke="${color}" stroke-width="3"/>` + text(125, y - 8, label, 11, color);

const linux: SymbolItem[] = [
  pic(
    "penguin",
    "Penguin (Linux mascot style)",
    120,
    140,
    `<ellipse cx="60" cy="80" rx="46" ry="56" fill="#212121"/><ellipse cx="60" cy="92" rx="30" ry="40" fill="#fafafa"/><ellipse cx="60" cy="40" rx="30" ry="30" fill="#212121"/>` +
      `<ellipse cx="48" cy="38" rx="8" ry="10" fill="#fff"/><ellipse cx="72" cy="38" rx="8" ry="10" fill="#fff"/><circle cx="50" cy="40" r="4" fill="#111"/><circle cx="70" cy="40" r="4" fill="#111"/>` +
      `<path d="M46 52 Q60 44 74 52 Q60 64 46 52 Z" fill="#ffb300"/><ellipse cx="38" cy="134" rx="20" ry="8" fill="#ffb300"/><ellipse cx="82" cy="134" rx="20" ry="8" fill="#ffb300"/>`,
    "tux linux mascot"
  ),
  pic("terminal", "Terminal", 160, 110, rect(0, 0, 160, 110, "#263238", 8) + rect(0, 0, 160, 22, "#37474f", 8) + `<circle cx="14" cy="11" r="4" fill="#ef5350"/><circle cx="28" cy="11" r="4" fill="#ffca28"/><circle cx="42" cy="11" r="4" fill="#66bb6a"/>` + `<text x="12" y="50" font-family="monospace" font-size="14" fill="#a5d6a7">$ uname -a</text><text x="12" y="74" font-family="monospace" font-size="14" fill="#a5d6a7">$ _</text>`, "shell bash command line console"),
  pic("linux-stack", "Embedded Linux stack", 220, 230,
    box(0, 0, 220, 44, "#e3f2fd", "Applications") + box(0, 46, 220, 44, "#e8f5e9", "Libraries (glibc / musl)") + box(0, 92, 220, 44, "#fff3e0", "Linux kernel + drivers") + box(0, 138, 220, 44, "#fce4ec", "Bootloader (U-Boot)") + box(0, 184, 220, 44, "#eeeeee", "Hardware (SoC, RAM, flash)"),
    "layers architecture kernel userspace bootloader yocto buildroot"),
  pic("boot-flow", "Boot sequence", 120, 300,
    ["ROM code", "SPL / U-Boot", "Linux kernel", "Device tree", "init / systemd"].map((l, i) => box(0, i * 62, 120, 42, ["#ede7f6", "#e3f2fd", "#e8f5e9", "#fff8e1", "#fce4ec"][i], l, INK, 12) + (i < 4 ? p(`M60 ${i * 62 + 42} V${i * 62 + 60}`) + fillp(`M54 ${i * 62 + 54} L66 ${i * 62 + 54} L60 ${i * 62 + 62} Z`) : "")).join(""),
    "boot uboot kernel init process"),
  pic("i2c", "I²C bus", 250, 90, box(0, 15, 60, 60, "#e3f2fd", "Master", INK, 12) + box(190, 15, 60, 60, "#e8f5e9", "Slave", INK, 12) + busLine(35, "SDA", "#1e88e5") + busLine(60, "SCL", "#fb8c00"), "i2c iic bus sda scl"),
  pic("spi", "SPI bus", 250, 130, box(0, 10, 60, 110, "#e3f2fd", "Master", INK, 12) + box(190, 10, 60, 110, "#e8f5e9", "Slave", INK, 12) + busLine(30, "SCLK", "#fb8c00") + busLine(55, "MOSI", "#1e88e5") + busLine(80, "MISO", "#43a047") + busLine(105, "CS", "#e53935"), "spi bus mosi miso sck"),
  pic("uart", "UART link", 250, 90, box(0, 15, 60, 60, "#e3f2fd", "MCU", INK, 12) + box(190, 15, 60, 60, "#e8f5e9", "Device", INK, 12) + `<path d="M60 32 L190 58" stroke="#1e88e5" stroke-width="3"/><path d="M60 58 L190 32" stroke="#43a047" stroke-width="3"/>` + text(78, 24, "TX", 11, "#1e88e5") + text(172, 24, "TX", 11, "#43a047") + text(78, 68, "RX", 11, "#43a047") + text(172, 68, "RX", 11, "#1e88e5"), "serial uart rs232 tx rx"),
  pic("can", "CAN bus", 260, 110, `<path d="M10 30 H250" stroke="#e53935" stroke-width="3"/><path d="M10 50 H250" stroke="#1e88e5" stroke-width="3"/>` + text(20, 20, "CAN_H", 11, "#e53935", 700, "start") + text(20, 62, "CAN_L", 11, "#1e88e5", 700, "start") + [40, 130, 220].map((x, i) => p(`M${x} 30 V78 M${x + 6} 50 V78`) + box(x - 22, 78, 50, 30, "#f5f5f5", "ECU " + (i + 1), INK, 11)).join(""), "can bus automotive ecu"),
  pic("gpio", "GPIO pin", 120, 60, box(0, 10, 50, 40, "#e3f2fd", "GPIO", INK, 12) + p("M50 30 H90") + circle(100, 30, 8, "#ffca28"), "pin input output"),
  pic("process", "Process / service", 120, 80, `<rect x="0" y="0" width="120" height="80" rx="40" fill="#ede7f6" stroke="${INK}" stroke-width="2"/>` + text(60, 40, "process", 14), "daemon service task thread"),
];

/* ------------------------------------------------------------------ */
/* Icons (from the built-in icon set)                                  */
/* ------------------------------------------------------------------ */

const ICONS: [string, string][] = [
  ["cpu", "CPU"], ["microchip", "Chip"], ["circuit-board", "Circuit board"], ["memory-stick", "Memory"], ["hard-drive", "Disk"], ["usb", "USB"], ["cable", "Cable"],
  ["plug", "Plug"], ["battery-charging", "Battery"], ["zap", "Power"], ["lightbulb", "Bulb"], ["fan", "Fan"], ["thermometer", "Temperature"], ["gauge", "Gauge"],
  ["radio", "Radio"], ["antenna", "Antenna"], ["wifi", "Wi-Fi"], ["bluetooth", "Bluetooth"], ["router", "Router"], ["server", "Server"], ["network", "Network"],
  ["terminal", "Terminal"], ["code", "Code"], ["git-branch", "Git"], ["bug", "Bug"], ["package", "Package"], ["database", "Database"], ["cloud", "Cloud"],
  ["lock", "Lock"], ["key-round", "Key"], ["shield-check", "Security"], ["settings", "Settings"], ["bot", "Robot"], ["brain", "AI"], ["monitor", "Monitor"],
  ["laptop", "Laptop"], ["smartphone", "Phone"], ["camera", "Camera"], ["mic", "Microphone"], ["speaker", "Speaker"], ["satellite", "Satellite"], ["car", "Car"],
  ["drone", "Drone"], ["factory", "Factory"], ["flask-conical", "Lab"], ["atom", "Atom"], ["sigma", "Sigma"], ["calculator", "Calculator"], ["book-open", "Book"],
  ["graduation-cap", "Graduation"], ["user", "User"], ["users", "Team"], ["clock", "Clock"], ["calendar", "Calendar"], ["flag", "Flag"], ["star", "Star"],
  ["check-circle-2", "Done"], ["x-circle", "Error"], ["alert-triangle", "Warning"], ["info", "Info"], ["help-circle", "Question"],
];
const icons: SymbolItem[] = ICONS.map(([n, label]) => pic("icon-" + n, label, 64, 64, svgIcon(n, 4, 4, 56, INK), n.replace(/-/g, " ")));

/* ------------------------------------------------------------------ */

const textItems = (prefix: string, list: string[]): SymbolItem[] => list.map((t, i) => ({ id: `${prefix}-${i}`, name: t, text: t }));

export const SYMBOLS: SymbolCategory[] = [
  { id: "math", name: "Math", items: textItems("m", MATH) },
  { id: "greek", name: "Greek", items: textItems("g", GREEK) },
  { id: "units", name: "Units", items: textItems("u", UNITS) },
  { id: "formulas", name: "Formulas", items: textItems("f", FORMULAS) },
  { id: "electronics", name: "Electronics", items: electronics },
  { id: "logic", name: "Logic gates", items: gates },
  { id: "boards", name: "Boards & hardware", items: boards },
  { id: "linux", name: "Linux & embedded", items: linux },
  { id: "icons", name: "Icons", items: icons },
];
