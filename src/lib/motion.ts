import { useEffect, useRef, useState } from 'react';

/** Respecte le reglage systeme : qui demande moins d'animation n'en a aucune. */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(
    () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  useEffect(() => {
    const mq = matchMedia('(prefers-reduced-motion: reduce)');
    const on = () => setReduced(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return reduced;
}

/** Passe a vrai juste apres le montage : laisse une transition CSS partir de zero. */
export function useReveal(key: unknown): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    setOn(false);
    const id = requestAnimationFrame(() => requestAnimationFrame(() => setOn(true)));
    return () => cancelAnimationFrame(id);
  }, [key]);
  return on;
}

const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);

/** Fait monter un nombre jusqu'a sa valeur. Les paliers de Google Ads
    sont ronds : on arrondit pendant la montee pour eviter le clignotement. */
export function useCountUp(target: number | null, ms = 700): number | null {
  const reduced = useReducedMotion();
  const [n, setN] = useState<number | null>(target);
  const raf = useRef(0);

  useEffect(() => {
    if (target == null) { setN(null); return; }
    if (reduced) { setN(target); return; }
    const t0 = performance.now();
    const step = (now: number) => {
      const p = Math.min((now - t0) / ms, 1);
      setN(Math.round(target * easeOut(p)));
      if (p < 1) raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf.current);
  }, [target, ms, reduced]);

  return n;
}
