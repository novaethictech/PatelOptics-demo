/** Pick a control in the requested visual direction; horizontal moves stay in the current section. */
export function arrowFocus(target: HTMLElement, fields: HTMLElement[], key: string): HTMLElement | undefined {
  const box = target.getBoundingClientRect(), horizontal = key === 'ArrowLeft' || key === 'ArrowRight';
  const sign = key === 'ArrowLeft' || key === 'ArrowUp' ? -1 : 1;
  const section = target.closest('section, fieldset, .form-grid, .form-actions, .card, form');
  const x = box.left + box.width / 2, y = box.top + box.height / 2;
  return fields.filter(node => node !== target && (!horizontal || !section || section.contains(node))).map(node => {
    const next = node.getBoundingClientRect(), dx = next.left + next.width / 2 - x, dy = next.top + next.height / 2 - y;
    const primary = horizontal ? dx : dy, secondary = horizontal ? dy : dx;
    const sameRow = Math.min(box.bottom, next.bottom) > Math.max(box.top, next.top);
    return { node, valid: primary * sign > 2 && (!horizontal || sameRow), score: Math.abs(primary) + Math.abs(secondary) * 2 };
  }).filter(item => item.valid).sort((a, b) => a.score - b.score)[0]?.node;
}
