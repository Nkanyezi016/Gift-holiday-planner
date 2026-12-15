import { Component } from 'react';
import type { ReactNode } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router';
import { AppProvider, useMe, useTheme } from './lib/app.tsx';
import { Shell, ShellSkeleton } from './Shell.tsx';
import { Button, Empty, LinkButton } from './ui/basics.tsx';
import { Auth } from './pages/Auth.tsx';
import { Dashboard } from './pages/Dashboard.tsx';
import { Ideas } from './pages/Ideas.tsx';
import { Preparation } from './pages/Preparation.tsx';
import { Profile } from './pages/Profile.tsx';
import { Recipients } from './pages/Recipients.tsx';
import { SantaGroups } from './pages/SantaGroups.tsx';
import { SantaGroupPage } from './pages/SantaGroup.tsx';
import { SantaInvitePage, SantaRevealPage } from './pages/SantaPublic.tsx';
import { SettingsPage } from './pages/Settings.tsx';
import { SharedGroups } from './pages/SharedGroups.tsx';
import { JoinGroup } from './pages/JoinGroup.tsx';
import { SharedGroupPage } from './pages/SharedGroup.tsx';
import { Shopping } from './pages/Shopping.tsx';

class Safety extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: unknown) { console.error(error); }
  render() {
    if (!this.state.failed) return this.props.children;
    return <div className="solo"><div className="card"><Empty art="bauble" title="This page dropped something" action={<Button kind="primary" onClick={() => location.assign('/')}>Back to the dashboard</Button>}>Your data is safe. Reloading usually fixes it.</Empty></div></div>;
  }
}

function Private() {
  const me = useMe();
  const { pathname, search } = useLocation();
  if (me.isPending) return <ShellSkeleton />;
  const offline = (retry: () => void) => <div className="solo"><div className="card"><Empty art="bell" title="MPHO cannot be reached" action={<Button kind="primary" onClick={retry}>Try again</Button>}>Check your connection. Nothing you saved is lost.</Empty></div></div>;
  if (me.isError) return offline(() => void me.refetch());
  if (!me.data) return <Navigate to={pathname === '/' ? '/welcome' : `/welcome?next=${encodeURIComponent(pathname + search)}`} replace />;
  return (
    <AppProvider user={me.data} fallback={<ShellSkeleton />} failed={offline}>
      <Shell>
        <Safety key={pathname}>
          <Routes>
            <Route index element={<Dashboard />} />
            <Route path="recipients" element={<Recipients />} />
            <Route path="recipients/:id" element={<Profile />} />
            <Route path="ideas" element={<Ideas />} />
            <Route path="shopping" element={<Shopping />} />
            <Route path="preparation" element={<Preparation />} />
            <Route path="secret-santa" element={<SantaGroups />} />
            <Route path="secret-santa/:id" element={<SantaGroupPage />} />
            <Route path="shared" element={<SharedGroups />} />
            <Route path="shared/:id" element={<SharedGroupPage />} />
            <Route path="settings" element={<SettingsPage />} />
            <Route path="*" element={<div className="card"><Empty art="lens" title="Nothing is wrapped here" action={<LinkButton to="/" kind="primary">Go to the dashboard</LinkButton>}>That page does not exist, or it has moved.</Empty></div>} />
          </Routes>
        </Safety>
      </Shell>
    </AppProvider>
  );
}

export function AppRoutes() {
  const me = useMe();
  useTheme(me.data?.settings.theme);
  return (
    <Routes>
      <Route path="/welcome" element={<Auth />} />
      <Route path="/join/:code" element={<JoinGroup />} />
      <Route path="/santa/:code" element={<SantaInvitePage />} />
      <Route path="/my-santa/:token" element={<SantaRevealPage />} />
      <Route path="*" element={<Private />} />
    </Routes>
  );
}
