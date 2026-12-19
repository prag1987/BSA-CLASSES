import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

// Prototype store: everything lives in this browser's localStorage.
// The working app will move this to the server (per-family, per-child records).

export type Child = {
  id: string;
  name: string;
  color: string;
  cls: number;
  school: string;
  session: string;
  medium: string;
  addedOn: string; // YYYY-MM-DD
};

export type Family = {
  name: string;
  pin: string;
  lang: 'hi-en' | 'en';
  mic: boolean;
  cam: boolean;
  rec: boolean;
};

export type Timing = { mins: number; len: number; off: number[] }; // off: 0=Mon … 6=Sun
export type ClassSession = { childId: string; date: string; minutes: number };
export type Holiday = { date: string; name: string };

export type State = {
  welcomed: boolean;
  loggedIn: boolean;
  family: Family | null;
  children: Child[];
  activeChildId: string | null;
  timings: Record<string, Timing>;
  sessions: ClassSession[];
  holidays: Holiday[];
  missedAlert: boolean;
};

const KEY = 'bsa-classes-prototype-v1';

export const defaultTiming: Timing = { mins: 17 * 60, len: 45, off: [6] };

const initial: State = {
  welcomed: false,
  loggedIn: false,
  family: null,
  children: [],
  activeChildId: null,
  timings: {},
  sessions: [],
  holidays: [{ date: '2026-12-25', name: 'Christmas' }],
  missedAlert: true,
};

function load(): State {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...initial, ...JSON.parse(raw) };
  } catch {
    /* storage blocked: start fresh */
  }
  return initial;
}

type Ctx = {
  state: State;
  update: (fn: (s: State) => State) => void;
  reset: () => void;
};

const StoreContext = createContext<Ctx | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>(load);
  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch {
      /* ignore */
    }
  }, [state]);
  const update = (fn: (s: State) => State) => setState((s) => fn(s));
  const reset = () => setState(initial);
  return <StoreContext.Provider value={{ state, update, reset }}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('StoreProvider missing');
  return ctx;
}

export function useActiveChild(): Child | null {
  const { state } = useStore();
  return state.children.find((c) => c.id === state.activeChildId) ?? state.children[0] ?? null;
}

export const todayISO = () => toISO(new Date());
export const toISO = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const weekdayIdx = (d: Date) => (d.getDay() + 6) % 7; // Mon=0 … Sun=6

export function formatTime(mins: number) {
  const h24 = Math.floor(mins / 60);
  const mm = mins % 60;
  const h12 = ((h24 + 11) % 12) + 1;
  return `${h12}:${String(mm).padStart(2, '0')} ${h24 < 12 ? 'AM' : 'PM'}`;
}

// Prototype rule: any finished class counts. Real app: present after 20 minutes of class.
export const PRESENT_MINUTES = 0;

export type DayStatus = 'taken' | 'missed' | 'off' | 'holiday' | 'future' | 'before';

export function dayStatus(state: State, child: Child, date: Date): DayStatus {
  const iso = toISO(date);
  const today = todayISO();
  // A class actually taken always counts, even on an off day.
  const done = state.sessions.some((s) => s.childId === child.id && s.date === iso && s.minutes >= PRESENT_MINUTES);
  if (done) return 'taken';
  if (iso < child.addedOn) return 'before';
  if (state.holidays.some((h) => h.date === iso)) return 'holiday';
  const timing = state.timings[child.id] ?? defaultTiming;
  if (timing.off.includes(weekdayIdx(date))) return 'off';
  if (iso > today) return 'future';
  if (iso < child.addedOn) return 'before';
  if (iso === today) return 'future';
  return 'missed';
}
