import { useEffect, useState } from 'react';

/** Routage par fragment : pas de dependance, et l'URL reste partageable. */
export function useRoute(): [string, (to: string) => void] {
  const read = () => window.location.hash.replace(/^#\/?/, '') || 'mots-cles';
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const on = () => setRoute(read());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  const go = (to: string) => {
    window.location.hash = `/${to}`;
  };
  return [route, go];
}
