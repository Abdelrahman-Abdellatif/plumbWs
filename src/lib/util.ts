export function download(filename: string, data: Blob | string, type = "application/octet-stream") {
  const blob = typeof data === "string" ? new Blob([data], { type }) : data;
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function safeName(s: string) {
  // valid on Windows, macOS and Linux: no reserved characters, no trailing dots/spaces, no CON/NUL/COM1…
  let n = (s || "untitled").replace(/[\\/:*?"<>|\x00-\x1f]+/g, "-").trim().slice(0, 80).replace(/[. ]+$/, "");
  if (/^(con|prn|aux|nul|com\d|lpt\d)(\..*)?$/i.test(n)) n = "_" + n;
  return n || "untitled";
}

/** True on macOS (shows ⌘ instead of Ctrl in shortcut hints). */
export const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/i.test((navigator as any).userAgentData?.platform || navigator.platform || navigator.userAgent);
export const MOD = isMac ? "⌘" : "Ctrl";

export function pickFile(accept: string): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = accept;
    input.onchange = () => resolve(input.files?.[0] ?? null);
    input.click();
  });
}

export function timeAgo(t: number) {
  const s = Math.floor((Date.now() - t) / 1000);
  if (s < 60) return "just now";
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} hr ago`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d} day${d > 1 ? "s" : ""} ago`;
  return new Date(t).toLocaleDateString();
}

export const svgToDataUrl = (svg: string) => "data:image/svg+xml;base64," + btoa(unescape(encodeURIComponent(svg)));

export async function svgToPngBlob(svg: string, w: number, h: number, scale = 2, background?: string): Promise<Blob> {
  const img = new Image();
  img.src = svgToDataUrl(svg);
  await img.decode();
  const c = document.createElement("canvas");
  c.width = Math.ceil(w * scale);
  c.height = Math.ceil(h * scale);
  const ctx = c.getContext("2d")!;
  if (background) {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, c.width, c.height);
  }
  ctx.drawImage(img, 0, 0, c.width, c.height);
  return new Promise((r) => c.toBlob((b) => r(b!), "image/png"));
}

export function debounce<T extends (...a: any[]) => void>(fn: T, ms: number) {
  let t: any;
  const d = (...a: Parameters<T>) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...a), ms);
  };
  d.flush = () => {};
  return d;
}
