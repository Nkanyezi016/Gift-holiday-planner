import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bookmark, Check, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { formatDay } from '../../shared/dates.ts';
import { formatMoney } from '../../shared/money.ts';
import type { SantaInvite, SantaReveal } from '../../shared/types.ts';
import { ApiError, api } from '../lib/api.ts';
import { useAct, useMe, usePageTitle } from '../lib/app.tsx';
import { Art, Avatar, Button, Empty, LinkButton, Notice, Pill } from '../ui/basics.tsx';
import { useConfirm } from '../ui/feedback.tsx';
import { AreaField } from '../ui/forms.tsx';

/** This device remembers which private page belongs to it, so the invite link leads back there. */
const remembered = (code: string) => {
  try { return localStorage.getItem(`mpho-santa-${code}`); } catch { return null; }
};
const remember = (code: string, token: string) => {
  try { localStorage.setItem(`mpho-santa-${code}`, token); } catch { /* Private browsing: the page works, it is just not remembered. */ }
};

const Solo = ({ children }: { children: ReactNode }) => (
  <main className="solo"><div className="card wide">{children}</div></main>
);
const Facts = ({ g }: { g: Pick<SantaReveal, 'exchangeDate' | 'spendLimit' | 'currency'> }) =>
  g.exchangeDate || g.spendLimit !== null ? (
    <div className="chips centre">
      {g.exchangeDate && <Pill tint="pink">Exchange on {formatDay(g.exchangeDate)}</Pill>}
      {g.spendLimit !== null && <Pill tint="gold">Spend up to {formatMoney(g.spendLimit, g.currency)}</Pill>}
    </div>
  ) : null;
const Broken = ({ error, retry }: { error: unknown; retry: () => void }) => (
  <Solo>
    {error instanceof ApiError && error.status === 404
      ? <Empty art="envelope" title="This link does not work any more">Ask the organiser for the group’s invite link and pick your name again.</Empty>
      : <Empty art="bell" title="This page could not be loaded" action={<Button kind="primary" onClick={retry}>Try again</Button>}>{error instanceof ApiError ? error.message : 'Check your connection.'}</Empty>}
  </Solo>
);

export function SantaInvitePage() {
  usePageTitle('Secret Santa');
  const { code = '' } = useParams();
  const navigate = useNavigate();
  const confirm = useConfirm();
  const act = useAct();
  const q = useQuery({ queryKey: ['santa-invite', code], queryFn: () => api.get<SantaInvite>(`/santa/invite/${code}`), retry: false });
  const [busy, setBusy] = useState(false);
  const token = remembered(code);
  if (q.isPending) return <Solo><div className="skel" style={{ height: 320 }} /></Solo>;
  if (!q.data) return <Broken error={q.error} retry={() => void q.refetch()} />;
  const g = q.data;
  const claim = async (p: SantaInvite['participants'][number]) => {
    if (!(await confirm({ title: `You are ${p.name}?`, art: `av_${p.avatar}`, body: 'Each name can be taken once. Picking someone else’s would lock them out.', confirm: 'Yes, that’s me' }))) return;
    setBusy(true);
    const r = await act(() => api.post<{ token: string }>(`/santa/invite/${code}/claim/${p.id}`));
    setBusy(false);
    if (!r) return;
    remember(code, r.token);
    void navigate(`/my-santa/${r.token}`);
  };
  return (
    <Solo>
      <div className="stack centre">
        <Art name="hat" className="floaty" size={130} />
        <h1>{g.groupName}</h1>
        <p>{g.hostName} invited you to a Secret Santa. {g.drawn ? 'The names are drawn.' : 'The names will be drawn soon.'}</p>
        <Facts g={g} />
        {token && <Notice tint="mint">You already picked a name on this device. <Link className="text-btn" to={`/my-santa/${token}`}>Open your private page</Link></Notice>}
        <h2 style={{ marginTop: 8 }}>Which one is you?</h2>
        <div className="pick">
          {g.participants.map((p) => <button key={p.id} type="button" disabled={p.claimed || busy} onClick={() => claim(p)}><Avatar who={p} size={76} /><span className="wrap-any">{p.name}</span>{p.claimed && <small><Check size={12} strokeWidth={3} />Taken</small>}</button>)}
        </div>
        <p className="hint">Is your name missing or already taken? Ask {g.hostName} to add or reset it.</p>
      </div>
    </Solo>
  );
}

const CONFETTI = Array.from({ length: 34 }, (_, i) => ({ x: (i * 37) % 100, d: (i * 53) % 90, r: (i * 97) % 360, c: ['lav', 'pink', 'gold', 'mint', 'blue'][i % 5]!, s: 7 + ((i * 7) % 7) }));

