import { useEffect, useState } from "react";

export type Route =
  | { page: "dashboard"; view: "all" | "favorites" | "archive" | "recent" | "study" | "courses" | "boards" | "graph" | "projects" }
  | { page: "project"; id: string }
  | { page: "course"; id: string }
  | { page: "board"; id: string }
  | { page: "folder"; id: string }
  | { page: "file"; id: string };

export function parseHash(hash: string): Route {
  const h = hash.replace(/^#\/?/, "");
  const [a, b] = h.split("/");
  if (a === "file" && b) return { page: "file", id: b };
  if (a === "folder" && b) return { page: "folder", id: b };
  if (a === "course" && b) return { page: "course", id: b };
  if (a === "project" && b) return { page: "project", id: b };
  if (a === "board" && b) return { page: "board", id: b };
  if (["favorites", "archive", "recent", "study", "courses", "boards", "graph", "projects"].includes(a)) return { page: "dashboard", view: a as any };
  return { page: "dashboard", view: "all" };
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseHash(location.hash));
  useEffect(() => {
    const on = () => setRoute(parseHash(location.hash));
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return route;
}

export const go = (path: string) => {
  location.hash = path;
};
