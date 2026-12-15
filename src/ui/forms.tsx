import { Camera, Search, Trash2, X } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import type { CSSProperties, HTMLAttributes, ReactNode } from 'react';
import { MONTHS } from '../../shared/dates.ts';
import { symbolOf } from '../../shared/money.ts';
import { AVATAR_LABELS, USER_AVATARS } from '../../shared/options.ts';
import { ApiError, imageUrl, uploadPhoto } from '../lib/api.ts';
import { Avatar, Button, IconButton, cx } from './basics.tsx';

interface FieldProps { label: ReactNode; hint?: ReactNode; error?: string; full?: boolean; children: (a: { id: string; 'aria-invalid'?: boolean; 'aria-describedby'?: string }) => ReactNode }
export function Field({ label, hint, error, full, children }: FieldProps) {
  const id = useId();
  const note = error || hint ? `${id}-n` : undefined;
  return (
    <div className={cx('field', full && 'full')}>
      <label htmlFor={id}>{label}</label>
      {children({ id, 'aria-invalid': error ? true : undefined, 'aria-describedby': note })}
      {error ? <span id={note} className="err">{error}</span> : hint ? <span id={note} className="hint">{hint}</span> : null}
    </div>
  );
}

interface TextProps { label: ReactNode; value: string; onChange: (v: string) => void; hint?: ReactNode; error?: string; full?: boolean; placeholder?: string; type?: string; autoFocus?: boolean; autoComplete?: string; maxLength?: number; inputMode?: HTMLAttributes<HTMLInputElement>['inputMode'] }
export const TextField = ({ label, hint, error, full, onChange, ...rest }: TextProps) => (
  <Field {...{ label, hint, error, full }}>{(a) => <input className="input" type="text" {...a} {...rest} onChange={(e) => onChange(e.target.value)} />}</Field>
);
export const AreaField = ({ label, hint, error, full, onChange, rows, ...rest }: TextProps & { rows?: number }) => (
  <Field {...{ label, hint, error, full }}>{(a) => <textarea className="input" rows={rows} {...a} value={rest.value} placeholder={rest.placeholder} maxLength={rest.maxLength} autoFocus={rest.autoFocus} onChange={(e) => onChange(e.target.value)} />}</Field>
);
export const DateField = ({ label, hint, error, full, value, onChange, min }: { label: ReactNode; hint?: ReactNode; error?: string; full?: boolean; value: string | null; onChange: (v: string | null) => void; min?: string }) => (
  <Field {...{ label, hint, error, full }}>{(a) => <input className="input" type="date" min={min} {...a} value={value ?? ''} onChange={(e) => onChange(e.target.value || null)} />}</Field>
);
export function SelectField<T extends string>({ label, hint, error, full, value, onChange, options, empty }: { label: ReactNode; hint?: ReactNode; error?: string; full?: boolean; value: T | null; onChange: (v: T | null) => void; options: readonly (T | { value: T; label: string })[]; empty?: string }) {
  return (
    <Field {...{ label, hint, error, full }}>
      {(a) => (
        <select className="input" {...a} value={value ?? ''} onChange={(e) => onChange((e.target.value || null) as T | null)}>
          {empty !== undefined && <option value="">{empty}</option>}
          {options.map((o) => (typeof o === 'string' ? <option key={o}>{o}</option> : <option key={o.value} value={o.value}>{o.label}</option>))}
        </select>
      )}
    </Field>
  );
}

/** Accepts "1 250", "1,250.50" and "1250,50"; reports null while empty and NaN while not a number. */
export function parseAmount(text: string): number | null {
  let t = text.replace(/[\s\u00a0]/g, '');
  if (!t) return null;
  if (/,\d{1,2}$/.test(t) && !t.includes('.')) t = t.replace(/,(\d{1,2})$/, '.$1');
  t = t.replace(/,/g, '');
  return /^\d*\.?\d*$/.test(t) && t !== '.' ? Number(t) : NaN;
}
export function MoneyField({ label, hint, error, full, value, onChange, currency, placeholder, autoFocus }: { label: ReactNode; hint?: ReactNode; error?: string; full?: boolean; value: number | null; onChange: (v: number | null) => void; currency: string; placeholder?: string; autoFocus?: boolean }) {
  const [text, setText] = useState(value === null ? '' : String(value));
  const bad = Number.isNaN(parseAmount(text));
  // Follow outside changes, but leave what is being typed alone.
  const [last, setLast] = useState(value);
  if (!Object.is(value, last)) {
    setLast(value);
    if (!Object.is(parseAmount(text), value) && !Number.isNaN(value)) setText(value === null ? '' : String(value));
  }
  const s = symbolOf(currency);
  return (
    <Field {...{ label, hint, full }} error={bad ? 'Use numbers only.' : error}>
      {(a) => (
        <div className="affix" style={{ '--w': s.length } as CSSProperties}>
          <span aria-hidden="true">{s}</span>
          <input className="input num" inputMode="decimal" {...a} value={text} placeholder={placeholder} autoFocus={autoFocus} onChange={(e) => { setText(e.target.value); onChange(parseAmount(e.target.value)); }} />
        </div>
      )}
    </Field>
  );
}

