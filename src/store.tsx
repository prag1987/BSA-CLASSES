import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signInWithRedirect, signOut, type Auth } from 'firebase/auth';
import { addDoc, collection, deleteDoc, doc, getFirestore, onSnapshot, serverTimestamp, setDoc, updateDoc, type Firestore } from 'firebase/firestore';
import { firebaseConfig } from './firebase-config';

// ---------- Types ----------

export type Child = {
  id: string;
  name: string;
  color: string;
  cls: number;
  school: string;
  session: string;
  medium: string;
  addedOn: string; // YYYY-MM-DD
  timing?: Timing;
  spoken?: string; // how the teacher should say/write the name, e.g. "मानविक"
};

export type Family = {
  name: string;
  pinHash: string; // '' means the parent must set a new PIN
  pinSalt: string;
  lang: 'hi-en' | 'en';
  mic: boolean;
  cam: boolean;
  rec: boolean;
};

export type Timing = { mins: number; len: number; off: number[] }; // off: 0=Mon … 6=Sun
export type ClassSession = { childId: string; date: string; minutes: number };
export type Holiday = { date: string; name: string };

export type State = {
  mode: 'local' | 'cloud';
  ready: boolean; // false while the cloud sign-in state is loading
  welcomed: boolean;
  loggedIn: boolean;
  userName: string | null;
  family: Family | null;
  children: Child[];
  activeChildId: string | null;
  timings: Record<string, Timing>;
  sessions: ClassSession[];
  holidays: Holiday[];
  missedAlert: boolean;
  presentMinutes: number; // a class counts for attendance after this many minutes
  syncError: string | null; // cloud data could not be read (e.g. Firestore rules not published)
};

export type FamilyInput = { name: string; pin: string; lang: Family['lang']; mic: boolean; cam: boolean; rec: boolean };
export type ChildInput = Omit<Child, 'id' | 'addedOn' | 'timing'>;

export type Actions = {
  markWelcomed(): void;
  login(): Promise<void>;
  forgotPin(): Promise<void>;
  saveFamily(f: FamilyInput): Promise<void>;
  checkPin(pin: string): Promise<boolean>;
  addChild(c: ChildInput): Promise<string>;
  updateChild(childId: string, patch: Partial<ChildInput>): Promise<void>;
  removeChild(childId: string): Promise<void>;
  logout(): Promise<void>;
  setActiveChild(id: string): void;
  setTiming(childId: string, t: Timing): Promise<void>;
  setSpokenName(childId: string, spoken: string): Promise<void>;
  addSession(childId: string, minutes: number): Promise<void>;
  addHoliday(h: Holiday): Promise<void>;
  removeHoliday(date: string): Promise<void>;
  setMissedAlert(v: boolean): Promise<void>;
  resetLocal(): void;
};

// ---------- Helpers ----------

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

/** Default class length: 30 min up to Class 3, 40 min from Class 4. */
export const defaultTimingFor = (cls: number): Timing => ({ mins: 17 * 60, len: cls <= 3 ? 30 : 40, off: [6] });
export const defaultTiming = defaultTimingFor(3);
export const timingOf = (state: State, child: Child) => state.timings[child.id] ?? child.timing ?? defaultTimingFor(child.cls);

async function hashPin(pin: string, salt: string) {
  const data = new TextEncoder().encode(`${salt}:${pin}`);
  const buf = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
const newSalt = () => [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, '0')).join('');
const newId = () => Math.random().toString(36).slice(2, 10);

/** Classes on a day that count for attendance (long enough). */
export function classesOn(state: State, childId: string, iso: string) {
  return state.sessions.filter((s) => s.childId === childId && s.date === iso && s.minutes >= state.presentMinutes).length;
}

export type DayStatus = 'taken' | 'missed' | 'off' | 'holiday' | 'future' | 'before';

