import { useQuery } from '@tanstack/react-query';
import { Check, Plus } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { formatDay } from '../../shared/dates.ts';
import { formatMoney } from '../../shared/money.ts';
import { santaCreateSchema } from '../../shared/schemas.ts';
import type { SantaGroup } from '../../shared/types.ts';
import { check } from '../dialogs/check.ts';
import { api } from '../lib/api.ts';
import { useApp, useForm } from '../lib/app.tsx';
import { Art, Avatar, Banner, Button, Empty, Pill } from '../ui/basics.tsx';
import { Modal, useToast } from '../ui/feedback.tsx';
import { DateField, FormError, MoneyField, Switch, TagField, TextField } from '../ui/forms.tsx';

const STEPS = [
  { art: 'envelope', title: 'Add names', text: 'Set a date, a spending limit and any couples to keep apart.' },
  { art: 'hat', title: 'Draw', text: 'Names are shuffled so nobody gets themselves.' },
  { art: 'card', title: 'Share one link', text: 'Each person picks their name and gets a private page with their match.' },
];

export function SantaGroups() {
  const q = useQuery({ queryKey: ['santa'], queryFn: () => api.get<SantaGroup[]>('/santa/groups') });
  const [creating, setCreating] = useState(false);
  const start = <Button kind="primary" icon={<Plus size={18} />} onClick={() => setCreating(true)}>Start a group</Button>;
  return (
    <>
      <Banner tint="pink" art="hat" title="One name each, no peeking" action={start}>Everyone opens their own private link. Not even the organiser can see who drew whom.</Banner>
      {q.isPending ? <div className="grid">{[1, 2].map((i) => <div key={i} className="skel" style={{ height: 210 }} />)}</div>
      : q.isError ? <div className="card"><Empty art="bell" title="Groups could not be loaded" action={<Button onClick={() => void q.refetch()}>Try again</Button>} /></div>
      : q.data.length ? (
        <ul className="grid" style={{ '--min': '330px' } as object}>
          {q.data.map((g) => {
            const joined = g.participants.filter((p) => p.claimed).length;
            return (
              <li key={g.id}>
                <Link to={`/secret-santa/${g.id}`} className="card lift group-card">
                  <div className="row between"><h3 className="clip2">{g.name}</h3><Pill tint={g.drawnAt ? 'mint' : 'gold'}>{g.drawnAt ? <><Check size={13} strokeWidth={3} />Names drawn</> : 'Not drawn yet'}</Pill></div>
                  <div className="avatars">{g.participants.slice(0, 6).map((p) => <Avatar key={p.id} who={p} size={50} />)}{g.participants.length > 6 && <span className="more">+{g.participants.length - 6}</span>}</div>
                  <div className="row between wrap small muted"><span>{g.participants.length} {g.participants.length === 1 ? 'person' : 'people'}, {joined} joined</span><span>{[g.exchangeDate && formatDay(g.exchangeDate, { short: true }), g.spendLimit !== null && `up to ${formatMoney(g.spendLimit, g.currency)}`].filter(Boolean).join(' · ')}</span></div>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : <div className="card"><Empty art="hat" title="No names in the hat yet" action={start}>Start a group for family, friends or the office. Add three or more people, set a limit and draw.</Empty></div>}
      <section className="how" aria-label="How it works">
        {STEPS.map((s) => <div key={s.title} className="card"><Art name={s.art} /><div><h3>{s.title}</h3><p className="small muted">{s.text}</p></div></div>)}
      </section>
      {creating && <CreateDialog onClose={() => setCreating(false)} />}
    </>
  );
}

function CreateDialog({ onClose }: { onClose: () => void }) {
  const { settings, planner, user } = useApp();
  const navigate = useNavigate();
  const toast = useToast();
  const f = useForm({ name: '', exchangeDate: null as string | null, spendLimit: null as number | null, note: '', includeMe: true, participants: [] as string[] });
  const save = () => f.submit(async () => {
    check(santaCreateSchema, f.values);
    const g = await api.post<SantaGroup>('/santa/groups', f.values);
    toast('Your group is ready');
    onClose();
    void navigate(`/secret-santa/${g.id}`);
  });
  return (
    <Modal title="Start a Secret Santa" art="hat" onClose={onClose} onSubmit={() => void save()} footer={<><Button onClick={onClose}>Cancel</Button><Button type="submit" kind="primary" busy={f.busy}>Create group</Button></>}>
      <FormError>{f.errors.form}</FormError>
      <TextField label="Group name" value={f.values.name} onChange={(x) => f.set('name', x)} error={f.errors.name} placeholder="Cousins’ Christmas" autoFocus maxLength={80} />
      <TagField label="Who is taking part?" value={f.values.participants} onChange={(x) => f.set('participants', x)} ideas={planner.recipients.map((r) => r.name)} placeholder="Type a name and press Enter" hint="You can add more later." error={f.errors.participants} />
      <Switch label={`Include me (${user.name})`} checked={f.values.includeMe} onChange={(x) => f.set('includeMe', x)} />
      <div className="form-grid">
        <DateField label="Exchange date" value={f.values.exchangeDate} onChange={(x) => f.set('exchangeDate', x)} error={f.errors.exchangeDate} />
        <MoneyField label="Spending limit" value={f.values.spendLimit} onChange={(x) => f.set('spendLimit', x)} error={f.errors.spendLimit} currency={settings.currency} placeholder="No limit" />
      </div>
    </Modal>
  );
}
