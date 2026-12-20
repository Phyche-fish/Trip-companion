import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
/** A slide-up panel on the native dialog, which handles focus and Escape. */
export function Sheet({ title, onClose, children, footer, action }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; action?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); return () => d?.close(); }, []);
  return (
    <dialog ref={ref} className="sheet" aria-label={title} onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      <div className="sheet-in">
        <div className="sheet-head"><h2 tabIndex={-1} autoFocus>{title}</h2>{action}<button type="button" className="icon-btn" onClick={onClose} aria-label="Close"><X size={22} /></button></div>
        <div className="sheet-body">{children}</div>
        {footer && <div className="sheet-foot">{footer}</div>}
      </div>
    </dialog>
  );
}
