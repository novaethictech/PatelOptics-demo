import { useEffect, useRef } from 'react';
import { animateProgress, whenVisible } from '../services/motion';
import { money, number } from '../utils/format';

/** Animate first reveal only. Filtering and ledger updates always show the new exact value. */
export default function AnimatedNumber({ value, monetary = false, percent = false }: { value: number; monetary?: boolean; percent?: boolean }) {
  const ref = useRef<HTMLSpanElement>(null), revealed = useRef(false);
  const finite = Number.isFinite(value) ? value : 0;
  const formatted = monetary ? money(finite) : percent ? `${Math.round(finite)}%` : number(finite);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    element.textContent = formatted;
    if (revealed.current) return;
    let cancel = () => {};
    const stopObserving = whenVisible(element, () => {
      revealed.current = true;
      cancel = animateProgress(progress => {
        const next = progress === 1 ? finite : finite * progress;
        element.textContent = monetary ? money(next) : percent ? `${Math.round(next)}%` : number(Math.round(next));
      });
    });
    return () => { stopObserving(); cancel(); };
  }, [finite, monetary, percent, formatted]);
  return <span className="animated-number" aria-label={formatted}><span ref={ref} className="number-visual" aria-hidden="true">{formatted}</span><span className="sr-only number-accessible">{formatted}</span><span className="number-print" aria-hidden="true">{formatted}</span></span>;
}
