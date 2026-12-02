import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { useRoute } from "./lib/router";
import { DialogHost } from "./components/ui";
import Dashboard from "./pages/Dashboard";
import { CommandPalette } from "./components/CommandPalette";
import { DiagramGuide } from "./components/DiagramGuide";
import { SyncReconnectBanner } from "./components/SyncDialog";
import { DesktopWelcome } from "./components/DesktopWelcome";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { initSync } from "./lib/sync";
import { toast } from "./components/ui";
import type { DiagramType } from "./lib/db";

const FileEditor = lazy(() => import("./pages/FileEditor"));

export default function App() {
  const route = useRoute();
  const [palette, setPalette] = useState(false);
  const [guide, setGuide] = useState<{ type?: DiagramType } | null>(null);
  const [syncVersion, setSyncVersion] = useState(0);
  const routeRef = useRef(route);
  routeRef.current = route;

  useEffect(() => {
    initSync().catch(console.error);
    const on = (e: Event) => {
      const d = (e as CustomEvent).detail ?? {};
      toast(d.from === "mcp-server" ? "Updated by your AI assistant (PlumbWS MCP)" : "Updated with newer work from your sync folder");
      // reopen the current file only if its content changed
      if (!Array.isArray(d.files) || d.files.includes((routeRef.current as any).id)) setSyncVersion((v) => v + 1);
    };
    const reload = () => setSyncVersion((v) => v + 1);
    window.addEventListener("plumb:synced", on);
    window.addEventListener("plumb:reload", reload);
    return () => {
      window.removeEventListener("plumb:synced", on);
      window.removeEventListener("plumb:reload", reload);
    };
  }, []);

  useEffect(() => {
    const on = (e: Event) => setGuide({ type: (e as CustomEvent).detail });
    window.addEventListener("plumb:guide", on);
    return () => window.removeEventListener("plumb:guide", on);
  }, []);

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPalette((p) => !p);
      }
    };
    window.addEventListener("keydown", on, true);
    return () => window.removeEventListener("keydown", on, true);
  }, []);

  return (
    <>
      <ErrorBoundary key={location.hash}>
        {route.page === "file" ? (
          <Suspense fallback={<div className="empty">Loading…</div>}>
            <FileEditor key={route.id + ":" + syncVersion} id={route.id} />
          </Suspense>
        ) : (
          <Dashboard route={route} />
        )}
      </ErrorBoundary>
      {palette && <CommandPalette onClose={() => setPalette(false)} />}
      {guide && <DiagramGuide initialType={guide.type} onClose={() => setGuide(null)} />}
      <SyncReconnectBanner />
      <DesktopWelcome />
      <DialogHost />
    </>
  );
}
