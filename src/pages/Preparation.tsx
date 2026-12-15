import { Check, Pencil, ShoppingBag } from 'lucide-react';
import { useState } from 'react';
import { PREP_LABEL, PREP_STEPS, isOnList, isReady, isRefunded, prepPercent } from '../../shared/status.ts';
import type { Gift, PrepStep } from '../../shared/types.ts';
import { PurchaseDialog } from '../dialogs/GiftDialog.tsx';
import { api } from '../lib/api.ts';
import { useApp, useForm, useStep } from '../lib/app.tsx';
import { Art, Banner, Button, Empty, GiftThumb, LinkButton, Pill, Ring, cx } from '../ui/basics.tsx';
import { Modal, useToast } from '../ui/feedback.tsx';
import { AreaField, FormError, Segments } from '../ui/forms.tsx';

const STEP_ART: Record<PrepStep, string> = { purchased: 'bag', paper: 'paper', wrapped: 'gift_pink', tag: 'tag', card: 'card', delivered: 'truck' };
const SHORT: Record<PrepStep, string> = { purchased: 'Bought', paper: 'Paper', wrapped: 'Wrapped', tag: 'Tag', card: 'Card', delivered: 'Given' };
const BOXES = ['gift_lavender', 'gift_pink', 'gift_mint', 'gift_blue', 'gift_gold'];
/** Every finished gift keeps the same wrapping wherever it appears. */
const boxFor = (id: string) => BOXES[[...id].reduce((h, c) => (h * 33 + c.charCodeAt(0)) >>> 0, 5) % BOXES.length]!;

export function Preparation() {
  const { planner, nameFor } = useApp();
  const step = useStep();
  const [view, setView] = useState<'todo' | 'ready' | 'given' | 'all'>('todo');
  const [buying, setBuying] = useState<Gift | null>(null);
  const [notes, setNotes] = useState<Gift | null>(null);
  const list = planner.gifts.filter((g) => isOnList(g) && !isRefunded(g));
  const ready = list.filter((g) => isReady(g.prep) && !g.prep.delivered);
  const given = list.filter((g) => g.prep.delivered);
  const todo = list.filter((g) => !isReady(g.prep) && !g.prep.delivered);
  // Closest to finished first: small wins keep things moving.
  const shown = [...{ todo, ready, given, all: list }[view]].sort((a, b) => prepPercent(b.prep) - prepPercent(a.prep) || a.name.localeCompare(b.name));
  const press = (g: Gift, s: PrepStep) => (s === 'purchased' && !g.prep.purchased ? setBuying(g) : void step(g, s, !g.prep[s]));

  if (!list.length) return (
    <>
      <Banner tint="mint" art="ribbon" title="The finishing touches">Paper, ribbon, tag and a few good words.</Banner>
      <div className="card"><Empty art="paper" title="Nothing to wrap yet" action={<LinkButton to="/shopping" kind="primary" icon={<ShoppingBag size={18} />}>Go to the shopping list</LinkButton>}>Once a gift is on your shopping list, its checklist shows up here.</Empty></div>
    </>
  );
  return (
    <>
      <section className="shelf card tint t-mint">
        <div className="shelf-text">
          <h2>{ready.length ? `${ready.length} ready to give` : given.length === list.length ? 'All handed over' : 'The ready shelf'}</h2>
          <p>{ready.length ? (todo.length ? `${todo.length} more still ${todo.length === 1 ? 'needs' : 'need'} some attention.` : 'Nothing left to wrap. Lovely work.') : given.length === list.length ? 'Every gift has found its person.' : 'Finished gifts stand here until you hand them over.'}</p>
        </div>
        <div className="shelf-row">
          {ready.map((g) => <button key={g.id} type="button" onClick={() => setNotes(g)} aria-label={`${g.name} for ${nameFor(g) ?? 'nobody yet'}`}><Art name={boxFor(g.id)} /><span className="pill t-plain raised"><span className="clip">{nameFor(g) ?? g.name}</span></span></button>)}
          {!ready.length && <Art name={given.length === list.length ? 'star' : 'ribbon'} className="floaty ghost" />}
        </div>
      </section>
      <Segments label="Show" value={view} onChange={setView} options={[{ value: 'todo', label: 'Needs attention', count: todo.length }, { value: 'ready', label: 'Ready', count: ready.length }, { value: 'given', label: 'Handed over', count: given.length }, { value: 'all', label: 'All', count: list.length }]} />
      {shown.length ? (
        <ul className="grid" style={{ '--min': '400px' } as object}>
          {shown.map((g) => {
            const pct = prepPercent(g.prep);
            const done = isReady(g.prep);
            return (
              <li key={g.id} className={cx('card prep', done && 'done')}>
                <div className="row" style={{ gap: 14 }}>
                  {done ? <Art name={boxFor(g.id)} size={64} /> : <GiftThumb gift={g} size={60} />}
                  <div className="grow"><h3 className="clip2">{g.name}</h3><div className="row wrap" style={{ gap: 7 }}><span className="small muted">{nameFor(g) ? `For ${nameFor(g)}` : 'No recipient yet'}</span>{g.prep.delivered ? <Pill tint="mint">Handed over</Pill> : done && <Pill tint="mint">Ready to give</Pill>}</div></div>
                  <Ring value={pct} label={`${g.name} prepared`} tint={pct === 100 || done ? 'mint' : 'lav'} />
                </div>
                <div className="steps" role="group" aria-label={`Checklist for ${g.name}`}>
                  {PREP_STEPS.map((s) => (
                    <button key={s} type="button" role="checkbox" aria-checked={g.prep[s]} aria-label={PREP_LABEL[s]} title={PREP_LABEL[s]} onClick={() => press(g, s)}>
                      <Art name={STEP_ART[s]} />{g.prep[s] && <span className="tick"><Check size={13} strokeWidth={3.5} /></span>}<span>{SHORT[s]}</span>
                    </button>
                  ))}
                </div>
                <div className="row between prep-foot">
                  <p className="small muted clip2">{g.cardMessage ? `“${g.cardMessage}”` : g.wrapNotes || g.personalNotes || g.deliveryNotes || 'No card message or notes yet'}</p>
                  <Button small icon={<Pencil size={15} />} onClick={() => setNotes(g)}>Notes</Button>
                </div>
              </li>
            );
          })}
        </ul>
      ) : <div className="card">{view === 'todo' ? <Empty art="star" title="Nothing needs you right now">Every gift is ready or already handed over.</Empty> : view === 'ready' ? <Empty art="ribbon" title="None ready yet">Buy, wrap, tag and write the card, and a gift moves here.</Empty> : <Empty art="truck" title="Nothing handed over yet">Tick the last step when a gift reaches its person.</Empty>}</div>}
      {buying && <PurchaseDialog gift={buying} onClose={() => setBuying(null)} />}
      {notes && <NotesDialog gift={notes} onClose={() => setNotes(null)} />}
    </>
  );
}

