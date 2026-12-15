import { useQuery } from '@tanstack/react-query';
import { useNavigate, useParams } from 'react-router';
import { ApiError, api } from '../lib/api.ts';
import { useAct, useMe, usePageTitle, useSignIn } from '../lib/app.tsx';
import { Art, Button, Empty, LinkButton } from '../ui/basics.tsx';

interface Invite { id: string; name: string; description: string; host: string; members: number; joined: boolean }

export function JoinGroup() {
  usePageTitle('Join a group');
  const { code = '' } = useParams();
  const me = useMe();
  const signIn = useSignIn();
  const act = useAct();
  const navigate = useNavigate();
  const q = useQuery({ queryKey: ['invite', code, me.data?.id], queryFn: () => api.get<Invite>(`/invites/${code}`), retry: false });
  const join = async () => {
    const r = await act(() => api.post<{ id: string }>(`/invites/${code}`), `Welcome to ${q.data!.name}`);
    if (r) void navigate(`/shared/${r.id}`);
  };
  const next = encodeURIComponent(`/join/${code}`);
  return (
    <main className="solo">
      <div className="card wide">
        {q.isPending || me.isPending ? <div className="skel" style={{ height: 300 }} /> : !q.data ? (
          <Empty art="envelope" title={q.error instanceof ApiError && q.error.status === 404 ? 'This invite has expired' : 'This page could not be loaded'} action={q.error instanceof ApiError && q.error.status === 404 ? <LinkButton to="/">Go to MPHO</LinkButton> : <Button onClick={() => void q.refetch()}>Try again</Button>}>{q.error instanceof ApiError ? q.error.message : 'Check your connection.'}</Empty>
        ) : (
          <div className="stack centre">
            <Art name="envelope" className="floaty" size={130} />
            <h1>{q.data.name}</h1>
            <p>{q.data.host} invited you to plan gifts together. {q.data.members} {q.data.members === 1 ? 'person is' : 'people are'} in the group.</p>
            {q.data.description && <p className="pre wrap-any">{q.data.description}</p>}
            {q.data.joined ? <LinkButton to={`/shared/${q.data.id}`} kind="primary">Open the group</LinkButton>
            : me.data ? <Button kind="primary" onClick={join}>Join as {me.data.name}</Button>
            : signIn === false ? <LinkButton to={`/welcome?next=${next}`} kind="primary">Continue</LinkButton>
            : <div className="row wrap" style={{ justifyContent: 'center' }}><LinkButton to={`/welcome?next=${next}`} kind="primary">Create an account to join</LinkButton><LinkButton to={`/welcome?mode=login&next=${next}`}>Sign in</LinkButton></div>}
            <p className="hint">Members see each other’s names, the people shared in the group and who is buying what. Your own planner stays private.</p>
          </div>
        )}
      </div>
    </main>
  );
}
