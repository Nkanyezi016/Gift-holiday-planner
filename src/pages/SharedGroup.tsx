import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Cake, Check, ExternalLink, EyeOff, Hand, LogOut, MessageCircle, Pencil, Plus, RefreshCw, Send, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { formatDay, timeAgo } from '../../shared/dates.ts';
import { CATEGORIES } from '../../shared/options.ts';
import { SHAREABLE, itemSchema } from '../../shared/schemas.ts';
import type { ShareableField, SharedComment, SharedGroup, SharedItem, SharedPerson } from '../../shared/types.ts';
import { check } from '../dialogs/check.ts';
import { ApiError, api } from '../lib/api.ts';
import { useAct, useApp, useForm } from '../lib/app.tsx';
import { Art, Avatar, Bar, Button, Card, Empty, GiftThumb, IconButton, LinkButton, Notice, Pill, cx } from '../ui/basics.tsx';
import { Modal, useConfirm, useToast } from '../ui/feedback.tsx';
import { AreaField, FormError, MoneyField, SelectField, Switch, TextField } from '../ui/forms.tsx';
import { InviteLink } from '../ui/invite.tsx';
import { tintOf } from './Recipients.tsx';
import { GroupDialog } from './SharedGroups.tsx';

const FIELD_LABEL: Record<ShareableField, string> = { interests: 'Interests', colours: 'Favourite colours', brands: 'Favourite shops', personality: 'Personality', dislikes: 'Not for them', categories: 'Enjoys receiving' };

type Dialog = 'edit' | 'share' | { share: SharedPerson } | { addTo: SharedPerson } | { item: SharedItem } | { talk: string } | null;

