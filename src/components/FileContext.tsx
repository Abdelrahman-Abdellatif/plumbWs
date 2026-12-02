import { createContext, useContext } from "react";
import type { Diagram, DiagramType } from "../lib/db";

export interface FileCtxValue {
  fileId: string;
  projectId?: string | null;
  diagrams: Diagram[];
  dark: boolean;
  openDiagram: (id: string) => void;
  /** Creates a diagram; `target` says where to insert it. Returns the new id. */
  createDiagram: (type: DiagramType, target: "doc" | "canvas" | "none", code?: string) => string;
  askNewDiagram: (target: "doc" | "canvas") => void;
  showOnCanvas: (id: string) => void;
}

export const FileCtx = createContext<FileCtxValue | null>(null);
export const useFileCtx = () => useContext(FileCtx)!;
