import { Check, Flame, Gift as GiftIcon, Plus, ShoppingBag, Sparkles, UserPlus, UserRound, Wallet, ClipboardCheck } from 'lucide-react';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { daysBetween, formatDay, timeAgo } from '../../shared/dates.ts';
import { STATUSES, STATUS_LABEL, isOnList, isRefunded, needsPreparing } from '../../shared/status.ts';
import type { Gift, PlannerEvent } from '../../shared/types.ts';
import { ACTIVITY_ICON, ReminderRow } from '../Shell.tsx';
import { EventDialog } from '../dialogs/EventDialog.tsx';
import { GiftDialog, PurchaseDialog } from '../dialogs/GiftDialog.tsx';
import { RecipientDialog } from '../dialogs/RecipientDialog.tsx';
import { useApp } from '../lib/app.tsx';
import type { App } from '../lib/app.tsx';
import { Art, Bar, Button, Card, Empty, LinkButton, Notice, STATUS_COLOR, cx } from '../ui/basics.tsx';
import type { Tint } from '../ui/basics.tsx';
import { BarChart, Donut } from '../ui/charts.tsx';

const greeting = () => {
  const h = new Date().getHours();
  return h < 5 ? 'Still up' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
};

/** One line that reflects where the user actually is. */
function nudge({ planner, today, settings }: App): string {
  const list = planner.gifts.filter((g) => isOnList(g) && !isRefunded(g));
  const toBuy = list.filter((g) => !g.prep.purchased).length;
  const days = daysBetween(today, settings.holidayDate);
  if (!planner.recipients.length) return 'Start with one person you love. The rest gets easier from there.';
  if (!list.length) return 'You know who. Now for the fun part: what would make them smile?';
  if (toBuy === 0 && list.every((g) => g.prep.delivered)) return 'Every gift has found its person. Put your feet up.';
  if (toBuy === 0) return 'The shopping is done. Put on some music and get wrapping.';
  if (days >= 0 && days <= 7) return `${toBuy} ${toBuy === 1 ? 'gift' : 'gifts'} to go. You have got this.`;
  return 'The best gifts start with paying attention, and you already do.';
}

function Stat({ tint, icon, label, value, note, to }: { tint: Tint; icon: ReactNode; label: string; value: ReactNode; note: ReactNode; to: string }) {
  return <Link to={to} className={cx('card tint lift stat', `t-${tint}`)}><span className="tile">{icon}</span><span className="stat-label">{label}</span><strong>{value}</strong><span className="small">{note}</span></Link>;
}

/** The gift to buy next: the one whose person has the least sorted, then the oldest. */
function nextToBuy(gifts: Gift[]): Gift | undefined {
  const bought = (g: Gift) => gifts.filter((x) => x.recipientId === g.recipientId && x.prep.purchased).length;
  return gifts.filter((g) => isOnList(g) && !g.prep.purchased).sort((a, b) => bought(a) - bought(b) || a.createdAt.localeCompare(b.createdAt))[0];
}

