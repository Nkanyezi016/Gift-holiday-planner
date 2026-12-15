import { ArrowLeft, ExternalLink, Gift as GiftIcon, Lightbulb, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { ageGroupOf, ageOn, daysBetween, formatDay, nextBirthday, relativeDays } from '../../shared/dates.ts';
import { wishIn } from '../../shared/recommend.ts';
import { prepPercent } from '../../shared/status.ts';
import type { Gift, Memory } from '../../shared/types.ts';
import { GiftDialog } from '../dialogs/GiftDialog.tsx';
import type { GiftSeed } from '../dialogs/GiftDialog.tsx';
import { MemoryDialog } from '../dialogs/MemoryDialog.tsx';
import { RecipientDialog } from '../dialogs/RecipientDialog.tsx';
import { api, imageUrl } from '../lib/api.ts';
import { useAct, useApp } from '../lib/app.tsx';
import { Avatar, Bar, Button, Card, Empty, GiftThumb, IconButton, LinkButton, Pill, StatusPill, cx } from '../ui/basics.tsx';
import { useConfirm } from '../ui/feedback.tsx';
import { SearchBox } from '../ui/forms.tsx';
import { tintOf } from './Recipients.tsx';

export function Profile() {
  const { id = '' } = useParams();
  const app = useApp();
  const { planner, money, budget, today } = app;
  const act = useAct();
  const confirm = useConfirm();
  const navigate = useNavigate();
  const [dialog, setDialog] = useState<'edit' | 'memory' | { memory: Memory } | { gift: Gift } | { seed: GiftSeed } | null>(null);
  const [q, setQ] = useState('');
  const r = app.person(id);
  if (!r) return <div className="card"><Empty art="lens" title="This person is not in your journal" action={<LinkButton to="/recipients" kind="primary">Back to recipients</LinkButton>}>They may have been removed.</Empty></div>;

  const memories = planner.memories.filter((m) => m.recipientId === id);
  const shown = memories.filter((m) => `${m.text} ${m.category ?? ''}`.toLowerCase().includes(q.trim().toLowerCase()));
  const gifts = planner.gifts.filter((g) => g.recipientId === id);
  const line = budget.byRecipient.find((l) => l.key === id);
  const tint = tintOf(id);
  const age = r.birthday ? ageOn(r.birthday, nextBirthday(r.birthday, today)) : null;
  const facts: [string, string[]][] = [['Interests', r.interests], ['Personality', r.personality], ['Favourite colours', r.colours], ['Favourite shops', r.brands], ['Enjoys receiving', r.categories], ['Not for them', r.dislikes]];
  const close = () => setDialog(null);

  const remove = async () => {
    const a = await confirm({
      title: `Remove ${r.name}?`, art: 'journal', confirm: gifts.length ? 'Remove, keep gifts' : 'Remove', danger: true, alt: gifts.length ? 'Remove with gifts' : undefined,
      body: <>Their profile and {memories.length} {memories.length === 1 ? 'memory' : 'memories'} will be deleted, and they will disappear from any shared groups. {gifts.length > 0 && `You can keep the ${gifts.length} ${gifts.length === 1 ? 'gift' : 'gifts'} on your list, so your spending stays right.`}</>,
    });
    if (a && (await act(() => api.del(`/recipients/${id}${a === 'alt' ? '?gifts=delete' : ''}`), `${r.name} was removed`))) void navigate('/recipients');
  };
  const removeMemory = async (m: Memory) => {
    if (await confirm({ title: 'Delete this memory?', art: 'journal', body: `“${m.text}”`, confirm: 'Delete' })) void act(() => api.del(`/memories/${m.id}`), 'Memory deleted');
  };
  const toIdea = (m: Memory) => setDialog({ seed: { recipientId: id, memoryId: m.id, name: wishIn(m.text) ?? '', status: 'idea', link: m.link, photo: m.photo, reason: m.text } });

  return (
    <>
      <div className="row between wrap">
        <Link to="/recipients" className="btn quiet"><ArrowLeft size={18} />All recipients</Link>
        <div className="row"><Button small icon={<Pencil size={16} />} onClick={() => setDialog('edit')}>Edit profile</Button><IconButton small label={`Remove ${r.name}`} onClick={remove}><Trash2 size={17} /></IconButton></div>
      </div>
      <section className={cx('card tint profile', `t-${tint}`)}>
        <Avatar who={r} size={142} />
        <div className="grow stack" style={{ '--gap': '12px' } as object}>
          <div><h2>{r.name}</h2><p>{[r.relationship, ageGroupOf(r, today)].filter(Boolean).join(' · ')}</p></div>
          {r.birthday && <p>Birthday on {formatDay(r.birthday)}, {relativeDays(daysBetween(today, nextBirthday(r.birthday, today)))}{age ? `. Turning ${age}.` : '.'}</p>}
          <div className="row wrap"><Button kind="primary" icon={<Plus size={18} />} onClick={() => setDialog('memory')}>Save a memory</Button><LinkButton to={`/ideas?for=${id}`} icon={<Lightbulb size={18} />}>Find gift ideas</LinkButton></div>
        </div>
        {line?.budget != null && <div className="well budget-chip"><span className="small muted">Budget</span><strong>{money(line.budget)}</strong><Bar thin value={line.budget ? (line.projected / line.budget) * 100 : 100} tint={line.level === 'over' ? 'pink' : line.level === 'near' ? 'gold' : 'mint'} label="Budget planned" /><span className={cx('small', line.level === 'over' ? 'err' : 'muted')}>{line.projected > line.budget ? `${money(line.projected - line.budget)} over` : `${money(line.budget - line.projected)} free`}</span></div>}
      </section>

      <div className="duo journal-duo">
        <section className="stack">
          <div className="row between wrap"><h2>Memories</h2>{memories.length > 4 && <div style={{ width: 240 }}><SearchBox value={q} onChange={setQ} label="Search memories" /></div>}</div>
          {shown.length ? (
            <ul className="notes">
              {shown.map((m) => {
                const gift = m.giftId ? planner.gifts.find((g) => g.id === m.giftId) : null;
                return (
                  <li key={m.id} className={cx('note', `t-${tintOf(m.id)}`)}>
                    {m.photo && <img src={imageUrl(m.photo)} alt="" />}
                    <p className="wrap-any">{m.text}</p>
                    <div className="row wrap small" style={{ gap: 8 }}><span className="muted">{formatDay(m.date, { year: true, short: true })}</span>{m.category && <Pill tint={tintOf(m.id)}>{m.category}</Pill>}{m.link && <a href={m.link} target="_blank" rel="noreferrer" className="text-btn row" style={{ gap: 4 }}>Link<ExternalLink size={13} /></a>}</div>
                    <div className="row between note-foot">
                      {gift ? <button type="button" className="text-btn small clip" onClick={() => setDialog({ gift })}>Became: {gift.name}</button> : <Button small kind="tint" tint={tintOf(m.id)} icon={<GiftIcon size={15} />} onClick={() => toIdea(m)}>Make it a gift</Button>}
                      <span className="row" style={{ gap: 0 }}><IconButton small flat label="Edit memory" onClick={() => setDialog({ memory: m })}><Pencil size={15} /></IconButton><IconButton small flat label="Delete memory" onClick={() => removeMemory(m)}><Trash2 size={15} /></IconButton></span>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : <div className="card">{q ? <Empty compact art="lens" title="No memory matches that" /> : <Empty art="journal" title={`What has ${r.name} said lately?`} action={<Button kind="primary" icon={<Plus size={18} />} onClick={() => setDialog('memory')}>Save the first one</Button>}>“She mentioned wanting a Kindle.” “He loves Arsenal.” Small notes now become the perfect gift later.</Empty>}</div>}
        </section>
        <div className="stack" style={{ '--gap': '22px' } as object}>
          <Card title="Gifts" action={<Button small icon={<Plus size={16} />} onClick={() => setDialog({ seed: { recipientId: id } })}>Add</Button>}>
            {gifts.length ? <div className="divide">{gifts.map((g) => <button key={g.id} type="button" className="line" onClick={() => setDialog({ gift: g })}><GiftThumb gift={g} size={48} /><span className="grow"><strong className="clip2">{g.name}</strong><span className="small muted">{money(g.actual ?? g.estimate)}{g.status !== 'idea' && ` · ${prepPercent(g.prep)}% prepared`}</span></span><StatusPill status={g.status} /></button>)}</div> : <Empty compact art="gift_blue" title="Nothing planned yet" />}
          </Card>
          <Card title={`About ${r.name}`}>
            {facts.some(([, v]) => v.length) ? <dl className="facts">{facts.filter(([, v]) => v.length).map(([k, v]) => <div key={k}><dt className="small muted">{k}</dt><dd className="chips">{v.map((x) => <Pill key={x} tint={k === 'Not for them' ? 'pink' : tint}>{x}</Pill>)}</dd></div>)}</dl> : <p className="muted">Add their interests and favourites to get better gift ideas.</p>}
            {r.notes && <div className="well" style={{ marginTop: 16 }}><p className="small muted">Private notes</p><p className="pre wrap-any">{r.notes}</p></div>}
          </Card>
        </div>
      </div>

      {dialog === 'edit' && <RecipientDialog recipient={r} onClose={close} />}
      {dialog === 'memory' && <MemoryDialog recipientId={id} onClose={close} />}
      {dialog && typeof dialog === 'object' && 'memory' in dialog && <MemoryDialog memory={dialog.memory} recipientId={id} onClose={close} />}
      {dialog && typeof dialog === 'object' && 'gift' in dialog && <GiftDialog gift={dialog.gift} onClose={close} />}
      {dialog && typeof dialog === 'object' && 'seed' in dialog && <GiftDialog seed={dialog.seed} onClose={close} />}
    </>
  );
}
