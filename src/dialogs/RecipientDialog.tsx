import { useNavigate } from 'react-router';
import { ageOn } from '../../shared/dates.ts';
import { AGE_GROUPS, CATEGORIES, COLOUR_IDEAS, INTEREST_IDEAS, PERSONALITIES, RELATIONSHIPS } from '../../shared/options.ts';
import { recipientSchema } from '../../shared/schemas.ts';
import type { Recipient } from '../../shared/types.ts';
import { api } from '../lib/api.ts';
import { useApp, useForm } from '../lib/app.tsx';
import { Button } from '../ui/basics.tsx';
import { Modal, useToast } from '../ui/feedback.tsx';
import { AreaField, AvatarPicker, BirthdayField, Choices, FormError, MoneyField, PhotoField, SelectField, TagField, TextField } from '../ui/forms.tsx';
import { check } from './check.ts';

const blank = { name: '', avatar: 'puffs', photo: null as string | null, relationship: 'Friend', birthday: null as string | null, ageGroup: null as string | null, interests: [] as string[], colours: [] as string[], brands: [] as string[], personality: [] as string[], dislikes: [] as string[], categories: [] as string[], notes: '', budget: null as number | null };

export function RecipientDialog({ recipient, onClose }: { recipient?: Recipient; onClose: () => void }) {
  const { settings } = useApp();
  const toast = useToast();
  const navigate = useNavigate();
  const f = useForm(recipient ? Object.fromEntries(Object.keys(blank).map((k) => [k, recipient[k as keyof Recipient]])) as typeof blank : blank);
  const v = f.values;
  const save = () => f.submit(async () => {
    check(recipientSchema, v);
    const saved = recipient ? await api.patch<Recipient>(`/recipients/${recipient.id}`, v) : await api.post<Recipient>('/recipients', v);
    toast(recipient ? `${saved.name}’s profile is up to date` : `${saved.name} is in your journal`);
    onClose();
    if (!recipient) void navigate(`/recipients/${saved.id}`);
  });
  return (
    <Modal title={recipient ? `Edit ${recipient.name}` : 'Add someone'} art="journal" onClose={onClose} onSubmit={save} footer={<><Button onClick={onClose}>Cancel</Button><Button type="submit" kind="primary" busy={f.busy}>{recipient ? 'Save changes' : 'Add to journal'}</Button></>}>
      <FormError>{f.errors.form}</FormError>
      <div className="form-grid">
        <TextField label="Name" value={v.name} onChange={(x) => f.set('name', x)} error={f.errors.name} placeholder="Who are you shopping for?" autoFocus maxLength={80} />
        <SelectField label="Relationship" value={v.relationship} onChange={(x) => f.set('relationship', x ?? 'Other')} options={RELATIONSHIPS} />
      </div>
      <div className="field"><span className="label">Character</span><AvatarPicker value={v.avatar} onChange={(x) => f.set('avatar', x)} /></div>
      <PhotoField label="Or use a photo" value={v.photo} onChange={(x) => f.set('photo', x)} />
      <div className="form-grid">
        <BirthdayField value={v.birthday} onChange={(x) => f.set('birthday', x)} error={f.errors.birthday} />
        {ageOn(v.birthday) === null && <SelectField label="Age group" value={v.ageGroup} onChange={(x) => f.set('ageGroup', x)} options={AGE_GROUPS} empty="Not sure" hint="Keeps ideas right for their age." />}
        <MoneyField label="Budget for them" value={v.budget} onChange={(x) => f.set('budget', x)} error={f.errors.budget} currency={settings.currency} placeholder="Optional" />
      </div>
      <TagField label="Interests and hobbies" value={v.interests} onChange={(x) => f.set('interests', x)} ideas={INTEREST_IDEAS} placeholder="Reading, hiking, jazz…" />
      <Choices label="Personality" options={PERSONALITIES} value={v.personality as never[]} onChange={(x) => f.set('personality', x)} />
      <TagField label="Favourite colours" value={v.colours} onChange={(x) => f.set('colours', x)} ideas={COLOUR_IDEAS} placeholder="Sage green…" />
      <TagField label="Favourite brands or shops" value={v.brands} onChange={(x) => f.set('brands', x)} placeholder="Where do they love to browse?" />
      <TagField label="Things they dislike" value={v.dislikes} onChange={(x) => f.set('dislikes', x)} placeholder="Strong perfume, coconut…" hint="Ideas that mention these are left out." />
      <Choices label="Gifts they usually enjoy" options={CATEGORIES.filter((c) => c !== 'Other')} value={v.categories as never[]} onChange={(x) => f.set('categories', x)} />
      <AreaField label="Private notes" value={v.notes} onChange={(x) => f.set('notes', x)} error={f.errors.notes} placeholder="Sizes, allergies, what went down well last year…" hint="Only you can see these, even when you share this person with a group." maxLength={4000} />
    </Modal>
  );
}
