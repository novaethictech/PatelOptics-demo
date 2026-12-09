import { useLayoutEffect, useRef } from 'react';

let lockCount = 0;
let restorePage: (() => void) | undefined;

// Every open dialog owns one lock, including a confirmation above another dialog.
function lockPage() {
  if (lockCount++ === 0) {
    const body = document.body;
    const root = document.documentElement;
    const x = window.scrollX, y = window.scrollY;
    const previous = { position: body.style.position, top: body.style.top, left: body.style.left,
      width: body.style.width, overflow: body.style.overflow, rootOverflow: root.style.overflow };
    body.style.position = 'fixed';
    body.style.top = `-${y}px`;
    body.style.left = `-${x}px`;
    body.style.width = '100%';
    body.style.overflow = 'hidden';
    root.style.overflow = 'hidden';
    root.classList.add('overlay-open');
    restorePage = () => {
      Object.assign(body.style, { position: previous.position, top: previous.top, left: previous.left,
        width: previous.width, overflow: previous.overflow });
      root.style.overflow = previous.rootOverflow;
      root.classList.remove('overlay-open');
      window.scrollTo({ left: x, top: y, behavior: 'instant' });
    };
  }
  let released = false;
  return () => {
    if (released) return;
    released = true;
    if (--lockCount === 0) { restorePage?.(); restorePage = undefined; }
  };
}

export function useModalDialog(returnFocus?: () => HTMLElement | null | undefined) {
  const ref = useRef<HTMLDialogElement>(null);
  const focusDestination = useRef(returnFocus);
  focusDestination.current = returnFocus;
  useLayoutEffect(() => {
    const dialog = ref.current!;
    const active = document.activeElement as HTMLElement | null;
    // Native modal dialogs make the rest of the page inert and trap focus.
    dialog.showModal();
    dialog.querySelector<HTMLElement>('[data-dialog-autofocus]:not(:disabled)')?.focus();
    const unlock = lockPage();
    return () => {
      dialog.close();
      unlock();
      const destination = focusDestination.current?.() || active;
      if (destination?.isConnected) destination.focus({ preventScroll: true });
    };
  }, []);
  return ref;
}
