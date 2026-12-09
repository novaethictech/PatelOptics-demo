import { useEffect } from 'react';

/** Keep browser form-history popups separate from the app's own searchable suggestions. */
export function useBrowserAutofill() {
  useEffect(() => {
    const apply = (node: Element) => {
      const elements = [node, ...node.querySelectorAll('form,input,textarea')];
      for (const element of elements) {
        if (element instanceof HTMLFormElement) element.autocomplete = 'off';
        if (element instanceof HTMLTextAreaElement || element instanceof HTMLInputElement && !['password', 'file', 'hidden'].includes(element.type)) {
          element.autocomplete = 'off';
          element.setAttribute('data-lpignore', 'true'); element.setAttribute('data-1p-ignore', 'true'); element.setAttribute('data-bwignore', 'true');
        }
      }
    };
    apply(document.body);
    const observer = new MutationObserver(entries => { for (const entry of entries) for (const node of entry.addedNodes) if (node instanceof Element) apply(node); });
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);
}
