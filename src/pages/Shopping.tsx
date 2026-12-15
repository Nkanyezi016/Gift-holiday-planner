import { Check, ExternalLink, Flame, Pencil, Plus, Store, Trash2, Truck, Undo2, UsersRound } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router';
import type { BudgetLine } from '../../shared/budget.ts';
import { daysBetween, formatDay } from '../../shared/dates.ts';
import { CATEGORIES } from '../../shared/options.ts';
import { isOnList, isRefunded } from '../../shared/status.ts';
import type { Gift, User } from '../../shared/types.ts';
import { GiftDialog, PurchaseDialog } from '../dialogs/GiftDialog.tsx';
import { api } from '../lib/api.ts';
import { useAct, useApp, useForm } from '../lib/app.tsx';
import { Banner, Bar, Button, Card, Empty, GiftThumb, IconButton, Notice, Pill, StatusPill, cx } from '../ui/basics.tsx';
import type { Tint } from '../ui/basics.tsx';
import { Modal, useConfirm, useToast } from '../ui/feedback.tsx';
import { FormError, MoneyField, SearchBox, Segments, SelectField } from '../ui/forms.tsx';

const levelTint = (l: BudgetLine): Tint => (l.level === 'over' ? 'pink' : l.level === 'near' ? 'gold' : 'mint');

