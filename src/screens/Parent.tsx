import { AcademicReport } from '../learning';
import { LibraryLive } from './LibraryLive';
import { enablePush } from '../notify';
import { SetupChecklist } from './Settings';
import { useState } from 'react';
import { ChildChips, Doodles, Icon, Medal, Toggle, badgeFor, useToast } from '../components';
import { go } from '../router';
import { useStore, dayStatus, timingOf, classesOn, formatTime, todayISO, toISO, type DayStatus } from '../store';
import { CLASS3_BOOKS, SCHOOLS } from '../data';

function useParentChild() {
  const { state } = useStore();
  const [id, setId] = useState<string | null>(state.activeChildId ?? state.children[0]?.id ?? null);
  const child = state.children.find((c) => c.id === id) ?? state.children[0] ?? null;
  return { child, id: child?.id ?? null, setId };
}

const PARENT_TABS = [
  { to: 'parent', label: 'Attendance', icon: 'calendar' as const },
  { to: 'report', label: 'Report', icon: 'chart' as const },
  { to: 'timing', label: 'Study time', icon: 'clock' as const },
  { to: 'library', label: 'Books', icon: 'upload' as const },
  { to: 'settings', label: 'Settings', icon: 'gear' as const },
];

/** Parent Zone header: back to the student side, title, and a labelled tab row. */
export function ParentHeader({ title, current }: { title: string; current: string }) {
  return (
    <>
      <div className="row span-all" style={{ gap: 10 }}>
        <a className="icon-btn" href="#/who" aria-label="Leave Parent Zone"><Icon name="back" stroke={2.5} /></a>
        <div className="grow col" style={{ gap: 0 }}>
          <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--peach)', letterSpacing: '0.06em', textTransform: 'uppercase' }}>Parent Zone</span>
          <h1 style={{ fontSize: 20 }}>{title}</h1>
        </div>
      </div>
      <nav className="span-all" aria-label="Parent Zone" style={{ display: 'grid', gridTemplateColumns: `repeat(${PARENT_TABS.length}, minmax(0, 1fr))`, gap: 4, padding: 4, borderRadius: 18, background: 'var(--navy-card)' }}>
        {PARENT_TABS.map((t) => {
          const on = t.to === current;
          return (
            <a key={t.to} href={`#/${t.to}`} aria-current={on ? 'page' : undefined}
              style={{ height: 54, borderRadius: 14, textDecoration: 'none', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 3, fontSize: 10.5, minWidth: 0, whiteSpace: 'nowrap', fontWeight: 700, background: on ? 'var(--blue)' : 'transparent', color: on ? '#fff' : 'var(--muted)', boxShadow: on ? '0 3px 0 var(--orange)' : 'none' }}>
              <Icon name={t.icon} size={20} color={on ? '#fff' : 'var(--muted)'} />
              {t.label}
            </a>
          );
        })}
      </nav>
    </>
  );
}

const LOOK: Record<DayStatus, [string, string, string]> = {
  taken: ['#14A38B', '#fff', 'Class taken'],
  missed: ['#E5484D', '#fff', 'Missed'],
  off: ['#2E377A', '#B9BEDB', 'Weekly off'],
  holiday: ['#9B4DFF', '#fff', 'Holiday'],
  future: ['transparent', '#fff', 'Upcoming'],
  before: ['transparent', '#5B6299', 'Before child was added'],
};

