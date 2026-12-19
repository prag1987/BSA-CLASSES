import { useEffect, useState } from 'react';

// Hash routing so the app works on static hosting (GitHub Pages) without server rewrites.
export function useRoute() {
  const read = () => window.location.hash.replace(/^#\/?/, '') || 'welcome';
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const on = () => {
      setRoute(read());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}

export function go(route: string) {
  window.location.hash = '/' + route;
}
