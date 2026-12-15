import type { ButtonHTMLAttributes, CSSProperties, ReactNode } from 'react';
import { Link } from 'react-router';
import { CATEGORY_ART } from '../../shared/options.ts';
import { STATUS_LABEL } from '../../shared/status.ts';
import type { Gift, GiftStatus } from '../../shared/types.ts';
import { imageUrl } from '../lib/api.ts';

export type Tint = 'lav' | 'pink' | 'mint' | 'blue' | 'gold' | 'plain';
export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

/** A clay illustration. Decorative unless `alt` says otherwise. */
export function Art({ name, size, alt = '', className, style }: { name: string; size?: number; alt?: string; className?: string; style?: CSSProperties }) {
  return <img className={cx('art', className)} src={`/art/${name}.webp`} alt={alt} width={size} height={size} style={{ ...(size ? { width: size, height: 'auto' } : {}), ...style }} draggable={false} />;
}

export function Avatar({ who, size = 48, tint }: { who: { name: string; avatar: string; photo?: string | null }; size?: number; tint?: Tint }) {
  return (
    <span className={cx('avatar', !who.photo && 'art', tint && `t-${tint}`)} style={{ '--s': `${size}px` } as CSSProperties}>
      <img src={who.photo ? imageUrl(who.photo) : `/art/av_${who.avatar}.webp`} alt="" draggable={false} />
    </span>
  );
}

/** A gift's own photo, or its category's illustration. */
export function GiftThumb({ gift, size = 60 }: { gift: Pick<Gift, 'photo' | 'category'>; size?: number }) {
  if (gift.photo) return <img className="thumb photo" src={imageUrl(gift.photo)} alt="" style={{ width: size, height: size }} />;
  return <span className="thumb" style={{ width: size, height: size }}><Art name={CATEGORY_ART[gift.category] ?? 'gift_lavender'} /></span>;
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { kind?: 'primary' | 'danger' | 'quiet' | 'tint' | 'plain'; tint?: Tint; small?: boolean; busy?: boolean; icon?: ReactNode };
const btnClass = ({ kind, tint, small }: Pick<BtnProps, 'kind' | 'tint' | 'small'>) => cx('btn', kind && kind !== 'plain' && kind, tint && `t-${tint} tint`, small && 'sm');

export function Button({ kind, tint, small, busy, icon, children, className, ...rest }: BtnProps) {
  return (
    <button type="button" {...rest} className={cx(btnClass({ kind, tint, small }), className)} disabled={rest.disabled || busy} aria-busy={busy || undefined}>
      {busy ? <span className="spin" /> : icon}
      {children}
    </button>
  );
}
export function LinkButton({ to, kind, tint, small, icon, children }: { to: string; icon?: ReactNode; children: ReactNode } & Pick<BtnProps, 'kind' | 'tint' | 'small'>) {
  return <Link to={to} className={btnClass({ kind, tint, small })}>{icon}{children}</Link>;
}
export function IconButton({ label, small, flat, className, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; small?: boolean; flat?: boolean }) {
  return <button type="button" aria-label={label} title={label} {...rest} className={cx('icon-btn', small && 'sm', flat && 'flat', className)}>{children}</button>;
}

export const Pill = ({ tint = 'plain', raised, children }: { tint?: Tint; raised?: boolean; children: ReactNode }) => <span className={cx('pill', `t-${tint}`, raised && 'raised')}>{children}</span>;

export const STATUS_TINT: Record<GiftStatus, Tint> = { idea: 'lav', planned: 'pink', purchased: 'gold', wrapped: 'blue', delivered: 'mint' };
/** Chart colours in the same order, checked for colour-blind separation. */
export const STATUS_COLOR: Record<GiftStatus, string> = { idea: 'var(--lav)', planned: 'var(--pink)', purchased: 'var(--gold)', wrapped: 'var(--blue)', delivered: 'var(--mint)' };
export const StatusPill = ({ status }: { status: GiftStatus }) => <Pill tint={STATUS_TINT[status]}>{STATUS_LABEL[status]}</Pill>;

export function Bar({ value, tint = 'lav', label, thin }: { value: number; tint?: Tint; label: string; thin?: boolean }) {
  const v = Math.max(0, Math.min(100, value));
  return (
    <div className={cx('bar', `t-${tint}`, thin && 'thin')} role="progressbar" aria-label={label} aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={100}>
      {v > 0 && <i style={{ width: `${v}%` }} />}
    </div>
  );
}
export function Ring({ value, size = 54, tint = 'lav', label }: { value: number; size?: number; tint?: Tint; label: string }) {
  const r = size / 2 - 5;
  const c = 2 * Math.PI * r;
  return (
    <span className={cx('ring', `t-${tint}`)} role="img" aria-label={`${label}: ${value}%`} style={{ width: size, height: size }}>
      <svg width={size} height={size} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="var(--sunk)" strokeWidth={8} />
        {value > 0 && <circle cx={size / 2} cy={size / 2} r={r} stroke="var(--t)" strokeWidth={8} strokeDasharray={c} strokeDashoffset={c * (1 - value / 100)} />}
      </svg>
      <span aria-hidden="true">{value}%</span>
    </span>
  );
}

export function Empty({ art, title, children, action, compact }: { art: string; title: string; children?: ReactNode; action?: ReactNode; compact?: boolean }) {
  return (
    <div className={cx('empty', compact && 'compact')}>
      <Art name={art} className={compact ? undefined : 'floaty'} />
      <h3>{title}</h3>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}
export const Notice = ({ tint = 'lav', icon, children }: { tint?: Tint; icon?: ReactNode; children: ReactNode }) => <div className={cx('notice', `t-${tint}`)}>{icon}<div>{children}</div></div>;

export function Banner({ tint, art, title, children, action }: { tint: Tint; art: string; title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section className={cx('banner card tint', `t-${tint}`)}>
      <Art name={art} className="floaty" />
      <div className="grow"><h2>{title}</h2><p>{children}</p></div>
      {action && <div className="row wrap banner-actions">{action}</div>}
    </section>
  );
}
export function Card({ title, action, className, children, ...rest }: { title?: ReactNode; action?: ReactNode; className?: string; children: ReactNode; id?: string }) {
  return (
    <section className={cx('card', className)} {...rest}>
      {title && <div className="card-head"><h2>{title}</h2>{action}</div>}
      {children}
    </section>
  );
}
