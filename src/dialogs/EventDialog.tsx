import { EVENT_KINDS } from '../../shared/options.ts';
import { eventSchema } from '../../shared/schemas.ts';
import type { PlannerEvent } from '../../shared/types.ts';
import { api } from '../lib/api.ts';
import { useAct, useApp, useForm } from '../lib/app.tsx';
import { Button } from '../ui/basics.tsx';
import { Modal, useToast } from '../ui/feedback.tsx';
import { DateField, FormError, SelectField, TextField } from '../ui/forms.tsx';
import { check } from './check.ts';

export function EventDialog({ event, onClose }: { event?: PlannerEvent; onClose: () => void }) {
  const { today } = useApp();
  const toast = useToast();
  const act = useAct();
  const f = useForm({ title: event?.title ?? '', date: event?.date ?? null, kind: event?.kind ?? 'Celebration' });
  const save = () => f.submit(async () => {
    check(eventSchema, { ...f.values, date: f.values.date ?? '' });
    await (event ? api.patch(`/events/${event.id}`, f.values) : api.post('/events', f.values));
    toast(event ? 'Reminder updated' : 'Reminder added');
    onClose();
  });
  return (
    <Modal narrow title={event ? 'Edit reminder' : 'New reminder'} art="calendar" onClose={onClose} onSubmit={save} footer={
      <>
        {event && <Button kind="quiet" onClick={async () => { if (await act(() => api.del(`/events/${event.id}`), 'Reminder removed')) onClose(); }}>Delete</Button>}
        <span className="grow" /><Button onClick={onClose}>Cancel</Button><Button type="submit" kind="primary" busy={f.busy}>Save</Button>
      </>
    }>
      <FormError>{f.errors.form}</FormError>
      <TextField label="What is happening?" value={f.values.title} onChange={(x) => f.set('title', x)} error={f.errors.title} placeholder="Family lunch at Gogo’s" autoFocus />
      <div className="form-grid">
        <DateField label="Date" min={today} value={f.values.date} onChange={(x) => f.set('date', x)} error={f.errors.date ? 'Choose a date.' : undefined} />
        <SelectField label="Kind" value={f.values.kind} onChange={(x) => f.set('kind', x ?? 'Other')} options={EVENT_KINDS} />
      </div>
    </Modal>
  );
}
