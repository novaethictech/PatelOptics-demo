import { useEffect, type ReactNode } from 'react';
import { useModalDialog } from '../../hooks/useModalDialog';

export default function NavigationDrawer({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  const ref = useModalDialog();
  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 901px)');
    const resize = () => { if (desktop.matches) onClose(); };
    desktop.addEventListener('change', resize);
    return () => desktop.removeEventListener('change', resize);
  }, [onClose]);
  return <dialog ref={ref} className="navigation-drawer" aria-label="Navigation menu"
    onCancel={event => { event.preventDefault(); onClose(); }}
    onClick={event => {
      if (event.target !== ref.current) return;
      const box = ref.current!.getBoundingClientRect();
      if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) onClose();
    }}><aside className="sidebar is-open">{children}</aside></dialog>;
}
