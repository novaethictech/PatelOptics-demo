import { useEffect } from 'react';
import { focusBillingField, scrollBillingSection } from '../services/billingFocus';
import { arrowFocus } from '../services/arrowFocus';

const selector = 'input:not([type="hidden"]), select, textarea, button, a[href], [tabindex="0"]';
const available = (node: HTMLElement) => node.tabIndex >= 0 && !node.matches(':disabled, [readonly]') && node.getClientRects().length > 0 && !node.closest('[inert], [aria-hidden="true"]');

/** Fallback navigation. Form-specific handlers and native editing always get first refusal. */
export function useWorkspaceKeyboard() {
  useEffect(() => {
    const handle = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || event.repeat || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
      const target = event.target;
      if (!(target instanceof HTMLElement) || target.isContentEditable || target.closest('[data-keyboard-native], .sidebar, .mobile-nav, .navigation-drawer')) return;
      const dialogs = [...document.querySelectorAll<HTMLDialogElement>('dialog[open]')];
      const scope = dialogs.at(-1)?.querySelector<HTMLElement>('.modal-body') || document.getElementById('main-content');
      if (!scope?.contains(target)) return;
      const input = target instanceof HTMLInputElement;
      const textarea = target instanceof HTMLTextAreaElement;
      const vertical = event.key === 'ArrowUp' || event.key === 'ArrowDown';
      if ((target instanceof HTMLSelectElement || input && ['date', 'time', 'range', 'checkbox', 'radio', 'file', 'color'].includes(target.type)) && !vertical) return;
      if (textarea && target.closest('.order-message-form, .order-template-form, .whatsapp-form, [data-keyboard-multiline]')) return;
      if (target.getAttribute('aria-expanded') === 'true') return;
      const enter = event.key === 'Enter';
      if (!enter && !event.key.startsWith('Arrow')) return;
      if (enter && !input && !textarea) return; // Buttons/links keep their native activation.
      if ((input || textarea) && ['ArrowLeft', 'ArrowRight'].includes(event.key) && (target.selectionStart !== target.selectionEnd || target.selectionStart !== (event.key === 'ArrowLeft' ? 0 : target.value.length))) return;
      if (textarea && !target.closest('.billing-workbench') && ['ArrowUp', 'ArrowDown'].includes(event.key) && (target.selectionStart !== target.selectionEnd || target.selectionStart !== (event.key === 'ArrowUp' ? 0 : target.value.length))) return;
      if (enter && (input || textarea) && !target.checkValidity()) { event.preventDefault(); target.reportValidity(); return; }
      const form = target.closest('form');
      const localScope = enter && form ? form : scope;
      const billing = !dialogs.length && vertical ? target.closest<HTMLElement>('.billing-workbench') : null;
      const fields = [...(billing || localScope).querySelectorAll<HTMLElement>(selector)].filter(node =>
        (billing ? node.tabIndex >= 0 && !node.matches(':disabled') && node.getClientRects().length > 0 && !node.closest('[inert], [aria-hidden="true"]') && (!node.matches('input[type="radio"]') || (node as HTMLInputElement).checked) : available(node) && !node.matches('.billing-dropdown-toggle, [data-dismiss], .modal-header button'))
        && (!dialogs.length || node.closest('dialog') === dialogs.at(-1)));
      const index = fields.indexOf(target);
      if (index < 0) return;
      let next: HTMLElement | undefined;
      if (enter) next = fields.slice(index + 1).find(node => node.matches('input, select, textarea, button[type="submit"], [data-entry-action]'));
      else if (billing) next = fields[index + (event.key === 'ArrowUp' ? -1 : 1)];
      else {
        next = arrowFocus(target, fields, event.key);
      }
      if (next) { event.preventDefault(); focusBillingField(next); }
      else if (billing) event.preventDefault();
    };
    const reveal = (event: FocusEvent) => {
      const field = event.target;
      if (field instanceof HTMLElement && field.closest('#main-content, dialog')) requestAnimationFrame(() => { if (document.activeElement === field) scrollBillingSection(field); });
    };
    window.addEventListener('keydown', handle);
    document.addEventListener('focusin', reveal);
    return () => { window.removeEventListener('keydown', handle); document.removeEventListener('focusin', reveal); };
  }, []);
}
