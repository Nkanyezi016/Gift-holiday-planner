import { useQueryClient } from '@tanstack/react-query';
import { Bookmark, ExternalLink, Pencil, Plus, RefreshCw, ShoppingBag, Sparkles, ThumbsDown, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { ageGroupOf } from '../../shared/dates.ts';
import { CATEGORIES, CATEGORY_ART } from '../../shared/options.ts';
import type { Gift, Suggestion, SuggestionResult } from '../../shared/types.ts';
import { GiftDialog } from '../dialogs/GiftDialog.tsx';
import { RecipientDialog } from '../dialogs/RecipientDialog.tsx';
import { ApiError, api } from '../lib/api.ts';
import { useAct, useApp } from '../lib/app.tsx';
import { Art, Avatar, Banner, Button, Card, Empty, GiftThumb, IconButton, Notice, Pill, cx } from '../ui/basics.tsx';
import type { Tint } from '../ui/basics.tsx';
import { useConfirm, useToast } from '../ui/feedback.tsx';
import { MoneyField, Segments, SelectField } from '../ui/forms.tsx';

const TINTS: Tint[] = ['lav', 'pink', 'gold', 'blue', 'mint'];
const catTint = (c: string) => TINTS[(CATEGORIES as readonly string[]).indexOf(c) % TINTS.length] ?? 'lav';

export function Ideas() {
  const { planner, settings, user, budget, money, today, person, nameFor } = useApp();
  const act = useAct();
  const qc = useQueryClient();
  const toast = useToast();
  const confirm = useConfirm();
  const [params, setParams] = useSearchParams();
  const forId = person(params.get('for'))?.id ?? planner.recipients[0]?.id ?? null;
  const who = person(forId);
  const [amount, setAmount] = useState<number | null>(null);
  const [category, setCategory] = useState<string | null>(null);
  const [source, setSource] = useState<'library' | 'claude'>(user.aiAvailable && settings.useAi ? 'claude' : 'library');
  const [result, setResult] = useState<(SuggestionResult & { forId: string }) | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Gift | null>(null);
  const [scope, setScope] = useState<'all' | 'person'>(params.get('for') ? 'person' : 'all');
  const shown = useRef<string[]>([]);
  const run = useRef(0);

  const wanted = params.get('gift');
  useEffect(() => {
    if (wanted) setEditing(planner.gifts.find((g) => g.id === wanted) ?? null);
    // Opened from a link; later data refreshes must not reopen it.
  }, [wanted]);

  const line = budget.byRecipient.find((l) => l.key === forId);
  useEffect(() => {
    // Start from what is left of this person's budget. After that the field belongs to the user.
    // When little is left, their whole budget is a better limit: a new idea may replace something on the list.
    const left = who?.budget != null ? Math.round(who.budget - (line?.projected ?? 0)) : null;
    setAmount(left === null ? null : left >= who!.budget! / 4 ? left : who!.budget);
    setResult(null);
    setError('');
    setBusy(false);
    shown.current = [];
    run.current++;
  }, [forId]);

  const find = async (more = false) => {
    if (!forId || Number.isNaN(amount)) return;
    if (!more) shown.current = [];
    const mine = ++run.current;
    setBusy(true);
    setError('');
    try {
      const r = await api.post<SuggestionResult>('/suggestions', { recipientId: forId, budget: amount, category, source, shown: shown.current });
      if (mine !== run.current) return;
      shown.current.push(...r.suggestions.map((s) => s.name));
      setResult({ ...r, forId });
    } catch (e) {
      if (mine === run.current) setError(e instanceof ApiError ? e.message : 'Ideas could not be loaded.');
    } finally {
      if (mine === run.current) setBusy(false);
    }
  };
  const drop = (name: string) => setResult((r) => r && { ...r, suggestions: r.suggestions.filter((s) => s.name !== name) });
  const keep = async (s: Suggestion, status: 'idea' | 'planned') => {
    const { linkLabel: _, ...gift } = s;
    if (await act(() => api.post('/gifts', { ...gift, recipientId: forId, status }), status === 'idea' ? `Saved for ${who!.name}` : `On your list for ${who!.name}`)) drop(s.name);
  };
  const reject = async (s: Suggestion) => {
    const recipientId = forId;
    drop(s.name);
    if (!(await act(() => api.post('/rejected', { recipientId, name: s.name })))) return;
    toast(`Will not suggest “${s.name}” again`, 'good', {
      label: 'Undo',
      run: () => void act(() => api.del('/rejected', { recipientId, name: s.name })).then((ok) => {
        if (ok) setResult((r) => (r && r.forId === recipientId ? { ...r, suggestions: [s, ...r.suggestions] } : r));
        void qc.invalidateQueries();
      }),
    });
  };
  const removeIdea = async (g: Gift) => {
    if (await confirm({ title: 'Delete this idea?', art: 'gift_lavender', body: g.name, confirm: 'Delete' })) void act(() => api.del(`/gifts/${g.id}`), 'Idea deleted');
  };

  if (!planner.recipients.length) {
    return (
      <>
        <Banner tint="gold" art="star" title="Ideas that start with the person">Tell MPHO who they are, and it finds gifts with a reason behind them.</Banner>
        <div className="card"><Empty art="gift_gold" title="Who are you looking for?" action={<Button kind="primary" icon={<Plus size={18} />} onClick={() => setAdding(true)}>Add a person</Button>}>Add someone with an interest or two, and ideas will be matched to them.</Empty></div>
        {adding && <RecipientDialog onClose={() => setAdding(false)} />}
      </>
    );
  }

  const ideas = planner.gifts.filter((g) => g.status === 'idea');
  const saved = scope === 'person' ? ideas.filter((g) => g.recipientId === forId) : ideas;
  const memories = planner.memories.filter((m) => m.recipientId === forId);
  const rejected = planner.rejected.filter((x) => x.recipientId === forId);
  const based = who ? [ageGroupOf(who, today), ...who.interests, ...who.personality].filter((x): x is string => !!x) : [];
  return (
    <>
      <section className="card finder">
        <div className="finder-who">
          <Art name="lens" className="floaty" />
          <div className="grow stack" style={{ '--gap': '12px' } as object}>
            <h2>Who is it for?</h2>
            <div className="faces" role="group" aria-label="Choose a person">
              {planner.recipients.map((r) => <button key={r.id} type="button" aria-pressed={r.id === forId} onClick={() => setParams({ for: r.id }, { replace: true })}><Avatar who={r} size={66} /><span className="clip">{r.name}</span></button>)}
            </div>
          </div>
        </div>
        {who && (
          <div className="well stack" style={{ '--gap': '10px' } as object}>
            <span className="small muted">Matching on</span>
            <div className="chips">
              {based.slice(0, 9).map((b) => <Pill key={b} tint="lav">{b}</Pill>)}
              {memories.length > 0 && <Pill tint="pink">{memories.length} {memories.length === 1 ? 'memory' : 'memories'}</Pill>}
              {!based.length && !memories.length && <span>Nothing recorded yet. <Link className="text-btn" to={`/recipients/${who.id}`}>Fill in {who.name}’s profile</Link></span>}
              {who.dislikes.length > 0 && <Pill><span className="clip">Avoiding {who.dislikes.join(', ')}</span></Pill>}
            </div>
          </div>
        )}
        <div className="finder-row">
          <MoneyField label="Spend up to" value={amount} onChange={setAmount} currency={settings.currency} placeholder="Any" />
          <SelectField label="Category" value={category} onChange={setCategory} options={CATEGORIES.filter((c) => c !== 'Other')} empty="Surprise me" />
          <Button kind="primary" busy={busy} icon={<Sparkles size={18} />} onClick={() => void find()}>Find ideas</Button>
        </div>
        {line?.budget != null && <p className="hint">{line.projected < line.budget ? `${money(line.budget - line.projected)} of ${who?.name}’s ${money(line.budget)} is still free.` : `${who?.name}’s budget of ${money(line.budget)} is already used up by what is on your list.`}</p>}
        {user.aiAvailable && settings.useAi && (
          <div className="row wrap">
            <Segments label="Where ideas come from" value={source} onChange={setSource} options={[{ value: 'claude', label: 'Claude AI' }, { value: 'library', label: 'MPHO’s library' }]} />
            <span className="hint">{source === 'claude' ? 'Sends interests, personality and journal notes, as written, to Anthropic. Their name and private notes stay here.' : 'Matched on this server. Nothing is sent anywhere.'}</span>
          </div>
        )}
      </section>

      {error && <Notice tint="pink">{error}</Notice>}
      {(result || busy) && (
        <section className="stack" aria-busy={busy}>
          <div className="row between wrap">
            <h2>Ideas for {who?.name}</h2>
            {result && !busy && <Pill tint={result.source === 'claude' ? 'lav' : 'gold'} raised>{result.source === 'claude' ? 'Written by Claude' : 'From MPHO’s gift library'}</Pill>}
          </div>
          {result?.notice && !busy && <Notice tint="gold">{result.notice}</Notice>}
          {busy ? (
            <div className="grid" style={{ '--min': '300px' } as object}>{[1, 2, 3, 4].map((i) => <div key={i} className="skel" style={{ height: 290 }} />)}</div>
          ) : result!.suggestions.length ? (
            <ul className="grid" style={{ '--min': '300px' } as object}>
              {result!.suggestions.map((s) => (
                <li key={s.name} className={cx('card idea', `t-${catTint(s.category)}`)}>
                  <div className="idea-top"><Art name={CATEGORY_ART[s.category] ?? 'gift_lavender'} /><Pill tint={catTint(s.category)} raised>{s.category}</Pill><strong className="price">{s.estimate === null ? 'Price varies' : `About ${money(s.estimate)}`}</strong></div>
                  <h3>{s.name}</h3>
                  <p>{s.description}</p>
                  <p className="why"><strong>Why {who?.name}:</strong> {s.reason}</p>
                  {s.link && <a className="text-btn small row" style={{ gap: 5 }} href={s.link} target="_blank" rel="noreferrer">{s.linkLabel}<ExternalLink size={14} /></a>}
                  <div className="row idea-foot">
                    <Button small kind="primary" icon={<ShoppingBag size={16} />} onClick={() => keep(s, 'planned')}>Add to list</Button>
                    <Button small icon={<Bookmark size={16} />} onClick={() => keep(s, 'idea')}>Save</Button>
                    <IconButton small label={`Not for ${who?.name}: ${s.name}`} onClick={() => reject(s)}><ThumbsDown size={16} /></IconButton>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <div className="card">
              {shown.current.length
                ? <Empty art="lens" title="That is the whole batch">Ask for more, change the category, or add a fresh memory for new directions.</Empty>
                : <Empty art="lens" title="No match within these limits">Try a higher amount or another category, or add more interests to their profile.</Empty>}
            </div>
          )}
          {result && !busy && shown.current.length > 0 && (
            <div className="row" style={{ justifyContent: 'center' }}>
              {result.exhausted ? <Button icon={<RefreshCw size={17} />} onClick={() => void find()}>Start over</Button> : <Button icon={<RefreshCw size={17} />} onClick={() => void find(true)}>Show me more</Button>}
            </div>
          )}
          {result && !busy && <p className="hint" style={{ textAlign: 'center' }}>Prices are rough guides. Check the shop before you decide.</p>}
        </section>
      )}

      <Card title="Saved ideas" action={<Segments label="Show ideas for" value={scope} onChange={setScope} options={[{ value: 'all', label: 'Everyone' }, { value: 'person', label: who?.name ?? '' }]} />}>
        {saved.length ? (
          <div className="divide">
            {saved.map((g) => (
              <div key={g.id} className="line wrap-line">
                <GiftThumb gift={g} size={54} />
                <span className="grow"><strong className="clip2">{g.name}</strong><span className="small muted clip2">{[nameFor(g) ? `For ${nameFor(g)}` : 'Nobody yet', g.estimate !== null && money(g.estimate)].filter(Boolean).join(' · ')}</span></span>
                <span className="row" style={{ gap: 4 }}>
                  {g.link && <a className="icon-btn sm flat" href={g.link} target="_blank" rel="noreferrer" aria-label={`Open link for ${g.name}`} title="Open link"><ExternalLink size={16} /></a>}
                  <IconButton small flat label={`Edit ${g.name}`} onClick={() => setEditing(g)}><Pencil size={16} /></IconButton>
                  <IconButton small flat label={`Delete ${g.name}`} onClick={() => removeIdea(g)}><Trash2 size={16} /></IconButton>
                  <Button small kind="primary" icon={<ShoppingBag size={16} />} onClick={() => act(() => api.post(`/gifts/${g.id}/status`, { status: 'planned' }), 'Moved to your shopping list')}>Add to list</Button>
                </span>
              </div>
            ))}
          </div>
        ) : <Empty compact art="gift_gold" title="No saved ideas">Ideas you save land here until you decide.</Empty>}
      </Card>
      {rejected.length > 0 && (
        <details className="card">
          <summary>{rejected.length} {rejected.length === 1 ? 'idea' : 'ideas'} you turned down for {who?.name}</summary>
          <div className="chips" style={{ marginTop: 14 }}>{rejected.map((x) => <button key={x.id} type="button" className="choice" onClick={() => act(() => api.del('/rejected', { recipientId: x.recipientId, name: x.name }), 'It can be suggested again')}>{x.name} · allow again</button>)}</div>
        </details>
      )}
      {editing && <GiftDialog gift={editing} onClose={() => { setEditing(null); if (wanted) setParams({}, { replace: true }); }} />}
    </>
  );
}
