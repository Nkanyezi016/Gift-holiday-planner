import { Bell, Cake, CalendarHeart, ClipboardCheck, Gift as GiftIcon, HatGlasses, House, Lightbulb, LogOut, Menu, NotebookPen, PackageCheck, Plus, Search, Settings, ShoppingBag, Truck, Undo2, UserRound, UsersRound, X } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router';
import { formatDay, relativeDays } from '../shared/dates.ts';
import type { Reminder } from '../shared/reminders.ts';
import { STATUS_LABEL } from '../shared/status.ts';
import { MemoryDialog } from './dialogs/MemoryDialog.tsx';
import { RecipientDialog } from './dialogs/RecipientDialog.tsx';
import { api } from './lib/api.ts';
import { useApp, usePageTitle, useSignIn } from './lib/app.tsx';
import { Art, Avatar, Button, IconButton, cx } from './ui/basics.tsx';
import type { Tint } from './ui/basics.tsx';

const NAV = [
  { to: '/', label: 'Dashboard', Icon: House },
  { to: '/recipients', label: 'My Recipients', short: 'People', Icon: UserRound },
  { to: '/ideas', label: 'Gift Ideas', short: 'Ideas', Icon: Lightbulb },
  { to: '/shopping', label: 'Shopping List', short: 'Shopping', Icon: ShoppingBag },
  { to: '/preparation', label: 'Gift Preparation', short: 'Prepare', Icon: GiftIcon },
  { to: '/secret-santa', label: 'Secret Santa', Icon: HatGlasses },
  { to: '/shared', label: 'Shared Planning', Icon: UsersRound },
  { to: '/settings', label: 'Settings', Icon: Settings },
];
const titleFor = (path: string) => NAV.find((n) => n.to !== '/' && path.startsWith(n.to))?.label ?? (path === '/' ? 'Dashboard' : 'Not found');

const KIND: Record<Reminder['kind'], { Icon: typeof Bell; tint: Tint }> = {
  birthday: { Icon: Cake, tint: 'pink' }, celebration: { Icon: CalendarHeart, tint: 'lav' }, shopping: { Icon: ShoppingBag, tint: 'gold' }, delivery: { Icon: Truck, tint: 'blue' },
  santa: { Icon: HatGlasses, tint: 'pink' }, return: { Icon: Undo2, tint: 'gold' }, holiday: { Icon: GiftIcon, tint: 'mint' },
};
export function ReminderRow({ r, onEdit, onGo }: { r: Reminder; onEdit?: () => void; onGo?: () => void }) {
  const { Icon, tint } = KIND[r.kind];
  const inner = (
    <>
      <span className={cx('tile sm', `t-${tint}`)}><Icon size={18} /></span>
      <span className="grow"><strong className="clip">{r.title}</strong><span className="small muted clip">{r.detail}</span></span>
      <span className="when small"><strong>{formatDay(r.date, { short: true })}</strong><span className={r.days < 0 ? 'err' : 'muted'}>{relativeDays(r.days)}</span></span>
    </>
  );
  return onEdit ? <button type="button" className="line" onClick={onEdit}>{inner}</button> : <Link to={r.href} className="line" onClick={onGo}>{inner}</Link>;
}

/** Closes on Escape, on a click elsewhere, and when the page changes. */
function usePopover() {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const { pathname } = useLocation();
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); box.current?.querySelector('button')?.focus(); } };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc); };
  }, [open]);
  return { open, setOpen, box };
}