export function dayStatus(state: State, child: Child, date: Date): DayStatus {
  const iso = toISO(date);
  const today = todayISO();
  if (classesOn(state, child.id, iso) > 0) return 'taken'; // a class taken always counts, even on an off day
  if (iso < child.addedOn) return 'before';
  if (state.holidays.some((h) => h.date === iso)) return 'holiday';
  if (timingOf(state, child).off.includes(weekdayIdx(date))) return 'off';
  if (iso >= today) return 'future';
  return 'missed';
}

// ---------- Device-only settings (both modes) ----------

const DEVICE_KEY = 'bsa-device-v1';
type Device = { welcomed: boolean; activeChildId: string | null };
function loadDevice(): Device {
  try {
    return { welcomed: false, activeChildId: null, ...JSON.parse(localStorage.getItem(DEVICE_KEY) || '{}') };
  } catch {
    return { welcomed: false, activeChildId: null };
  }
}
function saveDevice(d: Device) {
  try {
    localStorage.setItem(DEVICE_KEY, JSON.stringify(d));
  } catch {
    /* ignore */
  }
}

// ---------- Local (prototype) backend ----------

const LOCAL_KEY = 'bsa-classes-prototype-v2';
type LocalData = Pick<State, 'loggedIn' | 'family' | 'children' | 'timings' | 'sessions' | 'holidays' | 'missedAlert'>;
const emptyLocal: LocalData = {
  loggedIn: false,
  family: null,
  children: [],
  timings: {},
  sessions: [],
  holidays: [{ date: '2026-12-25', name: 'Christmas' }],
  missedAlert: true,
};
function loadLocal(): LocalData {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    if (raw) return { ...emptyLocal, ...JSON.parse(raw) };
  } catch {
    /* blocked */
  }
  return emptyLocal;
}

// ---------- Cloud (Firebase) ----------

type Cloud = { app: FirebaseApp; auth: Auth; db: Firestore };
export const cloud: Cloud | null = firebaseConfig
  ? (() => {
      const app = initializeApp(firebaseConfig);
      return { app, auth: getAuth(app), db: getFirestore(app) };
    })()
  : null;

type CloudFamilyDoc = Partial<Family> & { missedAlert?: boolean; holidays?: Holiday[] };

// ---------- Provider ----------

