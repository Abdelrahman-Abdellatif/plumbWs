import { convertToExcalidrawElements, newElementWith, CaptureUpdateAction } from "@excalidraw/excalidraw";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import { renderDiagram } from "../dsl";
import { uid, type Diagram } from "./db";
import { svgToDataUrl } from "./util";

function addSvgFile(api: ExcalidrawImperativeAPI, svg: string) {
  const id = "dia-" + uid();
  api.addFiles([{ id: id as any, dataURL: svgToDataUrl(svg) as any, mimeType: "image/svg+xml", created: Date.now() }]);
  return id;
}

/** Elements on the canvas that show this diagram. */
export function diagramElements(api: ExcalidrawImperativeAPI, diagramId: string) {
  return api.getSceneElements().filter((e: any) => e.type === "image" && e.customData?.diagramId === diagramId);
}

/** Puts a diagram on the canvas at the centre of the current view (or at x,y). */
export function placeDiagram(api: ExcalidrawImperativeAPI, d: Diagram, at?: { x: number; y: number }) {
  const r = renderDiagram(d.type, d.code, false);
  if (r.error || !r.svg) return false;
  const fileId = addSvgFile(api, r.svg);
  const st = api.getAppState();
  const zoom = st.zoom.value;
  let x: number, y: number;
  const existing = api.getSceneElements();
  if (at) {
    x = at.x;
    y = at.y;
  } else if (existing.length) {
    // put it to the right of everything that is already on the canvas
    x = Math.max(...existing.map((e) => e.x + e.width)) + 120;
    y = Math.min(...existing.map((e) => e.y));
  } else {
    x = -st.scrollX + st.width / 2 / zoom - r.width / 2;
    y = -st.scrollY + st.height / 2 / zoom - r.height / 2;
  }
  const [el] = convertToExcalidrawElements([
    {
      type: "image",
      fileId: fileId as any,
      x,
      y,
      width: r.width,
      height: r.height,
      status: "saved",
      customData: { diagramId: d.id, naturalWidth: r.width },
    } as any,
  ]);
  (el as any).customData = { diagramId: d.id, naturalWidth: r.width };
  api.updateScene({
    elements: [...api.getSceneElementsIncludingDeleted(), el],
    appState: { selectedElementIds: { [el.id]: true } as any },
    captureUpdate: CaptureUpdateAction.IMMEDIATELY,
  });
  if (!at && existing.length) api.scrollToContent([el], { fitToViewport: true, viewportZoomFactor: 0.6, animate: true });
  return true;
}

/** Re-renders every canvas copy of the diagram after its code changed. */
export function syncDiagram(api: ExcalidrawImperativeAPI, d: Diagram) {
  const els = diagramElements(api, d.id);
  if (!els.length) return;
  const r = renderDiagram(d.type, d.code, false);
  if (r.error || !r.svg) return;
  const fileId = addSvgFile(api, r.svg);
  const ids = new Set(els.map((e) => e.id));
  const next = api.getSceneElementsIncludingDeleted().map((e: any) => {
    if (!ids.has(e.id)) return e;
    // keep the same scale the user gave it
    const scale = e.width / (e.customData?.naturalWidth ?? e.width);
    return newElementWith(e, {
      fileId: fileId as any,
      width: r.width * scale,
      height: r.height * scale,
      customData: { diagramId: d.id, naturalWidth: r.width },
    } as any);
  });
  api.updateScene({ elements: next, captureUpdate: CaptureUpdateAction.EVENTUALLY });
}

export function removeDiagramFromCanvas(api: ExcalidrawImperativeAPI, diagramId: string) {
  const next = api
    .getSceneElementsIncludingDeleted()
    .map((e: any) => (e.customData?.diagramId === diagramId ? newElementWith(e, { isDeleted: true }) : e));
  api.updateScene({ elements: next, captureUpdate: CaptureUpdateAction.IMMEDIATELY });
}

export function focusDiagram(api: ExcalidrawImperativeAPI, diagramId: string) {
  const els = diagramElements(api, diagramId);
  if (!els.length) return false;
  api.scrollToContent(els, { fitToViewport: true, viewportZoomFactor: 0.7, animate: true });
  api.updateScene({ appState: { selectedElementIds: { [els[0].id]: true } as any } });
  return true;
}

/** Drop unused diagram images from the files map before saving. */
export function pruneFiles(elements: readonly any[], files: Record<string, any>) {
  const used = new Set(elements.filter((e) => !e.isDeleted && e.fileId).map((e) => e.fileId));
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(files)) if (used.has(k)) out[k] = v;
  return out;
}
