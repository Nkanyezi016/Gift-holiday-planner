import { CATEGORIES, DELIVERY_METHODS } from '../../shared/options.ts';
import { giftCreateSchema } from '../../shared/schemas.ts';
import { STATUSES, STATUS_LABEL } from '../../shared/status.ts';
import type { Gift, GiftStatus, ReturnStatus } from '../../shared/types.ts';
import { api } from '../lib/api.ts';
import { useApp, useForm } from '../lib/app.tsx';
import { Button } from '../ui/basics.tsx';
import { Modal, useToast } from '../ui/feedback.tsx';
import { AreaField, DateField, FormError, MoneyField, PhotoField, SelectField, TextField } from '../ui/forms.tsx';
import { check } from './check.ts';

export interface GiftSeed { recipientId?: string | null; name?: string; status?: GiftStatus; memoryId?: string; link?: string | null; photo?: string | null; reason?: string }
const RETURNS: { value: ReturnStatus; label: string }[] = [{ value: 'none', label: 'Not returning' }, { value: 'requested', label: 'Return requested' }, { value: 'sent', label: 'Sent back' }, { value: 'refunded', label: 'Refunded' }];

export function GiftDialog({ gift, seed = {}, onClose }: { gift?: Gift; seed?: GiftSeed; onClose: () => void }) {
  const { planner, settings, budget, money } = useApp();
  const toast = useToast();
  const s = gift ?? seed;
  const f = useForm({
    recipientId: s.recipientId ?? null, name: s.name ?? '', description: gift?.description ?? '', reason: s.reason ?? '', category: gift?.category ?? 'Other', photo: s.photo ?? null,
    estimate: gift?.estimate ?? null, actual: gift?.actual ?? null, link: s.link ?? '', store: gift?.store ?? '', status: s.status ?? ('planned' as GiftStatus),
    deliveryMethod: gift?.deliveryMethod ?? null, trackingRef: gift?.trackingRef ?? '', expectedDate: gift?.expectedDate ?? null, returnStatus: gift?.returnStatus ?? ('none' as ReturnStatus), returnBy: gift?.returnBy ?? null,
  });
  const v = f.values;
  const bought = STATUSES.indexOf(v.status) >= 2;
  const line = budget.byRecipient.find((l) => l.key === v.recipientId);
  const person = planner.recipients.find((r) => r.id === v.recipientId);
  // What this person's budget would look like with this gift in it.
  const counted = gift && gift.recipientId === v.recipientId && gift.status !== 'idea' ? (gift.prep.purchased ? (gift.actual ?? gift.estimate ?? 0) : (gift.estimate ?? 0)) : 0;
  const cost = bought ? (v.actual ?? v.estimate ?? 0) : (v.estimate ?? 0);
  const left = person?.budget != null ? person.budget - ((line?.projected ?? 0) - counted) - (v.status === 'idea' ? 0 : cost) : null;

  const save = () => f.submit(async () => {
    const { status, ...body } = v;
    check(giftCreateSchema, { ...v, memoryId: seed.memoryId });
    if (!gift) await api.post('/gifts', { ...v, memoryId: seed.memoryId });
    else {
      // Returns need a purchased gift, so move the status first when it goes forward.
      if (status !== gift.status) await api.post(`/gifts/${gift.id}/status`, { status });
      await api.patch(`/gifts/${gift.id}`, bought ? body : { ...body, actual: null, returnStatus: 'none' });
    }
    toast(gift ? 'Gift updated' : status === 'idea' ? 'Idea saved' : 'Added to your shopping list');
    onClose();
  });
  return (
    <Modal title={gift ? 'Edit gift' : v.status === 'idea' ? 'Save a gift idea' : 'Add a gift'} art={gift ? 'tag' : 'gift_pink'} onClose={onClose} onSubmit={save} footer={<><Button onClick={onClose}>Cancel</Button><Button type="submit" kind="primary" busy={f.busy}>{gift ? 'Save changes' : v.status === 'idea' ? 'Save idea' : 'Add gift'}</Button></>}>
      <FormError>{f.errors.form}</FormError>
      <div className="form-grid">
        <TextField label="Gift" value={v.name} onChange={(x) => f.set('name', x)} error={f.errors.name} placeholder="What is it?" autoFocus={!v.name} maxLength={140} full />
        <SelectField label="For" value={v.recipientId} onChange={(x) => f.set('recipientId', x)} options={planner.recipients.map((r) => ({ value: r.id, label: r.name }))} empty={gift?.forLabel ?? 'Nobody yet'} />
        <SelectField label="Status" value={v.status} onChange={(x) => f.set('status', x ?? 'planned')} options={STATUSES.map((x) => ({ value: x, label: STATUS_LABEL[x] }))} />
        <MoneyField label="Estimated price" value={v.estimate} onChange={(x) => f.set('estimate', x)} error={f.errors.estimate} currency={settings.currency} hint={left === null ? undefined : left < 0 ? `${money(-left)} over ${person!.name}’s budget` : `Leaves ${money(left)} of ${person!.name}’s budget`} />
        {bought && <MoneyField label="Price paid" value={v.actual} onChange={(x) => f.set('actual', x)} error={f.errors.actual} currency={settings.currency} />}
        <SelectField label="Category" value={v.category} onChange={(x) => f.set('category', x ?? 'Other')} options={CATEGORIES} />
        <TextField label="Where from" value={v.store} onChange={(x) => f.set('store', x)} error={f.errors.store} placeholder="Shop or website" />
        <TextField label="Shopping link" type="url" value={v.link} onChange={(x) => f.set('link', x)} error={f.errors.link} placeholder="https://" />
      </div>
      <AreaField label="Why this gift?" value={v.reason} onChange={(x) => f.set('reason', x)} error={f.errors.reason} rows={2} placeholder="The story behind it, for when you write the card." />
      <PhotoField value={v.photo} onChange={(x) => f.set('photo', x)} />
      {bought && (
        <fieldset>
          <legend><h3>Delivery and returns</h3></legend>
          <div className="form-grid">
            <SelectField label="How it arrives" value={v.deliveryMethod} onChange={(x) => f.set('deliveryMethod', x)} options={DELIVERY_METHODS} empty="Not decided" />
            <DateField label="Expected on" value={v.expectedDate} onChange={(x) => f.set('expectedDate', x)} error={f.errors.expectedDate} />
            <TextField label="Tracking or order number" value={v.trackingRef} onChange={(x) => f.set('trackingRef', x)} error={f.errors.trackingRef} />
            <DateField label="Return by" value={v.returnBy} onChange={(x) => f.set('returnBy', x)} error={f.errors.returnBy} hint="You will get a reminder." />
            <SelectField label="Return" value={v.returnStatus} onChange={(x) => f.set('returnStatus', x ?? 'none')} options={RETURNS} hint={v.returnStatus === 'refunded' ? 'Refunded gifts no longer count as spending.' : undefined} />
          </div>
        </fieldset>
      )}
    </Modal>
  );
}

