import { Cake, NotebookPen, Plus } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { daysBetween, formatDay, nextBirthday } from '../../shared/dates.ts';
import { isOnList, isRefunded } from '../../shared/status.ts';
import { RecipientDialog } from '../dialogs/RecipientDialog.tsx';
import { useApp } from '../lib/app.tsx';
import { Avatar, Banner, Bar, Button, Empty, Pill, cx } from '../ui/basics.tsx';
import type { Tint } from '../ui/basics.tsx';
import { SearchBox } from '../ui/forms.tsx';

/** Colour belongs to the person, not their place in the list, so filtering does not repaint anyone. */
export function tintOf(id: string): Tint {
  const tints: Tint[] = ['lav', 'pink', 'gold', 'blue', 'mint'];
  return tints[[...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % tints.length]!;
}

export function Recipients() {
  const { planner, budget, money, today } = useApp();
  const [adding, setAdding] = useState(false);
  const [q, setQ] = useState('');
  const [rel, setRel] = useState('');
  const [sort, setSort] = useState('name');
  const giftsFor = (id: string) => planner.gifts.filter((g) => g.recipientId === id && isOnList(g) && !isRefunded(g));
  const rels = [...new Set(planner.recipients.map((r) => r.relationship))].sort();
  const t = q.trim().toLowerCase();
  const people = planner.recipients
    .filter((r) => (rel === 'none' ? !giftsFor(r.id).length : !rel || r.relationship === rel))
    .filter((r) => !t || [r.name, r.relationship, r.notes, ...r.interests, ...r.brands, ...r.colours, ...planner.memories.filter((m) => m.recipientId === r.id).map((m) => m.text)].some((x) => x.toLowerCase().includes(t)))
    .sort((a, b) =>
      sort === 'birthday' ? (a.birthday ? nextBirthday(a.birthday, today) : '9').localeCompare(b.birthday ? nextBirthday(b.birthday, today) : '9')
      : sort === 'recent' ? b.createdAt.localeCompare(a.createdAt)
      : a.name.localeCompare(b.name));
  const add = <Button kind="primary" icon={<Plus size={18} />} onClick={() => setAdding(true)}>Add a person</Button>;
  return (
    <>
      <Banner tint="pink" art="journal" title="Your memory journal" action={add}>The little things people say all year, kept safe until you need them.</Banner>
      {planner.recipients.length === 0 ? (
        <div className="card"><Empty art="gift_lavender" title="Who comes to mind first?" action={add}>Add someone you love and jot down what makes them light up. Next time they mention wanting something, you will have a place to keep it.</Empty></div>
      ) : (
        <>
          <div className="toolbar">
            <SearchBox value={q} onChange={setQ} label="Search names, interests, memories" />
            <select className="input" aria-label="Filter" value={rel} onChange={(e) => setRel(e.target.value)}><option value="">Everyone</option><option value="none">No gift planned yet</option>{rels.map((r) => <option key={r}>{r}</option>)}</select>
            <select className="input" aria-label="Sort by" value={sort} onChange={(e) => setSort(e.target.value)}><option value="name">Name, A to Z</option><option value="birthday">Next birthday</option><option value="recent">Recently added</option></select>
          </div>
          {people.length ? (
            <ul className="grid" style={{ '--min': '262px' } as object}>
              {people.map((r) => {
                const gifts = giftsFor(r.id);
                const bought = gifts.filter((g) => g.prep.purchased).length;
                const memories = planner.memories.filter((m) => m.recipientId === r.id);
                const line = budget.byRecipient.find((l) => l.key === r.id);
                const days = r.birthday ? daysBetween(today, nextBirthday(r.birthday, today)) : null;
                const tint = tintOf(r.id);
                return (
                  <li key={r.id}>
                    <Link to={`/recipients/${r.id}`} className={cx('card lift person', `t-${tint}`)}>
                      <div className="person-top"><Avatar who={r} size={88} /><div className="grow"><h3 className="clip2">{r.name}</h3><span className="small">{r.relationship}</span></div></div>
                      <div className="person-body">
                        <div className="chips">{r.interests.slice(0, 3).map((i) => <Pill key={i} tint={tint}>{i}</Pill>)}{!r.interests.length && <span className="small muted">No interests noted yet</span>}</div>
                        <p className="quote clip2">{memories[0] ? `“${memories[0].text}”` : 'No memories yet. What did they mention last?'}</p>
                        <div className="row between small"><span>{gifts.length ? `${bought} of ${gifts.length} bought` : 'No gift planned yet'}</span>{line?.budget != null && <span className={line.level === 'over' ? 'err' : 'muted'}>{money(line.projected)} of {money(line.budget)}</span>}</div>
                        <Bar thin tint={tint} value={gifts.length ? (bought / gifts.length) * 100 : 0} label={`Gifts bought for ${r.name}`} />
                        <div className="row between small muted"><span className="row" style={{ gap: 6 }}><NotebookPen size={15} />{memories.length} {memories.length === 1 ? 'memory' : 'memories'}</span>{r.birthday && <span className="row" style={{ gap: 6 }}><Cake size={15} />{days! <= 30 ? (days === 0 ? 'Today!' : `${days} days`) : formatDay(r.birthday, { short: true })}</span>}</div>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : <div className="card"><Empty art="lens" title="No one matches that" action={<Button onClick={() => { setQ(''); setRel(''); }}>Clear filters</Button>}>Try a different name or interest.</Empty></div>}
        </>
      )}
      {adding && <RecipientDialog onClose={() => setAdding(false)} />}
    </>
  );
}
