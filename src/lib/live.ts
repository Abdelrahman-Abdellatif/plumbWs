import { liveQuery } from "dexie";
import { useEffect, useState } from "react";

/** Re-runs the query whenever the database tables it reads change. */
export function useLive<T>(query: () => Promise<T>, deps: any[], initial: T): T {
  const [v, setV] = useState<T>(initial);
  useEffect(() => {
    const sub = liveQuery(query).subscribe({ next: setV, error: (e) => console.error(e) });
    return () => sub.unsubscribe();
  }, deps);
  return v;
}
