import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { routeTitle } from '../services/navigation';

export default function RouteOrientation() {
  const { pathname } = useLocation();
  useEffect(() => {
    document.title = `${routeTitle(pathname)} · Patel Optics - Demo`;
    let finished = false;
    const focus = () => {
      if (finished) return;
      if (document.querySelector('dialog[open]')) { finished = true; observer.disconnect(); return; }
      if (document.querySelector('[data-route-loading]')) return;
      const target = document.querySelector<HTMLElement>('[data-route-autofocus]')
        || document.querySelector<HTMLElement>('#main-content h1, .empty-state h1')
        || document.querySelector<HTMLElement>('#main-content, .print-page, .label-print-page');
      if (target?.getClientRects().length) { if (!target.matches('input, select, textarea, button, a[href], [tabindex]')) target.tabIndex = -1; target.focus({ preventScroll: true }); finished = true; observer.disconnect(); }
    };
    const observer = new MutationObserver(focus);
    observer.observe(document.body, { childList: true, subtree: true });
    const frame = requestAnimationFrame(focus);
    return () => { cancelAnimationFrame(frame); observer.disconnect(); };
  }, [pathname]);
  return null;
}
