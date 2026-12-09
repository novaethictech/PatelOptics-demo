import type { KeyboardEvent } from 'react';
import { arrowFocus } from './arrowFocus';

/** Show the active section above the sticky total/footer, including on a small screen. */
export function scrollBillingSection(field: HTMLElement) {
  if (!field.isConnected || !field.getClientRects().length) return;
  const group = field.closest<HTMLElement>('.billing-choices, .billing-discount-row, .billing-delivery-field, .field, .form-actions') || field;
  const dialog = field.closest('dialog');
  if (dialog) {
    const target = group.offsetHeight < dialog.clientHeight / 2 ? group : field.closest<HTMLElement>('label') || field;
    target.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    const box = dialog.getBoundingClientRect(), header = dialog.querySelector<HTMLElement>('.modal-header');
    const top = Math.max(box.top, header?.getBoundingClientRect().bottom || box.top) + 12;
    let bottom = Math.min(box.bottom, window.visualViewport?.height || window.innerHeight) - 12;
    dialog.querySelectorAll<HTMLElement>('.form-actions').forEach(actions => {
      const rect = actions.getBoundingClientRect();
      if (!actions.contains(field) && getComputedStyle(actions).position === 'sticky' && rect.top > top && rect.top < bottom) bottom = rect.top - 12;
    });
    const rect = target.getBoundingClientRect();
    if (rect.top < top) dialog.scrollBy({ top: rect.top - top, behavior: 'instant' });
    else if (rect.bottom > bottom) dialog.scrollBy({ top: rect.bottom - bottom, behavior: 'instant' });
    return;
  }
  const bounds = () => {
    const viewport = window.visualViewport;
    let top = (viewport?.offsetTop || 0) + 12;
    let bottom = (viewport?.offsetTop || 0) + (viewport?.height || window.innerHeight) - 12;
    const header = document.querySelector<HTMLElement>('.topbar');
    if (header && ['fixed', 'sticky'].includes(getComputedStyle(header).position)) top = Math.max(top, header.getBoundingClientRect().bottom + 12);
    document.querySelectorAll<HTMLElement>('.billing-checkout-actions, .status-bar, .mobile-nav').forEach(element => {
      const rect = element.getBoundingClientRect();
      if (element.getClientRects().length && ['fixed', 'sticky'].includes(getComputedStyle(element).position) && rect.top > top && rect.top < bottom) bottom = rect.top - 12;
    });
    return { top, bottom: Math.max(top + 48, bottom) };
  };
  const section = group;
  const visible = bounds(), rect = section.getBoundingClientRect();
  if (rect.top < visible.top || rect.bottom > visible.bottom) {
    const gap = Math.max(0, (visible.bottom - visible.top - rect.height) / 3);
    window.scrollBy({ top: rect.top - visible.top - gap, behavior: 'instant' });
  }
  // A tall section or an open mobile keyboard may leave room for only the active control.
  const current = bounds(), control = (field.matches('input[type=radio]') ? field.closest('label') || field : field).getBoundingClientRect();
  if (control.top < current.top || control.bottom > current.bottom) window.scrollBy({ top: control.top - (current.top + Math.max(0, (current.bottom - current.top - control.height) / 2)), behavior: 'instant' });
}

export function focusBillingField(field: HTMLElement | null | undefined) {
  if (!field) return;
  field.focus({ preventScroll: true });
  scrollBillingSection(field);
}

/** Native Tab remains available. Enter advances valid fields and submits only at the last field. */
export function moveBillingFocus(event: KeyboardEvent<HTMLElement>) {
  if (event.defaultPrevented || event.nativeEvent.isComposing || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
  const input = event.target;
  if (!(input instanceof HTMLInputElement || input instanceof HTMLSelectElement || input instanceof HTMLTextAreaElement) || !(input.hasAttribute('data-entry-field') || input.hasAttribute('data-entry-choice'))) return;
  if (event.key === 'Enter' && event.repeat) { event.preventDefault(); return; }
  if (!['Enter', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
  const route = event.key === 'Enter' ? input.dataset.entryNext : event.key === 'ArrowUp' ? input.dataset.entryUp : undefined;
  if (route) {
    event.preventDefault();
    if (event.key === 'Enter' && !input.checkValidity()) { input.reportValidity(); return; }
    focusBillingField(event.currentTarget.querySelector<HTMLElement>(route));
    return;
  }
  // Billing Up/Down follows the complete Tab sequence, including action buttons.
  // Let the workspace handler do this instead of jumping between form fields.
  if (['ArrowUp', 'ArrowDown'].includes(event.key) && input.closest('.billing-workbench')) return;
  const fields = [...event.currentTarget.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>('[data-entry-field], input[data-entry-choice]:checked')].filter(field => !field.disabled && !('readOnly' in field && field.readOnly) && field.getClientRects().length && field.closest('form') === input.closest('form'));
  const index = fields.indexOf(input);
  if (index < 0) return;
  if (event.key === 'Enter') {
    if (!input.checkValidity()) { event.preventDefault(); input.reportValidity(); return; }
  } else {
    if (input instanceof HTMLSelectElement || input instanceof HTMLTextAreaElement || input instanceof HTMLInputElement && input.type === 'radio') return;
    if (input.list && ['ArrowUp', 'ArrowDown'].includes(event.key)) return;
    if (['ArrowLeft', 'ArrowRight'].includes(event.key) && input.selectionStart !== null && (input.selectionStart !== input.selectionEnd || (event.key === 'ArrowRight' && input.selectionEnd !== input.value.length) || (event.key === 'ArrowLeft' && input.selectionStart !== 0))) return;
  }
  const next = event.key === 'Enter' ? fields[index + 1] : arrowFocus(input, fields, event.key);
  if (next) { event.preventDefault(); focusBillingField(next); }
  else if (event.key === 'Enter') {
    const nextSection = event.currentTarget.dataset.entryNext;
    if (nextSection) { event.preventDefault(); focusBillingField(document.querySelector<HTMLElement>(nextSection)); return; }
    const form = input.closest('form');
    const focusSubmit = event.currentTarget.hasAttribute('data-entry-focus-submit');
    if (focusSubmit && form) { event.preventDefault(); focusBillingField(form.querySelector<HTMLButtonElement>('button[type="submit"]:not(:disabled)')); return; }
    // A suggestion can update the last field on this same Enter event.
    // Submit after React commits that value, using the current form handler.
    if (form) { event.preventDefault(); requestAnimationFrame(() => { if (form.isConnected) form.requestSubmit(); }); }
  }
}

export function focusFrameLens(id: string) {
  const picker = document.querySelector<HTMLElement>(`[data-lens-frame="${CSS.escape(id)}"]`);
  const input = picker?.querySelector<HTMLInputElement>('[data-entry-field]');
  if (input) focusBillingField(input);
  else picker?.querySelector<HTMLButtonElement>('[data-open-lens]')?.click();
}
