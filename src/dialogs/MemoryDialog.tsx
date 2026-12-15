import { MEMORY_CATEGORIES } from '../../shared/options.ts';
import { memorySchema } from '../../shared/schemas.ts';
import type { Memory } from '../../shared/types.ts';
import { api } from '../lib/api.ts';
import { useApp, useForm } from '../lib/app.tsx';
import { Button } from '../ui/basics.tsx';
import { Modal, useToast } from '../ui/feedback.tsx';
import { AreaField, DateField, FormError, PhotoField, SelectField, TextField } from '../ui/forms.tsx';
import { check } from './check.ts';

export function MemoryDialog({ memory, recipientId, onClose }: { memory?: Memory; recipientId?: string; onClose: () => void }) {
  const { planner, today } = useApp();
  const toast = useToast();
  const f = useForm({
    recipientId: memory?.recipientId ?? recipientId ?? (planner.recipients.length === 1 ? planner.recipients[0]!.id : ''),
    text: memory?.text ?? '', category: memory?.category ?? null, link: memory?.link ?? '', photo: memory?.photo ?? null, date: memory?.date ?? today,
  });
  const v = f.values;
  const save = () => f.submit(async () => {
    check(memorySchema, v);
    await (memory ? api.patch(`/memories/${memory.id}`, v) : api.post('/memories', v));
    toast(memory ? 'Memory updated' : 'Saved. You will be glad you wrote it down.');
    onClose();
  });
  return (
    <Modal title={memory ? 'Edit memory' : 'Save a memory'} art="journal" onClose={onClose} onSubmit={save} footer={<><Button onClick={onClose}>Cancel</Button><Button type="submit" kind="primary" busy={f.busy}>Save memory</Button></>}>
      <FormError>{f.errors.form}</FormError>
      {!recipientId && <SelectField label="Who is it about?" value={v.recipientId} onChange={(x) => f.set('recipientId', x ?? '')} options={planner.recipients.map((r) => ({ value: r.id, label: r.name }))} empty="Choose someone" error={f.errors.recipientId ? 'Choose who this is about.' : undefined} />}
      <AreaField label="What did you notice?" value={v.text} onChange={(x) => f.set('text', x)} error={f.errors.text} placeholder="She mentioned wanting a Kindle." autoFocus maxLength={500} />
      <div className="form-grid">
        <SelectField label="Kind" value={v.category} onChange={(x) => f.set('category', x)} options={MEMORY_CATEGORIES} empty="No category" />
        <DateField label="When" value={v.date} onChange={(x) => f.set('date', x ?? '')} error={f.errors.date} />
      </div>
      <TextField label="Link" type="url" value={v.link} onChange={(x) => f.set('link', x)} error={f.errors.link} placeholder="https:// (optional)" />
      <PhotoField value={v.photo} onChange={(x) => f.set('photo', x)} />
    </Modal>
  );
}