function NotesDialog({ gift, onClose }: { gift: Gift; onClose: () => void }) {
  const { nameFor, person } = useApp();
  const toast = useToast();
  const step = useStep();
  const r = person(gift.recipientId);
  const f = useForm({ cardMessage: gift.cardMessage, wrapNotes: gift.wrapNotes, personalNotes: gift.personalNotes, deliveryNotes: gift.deliveryNotes });
  const save = (handOver = false) => f.submit(async () => {
    await api.patch(`/gifts/${gift.id}`, f.values);
    if (handOver) await step(gift, 'delivered', true);
    toast(handOver ? `${gift.name} has been handed over` : 'Notes saved');
    onClose();
  });
  return (
    <Modal title={gift.name} art="card" onClose={onClose} onSubmit={() => void save()} footer={<>{isReady(gift.prep) && !gift.prep.delivered && <Button tint="mint" onClick={() => void save(true)} disabled={f.busy}>Handed over</Button>}<span className="grow" /><Button onClick={onClose}>Cancel</Button><Button type="submit" kind="primary" busy={f.busy}>Save notes</Button></>}>
      <FormError>{f.errors.form}</FormError>
      {(gift.reason || (r && r.colours.length > 0)) && <div className="well small">{gift.reason && <p><strong>Why you chose it:</strong> {gift.reason}</p>}{r && r.colours.length > 0 && <p><strong>{r.name} loves:</strong> {r.colours.join(', ').toLowerCase()}</p>}</div>}
      <AreaField label="Card message" value={f.values.cardMessage} onChange={(x) => f.set('cardMessage', x)} error={f.errors.cardMessage} placeholder={`Dear ${nameFor(gift) ?? 'you'}, …`} rows={4} maxLength={4000} />
      <AreaField label="Wrapping" value={f.values.wrapNotes} onChange={(x) => f.set('wrapNotes', x)} placeholder="Brown paper, green ribbon, a sprig of rosemary" rows={2} maxLength={2000} />
      <AreaField label="Personal touches" value={f.values.personalNotes} onChange={(x) => f.set('personalNotes', x)} placeholder="Engraving, a photo tucked inside, a hand-drawn tag" rows={2} maxLength={2000} />
      <AreaField label="Handing it over" value={f.values.deliveryNotes} onChange={(x) => f.set('deliveryNotes', x)} placeholder="Taking it to lunch on the 24th" rows={2} maxLength={2000} />
    </Modal>
  );
}