export function SharedGroupPage() {
  const { id = '' } = useParams();
  const { user, money } = useApp();
  const qc = useQueryClient();
  const act = useAct();
  const confirm = useConfirm();
  const navigate = useNavigate();
  const [dialog, setDialog] = useState<Dialog>(null);
  const q = useQuery({ queryKey: ['groups', id], queryFn: () => api.get<SharedGroup>(`/groups/${id}`), retry: false });
  useEffect(() => {
    // Other members' changes arrive by themselves. The browser reconnects when the line drops, and then we catch up.
    const live = new EventSource(`/api/groups/${id}/live`);
    const refresh = () => void qc.invalidateQueries({ queryKey: ['groups'] });
    live.onmessage = refresh;
    live.onopen = refresh;
    return () => live.close();
  }, [id, qc]);
  if (q.isPending) return <div className="skel" style={{ height: 320 }} />;
  if (!q.data) return <div className="card"><Empty art="lens" title="That group is not here" action={<LinkButton to="/shared" kind="primary">All groups</LinkButton>}>It may have been deleted, or you are no longer a member.</Empty></div>;
  const g = q.data;
  const base = `/groups/${id}`;
  const member = (uid: string | null) => g.members.find((m) => m.userId === uid);
  const nameOf = (uid: string | null) => (uid === user.id ? 'You' : member(uid)?.name ?? 'A former member');
  const bought = g.items.filter((i) => i.status === 'purchased').length;
  const claimed = g.items.filter((i) => i.status === 'claimed').length;
  const close = () => setDialog(null);

  const claim = (i: SharedItem) => act(() => api.post(`${base}/items/${i.id}/claim`), 'It’s yours. We added it to your shopping list.');
  const release = async (i: SharedItem) => {
    if (await confirm({ title: 'Let this one go?', art: 'gift_blue', body: `${i.name} leaves your shopping list and someone else can buy it.`, confirm: 'Release it' })) void act(() => api.post(`${base}/items/${i.id}/release`), 'Released');
  };
  const removeItem = async (i: SharedItem) => {
    if (await confirm({ title: 'Remove this gift?', art: 'gift_blue', body: i.claimedBy ? `${i.name} disappears from the group. It stays on your own shopping list.` : `${i.name} disappears from the group for everyone.`, confirm: 'Remove' })) void act(() => api.del(`${base}/items/${i.id}`), 'Gift removed');
  };
  const removePerson = async (p: SharedPerson) => {
    if (await confirm({ title: `Stop sharing ${p.name}?`, art: 'gift_blue', body: 'Their gifts and comments leave the group. Gifts people claimed stay on their own lists.', confirm: 'Stop sharing', danger: true })) void act(() => api.del(`${base}/people/${p.id}`), `${p.name} is no longer shared`);
  };
  const leave = async (uid: string, who: string) => {
    const me = uid === user.id;
    if (!(await confirm({ title: me ? `Leave ${g.name}?` : `Remove ${who}?`, art: 'house', body: `People ${me ? 'you' : 'they'} shared will leave the group, and gifts ${me ? 'you' : 'they'} claimed but have not bought become free again.`, confirm: me ? 'Leave' : 'Remove', danger: true }))) return;
    if ((await act(() => api.del(`${base}/members/${uid}`), me ? 'You left the group' : `${who} was removed`)) && me) void navigate('/shared');
  };
  const destroy = async () => {
    if ((await confirm({ title: `Delete ${g.name}?`, art: 'house', body: 'Everyone loses access. Gifts people claimed stay on their own shopping lists.', confirm: 'Delete group', danger: true })) && (await act(() => api.del(base), 'Group deleted'))) void navigate('/shared');
  };
  const newLink = async () => {
    if (await confirm({ title: 'Make a new link?', art: 'envelope', body: 'The current invite link stops working. People already in the group stay.', confirm: 'New link' })) void act(() => api.post(`${base}/invite`), 'New link ready');
  };
  const talk = dialog && typeof dialog === 'object' && 'talk' in dialog ? g.items.find((i) => i.id === dialog.talk) : undefined;
  return (
    <>
      <div className="row between wrap">
        <Link to="/shared" className="btn quiet"><ArrowLeft size={18} />All groups</Link>
        <div className="row">
          {g.isOwner ? <><Button small icon={<Pencil size={16} />} onClick={() => setDialog('edit')}>Edit group</Button><IconButton small label="Delete group" onClick={destroy}><Trash2 size={17} /></IconButton></> : <Button small icon={<LogOut size={16} />} onClick={() => leave(user.id, user.name)}>Leave group</Button>}
        </div>
      </div>
      <section className="card tint t-mint santa-top">
        <Art name="house" />
        <div className="grow stack" style={{ '--gap': '12px' } as object}>
          <div><h2>{g.name}</h2>{g.description && <p className="wrap-any">{g.description}</p>}</div>
          <div className="stack" style={{ '--gap': '8px', maxWidth: 460 } as object}>
            <Bar tint="mint" value={g.items.length ? ((bought + claimed) / g.items.length) * 100 : 0} label="Gifts taken care of" />
            <p className="small">{g.items.length ? `${bought} bought, ${claimed} claimed, ${g.items.length - bought - claimed} still free` : 'Share a person, then list gifts for them.'}</p>
          </div>
        </div>
        <Button kind="primary" icon={<Plus size={18} />} onClick={() => setDialog('share')}>Share a person</Button>
      </section>

      <div className="duo wide">
        <div className="stack" style={{ '--gap': '22px' } as object}>
          {g.people.length ? g.people.map((p) => {
            const items = g.items.filter((i) => i.personId === p.id);
            const mine = p.sharedBy === user.id;
            const tint = tintOf(p.id);
            const details = SHAREABLE.filter((f) => p.details[f]?.length);
            return (
              <section key={p.id} className="card shared-person">
                <div className="row" style={{ gap: 16 }}>
                  <Avatar who={p} size={72} tint={tint} />
                  <div className="grow"><h2 className="wrap-any">{p.name}</h2><span className="small muted">{p.relationship ? `${p.relationship}, ` : ''}shared by {mine ? 'you' : nameOf(p.sharedBy)}{p.birthday && <> · <Cake size={13} style={{ display: 'inline', verticalAlign: '-2px' }} /> {formatDay(p.birthday, { short: true })}</>}</span></div>
                  <span className="row" style={{ gap: 2 }}>
                    {mine && <IconButton small flat label={`Change what is shared about ${p.name}`} onClick={() => setDialog({ share: p })}><Pencil size={16} /></IconButton>}
                    {(mine || g.isOwner) && <IconButton small flat label={`Stop sharing ${p.name}`} onClick={() => removePerson(p)}><Trash2 size={16} /></IconButton>}
                  </span>
                </div>
                {p.hiddenFrom.length > 0 && <Notice tint="gold" icon={<EyeOff size={17} />}>A surprise: {p.hiddenFrom.map(nameOf).join(', ')} cannot see this.</Notice>}
                {(details.length > 0 || p.wishlist) && (
                  <div className="well stack" style={{ '--gap': '8px' } as object}>
                    {p.wishlist && <p className="pre wrap-any"><strong>Wishlist:</strong> {p.wishlist}</p>}
                    {details.map((f) => <p key={f} className="small"><strong>{FIELD_LABEL[f]}:</strong> {p.details[f]!.join(', ')}</p>)}
                  </div>
                )}
                {items.length > 0 && (
                  <ul className="divide">
                    {items.map((i) => {
                      const own = i.claimedBy === user.id;
                      const notes = g.comments.filter((c) => c.itemId === i.id).length;
                      return (
                        <li key={i.id} className="item">
                          <GiftThumb gift={{ photo: null, category: i.category }} size={56} />
                          <div className="grow">
                            <strong className="wrap-any">{i.name}</strong>
                            <div className="small muted">{[i.estimate !== null && money(i.estimate), i.note].filter(Boolean).join(' · ') || i.category}</div>
                            <div className="chips" style={{ marginTop: 6 }}>
                              {i.status === 'purchased' ? <Pill tint="mint"><Check size={13} strokeWidth={3} />{own ? 'You bought it' : `${nameOf(i.claimedBy)} bought it`}</Pill> : i.status === 'claimed' ? <Pill tint="blue">{own ? 'You are buying' : `${nameOf(i.claimedBy)} is buying`}</Pill> : <Pill tint="gold">Free to claim</Pill>}
                              {i.status === 'open' && i.assignedTo && <Pill tint="lav">{i.assignedTo === user.id ? 'You were asked' : `${nameOf(i.assignedTo)} was asked`}</Pill>}
                            </div>
                          </div>
                          <div className="item-actions">
                            <button type="button" className="text-btn small row" style={{ gap: 4 }} onClick={() => setDialog({ talk: i.id })} aria-label={`Comments on ${i.name}`}><MessageCircle size={16} />{notes || 'Comment'}</button>
                            {i.link && <a className="icon-btn sm flat" href={i.link} target="_blank" rel="noreferrer" aria-label={`Open link for ${i.name}`} title="Open link"><ExternalLink size={16} /></a>}
                            {(i.addedBy === user.id || g.isOwner) && <IconButton small flat label={`Edit ${i.name}`} onClick={() => setDialog({ item: i })}><Pencil size={16} /></IconButton>}
                            {(i.addedBy === user.id || g.isOwner) && (!i.claimedBy || own) && <IconButton small flat label={`Remove ${i.name}`} onClick={() => removeItem(i)}><Trash2 size={16} /></IconButton>}
                            {i.status === 'open' && <Button small kind="primary" icon={<Hand size={16} />} onClick={() => claim(i)}>I’ll buy it</Button>}
                            {own && i.status === 'claimed' && <Button small onClick={() => release(i)}>Release</Button>}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
                <div><Button small kind="tint" tint={tint} icon={<Plus size={16} />} onClick={() => setDialog({ addTo: p })}>List a gift for {p.name}</Button></div>
              </section>
            );
          }) : <div className="card"><Empty art="gift_mint" title="Who are you shopping for together?" action={<Button kind="primary" icon={<Plus size={18} />} onClick={() => setDialog('share')}>Share a person</Button>}>Pick someone from your recipients. You choose what the group can see.</Empty></div>}
        </div>

        <div className="stack" style={{ '--gap': '22px' } as object}>
          <Card title="Members">
            <ul className="divide">
              {g.members.map((m) => {
                const theirs = g.items.filter((i) => i.claimedBy === m.userId);
                return <li key={m.userId} className="line"><Avatar who={m} size={44} /><span className="grow"><strong className="clip">{m.name}{m.userId === user.id && <span className="muted"> (you)</span>}</strong><span className="small muted">{theirs.length ? `Buying ${theirs.length}, ${theirs.filter((i) => i.status === 'purchased').length} done` : 'Nothing claimed yet'}</span></span>{m.isOwner ? <Pill tint="lav">Started it</Pill> : g.isOwner && <IconButton small flat label={`Remove ${m.name}`} onClick={() => leave(m.userId, m.name)}><X size={16} /></IconButton>}</li>;
              })}
            </ul>
          </Card>
          <Card title="Invite people" action={g.isOwner && <IconButton small flat label="Make a new link" onClick={newLink}><RefreshCw size={16} /></IconButton>}>
            <InviteLink path={`/join/${g.inviteCode}`} label="Planning group invite link" message={`Join “${g.name}” on MPHO so we can plan gifts together:`} />
            <p className="hint" style={{ marginTop: 10 }}>Anyone with the link can join, so only send it to people who may know the surprises.</p>
          </Card>
          <Card title="Chat"><Talk g={g} comments={g.comments.filter((c) => !c.itemId)} nameOf={nameOf} /></Card>
        </div>
      </div>

      {dialog === 'edit' && <GroupDialog group={g} onClose={close} />}
      {dialog === 'share' && <ShareDialog g={g} onClose={close} />}
      {dialog && typeof dialog === 'object' && 'share' in dialog && <ShareDialog g={g} person={dialog.share} onClose={close} />}
      {dialog && typeof dialog === 'object' && 'addTo' in dialog && <ItemDialog g={g} person={dialog.addTo} onClose={close} />}
      {dialog && typeof dialog === 'object' && 'item' in dialog && <ItemDialog g={g} item={dialog.item} person={g.people.find((p) => p.id === dialog.item.personId)!} onClose={close} />}
      {talk && (
        <Modal title={talk.name} art="envelope" onClose={close} footer={<Button kind="primary" onClick={close}>Done</Button>}>
          {talk.status !== 'purchased' && <SelectField label="Who should buy it?" value={talk.assignedTo} empty="Anyone" options={g.members.filter((m) => !g.people.find((p) => p.id === talk.personId)?.hiddenFrom.includes(m.userId)).map((m) => ({ value: m.userId, label: m.userId === user.id ? `${m.name} (you)` : m.name }))} onChange={(u) => void act(() => api.post(`${base}/items/${talk.id}/assign`, { userId: u }), u ? `${nameOf(u)} ${u === user.id ? 'are' : 'is'} down for this` : 'Anyone can buy it')} />}
          <Talk g={g} itemId={talk.id} comments={g.comments.filter((c) => c.itemId === talk.id)} nameOf={nameOf} />
        </Modal>
      )}
    </>
  );
}

function Talk({ g, itemId, comments, nameOf }: { g: SharedGroup; itemId?: string; comments: SharedComment[]; nameOf: (id: string | null) => string }) {
  const { user } = useApp();
  const act = useAct();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const send = async () => {
    if (!text.trim() || busy) return;
    setBusy(true);
    if (await act(() => api.post(`/groups/${g.id}/comments`, { text, itemId }))) setText('');
    setBusy(false);
  };
  return (
    <div className="stack" style={{ '--gap': '12px' } as object}>
      {comments.length ? (
        <ul className="talk">
          {comments.map((c) => {
            const mine = c.userId === user.id;
            const who = g.members.find((m) => m.userId === c.userId);
            return (
              <li key={c.id} className={cx(mine && 'mine')}>
                {!mine && who && <Avatar who={who} size={34} />}
                <div><p className="pre wrap-any">{c.text}</p><span className="small muted">{nameOf(c.userId)}, {timeAgo(c.createdAt)}{mine && <button type="button" className="text-btn" onClick={() => act(() => api.del(`/groups/${g.id}/comments/${c.id}`))}>Delete</button>}</span></div>
              </li>
            );
          })}
        </ul>
      ) : <p className="muted small">{itemId ? 'No comments on this gift yet.' : 'No messages yet. Say hello.'}</p>}
      <form className="row" onSubmit={(e) => { e.preventDefault(); void send(); }}>
        <input className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder="Write a comment" aria-label={itemId ? 'Comment on this gift' : 'Message the group'} maxLength={1000} />
        <IconButton type="submit" label="Send" disabled={!text.trim() || busy}><Send size={18} /></IconButton>
      </form>
    </div>
  );
}

function ShareDialog({ g, person, onClose }: { g: SharedGroup; person?: SharedPerson; onClose: () => void }) {
  const { planner, user } = useApp();
  const toast = useToast();
  const free = planner.recipients.filter((r) => !g.people.some((p) => p.sharedBy === user.id && p.name === r.name && p.avatar === r.avatar));
  const f = useForm({
    recipientId: null as string | null, fields: (person ? Object.keys(person.details) : ['interests', 'colours', 'dislikes']) as ShareableField[],
    shareBirthday: person ? !!person.birthday : true, wishlist: person?.wishlist ?? '', hiddenFrom: person?.hiddenFrom ?? [],
  });
  const others = g.members.filter((m) => m.userId !== user.id);
  const save = () => {
    if (!person && !f.values.recipientId) return f.setErrors({ recipientId: 'Choose who to share.' });
    void f.submit(async () => {
      const { recipientId, ...rest } = f.values;
      if (person) await api.patch(`/groups/${g.id}/people/${person.id}`, rest);
      else await api.post(`/groups/${g.id}/people`, { recipientId, ...rest });
      toast(person ? 'Sharing updated' : 'Shared with the group');
      onClose();
    });
  };
  const toggle = (k: ShareableField) => f.set('fields', f.values.fields.includes(k) ? f.values.fields.filter((x) => x !== k) : [...f.values.fields, k]);
  if (!person && !planner.recipients.length) return <Modal narrow title="Share a person" onClose={onClose}><Empty compact art="journal" title="Add a recipient first" action={<LinkButton to="/recipients" kind="primary">Go to My Recipients</LinkButton>}>You share people from your own list.</Empty></Modal>;
  return (
    <Modal title={person ? `Sharing ${person.name}` : 'Share a person'} art="gift_mint" onClose={onClose} onSubmit={save} footer={<><Button onClick={onClose}>Cancel</Button><Button type="submit" kind="primary" busy={f.busy}>{person ? 'Save' : 'Share'}</Button></>}>
      <FormError>{f.errors.form}</FormError>
      {!person && <SelectField label="Who?" value={f.values.recipientId} onChange={(x) => f.set('recipientId', x)} error={f.errors.recipientId} options={free.map((r) => ({ value: r.id, label: r.name }))} empty="Choose someone" />}
      <AreaField label="Wishlist or hints for the group" value={f.values.wishlist} onChange={(x) => f.set('wishlist', x)} error={f.errors.wishlist} placeholder="She has been eyeing a bread-baking course" rows={3} maxLength={2000} />
      <fieldset><legend>What the group can see</legend><div className="chips">{SHAREABLE.map((k) => <button key={k} type="button" className="choice" aria-pressed={f.values.fields.includes(k)} onClick={() => toggle(k)}>{f.values.fields.includes(k) && <Check size={14} strokeWidth={3} />}{FIELD_LABEL[k]}</button>)}<button type="button" className="choice" aria-pressed={f.values.shareBirthday} onClick={() => f.set('shareBirthday', !f.values.shareBirthday)}>{f.values.shareBirthday && <Check size={14} strokeWidth={3} />}Birthday</button></div></fieldset>
      <p className="hint">Your private notes, memories and budget for them are never shared.</p>
      {others.length > 0 && <fieldset><legend>Keep it a surprise from</legend><div className="stack" style={{ '--gap': '10px' } as object}>{others.map((m) => <Switch key={m.userId} label={m.name} checked={f.values.hiddenFrom.includes(m.userId)} onChange={(on) => f.set('hiddenFrom', on ? [...f.values.hiddenFrom, m.userId] : f.values.hiddenFrom.filter((x) => x !== m.userId))} />)}</div></fieldset>}
    </Modal>
  );
}

function ItemDialog({ g, item, person, onClose }: { g: SharedGroup; item?: SharedItem; person: SharedPerson; onClose: () => void }) {
  const { settings } = useApp();
  const toast = useToast();
  const confirm = useConfirm();
  const f = useForm({ name: item?.name ?? '', note: item?.note ?? '', link: item?.link ?? '', category: (item?.category ?? 'Other') as (typeof CATEGORIES)[number], estimate: item?.estimate ?? null });
  const save = () => f.submit(async () => {
    const body = { ...f.values, link: f.values.link || null, personId: person.id };
    check(itemSchema, body);
    if (item) await api.patch(`/groups/${g.id}/items/${item.id}`, { ...body, personId: undefined });
    else {
      try {
        await api.post(`/groups/${g.id}/items`, body);
      } catch (e) {
        if (!(e instanceof ApiError) || e.code !== 'similar') throw e;
        if (!(await confirm({ title: 'Is this the same gift?', art: 'lens', body: e.message, confirm: 'Add it anyway' }))) return;
        await api.post(`/groups/${g.id}/items`, { ...body, force: true });
      }
    }
    toast(item ? 'Gift saved' : `Listed for ${person.name}`);
    onClose();
  });
  return (
    <Modal title={item ? 'Edit gift' : `A gift for ${person.name}`} art="gift_blue" onClose={onClose} onSubmit={() => void save()} footer={<><Button onClick={onClose}>Cancel</Button><Button type="submit" kind="primary" busy={f.busy}>{item ? 'Save' : 'List it'}</Button></>}>
      <FormError>{f.errors.form}</FormError>
      <TextField label="Gift" value={f.values.name} onChange={(x) => f.set('name', x)} error={f.errors.name} autoFocus maxLength={140} />
      <div className="form-grid">
        <SelectField label="Category" value={f.values.category} onChange={(x) => x && f.set('category', x)} options={CATEGORIES} />
        <MoneyField label="Estimated price" value={f.values.estimate} onChange={(x) => f.set('estimate', x)} error={f.errors.estimate} currency={settings.currency} />
      </div>
      <TextField label="Link" type="url" value={f.values.link} onChange={(x) => f.set('link', x)} error={f.errors.link} placeholder="https://" />
      <AreaField label="Note" value={f.values.note} onChange={(x) => f.set('note', x)} error={f.errors.note} placeholder="Size, colour, where you saw it" rows={2} maxLength={500} />
    </Modal>
  );
}