export function Attendance() {
  const { state, actions } = useStore();
  const { child, id, setId } = useParentChild();
  const now = new Date();
  const [month, setMonth] = useState(new Date(now.getFullYear(), now.getMonth(), 1));
  if (!child) return <NoChildren />;
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const offset = (month.getDay() + 6) % 7;
  const cells: { d: number; s: DayStatus; iso: string; extra: number }[] = [];
  for (let d = 1; d <= days; d++) {
    const date = new Date(month.getFullYear(), month.getMonth(), d);
    const iso = toISO(date);
    cells.push({ d, s: dayStatus(state, child, date), iso, extra: Math.max(0, classesOn(state, child.id, iso) - 1) });
  }
  const count = (s: DayStatus) => cells.filter((c) => c.s === s && c.iso <= todayISO()).length;
  const timing = timingOf(state, child);
  const todayS = dayStatus(state, child, now);
  const todayText =
    todayS === 'taken' ? 'Class done today ✓' : todayS === 'off' ? 'Weekly off today' : todayS === 'holiday' ? 'Holiday today' : `Class at ${formatTime(timing.mins)}`;
  return (
    <div className="screen navy dash">
      <Doodles opacity={0.06} />
      <ParentHeader title="Attendance" current="parent" />
      <SetupChecklist />
      <ChildChips value={id} onChange={setId} />
      <div className="card hot row" style={{ gap: 14, padding: '14px 16px' }}>
        <span style={{ width: 44, height: 44, borderRadius: 14, background: 'var(--orange-soft)', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}><Icon name="calendar" color="var(--ink)" /></span>
        <span className="col" style={{ gap: 2 }}>
          <span style={{ fontSize: 13, fontWeight: 600, color: '#3A1A0A' }}>Today · {now.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })}</span>
          <span style={{ fontSize: 15, fontWeight: 800 }}>{todayText}</span>
        </span>
      </div>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <button className="icon-btn" aria-label="Previous month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}><Icon name="back" stroke={2.5} /></button>
        <span className="display" style={{ fontWeight: 700, fontSize: 17 }}>{month.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</span>
        <button className="icon-btn" aria-label="Next month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}><span style={{ transform: 'rotate(180deg)', display: 'flex' }}><Icon name="back" stroke={2.5} /></span></button>
      </div>
      <div className="grid3" style={{ gap: 8 }}>
        {([['taken', 'Classes taken', 'var(--ok-text)'], ['missed', 'Missed', 'var(--bad-text)'], ['off', 'Off days', 'var(--muted)']] as const).map(([k, l, c]) => (
          <div key={k} className="card col" style={{ gap: 2, padding: '10px 12px' }}>
            <span className="display" style={{ fontWeight: 900, fontSize: 24, color: c }}>{count(k)}</span>
            <span className="small muted" style={{ fontWeight: 600 }}>{l}</span>
          </div>
        ))}
      </div>
      <div className="card col" style={{ gap: 6, padding: 12 }}>
        <div aria-hidden="true" style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 6, fontSize: 11, fontWeight: 700, textAlign: 'center' }} className="muted">
          {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <span key={i}>{d}</span>)}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 6 }}>
          {Array.from({ length: offset }).map((_, i) => <span key={`e${i}`} />)}
          {cells.map((c) => (
            <div key={c.d} title={c.extra ? `${LOOK[c.s][2]} + ${c.extra} extra` : LOOK[c.s][2]} style={{ position: 'relative', height: 38, borderRadius: 11, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 700, background: LOOK[c.s][0], color: LOOK[c.s][1], boxShadow: c.iso === todayISO() ? 'inset 0 0 0 3px var(--orange)' : c.s === 'future' ? 'inset 0 0 0 1.5px var(--navy-line)' : 'none' }}>
              {c.d}
              {c.extra > 0 && <span aria-hidden="true" style={{ position: 'absolute', top: -5, right: -4, minWidth: 18, height: 18, padding: '0 4px', borderRadius: 9, background: 'var(--peach)', color: 'var(--ink)', fontSize: 10, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>+{c.extra}</span>}
            </div>
          ))}
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, paddingTop: 4, fontSize: 11, fontWeight: 600 }} className="muted">
          {(['taken', 'missed', 'off', 'holiday'] as const).map((k) => (
            <span key={k} className="row" style={{ gap: 5 }}><span style={{ width: 10, height: 10, borderRadius: 3, background: LOOK[k][0] }} />{LOOK[k][2]}</span>
          ))}
        </div>
        <span className="note">No punch needed: present is marked when a class runs at least {state.presentMinutes || 20} minutes{state.mode === 'local' ? ' (prototype: any finished class counts)' : ''}. A second class the same day shows as +1 extra.</span>
      </div>
      <div className="card row" style={{ justifyContent: 'space-between', cursor: 'pointer' }} onClick={(e) => { if ((e.target as HTMLElement).closest('button')) return; void actions.setMissedAlert(!state.missedAlert); }}>
        <span className="col" style={{ gap: 2 }}><span style={{ fontSize: 14, fontWeight: 700 }}>Missed-class alert</span><span className="small muted">Notify me &amp; parents the same day</span></span>
        <Toggle on={state.missedAlert} label="Missed-class alert" onChange={(v) => actions.setMissedAlert(v)} />
      </div>
      {state.mode === 'cloud' && state.missedAlert && <PushButton />}
      <a href="#/add-child" className="btn ghost" style={{ height: 48, fontSize: 14 }}><Icon name="plus" size={18} /> Add another child</a>
    </div>
  );
}

