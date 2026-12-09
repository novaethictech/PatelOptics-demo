import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { shortcutFor, validShortcutEvent } from '../services/shortcuts';
import { toast } from './ui';

export default function KeyboardShortcuts() {
  const navigate = useNavigate(), location = useLocation();

  useEffect(() => {
    const reset = () => {};
    const handler = (event: KeyboardEvent) => {
      if (!validShortcutEvent(event)) return;
      if (document.querySelector('dialog[open]')) { reset(); return; }
      const shortcut = shortcutFor(event);
      if (!shortcut) return;
      const editing = event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])');
      if (editing && !event.altKey && shortcut.action !== 'scan-bill' && shortcut.action !== 'orders-search' && shortcut.path !== '/quick-billing' && !(shortcut.path === '/billing' && event.key === '.')) return;
      event.preventDefault();
      if (shortcut.path === '/quick-billing' && location.pathname === '/quick-billing') document.querySelector<HTMLInputElement>('[data-quick-name]')?.focus();
      else if (shortcut.action === 'scan-bill') navigate(shortcut.path!, { state: { scanSession: crypto.randomUUID() } });
      else if (shortcut.action === 'orders-search') {
        const search = location.pathname === shortcut.path ? document.querySelector<HTMLInputElement>('.orders-search input') : null;
        if (search) { search.focus({ preventScroll: true }); search.select(); search.scrollIntoView({ block: 'center' }); }
        else navigate(shortcut.path!, { state: { ordersSearch: true } });
      }
      else if (shortcut.action === 'share-bill') {
        const share = document.querySelector<HTMLButtonElement>('[data-share-bill]');
        if (share && !share.disabled) share.click(); else toast('Open a completed bill to preview its sample message.');
      } else if (shortcut.action) {
        if (document.querySelector('.app-shell')) window.dispatchEvent(new CustomEvent('patel:workspace-action', { detail: shortcut.action }));
        else navigate('/?panel=' + shortcut.action);
      } else if (shortcut.path) navigate(shortcut.path);
    };
    window.addEventListener('keydown', handler); window.addEventListener('blur', reset);
    return () => { window.removeEventListener('keydown', handler); window.removeEventListener('blur', reset); };
  }, [navigate, location.pathname, location.search]);
  return null;
}