function GlobalSearch() {
  const { planner, nameFor } = useApp();
  const navigate = useNavigate();
  const { open, setOpen, box } = usePopover();
  const [q, setQ] = useState('');
  const [at, setAt] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const list = useId();
  const t = q.trim().toLowerCase();
  const hit = (...s: (string | null | undefined)[]) => s.some((x) => x?.toLowerCase().includes(t));
  const results = t ? [
    ...planner.recipients.filter((r) => hit(r.name, r.relationship, ...r.interests)).slice(0, 4).map((r) => ({ key: r.id, to: `/recipients/${r.id}`, title: r.name, note: r.relationship, icon: <Avatar who={r} size={34} /> })),
    ...planner.gifts.filter((g) => hit(g.name, g.store, nameFor(g))).slice(0, 5).map((g) => ({ key: g.id, to: g.status === 'idea' ? `/ideas?gift=${g.id}` : `/shopping?gift=${g.id}`, title: g.name, note: [STATUS_LABEL[g.status], nameFor(g)].filter(Boolean).join(' · '), icon: <span className="tile sm t-pink"><GiftIcon size={17} /></span> })),
    ...planner.memories.filter((m) => hit(m.text)).slice(0, 4).map((m) => ({ key: m.id, to: `/recipients/${m.recipientId}`, title: m.text, note: `About ${nameFor({ recipientId: m.recipientId, forLabel: null })}`, icon: <span className="tile sm t-lav"><NotebookPen size={17} /></span> })),
    ...NAV.filter((n) => hit(n.label)).map((n) => ({ key: n.to, to: n.to, title: n.label, note: 'Page', icon: <span className="tile sm t-blue"><n.Icon size={17} /></span> })),
  ] : [];
  const go = (to: string) => { setQ(''); setOpen(false); input.current?.blur(); void navigate(to); };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === '/' && !(e.target as HTMLElement).closest('input, textarea, select, dialog')) { e.preventDefault(); input.current?.focus(); }
    };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, []);
  return (
    <div className="search global" ref={box}>
      <Search size={18} />
      <input
        ref={input} className="input" type="search" role="combobox" aria-label="Search people, gifts and memories" aria-expanded={open && !!t} aria-controls={list} aria-activedescendant={results[at] ? `${list}-${at}` : undefined} autoComplete="off"
        placeholder="Search people, gifts…" value={q} onFocus={() => setOpen(true)} onChange={(e) => { setQ(e.target.value); setAt(0); setOpen(true); }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (results.length) setAt((at + (e.key === 'ArrowDown' ? 1 : -1) + results.length) % results.length); }
          if (e.key === 'Enter' && results[at]) go(results[at].to);
          if (e.key === 'Escape') setQ('');
        }}
      />
      {open && t && (
        <div className="pop results" role="listbox" id={list} aria-label="Search results">
          {results.map((r, i) => <div key={r.key} id={`${list}-${i}`} role="option" aria-selected={i === at} className={cx('item', i === at && 'active')} onPointerMove={() => setAt(i)} onClick={() => go(r.to)}>{r.icon}<span className="grow"><span className="clip" style={{ display: 'block' }}>{r.title}</span><span className="small muted clip" style={{ display: 'block' }}>{r.note}</span></span></div>)}
          {!results.length && <p className="muted small" style={{ padding: 14 }}>Nothing matches “{q.trim()}”.</p>}
        </div>
      )}
    </div>
  );
}

function Reminders() {
  const { reminders } = useApp();
  const { open, setOpen, box } = usePopover();
  const soon = reminders.filter((r) => r.days <= 7);
  return (
    <div className="menu-wrap" ref={box}>
      <IconButton label={soon.length ? `Reminders, ${soon.length} in the next week` : 'Reminders'} aria-expanded={open} onClick={() => setOpen(!open)}><Bell size={20} />{soon.length > 0 && <span className="badge">{soon.length}</span>}</IconButton>
      {open && (
        <div className="pop reminders-pop">
          <h3 style={{ padding: '8px 12px' }}>Coming up</h3>
          {reminders.slice(0, 6).map((r) => <ReminderRow key={r.id} r={r} onGo={() => setOpen(false)} />)}
          {!reminders.length && <p className="muted small" style={{ padding: 12 }}>Nothing in the next 60 days.</p>}
        </div>
      )}
    </div>
  );
}

