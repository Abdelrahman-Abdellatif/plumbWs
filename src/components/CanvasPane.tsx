import { memo, useMemo, useRef } from "react";
import { Excalidraw, MainMenu, WelcomeScreen } from "@excalidraw/excalidraw";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import "@excalidraw/excalidraw/index.css";
import type { CanvasData } from "../lib/db";

const LIB_KEY = "chalk-library";

function loadLibrary() {
  try {
    return JSON.parse(localStorage.getItem(LIB_KEY) || "[]");
  } catch {
    return [];
  }
}

export const CanvasPane = memo(function CanvasPane(props: {
  initial: CanvasData;
  theme: "light" | "dark";
  onChange: (elements: readonly any[], files: Record<string, any>, bg: string) => void;
  onApi: (api: ExcalidrawImperativeAPI) => void;
  onSelectDiagram: (id: string | null) => void;
  topRight: () => JSX.Element;
}) {
  const lastSel = useRef<string | null>(null);
  const onChangeRef = useRef(props.onChange);
  onChangeRef.current = props.onChange;
  const selRef = useRef(props.onSelectDiagram);
  selRef.current = props.onSelectDiagram;

  const initialData = useMemo(
    () => ({
      elements: props.initial.elements,
      files: props.initial.files,
      appState: {
        viewBackgroundColor: props.initial.viewBackgroundColor ?? "#ffffff",
        currentItemFontFamily: 5,
        currentItemArrowType: ({ elbow: "elbow", curved: "round", straight: "sharp" } as any)[localStorage.getItem("plumb-arrow") ?? "elbow"] ?? "elbow",
        objectsSnapModeEnabled: true,
      },
      scrollToContent: true,
      libraryItems: loadLibrary(),
    }),
    []
  );

  return (
    <Excalidraw
      initialData={initialData as any}
      theme={props.theme}
      excalidrawAPI={props.onApi}
      renderTopRightUI={props.topRight}
      UIOptions={{ canvasActions: { loadScene: false, saveToActiveFile: false, export: false, saveAsImage: true } }}
      onLibraryChange={(items) => {
        try {
          localStorage.setItem(LIB_KEY, JSON.stringify(items));
        } catch {}
      }}
      onChange={(elements, appState, files) => {
        onChangeRef.current(elements, files as any, appState.viewBackgroundColor);
        const sel = Object.keys(appState.selectedElementIds).filter((k) => appState.selectedElementIds[k]);
        let id: string | null = null;
        if (sel.length === 1) {
          const el: any = elements.find((e) => e.id === sel[0]);
          id = el?.customData?.diagramId ?? null;
        }
        if (id !== lastSel.current) {
          lastSel.current = id;
          selRef.current(id);
        }
      }}
    >
      <MainMenu>
        <MainMenu.DefaultItems.SaveAsImage />
        <MainMenu.DefaultItems.SearchMenu />
        <MainMenu.DefaultItems.Help />
        <MainMenu.DefaultItems.ClearCanvas />
        <MainMenu.Separator />
        <MainMenu.DefaultItems.ChangeCanvasBackground />
      </MainMenu>
      <WelcomeScreen>
        <WelcomeScreen.Hints.ToolbarHint />
        <WelcomeScreen.Hints.HelpHint />
        <WelcomeScreen.Center>
          <WelcomeScreen.Center.Heading>Infinite canvas — draw, sketch, or add a diagram as code.</WelcomeScreen.Center.Heading>
        </WelcomeScreen.Center>
      </WelcomeScreen>
    </Excalidraw>
  );
});
