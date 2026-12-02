import type { DiagramType } from "./db";
/** Opens the diagram guide from anywhere (App listens for this event). */
export const openGuide = (type?: DiagramType) => window.dispatchEvent(new CustomEvent("plumb:guide", { detail: type }));