export function Dashboard() {
  const app = useApp();
  const { user, planner, settings, budget, money, today, reminders, nameFor } = app;
  const [dialog, setDialog] = useState<'recipient' | 'gift' | 'event' | Gift | PlannerEvent | null>(null);
  const days = daysBetween(today, settings.holidayDate);
  const live = planner.gifts.filter((g) => !isRefunded(g));
  const list = live.filter(isOnList);
  const bought = list.filter((g) => g.prep.purchased);
  const toPrepare = list.filter(needsPreparing).length;
  const covered = new Set(list.map((g) => g.recipientId)).size;
  const next = nextToBuy(live);
  const unused = planner.memories.filter((m) => !m.giftId);
  const hint = unused[0];
  const chart = [...budget.byRecipient].filter((l) => l.estimated || l.spent).sort((a, b) => b.estimated - a.estimated);
  const shown = chart.length > 7 ? chart.slice(0, 6) : chart;
  const rest = chart.slice(shown.length);

  return (
    <>
      <section className="hero">
        <Art name="hero" className="hero-who" />
        <div className="hero-text">
          <h2>{greeting()}, {user.name.split(' ')[0]}!</h2>
          <p>{nudge(app)}</p>
          <div className="row wrap">
            <Button kind="primary" icon={<Plus size={18} />} onClick={() => setDialog('gift')}>Add a gift</Button>
            <Button icon={<UserPlus size={18} />} onClick={() => setDialog('recipient')}>Add a person</Button>
          </div>
        </div>
        <div className="count" role="img" aria-label={days > 0 ? `${days} days until ${settings.holidayName}` : days === 0 ? `It is ${settings.holidayName}` : `${settings.holidayName} has passed`}>
          {days > 0 ? <><strong>{days}</strong><span>{days === 1 ? 'sleep' : 'sleeps'} to {settings.holidayName}</span></> : days === 0 ? <><strong><Sparkles size={46} /></strong><span>It’s {settings.holidayName}!</span></> : <><strong><Check size={46} strokeWidth={3} /></strong><span><Link to="/settings">Plan the next one</Link></span></>}
        </div>
        <Art name="pile" className="hero-tree" />
        <i className="spark a" /><i className="spark b" /><i className="spark c" />
      </section>

      <section className="stats" aria-label="At a glance">
        <Stat tint="lav" icon={<UserRound size={23} />} label="Recipients" value={planner.recipients.length} note={planner.recipients.length ? `${Math.min(covered, planner.recipients.length)} with a gift planned` : 'Add your first'} to="/recipients" />
        <Stat tint="pink" icon={<ClipboardCheck size={23} />} label="Gifts planned" value={list.length} note={`${live.length - list.length} more ideas saved`} to="/shopping" />
        <Stat tint="gold" icon={<ShoppingBag size={23} />} label="Purchased" value={bought.length} note={list.length ? `${list.length - bought.length} still to buy` : 'Nothing yet'} to="/shopping" />
        <Stat tint="blue" icon={<GiftIcon size={23} />} label="To prepare" value={toPrepare} note={toPrepare ? 'Wrap, tag and write' : list.length ? 'All ready to give' : 'Nothing yet'} to="/preparation" />
        <Stat tint="mint" icon={<Wallet size={23} />} label="Budget left" value={<span className={cx(String(money(budget.remaining)).length > 7 && 'long')}>{budget.remaining === null ? 'Not set' : money(budget.remaining)}</span>} note={budget.budget === null ? 'Set one in Shopping' : `of ${money(budget.budget)}`} to="/shopping#budget" />
      </section>

      <div className="duo wide level">
        <Card title="Holiday budget" action={<LinkButton to="/shopping#budget" small>Details</LinkButton>}>
          {budget.budget !== null && (
            <div className="budget-top">
              <div className="row between" style={{ marginBottom: 8 }}><span><strong>{money(budget.spent)}</strong> <span className="muted">spent</span></span><span><strong>{money(Math.abs(budget.remaining!))}</strong> <span className="muted">{budget.remaining! < 0 ? 'over' : 'left'}</span></span></div>
              <Bar value={budget.used} label="Budget used" tint={budget.spent > budget.budget ? 'pink' : budget.used >= 85 ? 'gold' : 'lav'} />
              <p className="small muted" style={{ marginTop: 8 }}>{budget.used}% used. Buying everything on the list would bring it to {money(budget.projected)}.</p>
            </div>
          )}
          {budget.warnings.filter((w) => w.level === 'over').slice(0, 1).map((w) => <Notice key={w.key} tint="pink" icon={<Flame size={18} />}>{w.text}</Notice>)}
          {shown.length ? (
            <BarChart
              label="Estimated and actual spending per person" format={money} series={[{ label: 'Estimated', color: 'var(--lav)' }, { label: 'Paid so far', color: 'var(--pink)' }]}
              groups={[...shown.map((l) => ({ key: l.key, label: l.label, values: [l.estimated, l.spent] })), ...(rest.length ? [{ key: 'rest', label: 'Others', values: [rest.reduce((t, l) => t + l.estimated, 0), rest.reduce((t, l) => t + l.spent, 0)] }] : [])]}
            />
          ) : <Empty compact art="piggy" title="No prices yet" action={budget.budget === null ? <LinkButton to="/shopping#budget" small kind="primary">Set a budget</LinkButton> : undefined}>Add gifts with an estimate to see where the money goes.</Empty>}
        </Card>
        <Card title="Gift progress" className="progress-card" action={<LinkButton to="/preparation" small>Prepare</LinkButton>}>
          {live.length ? <Donut unit={live.length === 1 ? 'gift' : 'gifts'} slices={STATUSES.map((s) => ({ key: s, label: s === 'idea' ? 'Ideas' : STATUS_LABEL[s], value: live.filter((g) => g.status === s).length, color: STATUS_COLOR[s] }))} /> : <Empty compact art="gift_mint" title="No gifts yet">Ideas, plans and wrapped presents all show up here.</Empty>}
        </Card>
      </div>

      <div className="trio">
        <Card title="Coming up" action={<Button small icon={<Plus size={16} />} onClick={() => setDialog('event')}>Reminder</Button>}>
          {reminders.length ? <div className="divide">{reminders.slice(0, 5).map((r) => <ReminderRow key={r.id} r={r} onEdit={r.eventId ? () => setDialog(planner.events.find((e) => e.id === r.eventId)!) : undefined} />)}</div> : <Empty compact art="bell" title="A clear diary">Birthdays, deadlines and exchanges appear here.</Empty>}
        </Card>
        <section className="card cosy">
          <img src="/art/room.webp" alt="" />
          <div className="cosy-text">
            <span className="small">{next ? 'Next to buy' : list.length ? 'Shopping' : 'Gift ideas'}</span>
            <h2 className="clip2">{next ? next.name : list.length ? 'All done. Enjoy the quiet.' : 'Find something they’ll love'}</h2>
            <div className="row between">
              <span>{next ? [nameFor(next) && `For ${nameFor(next)}`, next.estimate !== null && money(next.estimate)].filter(Boolean).join(' · ') : list.length ? 'Time to wrap' : 'Matched to each person'}</span>
              {next ? <Button small kind="primary" icon={<Check size={17} />} onClick={() => setDialog({ ...next })}>Bought it</Button> : <LinkButton small kind="primary" to={list.length ? '/preparation' : '/ideas'}>{list.length ? 'Wrap gifts' : 'Explore'}</LinkButton>}
            </div>
          </div>
        </section>
        <Card title="Recent activity">
          {planner.activity.length ? (
            <ul className="divide">{planner.activity.slice(0, 5).map((a) => { const { Icon, tint } = ACTIVITY_ICON[a.kind] ?? ACTIVITY_ICON.planned!; return <li key={a.id} className="line"><span className={cx('tile sm', `t-${tint}`)}><Icon size={17} /></span><span className="grow"><span className="clip2">{a.text}</span><span className="small muted">{timeAgo(a.createdAt)}</span></span></li>; })}</ul>
          ) : <Empty compact art="candle" title="Nothing yet">What you add and finish is listed here.</Empty>}
        </Card>
      </div>

      <section className="banner card tint t-lav">
        <Art name="star" className="floaty" />
        <div className="grow">
          <h2>{hint ? `Remember this about ${nameFor({ recipientId: hint.recipientId, forLabel: null })}?` : 'Stuck on someone?'}</h2>
          <p>{hint ? `“${hint.text}” You noted it on ${formatDay(hint.date)}.` : 'Tell the journal what they love, and MPHO will match gifts to it.'}</p>
        </div>
        <LinkButton kind="primary" to={hint ? `/ideas?for=${hint.recipientId}` : '/ideas'}>Find a gift</LinkButton>
      </section>

      {dialog === 'recipient' && <RecipientDialog onClose={() => setDialog(null)} />}
      {dialog === 'gift' && <GiftDialog onClose={() => setDialog(null)} />}
      {dialog === 'event' && <EventDialog onClose={() => setDialog(null)} />}
      {dialog && typeof dialog === 'object' && ('prep' in dialog ? <PurchaseDialog gift={dialog} onClose={() => setDialog(null)} /> : <EventDialog event={dialog} onClose={() => setDialog(null)} />)}
    </>
  );
}