export function Shopping() {
  const { planner, money, budget, nameFor, today, settings } = useApp();
  const act = useAct();
  const confirm = useConfirm();
  const [params, setParams] = useSearchParams();
  const { hash } = useLocation();
  const [view, setView] = useState<'buy' | 'bought' | 'returns' | 'all'>('buy');
  const [q, setQ] = useState('');
  const [who, setWho] = useState('');
  const [sort, setSort] = useState('recent');
  const [dialog, setDialog] = useState<'add' | 'budget' | { edit: Gift } | { buy: Gift } | null>(null);
  const budgetCard = useRef<HTMLDivElement>(null);
  const wanted = params.get('gift');
  useEffect(() => {
    // Opened from a link; later data refreshes must not reopen it.
    const g = wanted && planner.gifts.find((x) => x.id === wanted);
    if (g) { setDialog({ edit: g }); setView('all'); }
  }, [wanted]);
  useEffect(() => {
    if (hash === '#budget') setTimeout(() => budgetCard.current?.scrollIntoView(), 60);
  }, [hash]);
  const close = () => { setDialog(null); if (wanted) setParams({}, { replace: true }); };

  const list = planner.gifts.filter(isOnList);
  const groups = { buy: list.filter((g) => !g.prep.purchased), bought: list.filter((g) => g.prep.purchased && !isRefunded(g)), returns: list.filter((g) => g.returnStatus !== 'none'), all: list };
  const t = q.trim().toLowerCase();
  const price = (g: Gift) => g.actual ?? g.estimate ?? -1;
  const gifts = groups[view]
    .filter((g) => !who || (who === 'none' ? !g.recipientId : g.recipientId === who))
    .filter((g) => !t || [g.name, g.store, g.category, nameFor(g), g.trackingRef].some((x) => x?.toLowerCase().includes(t)))
    .sort((a, b) =>
      sort === 'price' ? price(b) - price(a)
      : sort === 'person' ? (nameFor(a) ?? 'zz').localeCompare(nameFor(b) ?? 'zz')
      : sort === 'name' ? a.name.localeCompare(b.name)
      : b.createdAt.localeCompare(a.createdAt));

  const near = [...budget.byRecipient, ...budget.byCategory].filter((l) => l.level === 'near');

  const remove = async (g: Gift) => {
    const ok = await confirm({
      title: 'Remove this gift?', art: 'bag', confirm: 'Remove',
      body: <><strong>{g.name}</strong> and its notes will be deleted{g.prep.purchased ? ', and it will no longer count towards your spending' : ''}.{g.sharedItemId && ' Others in your shared group will see that it is free again.'}</>,
    });
    if (ok) void act(() => api.del(`/gifts/${g.id}`), 'Gift removed');
  };
  const add = <Button kind="primary" icon={<Plus size={18} />} onClick={() => setDialog('add')}>Add a gift</Button>;
  return (
    <>
      <Banner tint="blue" art="bag" title={groups.buy.length ? `${groups.buy.length} ${groups.buy.length === 1 ? 'gift' : 'gifts'} still to buy` : list.length ? 'Everything is bought' : 'Your shopping list'} action={add}>
        {settings.shoppingDeadline && groups.buy.length ? `You gave yourself until ${formatDay(settings.shoppingDeadline)}.` : 'Every gift, who it is for and what it costs, in one place.'}
      </Banner>
      <div className="toolbar">
        <Segments label="Show" value={view} onChange={setView} options={[{ value: 'buy', label: 'To buy', count: groups.buy.length }, { value: 'bought', label: 'Bought', count: groups.bought.length }, { value: 'returns', label: 'Returns', count: groups.returns.length }, { value: 'all', label: 'All', count: list.length }]} />
        <SearchBox value={q} onChange={setQ} label="Search gifts and shops" />
        <select className="input" aria-label="Filter by person" value={who} onChange={(e) => setWho(e.target.value)}><option value="">Everyone</option>{planner.recipients.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}<option value="none">No recipient</option></select>
        <select className="input" aria-label="Sort by" value={sort} onChange={(e) => setSort(e.target.value)}><option value="recent">Newest first</option><option value="person">Person</option><option value="price">Highest price</option><option value="name">Name</option></select>
      </div>
      {gifts.length ? (
        <ul className="stack" style={{ '--gap': '14px' } as object}>
          {gifts.map((g) => (
            <li key={g.id} className={cx('card shop', isRefunded(g) && 'faded')}>
              <GiftThumb gift={g} size={72} />
              <div className="grow stack" style={{ '--gap': '6px' } as object}>
                <div><h3 className="wrap-any">{g.name}</h3><span className="small muted">{nameFor(g) ? `For ${nameFor(g)}` : 'No recipient yet'} · {g.category}</span></div>
                <div className="chips">
                  {g.returnStatus === 'none' ? <StatusPill status={g.status} /> : <Pill tint="gold"><Undo2 size={13} />{{ requested: 'Return requested', sent: 'Sent back', refunded: 'Refunded' }[g.returnStatus]}</Pill>}
                  {g.sharedItemId && <Pill tint="lav"><UsersRound size={13} />Shared</Pill>}
                  {g.store && <Pill><Store size={13} /><span className="clip">{g.store}</span></Pill>}
                  {g.prep.purchased && !g.prep.delivered && g.expectedDate && <Pill tint="blue"><Truck size={13} />{g.expectedDate < today ? 'Was due' : 'Arrives'} {formatDay(g.expectedDate, { short: true })}</Pill>}
                  {g.returnBy && g.returnStatus === 'none' && g.prep.purchased && g.returnBy >= today && <Pill tint={daysBetween(today, g.returnBy) <= 7 ? 'pink' : 'plain'}>Return by {formatDay(g.returnBy, { short: true })}</Pill>}
                </div>
              </div>
              <div className="shop-price"><strong>{money(g.actual ?? g.estimate)}</strong><span className="small muted">{g.actual !== null && g.estimate !== null ? `planned ${money(g.estimate)}` : g.prep.purchased ? 'paid' : g.estimate !== null ? 'estimate' : 'no price'}</span></div>
              <div className="row shop-actions">
                {g.link && <a className="icon-btn sm" href={g.link} target="_blank" rel="noreferrer" aria-label={`Open the shop page for ${g.name}`} title="Open link"><ExternalLink size={16} /></a>}
                <IconButton small label={`Edit ${g.name}`} onClick={() => setDialog({ edit: g })}><Pencil size={16} /></IconButton>
                <IconButton small label={`Remove ${g.name}`} onClick={() => remove(g)}><Trash2 size={16} /></IconButton>
                {!g.prep.purchased && <Button small kind="primary" icon={<Check size={16} strokeWidth={3} />} onClick={() => setDialog({ buy: g })}>Bought it</Button>}
                {g.status === 'purchased' && g.returnStatus === 'none' && <Button small onClick={() => act(() => api.post(`/gifts/${g.id}/status`, { status: 'planned' }), 'Moved back to the list')}>Not bought</Button>}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <div className="card">
          {t || who ? <Empty art="lens" title="No gift matches that" action={<Button onClick={() => { setQ(''); setWho(''); }}>Clear filters</Button>} />
          : view === 'returns' ? <Empty art="truck" title="No returns">If something is not right, edit the gift and choose a return status.</Empty>
          : view === 'bought' ? <Empty art="bag" title="Nothing bought yet">Mark a gift as bought and it moves here.</Empty>
          : list.length ? <Empty art="star" title="The list is done">Everything is bought. On to wrapping.</Empty>
          : <Empty art="bag" title="An empty bag" action={add}>Add a gift yourself, or pick one from your saved ideas.</Empty>}
        </div>
      )}

      <div ref={budgetCard} id="budget" style={{ scrollMarginTop: 20 }}>
        <Card title="Budget" action={<Button small icon={<Pencil size={16} />} onClick={() => setDialog('budget')}>Set budgets</Button>}>
          <div className="stack" style={{ '--gap': '20px' } as object}>
            <div className="figures">
              <div className="well"><span className="small muted">Budget</span><strong>{budget.budget === null ? 'Not set' : money(budget.budget)}</strong></div>
              <div className="well"><span className="small muted">Estimated</span><strong>{money(budget.estimated)}</strong></div>
              <div className="well"><span className="small muted">Paid so far</span><strong>{money(budget.spent)}</strong></div>
              <div className="well"><span className="small muted">{budget.remaining !== null && budget.remaining < 0 ? 'Over budget' : 'Left to spend'}</span><strong>{budget.remaining === null ? '–' : money(Math.abs(budget.remaining))}</strong></div>
              <div className="well"><span className="small muted">Paid vs estimate</span><strong>{!budget.compared ? '–' : budget.difference === 0 ? 'On target' : `${money(Math.abs(budget.difference))} ${budget.difference > 0 ? 'more' : 'less'}`}</strong></div>
            </div>
            {budget.budget !== null && <Bar value={budget.used} label="Budget used" tint={budget.spent > budget.budget ? 'pink' : budget.used >= 85 ? 'gold' : 'lav'} />}
            {budget.warnings.filter((w) => w.level === 'over' || w.key === budget.key).map((w) => <Notice key={w.key + w.text} tint={w.level === 'over' ? 'pink' : 'gold'} icon={<Flame size={18} />}>{w.text}</Notice>)}
            {near.length > 0 && <p className="small"><strong>Nearly used up:</strong> {near.map((l) => `${l.label} (${money(l.budget! - l.projected)} left)`).join(', ')}.</p>}
            {budget.unpriced > 0 && <p className="hint">{budget.unpriced} {budget.unpriced === 1 ? 'gift has' : 'gifts have'} no price yet, so the totals are missing something.</p>}
            <div className="duo even">
              <Lines title="By person" lines={budget.byRecipient} money={money} />
              <Lines title="By category" lines={budget.byCategory} money={money} />
            </div>
          </div>
        </Card>
      </div>
      {dialog === 'add' && <GiftDialog seed={who && who !== 'none' ? { recipientId: who } : {}} onClose={close} />}
      {dialog === 'budget' && <BudgetDialog onClose={close} />}
      {dialog && typeof dialog === 'object' && ('edit' in dialog ? <GiftDialog key={dialog.edit.id} gift={dialog.edit} onClose={close} /> : <PurchaseDialog gift={dialog.buy} onClose={close} />)}
    </>
  );
}

function Lines({ title, lines, money }: { title: string; lines: BudgetLine[]; money: (n: number | null) => string }) {
  return (
    <section style={{ minWidth: 0 }}>
      <h3 style={{ marginBottom: 6 }}>{title}</h3>
      {lines.length ? (
        <div className="scroll-x">
          <table className="lines">
            <thead><tr><th scope="col">Name</th><th scope="col">Estimated</th><th scope="col">Paid</th><th scope="col">Budget</th></tr></thead>
            <tbody>
              {lines.map((l) => (
                <tr key={l.key}>
                  <td><strong style={{ fontWeight: 600 }}>{l.label}</strong>{l.budget !== null && <div style={{ marginTop: 6, maxWidth: 170 }}><Bar thin value={l.budget ? (l.projected / l.budget) * 100 : l.projected ? 100 : 0} tint={levelTint(l)} label={`${l.label} budget planned`} /></div>}</td>
                  <td>{money(l.estimated)}</td><td>{money(l.spent)}</td><td className={cx(l.level === 'over' && 'err')}>{l.budget === null ? '–' : money(l.budget)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <p className="muted small">Add gifts with prices to see this.</p>}
    </section>
  );
}

function BudgetDialog({ onClose }: { onClose: () => void }) {
  const { settings, planner } = useApp();
  const toast = useToast();
  const f = useForm({ budget: settings.budget, categories: { ...settings.categoryBudgets } as Record<string, number | null>, people: Object.fromEntries(planner.recipients.map((r) => [r.id, r.budget])) as Record<string, number | null> });
  const free = CATEGORIES.filter((c) => !(c in f.values.categories));
  const total = Object.values(f.values.people).reduce<number>((t, n) => t + (n || 0), 0);
  const bad = [f.values.budget, ...Object.values(f.values.categories), ...Object.values(f.values.people)].some((n) => Number.isNaN(n));
  const save = () => {
    if (bad) return;
    void f.submit(async () => {
      await api.patch<{ user: User }>('/me/settings', { budget: f.values.budget, categoryBudgets: Object.fromEntries(Object.entries(f.values.categories).filter(([, n]) => n !== null)) });
      for (const r of planner.recipients) if (f.values.people[r.id] !== r.budget) await api.patch(`/recipients/${r.id}`, { budget: f.values.people[r.id] });
      toast('Budgets saved');
      onClose();
    });
  };
  return (
    <Modal title="Set your budgets" art="piggy" onClose={onClose} onSubmit={save} footer={<><Button onClick={onClose}>Cancel</Button><Button type="submit" kind="primary" busy={f.busy} disabled={bad}>Save budgets</Button></>}>
      <FormError>{f.errors.form}</FormError>
      <MoneyField label="Whole holiday" value={f.values.budget} onChange={(x) => f.set('budget', x)} currency={settings.currency} placeholder="No limit" autoFocus hint={f.values.budget !== null && total > f.values.budget ? 'The budgets per person add up to more than this.' : undefined} />
      {planner.recipients.length > 0 && <fieldset><legend><h3>Per person</h3></legend><div className="form-grid">{planner.recipients.map((r) => <MoneyField key={r.id} label={r.name} value={f.values.people[r.id] ?? null} onChange={(x) => f.set('people', { ...f.values.people, [r.id]: x })} currency={settings.currency} placeholder="No limit" />)}</div></fieldset>}
      <fieldset>
        <legend><h3>Per category <span className="hint">(optional)</span></h3></legend>
        <div className="form-grid">
          {Object.entries(f.values.categories).map(([c, n]) => (
            <div key={c} className="row" style={{ alignItems: 'flex-end' }}>
              <div className="grow"><MoneyField label={c} value={n} onChange={(x) => f.set('categories', { ...f.values.categories, [c]: x })} currency={settings.currency} /></div>
              <IconButton small flat label={`Remove ${c} budget`} onClick={() => f.set('categories', Object.fromEntries(Object.entries(f.values.categories).filter(([k]) => k !== c)))}><Trash2 size={16} /></IconButton>
            </div>
          ))}
          {free.length > 0 && <SelectField label="Add a category" value={null} onChange={(c) => c && f.set('categories', { ...f.values.categories, [c]: null })} options={free} empty="Choose one" />}
        </div>
      </fieldset>
    </Modal>
  );
}
