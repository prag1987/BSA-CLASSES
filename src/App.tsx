import { useEffect, useState, type ReactNode } from 'react';
import { useRoute, go } from './router';
import { useStore } from './store';
import { PinModal, parentLock } from './components';
import { Welcome, Login, ParentSetup, AddChild } from './screens/Onboarding';
import { Who, StudentHome, Classroom, Books } from './screens/Student';
import { CopyCheck, WeeklyTests, ExamPrep } from './screens/Practice';
import { Attendance, Timing, ReportCard, BookLibrary } from './screens/Parent';
import { Settings } from './screens/Settings';

// Parent Zone screens need the PIN; opening them by link also asks for it.
const PARENT_ROUTES = ['parent', 'timing', 'report', 'library', 'settings', 'add-child'];

export default function App() {
  const route = useRoute();
  const { state } = useStore();
  const [, force] = useState(0);

  const inParent = PARENT_ROUTES.includes(route);
  useEffect(() => {
    if (!inParent) parentLock.unlocked = false;
  }, [inParent]);

  // Must be logged in and have a family before using the app.
  const needsSetup = state.ready && !state.syncError && !['welcome', 'login', 'parent-setup'].includes(route) && (!state.loggedIn || !state.family?.pinHash);
  useEffect(() => {
    if (needsSetup) go(state.loggedIn ? 'parent-setup' : state.family ? 'login' : 'welcome');
  }, [needsSetup]);
  if (!state.ready) {
    return (
      <div className="screen orange" style={{ justifyContent: 'center', alignItems: 'center' }}>
        <span style={{ fontWeight: 700 }}>Loading…</span>
      </div>
    );
  }
  if (state.syncError) {
    const rules = state.syncError.includes('permission');
    return (
      <div className="screen orange" style={{ justifyContent: 'center', alignItems: 'center', padding: 24, textAlign: 'center', gap: 12 }}>
        <span style={{ fontWeight: 800, fontSize: 20 }}>Data load नहीं हो पाया</span>
        <span style={{ maxWidth: 320 }}>
          {rules
            ? 'Firebase ने access मना कर दिया। Firestore → Rules में app के rules publish करने हैं।'
            : 'Internet check करो और फिर से try करो।'}
        </span>
        <code style={{ fontSize: 12, opacity: 0.8 }}>{state.syncError}</code>
        <button className="btn blue" style={{ maxWidth: 320 }} onClick={() => location.reload()}>Try again</button>
      </div>
    );
  }
  if (needsSetup) return null;

  // First child during onboarding doesn't need the PIN again.
  const firstChild = route === 'add-child' && state.children.length === 0;
  if (inParent && !parentLock.unlocked && !firstChild) {
    return (
      <div className="screen navy">
        <PinModal
          onClose={() => go(state.children.length ? 'who' : 'welcome')}
          onOk={() => {
            parentLock.unlocked = true;
            force((n) => n + 1);
          }}
        />
      </div>
    );
  }

  const screens: Record<string, ReactNode> = {
    welcome: <Welcome />,
    login: <Login />,
    'parent-setup': <ParentSetup />,
    'add-child': <AddChild />,
    who: <Who />,
    home: <StudentHome />,
    classroom: <Classroom />,
    books: <Books />,
    copy: <CopyCheck />,
    tests: <WeeklyTests />,
    exam: <ExamPrep />,
    parent: <Attendance />,
    timing: <Timing />,
    report: <ReportCard />,
    library: <BookLibrary />,
    settings: <Settings />,
  };
  return <>{screens[route] ?? <Welcome />}</>;
}