function Account() {
  const { user } = useApp();
  const signIn = useSignIn();
  const { open, setOpen, box } = usePopover();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const leave = async () => {
    await api.post('/auth/logout').catch(() => {});
    await navigate('/welcome');
    qc.clear();
  };
  return (
    <div className="menu-wrap" ref={box}>
      <button type="button" className="me" aria-label="Your account" aria-expanded={open} onClick={() => setOpen(!open)}><Avatar who={user} size={44} /></button>
      {open && (
        <div className="pop">
          <p style={{ padding: '8px 12px' }}><strong>{user.name}</strong><br /><span className="small muted wrap-any">{user.isDemo ? 'Sample planner' : user.email}</span></p>
          <Link className="item" to="/settings"><Settings size={18} />Settings</Link>
          {signIn && <button type="button" className="item" onClick={leave}><LogOut size={18} />Sign out</button>}
        </div>
      )}
    </div>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const { user, planner } = useApp();
  const { pathname } = useLocation();
  const [more, setMore] = useState(false);
  const [jot, setJot] = useState(false);
  const title = titleFor(pathname);
  usePageTitle(title);
  useEffect(() => { setMore(false); window.scrollTo(0, 0); }, [pathname]);
  const item = (n: (typeof NAV)[number], short = false) => <NavLink key={n.to} to={n.to} end={n.to === '/'} title={n.label}><n.Icon size={21} /><span>{(short && n.short) || (short && n.to === '/' ? 'Home' : n.label)}</span></NavLink>;
  return (
    <div className="shell">
      <a className="skip btn primary" href="#main">Skip to content</a>
      <aside className="side">
        <Link to="/settings" className="hello" aria-label={`Hi, ${user.name}. Open settings`}><Avatar who={user} size={104} tint="pink" /><span>Hi, {user.name.split(' ')[0]}!</span></Link>
        <nav aria-label="Main">{NAV.map((n) => item(n))}</nav>
        <div className="jot">
          <Art name="journal" size={74} />
          <strong>Heard a hint?</strong>
          <p>Write it down before you forget.</p>
          <Button kind="primary" small icon={<Plus size={16} />} onClick={() => setJot(true)}>Memory</Button>
        </div>
      </aside>
      <div className="panel">
        <header className="top">
          <h1>{title}</h1>
          <GlobalSearch />
          <Reminders />
          <Account />
        </header>
        <main id="main" tabIndex={-1}>{children}</main>
      </div>
      <nav className="dock" aria-label="Main">
        {[NAV[0]!, NAV[1]!, NAV[2]!, NAV[3]!].map((n) => item(n, true))}
        <button type="button" aria-expanded={more} onClick={() => setMore(!more)} className={cx(!more && NAV.slice(4).some((n) => pathname.startsWith(n.to)) && 'active')}>{more ? <X size={21} /> : <Menu size={21} />}<span>More</span></button>
      </nav>
      {more && <div className="sheet-back" onClick={() => setMore(false)}><div className="sheet">{NAV.slice(4).map((n) => item(n))}<button type="button" onClick={(e) => { e.stopPropagation(); setMore(false); setJot(true); }}><NotebookPen size={21} /><span>Save a memory</span></button></div></div>}
      {jot && (planner.recipients.length ? <MemoryDialog onClose={() => setJot(false)} /> : <RecipientDialog onClose={() => setJot(false)} />)}
    </div>
  );
}

export function ShellSkeleton() {
  return (
    <div className="shell" aria-busy="true" aria-label="Loading">
      <aside className="side" />
      <div className="panel"><div className="stack" style={{ '--gap': '22px' } as object}>
        <div className="skel" style={{ height: 52 }} /><div className="skel" style={{ height: 230 }} />
        <div className="grid" style={{ '--min': '150px' } as object}>{[1, 2, 3, 4].map((i) => <div key={i} className="skel" style={{ height: 140 }} />)}</div>
        <div className="skel" style={{ height: 260 }} />
      </div></div>
    </div>
  );
}
export const ACTIVITY_ICON: Record<string, { Icon: typeof Bell; tint: Tint }> = {
  recipient: { Icon: UserRound, tint: 'blue' }, memory: { Icon: NotebookPen, tint: 'lav' }, idea: { Icon: Lightbulb, tint: 'gold' }, planned: { Icon: ClipboardCheck, tint: 'pink' },
  purchased: { Icon: ShoppingBag, tint: 'gold' }, wrapped: { Icon: GiftIcon, tint: 'blue' }, ready: { Icon: GiftIcon, tint: 'mint' }, delivered: { Icon: PackageCheck, tint: 'mint' },
  return: { Icon: Undo2, tint: 'gold' }, santa: { Icon: HatGlasses, tint: 'pink' }, shared: { Icon: UsersRound, tint: 'lav' }, removed: { Icon: X, tint: 'plain' },
};