export function Choices<T extends string>({ label, options, value, onChange, hint }: { label: string; options: readonly T[]; value: T[]; onChange: (v: T[]) => void; hint?: string }) {
  return (
    <fieldset className="full">
      <legend>{label}</legend>
      <div className="chips">
        {options.map((o) => <button key={o} type="button" className="choice" aria-pressed={value.includes(o)} onClick={() => onChange(value.includes(o) ? value.filter((x) => x !== o) : [...value, o])}>{o}</button>)}
      </div>
      {hint && <p className="hint" style={{ marginTop: 8 }}>{hint}</p>}
    </fieldset>
  );
}

export function TagField({ label, value, onChange, ideas = [], placeholder, hint, error }: { label: string; value: string[]; onChange: (v: string[]) => void; ideas?: readonly string[]; placeholder?: string; hint?: string; error?: string }) {
  const [text, setText] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const has = (t: string) => value.some((v) => v.toLowerCase() === t.toLowerCase());
  const add = (raw: string) => {
    const fresh = raw.split(',').map((t) => t.trim().slice(0, 60)).filter((t, i, a) => t && !has(t) && a.indexOf(t) === i);
    if (fresh.length) onChange([...value, ...fresh]);
    setText('');
  };
  const offers = ideas.filter((i) => !has(i) && (!text || i.toLowerCase().includes(text.toLowerCase()))).slice(0, 8);
  return (
    <div className="field full">
      <Field label={label} hint={hint ?? 'Press Enter after each one.'} error={error}>
        {(a) => (
          <div className="input tags" onClick={() => input.current?.focus()}>
            {value.map((v) => (
              <span key={v} className="pill t-lav">{v}<button type="button" className="tag-x" aria-label={`Remove ${v}`} onClick={() => onChange(value.filter((x) => x !== v))}><X size={13} /></button></span>
            ))}
            <input
              ref={input} {...a} value={text} placeholder={value.length ? '' : placeholder} maxLength={200}
              onChange={(e) => (e.target.value.endsWith(',') ? add(e.target.value) : setText(e.target.value))}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && text.trim()) { e.preventDefault(); add(text); }
                if (e.key === 'Backspace' && !text && value.length) onChange(value.slice(0, -1));
              }}
              onBlur={() => text.trim() && add(text)}
            />
          </div>
        )}
      </Field>
      {offers.length > 0 && <div className="chips">{offers.map((o) => <button key={o} type="button" className="choice" onMouseDown={(e) => e.preventDefault()} onClick={() => add(o)}>+ {o}</button>)}</div>}
    </div>
  );
}

