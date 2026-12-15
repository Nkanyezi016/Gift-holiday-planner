import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Check, Eye, Heart, Pencil, Plus, RotateCcw, Shuffle, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { formatDay } from '../../shared/dates.ts';
import { formatMoney } from '../../shared/money.ts';
import { participantSchema, santaGroupSchema } from '../../shared/schemas.ts';
import type { SantaGroup, SantaParticipant } from '../../shared/types.ts';
import { check } from '../dialogs/check.ts';
import { api } from '../lib/api.ts';
import { useAct, useForm } from '../lib/app.tsx';
import { Art, Avatar, Button, Card, Empty, IconButton, LinkButton, Notice, Pill } from '../ui/basics.tsx';
import { Modal, useConfirm, useToast } from '../ui/feedback.tsx';
import { AreaField, DateField, FormError, MoneyField, TextField } from '../ui/forms.tsx';
import { InviteLink } from '../ui/invite.tsx';

export function SantaGroupPage() {
  const { id = '' } = useParams();
  // Checked now and then, so the organiser sees people join.
  const q = useQuery({ queryKey: ['santa', id], queryFn: () => api.get<SantaGroup>(`/santa/groups/${id}`), retry: false, refetchInterval: 20_000 });
  const act = useAct();
  const confirm = useConfirm();
  const navigate = useNavigate();
  const [dialog, setDialog] = useState<'edit' | 'add' | SantaParticipant | null>(null);
  const [pair, setPair] = useState({ a: '', b: '' });
  if (q.isPending) return <div className="skel" style={{ height: 320 }} />;
  if (!q.data) return <div className="card"><Empty art="lens" title="That group is not here" action={<LinkButton to="/secret-santa" kind="primary">All groups</LinkButton>}>It may have been deleted, or the connection dropped.</Empty></div>;
  const g = q.data;
  const base = `/santa/groups/${id}`;
  const drawn = !!g.drawnAt;
  const name = (pid: string) => g.participants.find((p) => p.id === pid)?.name ?? '';
  const joined = g.participants.filter((p) => p.claimed).length;

  /** Changing who takes part cancels a finished draw, so ask first. */
  const ok = async (what: string) => !drawn || !!(await confirm({ title: 'This cancels the draw', art: 'hat', body: `${what} Everyone will need a new match, so draw the names again afterwards.`, confirm: 'Continue', danger: true }));
  const draw = async () => {
    if (drawn && !(await confirm({ title: 'Draw again?', art: 'hat', body: 'Every current match is thrown away. Tell everyone to open their private page again, especially anyone who has looked already.', confirm: 'Draw again', danger: true }))) return;
    void act(() => api.post(`${base}/draw`), 'Names drawn. Share the link and let the secrets begin.');
  };
  const remove = async (p: SantaParticipant) => {
    if (drawn ? await ok(`Removing ${p.name} changes the group.`) : await confirm({ title: `Remove ${p.name}?`, art: 'hat', body: 'Their private page stops working.', confirm: 'Remove' })) void act(() => api.del(`${base}/participants/${p.id}`), `${p.name} was removed`);
  };
  const reset = async (p: SantaParticipant) => {
    if (await confirm({ title: `Reset ${p.name}’s spot?`, art: 'envelope', body: 'Use this when someone lost their private link, or picked the wrong name. The old link stops working and they can choose their name again.', confirm: 'Reset' })) void act(() => api.post(`${base}/participants/${p.id}/reset`), `${p.name} can pick their name again`);
  };
  const keepApart = async () => {
    if (!(await ok('A new rule changes who can draw whom.'))) return;
    if (await act(() => api.post(`${base}/exclusions`, pair), 'They will not draw each other')) setPair({ a: '', b: '' });
  };
  const destroy = async () => {
    if ((await confirm({ title: `Delete ${g.name}?`, art: 'hat', body: 'All matches and private pages will be gone for everyone.', confirm: 'Delete group', danger: true })) && (await act(() => api.del(base), 'Group deleted'))) void navigate('/secret-santa');
  };
  return (
    <>
      <div className="row between wrap">
        <Link to="/secret-santa" className="btn quiet"><ArrowLeft size={18} />All groups</Link>
        {g.isOwner && <div className="row"><Button small icon={<Pencil size={16} />} onClick={() => setDialog('edit')}>Edit details</Button><IconButton small label="Delete group" onClick={destroy}><Trash2 size={17} /></IconButton></div>}
      </div>
      <section className="card tint t-pink santa-top">
        <Art name="hat" className={drawn ? '' : 'floaty'} />
        <div className="grow stack" style={{ '--gap': '12px' } as object}>
          <h2>{g.name}</h2>
          <div className="chips">
            <Pill raised tint={drawn ? 'mint' : 'gold'}>{drawn ? <><Check size={13} strokeWidth={3} />Names drawn</> : 'Not drawn yet'}</Pill>
            {g.exchangeDate && <Pill raised tint="pink">Exchange on {formatDay(g.exchangeDate)}</Pill>}
            {g.spendLimit !== null && <Pill raised tint="pink">Up to {formatMoney(g.spendLimit, g.currency)}</Pill>}
          </div>
          {g.note && <p className="pre wrap-any">{g.note}</p>}
          <div className="row wrap">
            {g.myToken && drawn && <LinkButton to={`/my-santa/${g.myToken}`} kind="primary" icon={<Eye size={18} />}>See who I got</LinkButton>}
            {g.isOwner && <Button kind={drawn ? 'plain' : 'primary'} icon={<Shuffle size={18} />} disabled={g.participants.length < 3} onClick={draw}>{drawn ? 'Draw again' : 'Draw the names'}</Button>}
            {g.myToken && !drawn && <LinkButton to={`/my-santa/${g.myToken}`} icon={<Heart size={18} />}>My wishlist</LinkButton>}
          </div>
          {g.isOwner && g.participants.length < 3 && <p className="small">Add at least three people to draw names.</p>}
        </div>
      </section>
      <div className="duo wide">
        <Card title="Who’s in" action={g.isOwner && <Button small icon={<Plus size={16} />} onClick={() => setDialog('add')}>Add a person</Button>}>
          {g.participants.length ? (
            <ul className="divide">
              {g.participants.map((p) => (
                <li key={p.id} className="line wrap-line">
                  <Avatar who={p} size={50} />
                  <span className="grow"><strong className="wrap-any">{p.name}{p.isMe && <span className="muted"> (you)</span>}</strong><span className="small muted clip2">{p.wishlist || 'No wishlist yet'}</span></span>
                  <span className="row" style={{ gap: 4 }}>
                    <Pill tint={p.revealed ? 'mint' : p.claimed ? 'lav' : 'plain'}>{p.revealed ? 'Has looked' : p.claimed ? 'Joined' : 'Waiting'}</Pill>
                    {g.isOwner && (
                      <>
                        <IconButton small flat label={`Edit ${p.name}`} onClick={() => setDialog(p)}><Pencil size={16} /></IconButton>
                        {p.claimed && !p.isMe && <IconButton small flat label={`Reset ${p.name}’s spot`} onClick={() => reset(p)}><RotateCcw size={16} /></IconButton>}
                        <IconButton small flat label={`Remove ${p.name}`} onClick={() => remove(p)}><Trash2 size={16} /></IconButton>
                      </>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          ) : <Empty compact art="av_wrap" title="Nobody yet">Add the people taking part.</Empty>}
        </Card>
        <div className="stack" style={{ '--gap': '22px' } as object}>
          <Card title="Invite everyone">
            <div className="stack" style={{ '--gap': '12px' } as object}>
              <p className="small">One link for the whole group. Each person picks their name once and gets their own private page. {joined} of {g.participants.length} have joined.</p>
              <InviteLink path={`/santa/${g.inviteCode}`} label="Secret Santa invite link" message={`You’re in our Secret Santa, ${g.name}! Pick your name here:`} />
            </div>
          </Card>
          {g.isOwner && (
            <Card title="Keep apart">
              <div className="stack" style={{ '--gap': '12px' } as object}>
                <p className="small">Couples or housemates who should not draw each other.</p>
                {g.exclusions.length > 0 && <div className="chips">{g.exclusions.map((e) => <Pill key={e.id} tint="lav">{name(e.a)} and {name(e.b)}<button type="button" className="tag-x" aria-label={`Let ${name(e.a)} and ${name(e.b)} draw each other`} onClick={() => act(() => api.del(`${base}/exclusions/${e.id}`), 'Rule removed')}><X size={14} /></button></Pill>)}</div>}
                {g.participants.length > 1 && (
                  <>
                    <div className="pair">
                      <select className="input" aria-label="First person" value={pair.a} onChange={(e) => setPair({ ...pair, a: e.target.value })}><option value="">Choose</option>{g.participants.filter((p) => p.id !== pair.b).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
                      <select className="input" aria-label="Second person" value={pair.b} onChange={(e) => setPair({ ...pair, b: e.target.value })}><option value="">Choose</option>{g.participants.filter((p) => p.id !== pair.a).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
                    </div>
                    <div><Button small disabled={!pair.a || !pair.b} onClick={keepApart}>Keep these two apart</Button></div>
                  </>
                )}
              </div>
            </Card>
          )}
          <Notice tint="mint">Matches are never shown here. Each one is only on that person’s private page.</Notice>
        </div>
      </div>
      {dialog === 'edit' && <EditDialog g={g} onClose={() => setDialog(null)} />}
      {dialog === 'add' && <PersonDialog g={g} guard={() => ok('Adding someone changes the group.')} onClose={() => setDialog(null)} />}
      {dialog && typeof dialog === 'object' && <PersonDialog g={g} p={dialog} onClose={() => setDialog(null)} />}
    </>
  );
}

function EditDialog({ g, onClose }: { g: SantaGroup; onClose: () => void }) {
  const toast = useToast();
  const f = useForm({ name: g.name, exchangeDate: g.exchangeDate, spendLimit: g.spendLimit, note: g.note });
  const save = () => f.submit(async () => {
    check(santaGroupSchema, f.values);
    await api.patch(`/santa/groups/${g.id}`, f.values);
    toast('Details saved');
    onClose();
  });
  return (
    <Modal title="Group details" art="hat" onClose={onClose} onSubmit={() => void save()} footer={<><Button onClick={onClose}>Cancel</Button><Button type="submit" kind="primary" busy={f.busy}>Save</Button></>}>
      <FormError>{f.errors.form}</FormError>
      <TextField label="Group name" value={f.values.name} onChange={(x) => f.set('name', x)} error={f.errors.name} maxLength={80} />
      <div className="form-grid">
        <DateField label="Exchange date" value={f.values.exchangeDate} onChange={(x) => f.set('exchangeDate', x)} error={f.errors.exchangeDate} />
        <MoneyField label="Spending limit" value={f.values.spendLimit} onChange={(x) => f.set('spendLimit', x)} error={f.errors.spendLimit} currency={g.currency} placeholder="No limit" />
      </div>
      <AreaField label="Note for everyone" value={f.values.note} onChange={(x) => f.set('note', x)} placeholder="Where you are meeting, a theme, what to bring" maxLength={1000} />
    </Modal>
  );
}

function PersonDialog({ g, p, guard, onClose }: { g: SantaGroup; p?: SantaParticipant; guard?: () => Promise<boolean>; onClose: () => void }) {
  const toast = useToast();
  // Once someone has joined, their wishlist is theirs.
  const canWish = !p || !p.claimed || p.isMe;
  const f = useForm({ name: p?.name ?? '', wishlist: p?.wishlist ?? '' });
  const save = () => f.submit(async () => {
    check(participantSchema, f.values);
    const path = `/santa/groups/${g.id}/participants`;
    if (p) await api.patch(`${path}/${p.id}`, canWish ? f.values : { name: f.values.name });
    else {
      if (guard && !(await guard())) return;
      await api.post(path, f.values);
    }
    toast(p ? 'Saved' : `${f.values.name.trim()} is in`);
    onClose();
  });
  return (
    <Modal narrow title={p ? `Edit ${p.name}` : 'Add a person'} art="envelope" onClose={onClose} onSubmit={() => void save()} footer={<><Button onClick={onClose}>Cancel</Button><Button type="submit" kind="primary" busy={f.busy}>{p ? 'Save' : 'Add'}</Button></>}>
      <FormError>{f.errors.form}</FormError>
      <TextField label="Name" value={f.values.name} onChange={(x) => f.set('name', x)} error={f.errors.name} autoFocus maxLength={60} />
      {canWish ? <AreaField label="Wishlist" value={f.values.wishlist} onChange={(x) => f.set('wishlist', x)} hint="Optional. Everyone can add their own once they join." maxLength={1000} /> : <p className="hint">{p!.name} looks after their own wishlist now.</p>}
    </Modal>
  );
}