/** Asks what was actually paid, which is the moment people know it. */
export function PurchaseDialog({ gift, onClose }: { gift: Gift; onClose: () => void }) {
  const { settings, money, nameFor } = useApp();
  const toast = useToast();
  const f = useForm({ actual: gift.actual ?? gift.estimate, store: gift.store ?? '' });
  const diff = f.values.actual !== null && gift.estimate !== null ? f.values.actual - gift.estimate : 0;
  const save = () => f.submit(async () => {
    check(giftCreateSchema.pick({ actual: true, store: true }), f.values);
    await api.post(`/gifts/${gift.id}/status`, { status: 'purchased', actual: f.values.actual });
    if (f.values.store !== (gift.store ?? '')) await api.patch(`/gifts/${gift.id}`, { store: f.values.store });
    toast(`${gift.name} is bought. Next up: wrapping.`);
    onClose();
  });
  return (
    <Modal narrow title="Got it!" art="bag" onClose={onClose} onSubmit={save} footer={<><Button onClick={onClose}>Cancel</Button><Button type="submit" kind="primary" busy={f.busy}>Mark as purchased</Button></>}>
      <FormError>{f.errors.form}</FormError>
      <p><strong>{gift.name}</strong>{nameFor(gift) && <span className="muted"> for {nameFor(gift)}</span>}</p>
      <MoneyField label="What did it cost?" value={f.values.actual} onChange={(x) => f.set('actual', x)} error={f.errors.actual} currency={settings.currency} autoFocus hint={diff ? `${money(Math.abs(diff))} ${diff > 0 ? 'more' : 'less'} than you planned` : gift.estimate !== null ? 'Right on your estimate' : undefined} />
      <TextField label="Where did you buy it?" value={f.values.store} onChange={(x) => f.set('store', x)} placeholder="Optional" />
    </Modal>
  );
}