/** Day and month, with the year left out when nobody knows it. */
export function BirthdayField({ value, onChange, error }: { value: string | null; onChange: (v: string | null) => void; error?: string }) {
  const m0 = value ? Number(value.slice(-5, -3)) : 0;
  const d0 = value ? Number(value.slice(-2)) : 0;
  const [month, setMonth] = useState(m0);
  const [day, setDay] = useState(d0);
  const [year, setYear] = useState(value && !value.startsWith('--') ? value.slice(0, 4) : '');
  const push = (m: number, d: number, y: string) => {
    if (!m || !d) return onChange(null);
    const md = `${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    onChange(/^\d{4}$/.test(y) ? `${y}-${md}` : `--${md}`);
  };
  const days = month ? new Date(2024, month, 0).getDate() : 31;
  const note = useId();
  return (
    <fieldset className="full">
      <legend>Birthday</legend>
      <div className="row" style={{ gap: 8 }}>
        <select className="input" aria-label="Day" style={{ flex: 1 }} value={day || ''} onChange={(e) => { const d = Number(e.target.value); setDay(d); push(month, d, year); }}>
          <option value="">Day</option>{Array.from({ length: days }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
        </select>
        <select className="input" aria-label="Month" style={{ flex: 1.6 }} value={month || ''} onChange={(e) => { const m = Number(e.target.value); const d = m ? Math.min(day, new Date(2024, m, 0).getDate()) : day; setMonth(m); setDay(d); push(m, d, year); }}>
          <option value="">Month</option>{MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
        </select>
        <input className="input" aria-label="Year, optional" aria-describedby={note} style={{ flex: 1.1 }} placeholder="Year" inputMode="numeric" maxLength={4} value={year} onChange={(e) => { const y = e.target.value.replace(/\D/g, ''); setYear(y); push(month, day, y); }} />
      </div>
      <p id={note} className={error ? 'err' : 'hint'} style={{ marginTop: 6 }}>{error ?? 'Leave the year out if you do not know it.'}</p>
    </fieldset>
  );
}

export function AvatarPicker({ value, onChange, label = 'Character' }: { value: string; onChange: (v: string) => void; label?: string }) {
  return (
    <div className="avatar-grid" role="radiogroup" aria-label={label}>
      {USER_AVATARS.map((a, i) => (
        <button
          key={a} type="button" role="radio" aria-checked={a === value} aria-label={AVATAR_LABELS[a]} title={AVATAR_LABELS[a]} tabIndex={a === value ? 0 : -1} onClick={() => onChange(a)}
          onKeyDown={(e) => {
            const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
            if (!step) return;
            e.preventDefault();
            const n = (i + step + USER_AVATARS.length) % USER_AVATARS.length;
            onChange(USER_AVATARS[n]!);
            (e.currentTarget.parentElement!.children[n] as HTMLElement).focus();
          }}
        ><Avatar who={{ name: '', avatar: a }} size={54} /></button>
      ))}
    </div>
  );
}

export function PhotoField({ value, onChange, label = 'Photo' }: { value: string | null; onChange: (id: string | null) => void; label?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pick = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    setError('');
    try { onChange(await uploadPhoto(file)); } catch (e) { setError(e instanceof ApiError ? e.message : 'That picture could not be added.'); }
    setBusy(false);
    if (input.current) input.current.value = '';
  };
  return (
    <div className="field full">
      <span className="label">{label} <span className="hint">(optional)</span></span>
      <div className="row">
        {value && <img className="thumb photo" src={imageUrl(value)} alt="Chosen picture" style={{ width: 64, height: 64 }} />}
        <input ref={input} type="file" accept="image/*" hidden onChange={(e) => void pick(e.target.files?.[0])} />
        <Button small busy={busy} icon={<Camera size={17} />} onClick={() => input.current?.click()}>{value ? 'Change photo' : 'Add a photo'}</Button>
        {value && <Button small kind="quiet" icon={<Trash2 size={16} />} onClick={() => onChange(null)}>Remove</Button>}
      </div>
      {error && <span className="err" role="alert">{error}</span>}
    </div>
  );
}

export function SearchBox({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  return (
    <div className="search">
      <Search size={18} />
      <input className="input" type="search" aria-label={label} placeholder={label} value={value} onChange={(e) => onChange(e.target.value)} />
      {value && <IconButton label="Clear search" small flat onClick={() => onChange('')}><X size={17} /></IconButton>}
    </div>
  );
}
export function Segments<T extends string>({ label, options, value, onChange }: { label: string; options: { value: T; label: string; count?: number }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map((o) => <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>{o.label}{o.count !== undefined && <span className="num">{o.count}</span>}</button>)}
    </div>
  );
}
export function Switch({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; hint?: ReactNode }) {
  const id = useId();
  return (
    <div className="row between" style={{ gap: 18 }}>
      <div><label htmlFor={id} style={{ fontWeight: 620 }}>{label}</label>{hint && <p className="hint">{hint}</p>}</div>
      <button id={id} type="button" role="switch" aria-checked={checked} className="switch" onClick={() => onChange(!checked)} />
    </div>
  );
}
export const FormError = ({ children }: { children?: string }) => (children ? <p className="notice t-pink" role="alert">{children}</p> : null);