type Ctx = { state: State; actions: Actions };
const StoreContext = createContext<Ctx | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [device, setDevice] = useState<Device>(loadDevice);
  const [local, setLocal] = useState<LocalData>(loadLocal);
  const [cloudData, setCloudData] = useState<{
    ready: boolean;
    uid: string | null;
    userName: string | null;
    family: CloudFamilyDoc | null;
    familyLoaded: boolean;
    childrenLoaded: boolean;
    children: Child[];
    sessions: ClassSession[];
    syncError?: string | null;
  }>({ ready: !cloud, uid: null, userName: null, family: null, familyLoaded: false, childrenLoaded: false, children: [], sessions: [] });

  useEffect(() => saveDevice(device), [device]);
  useEffect(() => {
    if (cloud) return;
    try {
      localStorage.setItem(LOCAL_KEY, JSON.stringify(local));
    } catch {
      /* ignore */
    }
  }, [local]);

  // Cloud: follow sign-in, then live-sync this family's data.
  const unsubs = useRef<(() => void)[]>([]);
  useEffect(() => {
    if (!cloud) return;
    const stop = onAuthStateChanged(cloud.auth, (user) => {
      unsubs.current.forEach((u) => u());
      unsubs.current = [];
      if (!user) {
        setCloudData({ ready: true, uid: null, userName: null, family: null, familyLoaded: true, childrenLoaded: true, children: [], sessions: [] });
        return;
      }
      setCloudData((d) => ({ ...d, ready: true, uid: user.uid, userName: user.displayName, familyLoaded: false, childrenLoaded: false, syncError: null }));
      const fam = doc(cloud.db, 'families', user.uid);
      // Without this, a read error (e.g. rules not published) would leave the app on "Loading…" forever.
      const onErr = (e: { code?: string; message?: string }) => {
        console.error('Firestore sync error', e);
        setCloudData((d) => ({ ...d, familyLoaded: true, childrenLoaded: true, syncError: e.code || e.message || 'unknown' }));
      };
      unsubs.current.push(
        onSnapshot(fam, (snap) => setCloudData((d) => ({ ...d, family: (snap.data() as CloudFamilyDoc) ?? null, familyLoaded: true })), onErr),
        onSnapshot(collection(fam, 'children'), (snap) =>
          setCloudData((d) => ({ ...d, childrenLoaded: true, children: snap.docs.map((x) => ({ ...(x.data() as Omit<Child, 'id'>), id: x.id })).sort((a, b) => a.addedOn.localeCompare(b.addedOn)) })),
          onErr,
        ),
        onSnapshot(collection(fam, 'sessions'), (snap) =>
          setCloudData((d) => ({ ...d, sessions: snap.docs.map((x) => x.data() as ClassSession) })),
          onErr,
        ),
      );
    });
    return () => {
      stop();
      unsubs.current.forEach((u) => u());
    };
  }, []);

  const state: State = useMemo(() => {
    if (!cloud) {
      return {
        mode: 'local', ready: true, welcomed: device.welcomed, userName: local.loggedIn ? 'Test parent' : null,
        activeChildId: device.activeChildId, presentMinutes: 0, syncError: null, ...local,
      };
    }
    const f = cloudData.family;
    const family: Family | null =
      f && f.pinSalt !== undefined
        ? { name: f.name ?? 'My family', pinHash: f.pinHash ?? '', pinSalt: f.pinSalt ?? '', lang: f.lang ?? 'hi-en', mic: f.mic ?? true, cam: f.cam ?? true, rec: f.rec ?? false }
        : null;
    const timings: Record<string, Timing> = {};
    cloudData.children.forEach((c) => c.timing && (timings[c.id] = c.timing));
    return {
      mode: 'cloud',
      ready: cloudData.ready && (cloudData.uid ? cloudData.familyLoaded && cloudData.childrenLoaded : true),
      welcomed: device.welcomed,
      loggedIn: !!cloudData.uid,
      userName: cloudData.userName,
      family,
      children: cloudData.children,
      activeChildId: device.activeChildId,
      timings,
      sessions: cloudData.sessions,
      holidays: f?.holidays ?? [],
      missedAlert: f?.missedAlert ?? true,
      presentMinutes: 20,
      syncError: cloudData.syncError ?? null,
    };
  }, [device, local, cloudData]);

  const actions: Actions = useMemo(() => {
    const famRef = () => {
      if (!cloud || !cloudData.uid) throw new Error('Not signed in');
      return doc(cloud.db, 'families', cloudData.uid);
    };
    return {
      markWelcomed: () => setDevice((d) => ({ ...d, welcomed: true })),
      setActiveChild: (id) => setDevice((d) => ({ ...d, activeChildId: id })),
      async login() {
        if (!cloud) {
          setLocal((l) => ({ ...l, loggedIn: true }));
          return;
        }
        const provider = new GoogleAuthProvider();
        try {
          await signInWithPopup(cloud.auth, provider);
        } catch (e) {
          const code = (e as { code?: string }).code;
          if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') await signInWithRedirect(cloud.auth, provider);
          else throw e;
        }
      },
      async forgotPin() {
        // Only the parent's Google account can reset the PIN: clear it and sign out.
        if (!cloud) {
          setLocal((l) => ({ ...l, loggedIn: false, family: l.family ? { ...l.family, pinHash: '' } : l.family }));
          return;
        }
        await updateDoc(famRef(), { pinHash: '' });
        await signOut(cloud.auth);
      },
      async saveFamily(f) {
        const pinSalt = newSalt();
        const family: Family = { name: f.name.trim() || 'My family', pinHash: await hashPin(f.pin, pinSalt), pinSalt, lang: f.lang, mic: f.mic, cam: f.cam, rec: f.rec };
        if (!cloud) {
          setLocal((l) => ({ ...l, family }));
          return;
        }
        const isNew = !cloudData.family;
        await setDoc(famRef(), { ...family, ...(isNew ? { createdAt: serverTimestamp(), missedAlert: true, holidays: [] } : {}) }, { merge: true });
      },
      async checkPin(pin) {
        const f = state.family;
        if (!f || !f.pinHash) return true;
        return (await hashPin(pin, f.pinSalt)) === f.pinHash;
      },
      async addChild(c) {
        const id = newId();
        const child: Child = { ...c, id, addedOn: todayISO(), timing: defaultTimingFor(c.cls) };
        if (!cloud) {
          setLocal((l) => ({ ...l, children: [...l.children, child], timings: { ...l.timings, [id]: child.timing! } }));
        } else {
          const { id: _omit, ...data } = child;
          await setDoc(doc(famRef(), 'children', id), data);
        }
        setDevice((d) => ({ ...d, activeChildId: d.activeChildId ?? id }));
        return id;
      },
      async updateChild(childId, patch) {
        if (!cloud) {
          setLocal((l) => ({ ...l, children: l.children.map((c) => (c.id === childId ? { ...c, ...patch } : c)) }));
          return;
        }
        await updateDoc(doc(famRef(), 'children', childId), patch);
      },
      async removeChild(childId) {
        // Removes the child from the app. Class records (sessions/lessons) stay in the family's data.
        if (!cloud) setLocal((l) => ({ ...l, children: l.children.filter((c) => c.id !== childId) }));
        else await deleteDoc(doc(famRef(), 'children', childId));
        setDevice((d) => ({ ...d, activeChildId: d.activeChildId === childId ? null : d.activeChildId }));
      },
      async logout() {
        setDevice((d) => ({ ...d, activeChildId: null }));
        if (!cloud) {
          setLocal((l) => ({ ...l, loggedIn: false }));
          return;
        }
        await signOut(cloud.auth);
      },
      async setTiming(childId, t) {
        if (!cloud) {
          setLocal((l) => ({ ...l, timings: { ...l.timings, [childId]: t } }));
          return;
        }
        await updateDoc(doc(famRef(), 'children', childId), { timing: t });
      },
      async setSpokenName(childId, spoken) {
        const v = spoken.trim().slice(0, 40);
        if (!cloud) {
          setLocal((l) => ({ ...l, children: l.children.map((c) => (c.id === childId ? { ...c, spoken: v } : c)) }));
          return;
        }
        await updateDoc(doc(famRef(), 'children', childId), { spoken: v });
      },
      async addSession(childId, minutes) {
        const s: ClassSession = { childId, date: todayISO(), minutes };
        if (!cloud) {
          setLocal((l) => ({ ...l, sessions: [...l.sessions, s] }));
          return;
        }
        await addDoc(collection(famRef(), 'sessions'), { ...s, endedAt: serverTimestamp() });
      },
      async addHoliday(h) {
        const next = [...state.holidays.filter((x) => x.date !== h.date), h].sort((a, b) => a.date.localeCompare(b.date));
        if (!cloud) setLocal((l) => ({ ...l, holidays: next }));
        else await updateDoc(famRef(), { holidays: next });
      },
      async removeHoliday(date) {
        const next = state.holidays.filter((x) => x.date !== date);
        if (!cloud) setLocal((l) => ({ ...l, holidays: next }));
        else await updateDoc(famRef(), { holidays: next });
      },
      async setMissedAlert(v) {
        if (!cloud) setLocal((l) => ({ ...l, missedAlert: v }));
        else await updateDoc(famRef(), { missedAlert: v });
      },
      resetLocal() {
        setLocal(emptyLocal);
        setDevice({ welcomed: false, activeChildId: null });
      },
    };
  }, [cloudData, state]);

  return <StoreContext.Provider value={{ state, actions }}>{children}</StoreContext.Provider>;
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
