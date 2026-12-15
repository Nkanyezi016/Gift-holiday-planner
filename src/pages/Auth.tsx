import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router';
import { loginSchema, registerSchema } from '../../shared/schemas.ts';
import type { User } from '../../shared/types.ts';
import { check } from '../dialogs/check.ts';
import { ShellSkeleton } from '../Shell.tsx';
import { api } from '../lib/api.ts';
import { useForm, useMe, usePageTitle, useSignIn } from '../lib/app.tsx';
import type { Me } from '../lib/app.tsx';
import { Art, Button, Empty } from '../ui/basics.tsx';
import { FormError, Segments, TextField } from '../ui/forms.tsx';

/** Only ever send people to a page of this app, never to another site. */
function safeNext(next: string | null): string {
  if (!next) return '/';
  try {
    const u = new URL(next, location.origin);
    return u.origin === location.origin && !u.pathname.startsWith('//') ? u.pathname + u.search + u.hash : '/';
  } catch {
    return '/';
  }
}

/** One request at a time, however often the page renders: every answer is a new planner. */
let opening: Promise<{ user: User }> | null = null;
const openDemo = () => (opening ??= api.post<{ user: User }>('/auth/demo').finally(() => { opening = null; }));

/** Sign-in is switched off: go straight in, with sample data. */
function StraightIn({ next }: { next: string }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (failed) return;
    openDemo().then(({ user }) => {
      qc.setQueryData<Me>(['me'], { user, signIn: false });
      void navigate(next, { replace: true });
    }, () => setFailed(true));
  }, [failed, next, navigate, qc]);
  if (!failed) return <ShellSkeleton />;
  return <div className="solo"><div className="card"><Empty art="bell" title="MPHO cannot be reached" action={<Button kind="primary" onClick={() => setFailed(false)}>Try again</Button>}>Check your connection and try again.</Empty></div></div>;
}

export function Auth() {
  const [params] = useSearchParams();
  const next = safeNext(params.get('next'));
  const me = useMe();
  const signIn = useSignIn();
  if (me.data) return <Navigate to={next} replace />;
  if (me.isPending) return <ShellSkeleton />;
  return signIn === false ? <StraightIn next={next} /> : <SignIn next={next} />;
}

function SignIn({ next }: { next: string }) {
  const [params] = useSearchParams();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [mode, setMode] = useState<'register' | 'login'>(params.get('mode') === 'login' ? 'login' : 'register');
  const f = useForm({ name: '', email: '', password: '' });
  const demo = useForm({});
  usePageTitle(mode === 'login' ? 'Sign in' : 'Welcome');
  const enter = (user: User) => {
    // Nothing from an earlier account may linger.
    qc.clear();
    qc.setQueryData<Me>(['me'], { user, signIn: true });
    void navigate(next, { replace: true });
  };
  const go = () => f.submit(async () => {
    const { name, email, password } = f.values;
    const body = mode === 'register' ? { name, email, password } : { email, password };
    check(mode === 'register' ? registerSchema : loginSchema, body);
    enter((await api.post<{ user: User }>(`/auth/${mode}`, body)).user);
  });
  return (
    <main className="welcome">
      <div className="welcome-art">
        <Art name="hero" className="who" />
        <div>
          <p className="wordmark">MPHO</p>
          <h1>Gifts that say “I was listening”</h1>
          <p>Keep the little things people mention, and turn them into presents they will love.</p>
        </div>
        <Art name="gift_pink" className="bit a floaty" /><Art name="star" className="bit b floaty" /><Art name="bauble" className="bit c floaty" />
      </div>
      <div className="welcome-form">
        <div className="stack" style={{ '--gap': '18px' } as object}>
          <h2>{mode === 'register' ? 'Start your planner' : 'Welcome back'}</h2>
          <Segments label="Account" value={mode} onChange={(m) => { setMode(m); f.setErrors({}); }} options={[{ value: 'register', label: 'Create account' }, { value: 'login', label: 'Sign in' }]} />
          <form className="stack" noValidate onSubmit={(e) => { e.preventDefault(); void go(); }}>
            <FormError>{f.errors.form}</FormError>
            {mode === 'register' && <TextField label="Your name" value={f.values.name} onChange={(x) => f.set('name', x)} error={f.errors.name} autoComplete="given-name" maxLength={60} />}
            <TextField label="Email" type="email" value={f.values.email} onChange={(x) => f.set('email', x)} error={f.errors.email} autoComplete="email" inputMode="email" />
            <TextField label="Password" type="password" value={f.values.password} onChange={(x) => f.set('password', x)} error={f.errors.password} autoComplete={mode === 'register' ? 'new-password' : 'current-password'} hint={mode === 'register' ? 'At least 8 characters.' : undefined} />
            <Button type="submit" kind="primary" busy={f.busy}>{mode === 'register' ? 'Create my planner' : 'Sign in'}</Button>
          </form>
          <div className="or"><span>or</span></div>
          <Button busy={demo.busy} onClick={() => void demo.submit(async () => enter((await api.post<{ user: User }>('/auth/demo')).user))}>Look around with sample data</Button>
          <FormError>{demo.errors.form}</FormError>
          <p className="hint">The sample planner has made-up people in it. You can delete it from Settings.</p>
        </div>
      </div>
    </main>
  );
}
