import { useEffect, useRef, useSyncExternalStore } from 'react';
import { motionDisabled, subscribeMotion, whenVisible } from '../services/motion';

export const useReducedMotion = () => useSyncExternalStore(subscribeMotion, motionDisabled, () => true);

/** Decorative reveal only: content, focus and clicks are available immediately. */
export function useSurfaceReveal<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    return whenVisible(element, () => { element.dataset.revealed = 'true'; });
  }, []);
  return ref;
}
