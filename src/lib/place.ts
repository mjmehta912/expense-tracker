import { useEffect, useLayoutEffect, useState } from 'react';

/** The page in the address. A new page opens at the top; going back, by the browser or by the arrow on the page, returns to where you were. */
export function usePlace() {
  const [place, setPlace] = useState(() => ({ hash: read(), y: 0 }));
  useEffect(() => {
    history.scrollRestoration = 'manual';
    // Each step in the browser's history gets a mark, so a step seen before is known to be a return.
    const seen = new Map<string, number>(), last = new Map<string, number>();
    const mark = () => { const at = history.state?.at ?? crypto.randomUUID(); if (!history.state?.at) history.replaceState({ ...history.state, at }, ''); return at as string; };
    let at = mark(), hash = read();
    const f = () => {
      seen.set(at, scrollY); last.set(hash, scrollY);
      const from = hash, back = history.state?.at; at = mark(); hash = read();
      setPlace({ hash, y: (back ? seen.get(at) : from.startsWith(hash + '?') ? last.get(hash) : 0) ?? 0 });
    };
    addEventListener('hashchange', f); return () => removeEventListener('hashchange', f);
  }, []);
  // Once the page is drawn, so it is tall enough to scroll.
  useLayoutEffect(() => { scrollTo(0, place.y); }, [place]);
  return place.hash;
}
const read = () => location.hash.slice(1) || 'home';