// Turns on missed-class notifications on this phone. Email goes to the parent's Google email automatically.
function PushButton() {
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const on = async () => {
    setBusy(true);
    try {
      const r = await enablePush();
      setMsg(r === 'on' ? 'इस phone पर notification चालू हो गए ✓' : r === 'denied' ? 'Notification की permission नहीं मिली। Browser settings में allow करो।' : r === 'unsupported' ? 'इस browser में notification नहीं चलते। iPhone पर पहले "Add to Home Screen" करो, फिर वहीं से खोलो।' : 'Prototype mode में notification नहीं चलते।');
    } catch {
      setMsg('Notification चालू नहीं हो पाए, थोड़ी देर बाद फिर try करो।');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="col" style={{ gap: 6 }}>
      {typeof Notification !== 'undefined' && Notification.permission === 'granted' && !msg
        ? <span className="row" style={{ gap: 8, fontSize: 14, fontWeight: 700, color: 'var(--ok-text)' }}>🔔 इस phone पर notification: ON</span>
        : <button className="btn blue" style={{ height: 48, fontSize: 14 }} disabled={busy} onClick={on}>🔔 इस phone पर notification चालू करो (अभी OFF)</button>}
      <span className="note">{msg || 'रात 9 बजे, अगर किसी बच्चे की उस दिन class नहीं हुई, तो phone पर notification और आपके Google email पर mail आएगा।'}</span>
    </div>
  );
}

// How the teacher says the child's name (speech recognition and the voice can get Indian names wrong).
function SpokenName({ childId, name, value, onChange }: { childId: string; name: string; value: string; onChange: (v: string) => void }) {
  const id = `spoken-${childId}`;
  return (
    <div className="card col" style={{ gap: 8, padding: 16 }}>
      <label htmlFor={id} style={{ fontSize: 14, fontWeight: 700 }}>Teacher {name} को कैसे बुलाए?</label>
      <span className="small muted">हिंदी में सही उच्चारण लिखो, जैसे मानविक। Teacher यही नाम बोलेगी और लिखेगी।</span>
      <input id={id} value={value} onChange={(e) => onChange(e.target.value)} placeholder="जैसे: मानविक" maxLength={40} autoComplete="off"
        style={{ width: '100%', minWidth: 0, height: 48, borderRadius: 14, border: '1px solid rgba(255,255,255,0.25)', padding: '0 14px', fontSize: 16, background: 'rgba(255,255,255,0.08)', color: 'inherit' }} />
    </div>
  );
}

function NoChildren() {
  return (
    <div className="screen navy" style={{ justifyContent: 'center', alignItems: 'center', textAlign: 'center' }}>
      <h1>No children yet</h1>
      <a href="#/add-child" className="btn primary" style={{ maxWidth: 300 }}>Add child</a>
    </div>
  );
}

export function Timing() {
  const { child, id, setId } = useParentChild();
  if (!child) return <NoChildren />;
  return <TimingForm key={child.id} childId={child.id} id={id} setId={setId} />;
}

function TimingForm({ childId, id, setId }: { childId: string; id: string | null; setId: (id: string) => void }) {
  const { state, actions } = useStore();
  const toast = useToast();
  const [newDate, setNewDate] = useState('');
  const [newName, setNewName] = useState('');
  const child = state.children.find((c) => c.id === childId)!;
  const saved = timingOf(state, child);
  const [t, setT] = useState(saved);
  const [spoken, setSpoken] = useState(child.spoken ?? '');
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<typeof t>) => setT((x) => ({ ...x, ...patch }));
  const dirty = JSON.stringify(t) !== JSON.stringify(saved) || spoken.trim() !== (child.spoken ?? '').trim();
  const save = async () => {
    setBusy(true);
    try {
      await actions.setTiming(child.id, t);
      if (spoken.trim() !== (child.spoken ?? '').trim()) await actions.setSpokenName(child.id, spoken);
      toast.show(`Saved for ${child.name} ✓`);
    } catch {
      toast.show('Save नहीं हुआ, internet check करो');
    } finally { setBusy(false); }
  };
  const names = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  return (
    <div className="screen navy dash">
      <ParentHeader title="Study time" current="timing" />
      <ChildChips value={id} onChange={setId} />
      <div className="card hot col" style={{ gap: 12, padding: 16, boxShadow: 'none' }}>
        <span style={{ fontSize: 13, fontWeight: 700, color: '#3A1A0A' }}>Daily class time for {child.name}</span>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <button aria-label="Earlier by 15 minutes" onClick={() => set({ mins: Math.max(360, t.mins - 15) })} style={{ width: 48, height: 48, borderRadius: 16, border: 0, background: 'var(--orange-soft)', fontSize: 26, fontWeight: 800, color: 'var(--ink)' }}>−</button>
          <span className="display" style={{ fontWeight: 900, fontSize: 38, color: '#fff', textShadow: '2px 2px 0 var(--blue-deep)' }}>{formatTime(t.mins)}</span>
          <button aria-label="Later by 15 minutes" onClick={() => set({ mins: Math.min(1260, t.mins + 15) })} style={{ width: 48, height: 48, borderRadius: 16, border: 0, background: 'var(--orange-soft)', fontSize: 26, fontWeight: 800, color: 'var(--ink)' }}>+</button>
        </div>
        <div className="grid3" style={{ gap: 8 }} role="group" aria-label="Class length">
          {[30, 40, 45].map((n) => (
            <button key={n} aria-pressed={n === t.len} onClick={() => set({ len: n })} style={{ height: 42, borderRadius: 14, border: 0, fontWeight: 700, fontSize: 14, background: n === t.len ? 'var(--ink)' : '#FFE2C6', color: n === t.len ? '#fff' : 'var(--ink)' }}>{n} min</button>
          ))}
        </div>
      </div>
      <SpokenName childId={child.id} name={child.name} value={spoken} onChange={setSpoken} />
      <div className="card col" style={{ gap: 12, padding: 16 }}>
        <div className="row" style={{ justifyContent: 'space-between' }}><span style={{ fontSize: 14, fontWeight: 700 }}>Study days</span><span className="small muted">Tap to set weekly off</span></div>
        <div role="group" aria-label="Study days" style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 6 }}>
          {names.map((n, i) => {
            const study = !t.off.includes(i);
            return (
              <button key={n} aria-pressed={study} aria-label={`${n}: ${study ? 'study day' : 'off'}`} onClick={() => set({ off: study ? [...t.off, i] : t.off.filter((x) => x !== i) })}
                style={{ height: 44, borderRadius: 13, border: 0, font: '800 14px var(--display)', background: study ? 'var(--blue)' : '#232B66', color: study ? '#fff' : 'var(--muted-2)', boxShadow: study ? '0 3px 0 var(--orange)' : 'inset 0 0 0 2px var(--navy-line)' }}>{n[0]}</button>
            );
          })}
        </div>
        <span className="small muted">{7 - t.off.length} study days a week{t.off.length ? ` · Off: ${t.off.slice().sort().map((i) => names[i]).join(', ')}` : ''}</span>
      </div>
      <div className="card col" style={{ gap: 10, padding: 16 }}>
        <span style={{ fontSize: 14, fontWeight: 700 }}>Holidays &amp; monthly offs (all children)</span>
        <span className="small muted">Holiday add/remove तुरंत save होता है।</span>
        {state.holidays.map((h) => (
          <div key={h.date} className="row" style={{ gap: 12, padding: '8px 10px', borderRadius: 14, background: '#2A2F72' }}>
            <span style={{ width: 44, height: 40, borderRadius: 12, background: 'var(--purple)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', lineHeight: 1 }}>
              <span className="display" style={{ fontWeight: 900, fontSize: 15 }}>{h.date.slice(8)}</span>
              <span style={{ fontSize: 10, fontWeight: 700 }}>{new Date(h.date).toLocaleDateString('en-IN', { month: 'short' }).toUpperCase()}</span>
            </span>
            <span className="grow" style={{ fontSize: 14, fontWeight: 600 }}>{h.name}</span>
            <button className="icon-btn" style={{ background: 'transparent', width: 44, height: 44 }} aria-label={`Remove ${h.name}`} onClick={() => actions.removeHoliday(h.date)}><Icon name="close" size={18} color="var(--muted)" /></button>
          </div>
        ))}
        <div className="row" style={{ gap: 8 }}>
          <label className="sr-only" htmlFor="hd-date">Holiday date</label>
          <input id="hd-date" type="date" lang="en-IN" className="input" style={{ height: 44, flex: 1.1, padding: '0 10px', fontSize: 14, colorScheme: 'dark' }} value={newDate} onChange={(e) => setNewDate(e.target.value)} />
          <label className="sr-only" htmlFor="hd-name">Holiday name</label>
          <input id="hd-name" className="input" style={{ height: 44, flex: 1, fontSize: 14 }} placeholder="Name" value={newName} onChange={(e) => setNewName(e.target.value)} />
          <button className="icon-btn" style={{ background: 'var(--orange)', color: 'var(--ink)' }} aria-label="Add holiday" disabled={!newDate}
            onClick={() => { actions.addHoliday({ date: newDate, name: newName || 'Holiday' }); setNewDate(''); setNewName(''); }}>
            <Icon name="plus" stroke={2.8} />
          </button>
        </div>
      </div>
      <div className="spacer" style={{ position: 'sticky', bottom: 12, zIndex: 5 }}>
        <button className="btn primary" disabled={!dirty || busy} onClick={save} style={{ width: '100%' }}>
          {busy ? 'Saving…' : dirty ? `Save for ${child.name}` : 'Saved ✓'}
        </button>
      </div>
      {toast.node}
    </div>
  );
}