export function SantaRevealPage() {
  usePageTitle('Your Secret Santa');
  const { token = '' } = useParams();
  const me = useMe();
  const qc = useQueryClient();
  const act = useAct();
  const key = ['santa-mine', token];
  const q = useQuery({ queryKey: key, queryFn: () => api.get<SantaReveal>(`/santa/mine/${token}`), retry: false, refetchInterval: (s) => (s.state.data && !s.state.data.drawn ? 20_000 : false) });
  const [stage, setStage] = useState<'idle' | 'shaking' | 'fresh'>('idle');
  const [wish, setWish] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    // A new draw puts the name back in the hat.
    if (q.data && !q.data.revealed) setStage((s) => (s === 'fresh' ? 'idle' : s));
  }, [q.data]);
  if (q.isPending) return <Solo><div className="skel" style={{ height: 380 }} /></Solo>;
  if (!q.data) return <Broken error={q.error} retry={() => void q.refetch()} />;
  const r = q.data;
  const open = async () => {
    setStage('shaking');
    const [data] = await Promise.all([
      act(() => api.post<SantaReveal>(`/santa/mine/${token}/reveal`)),
      new Promise((done) => setTimeout(done, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1500)),
    ]);
    if (data) qc.setQueryData(key, data);
    setStage(data ? 'fresh' : 'idle');
  };
  const shown = stage !== 'shaking' ? r.match : null;
  const text = wish ?? r.me.wishlist;
  const save = async () => {
    setSaving(true);
    if (await act(() => api.patch(`/santa/mine/${token}`, { wishlist: text }), 'Wishlist saved. Your Santa can see it.')) setWish(null);
    setSaving(false);
  };
  return (
    <Solo>
      <div className="stack centre">
        <p className="row" style={{ justifyContent: 'center' }}><Avatar who={r.me} size={36} /><span>Hi {r.me.name}, this is your private page for <strong>{r.groupName}</strong></span></p>
        <div className="stack centre" aria-live="polite">
          <div className={`stage ${stage} ${shown ? 'open' : ''}`}>
            {stage === 'fresh' && <div className="confetti" aria-hidden="true">{CONFETTI.map((c, i) => <i key={i} style={{ left: `${c.x}%`, animationDelay: `${c.d * 8}ms`, width: c.s, height: c.s * 1.6, background: `var(--${c.c})`, '--r': `${c.r}deg` } as CSSProperties} />)}</div>}
            {shown && <div className="slip"><Avatar who={shown} size={104} tint="pink" /><span className="small">You are buying for</span><strong className="wrap-any">{shown.name}</strong></div>}
            <Art name="hat" className="the-hat" />
          </div>
          {shown ? (
            <>
              {shown.wishlist ? <div className="well wishes"><span className="small muted">{shown.name} would love</span><p className="pre wrap-any">{shown.wishlist}</p></div> : <p className="muted">{shown.name} has not written a wishlist yet. Check back later.</p>}
              <p className="small">Shh. Only you can see this.</p>
            </>
          ) : r.drawn ? (
            <>
              <h1>There’s a name in the hat for you</h1>
              <p>Make sure nobody is looking over your shoulder.</p>
              <Button kind="primary" icon={<Sparkles size={18} />} disabled={stage === 'shaking'} onClick={open}>{stage === 'shaking' ? 'Rummaging…' : 'Pull a name'}</Button>
            </>
          ) : (
            <>
              <h1>The hat is still filling up</h1>
              <p>The names have not been drawn yet. Come back to this page once the organiser says so.</p>
            </>
          )}
        </div>
        <Facts g={r} />
        {r.note && <p className="pre wrap-any">{r.note}</p>}
        <form className="well stack wish-form" style={{ '--gap': '10px' } as object} onSubmit={(e) => { e.preventDefault(); void save(); }}>
          <AreaField label="Your own wishlist" value={text} onChange={setWish} placeholder="Good coffee, a novel, warm socks in size 6" hint="The organiser and the others in the group can read it." maxLength={1000} />
          <div><Button type="submit" small kind="primary" busy={saving} disabled={text === r.me.wishlist}>Save wishlist</Button></div>
        </form>
        <Notice tint="gold" icon={<Bookmark size={18} />}>Bookmark this page. Its address is your key, so keep it to yourself.</Notice>
        {me.data ? <LinkButton to="/secret-santa" small>Back to MPHO</LinkButton> : me.data === null && <LinkButton to="/welcome" small>Plan your own gifts with MPHO</LinkButton>}
      </div>
    </Solo>
  );
}
