import { useEffect } from 'react';
import { useAnimate } from 'framer-motion/mini';

/** A short WAAPI entrance. Never remounts routes, touches data, or runs an idle loop. */
export function useEntrance<T extends HTMLElement>(identity: string) {
  const [scope, animate] = useAnimate<T>();
  useEffect(() => {
    const node = scope.current;
    if (!node) return;
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    const controls = preference.matches ? null : animate(node,
      { opacity: [.55, 1], transform: ['translateY(8px)', 'none'] },
      { duration: .32, ease: [.2, .7, .2, 1] });
    const finish = () => {
      controls?.stop();
      node.style.removeProperty('opacity'); node.style.removeProperty('transform');
    };
    preference.addEventListener('change', finish);
    return () => { finish(); preference.removeEventListener('change', finish); };
  }, [identity, scope, animate]);
  return scope;
}
