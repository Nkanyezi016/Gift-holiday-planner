import { useQueryClient } from '@tanstack/react-query';
import { Download, LogOut, Moon, Sun, SunMoon } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { CURRENCIES } from '../../shared/money.ts';
import { passwordSchema, profileSchema, settingsSchema } from '../../shared/schemas.ts';
import type { Settings } from '../../shared/types.ts';
import { check } from '../dialogs/check.ts';
import { api } from '../lib/api.ts';
import { useAct, useApp, useForm, useSignIn } from '../lib/app.tsx';
import type { Me } from '../lib/app.tsx';
import { Avatar, Button, Card, Notice } from '../ui/basics.tsx';
import { useConfirm, useToast } from '../ui/feedback.tsx';
import { AvatarPicker, DateField, FormError, SelectField, Switch, TextField } from '../ui/forms.tsx';

const LOOKS: { value: Settings['theme']; label: string; Icon: typeof Sun }[] = [
  { value: 'light', label: 'Daylight', Icon: Sun }, { value: 'evening', label: 'Evening', Icon: Moon }, { value: 'auto', label: 'Match my device', Icon: SunMoon },
];

export function SettingsPage() {
  const { user, settings, planner } = useApp();
  const signIn = useSignIn();
  const act = useAct();
  const toast = useToast();
  const confirm = useConfirm();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const save = (s: Partial<Settings>, done = 'Saved') => act(() => api.patch('/me/settings', s), done);
  /** Changes at once and is saved behind the scenes. Goes back if saving fails. */
  const setLook = async (theme: Settings['theme'], label: string) => {
    const before = settings.theme;
    const show = (t: Settings['theme']) => qc.setQueryData<Me>(['me'], (m) => m?.user ? { ...m, user: { ...m.user, settings: { ...m.user.settings, theme: t } } } : m);
    await qc.cancelQueries({ queryKey: ['me'] });
    show(theme);
    if (!(await save({ theme }, `${label} it is`))) show(before);
  };
  const leave = () => { qc.clear(); void navigate('/welcome', { replace: true }); };
  const hasPrices = planner.gifts.some((g) => g.estimate !== null || g.actual !== null);

  const profile = useForm({ name: user.name, avatar: user.avatar });
  const holiday = useForm({ holidayName: settings.holidayName, holidayDate: settings.holidayDate as string | null, shoppingDeadline: settings.shoppingDeadline, deliveryDeadline: settings.deliveryDeadline });
  const password = useForm({ current: '', next: '' });
  const [downloading, setDownloading] = useState(false);

  const download = async () => {
    setDownloading(true);
    const data = await act(() => api.get<unknown>('/me/export'));
    setDownloading(false);
    if (!data) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    a.download = 'mpho-data.json';
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const changeCurrency = async (c: string | null) => {
    if (!c || c === settings.currency) return;
    if (hasPrices && !(await confirm({ title: `Switch to ${c}?`, art: 'piggy', body: 'Only the symbol changes. Amounts you already entered keep the same numbers and are not converted.', confirm: 'Switch' }))) return;
    void save({ currency: c }, `Prices are now shown in ${c}`);
  };
  const clear = async () => {
    if (await confirm({ title: 'Clear your planner?', art: 'bauble', danger: true, confirm: 'Clear everything', body: 'All recipients, memories, gifts, reminders and photos are deleted for good. Your account, Secret Santa and shared groups stay. You may want to download your data first.' })) void act(() => api.del('/me/planner'), 'Your planner is empty');
  };
  const destroy = async () => {
    if (!(await confirm(!signIn ? { title: 'Start over?', art: 'bauble', danger: true, confirm: 'Start over', body: 'Everything you added or changed, including Secret Santa and shared groups, is deleted for good. You get a fresh planner with sample data.' } : { title: 'Delete your account?', art: 'bauble', danger: true, confirm: 'Delete my account', body: 'Your planner and every Secret Santa and shared group you started will be deleted for good, also for the people in them. This cannot be undone.' }))) return;
    if (await act(() => api.del('/me'))) leave();
  };
  return (
    <div className="duo even">
      <div className="stack" style={{ '--gap': '22px' } as object}>
        <Card title="You">
          <form className="stack" noValidate onSubmit={(e) => { e.preventDefault(); void profile.submit(async () => { check(profileSchema, profile.values); await api.patch('/me', profile.values); toast('Profile saved'); }); }}>
            <FormError>{profile.errors.form}</FormError>
            <div className="row" style={{ gap: 18 }}><Avatar who={{ name: user.name, avatar: profile.values.avatar }} size={84} /><div className="grow"><TextField label="Name" value={profile.values.name} onChange={(x) => profile.set('name', x)} error={profile.errors.name} maxLength={60} /></div></div>
            <AvatarPicker value={profile.values.avatar} onChange={(x) => profile.set('avatar', x)} label="Your character" />
            <div className="row between wrap"><span className="small muted clip">{user.isDemo ? 'Sample account' : user.email}</span><Button type="submit" kind="primary" small busy={profile.busy} disabled={profile.values.name === user.name && profile.values.avatar === user.avatar}>Save profile</Button></div>
          </form>
        </Card>
        <Card title="Look">
          <div className="looks" role="radiogroup" aria-label="Look">
            {LOOKS.map(({ value, label, Icon }) => <button key={value} type="button" role="radio" aria-checked={settings.theme === value} className={`look ${value}`} onClick={() => void setLook(value, label)}><span className="swatch"><i /><i /><i /></span><span className="row" style={{ gap: 7 }}><Icon size={16} />{label}</span></button>)}
          </div>
        </Card>
        {!user.isDemo && (
          <Card title="Password">
            <form className="stack" noValidate onSubmit={(e) => { e.preventDefault(); void password.submit(async () => { check(passwordSchema, password.values); await api.post('/me/password', password.values); password.setValues({ current: '', next: '' }); toast('Password changed. Other devices were signed out.'); }); }}>
              <FormError>{password.errors.form}</FormError>
              {/* Lets password managers know whose password this is. */}
              <input type="email" autoComplete="username" value={user.email} readOnly hidden />
              <TextField label="Current password" type="password" autoComplete="current-password" value={password.values.current} onChange={(x) => password.set('current', x)} error={password.errors.current} />
              <TextField label="New password" type="password" autoComplete="new-password" value={password.values.next} onChange={(x) => password.set('next', x)} error={password.errors.next} hint="At least 8 characters. MPHO cannot email you a reset link, so keep it somewhere safe." />
              <div><Button type="submit" kind="primary" small busy={password.busy}>Change password</Button></div>
            </form>
          </Card>
        )}
      </div>
      <div className="stack" style={{ '--gap': '22px' } as object}>
        <Card title="Your holiday">
          <form className="stack" noValidate onSubmit={(e) => { e.preventDefault(); void holiday.submit(async () => { check(settingsSchema, holiday.values); await api.patch('/me/settings', holiday.values); toast('Holiday saved'); }); }}>
            <FormError>{holiday.errors.form}</FormError>
            <div className="form-grid">
              <TextField label="What are you planning for?" value={holiday.values.holidayName} onChange={(x) => holiday.set('holidayName', x)} error={holiday.errors.holidayName} maxLength={40} />
              <DateField label="Date" value={holiday.values.holidayDate} onChange={(x) => holiday.set('holidayDate', x)} error={holiday.errors.holidayDate} />
              <DateField label="Finish shopping by" value={holiday.values.shoppingDeadline} onChange={(x) => holiday.set('shoppingDeadline', x)} error={holiday.errors.shoppingDeadline} />
              <DateField label="Deliveries in by" value={holiday.values.deliveryDeadline} onChange={(x) => holiday.set('deliveryDeadline', x)} error={holiday.errors.deliveryDeadline} />
            </div>
            <div><Button type="submit" kind="primary" small busy={holiday.busy}>Save holiday</Button></div>
          </form>
        </Card>
        <Card title="Money">
          <SelectField label="Currency" value={settings.currency} onChange={(c) => void changeCurrency(c)} options={CURRENCIES.map((c) => ({ value: c.code, label: c.label }))} hint="Budgets are set on the Shopping List page." />
        </Card>
        <Card title="Gift ideas">
          {user.aiAvailable ? (
            <Switch checked={settings.useAi} onChange={(x) => void save({ useAi: x }, x ? 'Claude can suggest gifts' : 'Ideas come from MPHO’s library')} label="Let Claude suggest gifts" hint="Sends a person’s age group, relationship, interests and journal notes, as written, to Anthropic when you ask for ideas. Their name, birthday and private notes are left out." />
          ) : <Notice tint="lav">Ideas come from MPHO’s own gift library, matched to each profile. AI suggestions are not set up on this server. The README explains how to turn them on.</Notice>}
        </Card>
        <Card title="Your data">
          <div className="stack">
            <div className="row wrap">
              <Button small icon={<Download size={16} />} busy={downloading} onClick={download}>Download my data</Button>
              {!planner.recipients.length && <Button small onClick={() => act(() => api.post('/me/sample'), 'Sample people added')}>Add sample people</Button>}
              {signIn && <Button small icon={<LogOut size={16} />} onClick={async () => { if (await act(() => api.post('/auth/logout'))) leave(); }}>Sign out</Button>}
            </div>
            <div className="well row between wrap"><span className="small">Deleting cannot be undone.</span><span className="row wrap"><Button small onClick={clear}>Clear planner</Button><Button small kind="danger" onClick={destroy}>{signIn ? 'Delete account' : 'Start over with sample data'}</Button></span></div>
          </div>
        </Card>
      </div>
    </div>
  );
}
