import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { groupSchema } from '../../shared/schemas.ts';
import type { SharedGroup, SharedGroupSummary } from '../../shared/types.ts';
import { check } from '../dialogs/check.ts';
import { api } from '../lib/api.ts';
import { useForm } from '../lib/app.tsx';
import { Avatar, Banner, Bar, Button, Empty, Pill } from '../ui/basics.tsx';
import { Modal, useToast } from '../ui/feedback.tsx';
import { AreaField, FormError, TextField } from '../ui/forms.tsx';

export function SharedGroups() {
  const q = useQuery({ queryKey: ['groups'], queryFn: () => api.get<SharedGroupSummary[]>('/groups') });
  const [creating, setCreating] = useState(false);
  const start = <Button kind="primary" icon={<Plus size={18} />} onClick={() => setCreating(true)}>Start a group</Button>;
  return (
    <>
      <Banner tint="mint" art="house" title="Plan gifts together" action={start}>Share who you are shopping for and claim gifts, so nobody buys the same thing twice.</Banner>
      {q.isPending ? <div className="grid">{[1, 2].map((i) => <div key={i} className="skel" style={{ height: 210 }} />)}</div>
      : q.isError ? <div className="card"><Empty art="bell" title="Groups could not be loaded" action={<Button onClick={() => void q.refetch()}>Try again</Button>} /></div>
      : q.data.length ? (
        <ul className="grid" style={{ '--min': '330px' } as object}>
          {q.data.map((g) => {
            const sorted = g.claimed + g.purchased;
            return (
              <li key={g.id}>
                <Link to={`/shared/${g.id}`} className="card lift group-card">
                  <div className="row between"><h3 className="clip2">{g.name}</h3>{g.isOwner && <Pill tint="lav">You started this</Pill>}</div>
                  <div className="avatars">{g.members.slice(0, 6).map((m) => <Avatar key={m.userId} who={m} size={50} />)}{g.members.length > 6 && <span className="more">+{g.members.length - 6}</span>}</div>
                  <div className="stack" style={{ '--gap': '8px' } as object}>
                    <div className="row between small"><span>{g.total ? `${sorted} of ${g.total} gifts taken care of` : 'No gifts listed yet'}</span><span className="muted">{g.people} {g.people === 1 ? 'person' : 'people'}</span></div>
                    <Bar thin tint="mint" value={g.total ? (sorted / g.total) * 100 : 0} label={`Gifts taken care of in ${g.name}`} />
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : <div className="card"><Empty art="house" title="Better with company" action={start}>Start a group with your siblings, partner or friends, then send them the invite link. Private notes and memories are never shared.</Empty></div>}
      {creating && <GroupDialog onClose={() => setCreating(false)} />}
    </>
  );
}

export function GroupDialog({ group, onClose }: { group?: SharedGroup; onClose: () => void }) {
  const navigate = useNavigate();
  const toast = useToast();
  const f = useForm({ name: group?.name ?? '', description: group?.description ?? '' });
  const save = () => f.submit(async () => {
    check(groupSchema, f.values);
    const g = group ? await api.patch<SharedGroup>(`/groups/${group.id}`, f.values) : await api.post<SharedGroup>('/groups', f.values);
    toast(group ? 'Group saved' : 'Your group is ready');
    onClose();
    if (!group) void navigate(`/shared/${g.id}`);
  });
  return (
    <Modal narrow title={group ? 'Edit group' : 'Start a planning group'} art="house" onClose={onClose} onSubmit={() => void save()} footer={<><Button onClick={onClose}>Cancel</Button><Button type="submit" kind="primary" busy={f.busy}>{group ? 'Save' : 'Create group'}</Button></>}>
      <FormError>{f.errors.form}</FormError>
      <TextField label="Group name" value={f.values.name} onChange={(x) => f.set('name', x)} error={f.errors.name} placeholder="The Dlamini siblings" autoFocus maxLength={80} />
      <AreaField label="What is it for?" value={f.values.description} onChange={(x) => f.set('description', x)} error={f.errors.description} placeholder="Gifts for Mama and Tata this year" rows={2} maxLength={500} />
    </Modal>
  );
}
