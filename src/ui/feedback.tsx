import { Check, TriangleAlert, X } from 'lucide-react';
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { Art, Button, IconButton, cx } from './basics.tsx';

// --- Dialog, on the native element for focus trapping and Escape
export function Modal({ title, art, onClose, onSubmit, footer, narrow, children }: { title: string; art?: string; onClose: () => void; onSubmit?: () => void; footer?: ReactNode; narrow?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const down = useRef(false);
  useEffect(() => {
    const d = ref.current!;
    const before = document.activeElement as HTMLElement | null;
    if (!d.open) d.showModal();
    document.body.style.overflow = 'hidden';
    return () => {
      d.close();
      if (!document.querySelector('dialog[open]')) document.body.style.overflow = '';
      before?.focus?.();
    };
  }, []);
  const inner = (
    <>
      <header className="modal-head">
        {art && <Art name={art} />}
        <h2>{title}</h2>
        <IconButton label="Close" small flat onClick={onClose}><X size={20} /></IconButton>
      </header>
      <div className="modal-body">{children}</div>
      {footer && <footer className="modal-foot">{footer}</footer>}
    </>
  );
  return (
    <dialog
      ref={ref} className={cx('modal', narrow && 'narrow')} aria-label={title}
      onCancel={(e) => { if (e.target === ref.current) { e.preventDefault(); onClose(); } }}
      // Close on a click that starts and ends on the backdrop, not on a text selection dragged out of a field.
      onMouseDown={(e) => { down.current = e.target === ref.current; }}
      onClick={(e) => { if (down.current && e.target === ref.current) onClose(); }}
    >
      {onSubmit ? <form noValidate onSubmit={(e: FormEvent) => { e.preventDefault(); e.stopPropagation(); onSubmit(); }}>{inner}</form> : inner}
    </dialog>
  );
}

// --- Confirmation
interface Ask { title: string; body?: ReactNode; confirm: string; art?: string; danger?: boolean; alt?: string }
type Answer = 'yes' | 'alt' | null;
const ConfirmContext = createContext<(a: Ask) => Promise<Answer>>(async () => null);
export const useConfirm = () => useContext(ConfirmContext);

// --- Toasts
interface ToastItem { id: number; text: string; kind: 'good' | 'bad'; action?: { label: string; run: () => void } }
type ShowToast = (text: string, kind?: 'good' | 'bad', action?: ToastItem['action']) => void;
const ToastContext = createContext<ShowToast>(() => {});
export const useToast = () => useContext(ToastContext);

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [ask, setAsk] = useState<(Ask & { done: (a: Answer) => void }) | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const next = useRef(1);
  const layer = useRef<HTMLDivElement>(null);

  const confirm = useCallback((a: Ask) => new Promise<Answer>((done) => setAsk({ ...a, done })), []);
  const drop = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const toast = useCallback<ShowToast>((text, kind = 'good', action) => {
    const id = next.current++;
    setToasts((t) => [...t.slice(-2), { id, text, kind, action }]);
    setTimeout(() => drop(id), kind === 'bad' || action ? 7000 : 3600);
  }, [drop]);
  // A popover sits in the top layer, so messages stay visible above open dialogs.
  useEffect(() => {
    const el = layer.current;
    if (!el?.showPopover) return;
    if (el.matches(':popover-open')) el.hidePopover();
    if (toasts.length) el.showPopover();
  }, [toasts]);
  const answer = (a: Answer) => { ask?.done(a); setAsk(null); };

  return (
    <ToastContext value={toast}>
      <ConfirmContext value={confirm}>
        {children}
        {ask && (
          <Modal title={ask.title} narrow art={ask.art ?? 'ribbon'} onClose={() => answer(null)} footer={
            <>
              <Button onClick={() => answer(null)}>Cancel</Button>
              {ask.alt && <Button kind="danger" onClick={() => answer('alt')}>{ask.alt}</Button>}
              <Button kind={ask.danger === false || ask.alt ? 'primary' : 'danger'} onClick={() => answer('yes')}>{ask.confirm}</Button>
            </>
          }>
            <div className="muted">{ask.body}</div>
          </Modal>
        )}
        <div ref={layer} popover="manual" className="toasts" role="status" aria-live="polite">
          {toasts.map((t) => (
            <div key={t.id} className="toast">
              <span className={cx('tile', t.kind === 'bad' ? 't-pink' : 't-mint')}>{t.kind === 'bad' ? <TriangleAlert size={16} /> : <Check size={17} strokeWidth={3} />}</span>
              <span>{t.text}</span>
              {t.action && <button type="button" className="text-btn" onClick={() => { t.action!.run(); drop(t.id); }}>{t.action.label}</button>}
              <IconButton label="Dismiss" small flat onClick={() => drop(t.id)}><X size={16} /></IconButton>
            </div>
          ))}
        </div>
      </ConfirmContext>
    </ToastContext>
  );
}