export function ReportCard() {
  const { state } = useStore();
  const { child, id, setId } = useParentChild();
  if (!child) return <NoChildren />;
  const now = new Date();
  let taken = 0, missed = 0;
  for (let d = 1; d <= now.getDate(); d++) {
    const s = dayStatus(state, child, new Date(now.getFullYear(), now.getMonth(), d));
    if (s === 'taken') taken++;
    if (s === 'missed') missed++;
  }
  const attendance = taken + missed ? Math.round((taken / (taken + missed)) * 100) : 100;
  const mine = state.sessions.filter((x) => x.childId === child.id && x.minutes >= state.presentMinutes);
  const days = new Set(mine.map((x) => x.date)).size;
  const badges = [
    { name: 'First Class', color: '#FFC93C', got: mine.length >= 1 },
    { name: '5 Classes', color: '#3DD6B5', got: days >= 5 },
    { name: 'Extra Effort', color: '#FFB48A', got: mine.length - days >= 1 },
    { name: '20 Classes', color: '#7FA8FF', got: days >= 20 },
  ];
  return <div className="screen navy dash" style={{gap:12,overflowY:'auto'}}>
    <ParentHeader title="Report card" current="report" />
    <ChildChips value={id} onChange={setId} />
    <div className="card col" style={{ gap: 10, padding: 16 }}>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <span className="col" style={{ gap: 2 }}>
          <span style={{ fontSize: 13, fontWeight: 700 }} className="muted">Attendance · this month</span>
          <span className="display" style={{ fontSize: 26, fontWeight: 900 }}>{taken + missed ? `${attendance}%` : '–'}</span>
          <span className="small muted">{taken + missed ? `${taken} of ${taken + missed} days` : 'अभी कोई class day नहीं'}</span>
        </span>
        <span className="row" style={{ gap: 6 }}>
          {badges.map((b) => <span key={b.name} style={{ opacity: b.got ? 1 : 0.3 }}><Medal color={b.color} size={30} label={`${b.name}${b.got ? '' : ' (locked)'}`} /></span>)}
        </span>
      </div>
      <span className="small muted">Badges: {badges.filter((b) => b.got).map((b) => b.name).join(', ') || 'अभी कोई नहीं'}</span>
    </div>
    {state.mode==='cloud'?<AcademicReport id={child.id} key={child.id}/>:<p>Sign in to see learning records.</p>}
  </div>;
}

export function BookLibrary() {
  const { state } = useStore();
  return state.mode === 'cloud' ? <LibraryLive header={<ParentHeader title="Book library" current="library" />} /> : <BookLibrarySample />;
}

function BookLibrarySample() {
  return <div className="screen navy dash"><ParentHeader title="Book library" current="library"/>
    <p role="alert">Offline demo · upload unavailable. Open the cloud app and sign in to save books.</p></div>;
}
