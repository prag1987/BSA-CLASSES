import { LibraryLive } from './LibraryLive';
import { enablePush } from '../notify';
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
];

/** Parent Zone header: back to the student side, title, and a labelled tab row. */
function ParentHeader({ title, current }: { title: string; current: string }) {
  return (
    <>
      <div className="row" style={{ gap: 10 }}>
        <a className="icon-btn" href="#/who" aria-label="Leave Parent Zone"><Icon name="back" stroke={2.5} /></a>
        <div className="grow col" style={{ gap: 0 }}>
          <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--peach)', letterSpacing: '0.06em', textTransform: 'uppercase' }}>Parent Zone</span>
          <h1 style={{ fontSize: 20 }}>{title}</h1>
        </div>
      </div>
      <nav aria-label="Parent Zone" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 6, padding: 4, borderRadius: 18, background: 'var(--navy-card)' }}>
        {PARENT_TABS.map((t) => {
          const on = t.to === current;
          return (
            <a key={t.to} href={`#/${t.to}`} aria-current={on ? 'page' : undefined}
              style={{ height: 54, borderRadius: 14, textDecoration: 'none', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 3, fontSize: 11, fontWeight: 700, background: on ? 'var(--blue)' : 'transparent', color: on ? '#fff' : 'var(--muted)', boxShadow: on ? '0 3px 0 var(--orange)' : 'none' }}>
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
    <div className="screen navy">
      <Doodles opacity={0.06} />
      <ParentHeader title="Attendance" current="parent" />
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
      <div className="card row" style={{ justifyContent: 'space-between' }}>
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
      <button className="btn blue" style={{ height: 48, fontSize: 14 }} disabled={busy} onClick={on}>🔔 इस phone पर notification चालू करो</button>
      <span className="note">{msg || 'रात 9 बजे, अगर किसी बच्चे की उस दिन class नहीं हुई, तो phone पर notification और आपके Google email पर mail आएगा।'}</span>
    </div>
  );
}

// How the teacher says the child's name (speech recognition and the voice can get Indian names wrong).
function SpokenName({ childId, name, spoken, onSave }: { childId: string; name: string; spoken: string; onSave: (v: string) => Promise<void> }) {
  const [v, setV] = useState(spoken);
  const id = `spoken-${childId}`;
  return (
    <div className="card col" style={{ gap: 8, padding: 16 }}>
      <label htmlFor={id} style={{ fontSize: 14, fontWeight: 700 }}>Teacher {name} को कैसे बुलाए?</label>
      <span className="small muted">हिंदी में सही उच्चारण लिखो, जैसे मानविक। Teacher यही नाम बोलेगी और लिखेगी।</span>
      <div className="row" style={{ gap: 8 }}>
        <input id={id} value={v} onChange={(e) => setV(e.target.value)} placeholder="जैसे: मानविक" maxLength={40} autoComplete="off"
          style={{ flex: 1, height: 48, borderRadius: 14, border: '1px solid rgba(255,255,255,0.25)', padding: '0 14px', fontSize: 16, background: 'rgba(255,255,255,0.08)', color: 'inherit' }} />
        <button className="btn primary" style={{ width: 'auto', height: 48, padding: '0 18px', fontSize: 14 }} disabled={v.trim() === spoken.trim()} onClick={() => onSave(v)}>Save</button>
      </div>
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
  const { state, actions } = useStore();
  const { child, id, setId } = useParentChild();
  const toast = useToast();
  const [newDate, setNewDate] = useState('');
  const [newName, setNewName] = useState('');
  if (!child) return <NoChildren />;
  const t = timingOf(state, child);
  const set = (patch: Partial<typeof t>) => actions.setTiming(child.id, { ...t, ...patch });
  const names = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  return (
    <div className="screen navy">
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
      <SpokenName key={child.id} childId={child.id} name={child.name} spoken={child.spoken ?? ''} onSave={async (v) => { await actions.setSpokenName(child.id, v); toast.show('नाम save हो गया'); }} />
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
        {state.holidays.map((h) => (
          <div key={h.date} className="row" style={{ gap: 12, padding: '8px 10px', borderRadius: 14, background: '#2A2F72' }}>
            <span style={{ width: 44, height: 40, borderRadius: 12, background: 'var(--purple)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', lineHeight: 1 }}>
              <span className="display" style={{ fontWeight: 900, fontSize: 15 }}>{h.date.slice(8)}</span>
              <span style={{ fontSize: 10, fontWeight: 700 }}>{new Date(h.date).toLocaleDateString('en-IN', { month: 'short' }).toUpperCase()}</span>
            </span>
            <span className="grow" style={{ fontSize: 14, fontWeight: 600 }}>{h.name}</span>
            <button className="icon-btn" style={{ background: 'transparent', width: 36, height: 36 }} aria-label={`Remove ${h.name}`} onClick={() => actions.removeHoliday(h.date)}><Icon name="close" size={18} color="var(--muted)" /></button>
          </div>
        ))}
        <div className="row" style={{ gap: 8 }}>
          <label className="sr-only" htmlFor="hd-date">Holiday date</label>
          <input id="hd-date" type="date" className="input" style={{ height: 44, flex: 1.1, padding: '0 10px', fontSize: 14, colorScheme: 'dark' }} value={newDate} onChange={(e) => setNewDate(e.target.value)} />
          <label className="sr-only" htmlFor="hd-name">Holiday name</label>
          <input id="hd-name" className="input" style={{ height: 44, flex: 1, fontSize: 14 }} placeholder="Name" value={newName} onChange={(e) => setNewName(e.target.value)} />
          <button className="icon-btn" style={{ background: 'var(--orange)', color: 'var(--ink)' }} aria-label="Add holiday" disabled={!newDate}
            onClick={() => { actions.addHoliday({ date: newDate, name: newName || 'Holiday' }); setNewDate(''); setNewName(''); }}>
            <Icon name="plus" stroke={2.8} />
          </button>
        </div>
      </div>
      <button className="btn primary spacer" onClick={() => { toast.show(`Saved for ${child.name}`); setTimeout(() => go('parent'), 700); }}>Save for {child.name}</button>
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
  const raw: [string, number[]][] = [['Maths', [6, 7, 7, 8]], ['English', [7, 6, 8, 7]], ['हिंदी', [8, 9, 8, 9]], ['Science', [5, 6, 5, 6]], ['ICT', [9, 8, 10, 10]]];
  const testsAvg = raw.reduce((a, [, w]) => a + w.reduce((x, y) => x + y, 0) / w.length, 0) / raw.length / 10;
  // Score formula agreed with the parent: tests 50%, homework 25%, self-solved 15%, attendance 10%.
  const score = Math.round(testsAvg * 50 + 0.8 * 25 + 0.64 * 15 + (attendance / 100) * 10);
  const c = (v: number) => (v >= 8 ? 'var(--ok-text)' : v >= 6.5 ? 'var(--peach)' : 'var(--bad-text)');
  return (
    <div className="screen navy" style={{ gap: 12 }}>
      <ParentHeader title="Report card" current="report" />
      <ChildChips value={id} onChange={setId} />
      <div className="card hot row" style={{ gap: 14, padding: '14px 16px' }}>
        <div style={{ width: 86, height: 86, borderRadius: '50%', background: `conic-gradient(var(--ink) 0 ${score * 3.6}deg, #FF9B6B ${score * 3.6}deg 360deg)`, display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}>
          <div style={{ width: 66, height: 66, borderRadius: '50%', background: 'var(--orange)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', lineHeight: 1 }}>
            <span className="display" style={{ fontWeight: 900, fontSize: 24, color: '#fff', textShadow: '1px 1px 0 var(--blue-deep)' }}>{score}</span>
            <span style={{ fontSize: 10, fontWeight: 700 }}>/ 100</span>
          </div>
        </div>
        <div className="col" style={{ gap: 4 }}>
          <span className="display" style={{ fontSize: 15, fontWeight: 800 }}>Total academic score</span>
          <span style={{ fontSize: 12, fontWeight: 600, color: '#3A1A0A', lineHeight: 1.4 }}>Weekly tests 50% · homework 25% · self-solved work 15% · attendance 10%</span>
        </div>
      </div>
      <div className="grid3" style={{ gap: 8 }}>
        <div className="card col" style={{ gap: 2, padding: '9px 10px' }}><span className="display" style={{ fontWeight: 900, fontSize: 18, color: 'var(--ok-text)' }}>{attendance}%</span><span className="small muted">Attendance (real)</span></div>
        <div className="card col" style={{ gap: 2, padding: '9px 10px' }}><span className="display" style={{ fontWeight: 900, fontSize: 18, color: 'var(--peach)' }}>64%</span><span className="small muted">Solved alone</span></div>
        <div className="card col" style={{ gap: 2, padding: '9px 10px' }}><span className="display" style={{ fontWeight: 900, fontSize: 18 }}>{taken}</span><span className="small muted">Classes this month</span></div>
      </div>
      <div className="card col" style={{ gap: 4, padding: '12px 14px' }}>
        <div className="row small muted" style={{ justifyContent: 'space-between', fontWeight: 700, fontSize: 11 }}><span>Subject · weekly tests (sample)</span><span>Avg</span></div>
        {raw.map(([n, ws]) => {
          const avg = ws.reduce((a, b) => a + b, 0) / ws.length;
          const badge = badgeFor(avg);
          return (
            <div key={n} className="row" style={{ gap: 10, height: 34 }}>
              <span style={{ width: 72, fontSize: 13, fontWeight: 600 }}>{n}</span>
              <span className="grow" role="img" aria-label={`${n} last 4 weeks: ${ws.join(', ')} out of 10`} style={{ display: 'flex', alignItems: 'flex-end', gap: 5, height: 24 }}>
                {ws.map((v, i) => <span key={i} style={{ width: 14, borderRadius: 3, height: v * 2.4, background: c(v) }} />)}
              </span>
              <span className="row" style={{ gap: 4, flex: 'none' }}><Medal color={badge.color} size={18} /><span style={{ fontSize: 11, fontWeight: 700, color: badge.color, width: 70 }}>{badge.name}</span></span>
              <span className="display" style={{ width: 36, textAlign: 'right', fontWeight: 800, fontSize: 13 }}>{avg.toFixed(1)}</span>
            </div>
          );
        })}
      </div>
      <div className="card col" style={{ gap: 6, padding: '12px 14px' }}>
        <span style={{ fontSize: 13, fontWeight: 700, color: '#FF8A57' }}>Needs help (sample)</span>
        <span style={{ fontSize: 13, lineHeight: 1.45 }}>Writing fractions (top and bottom numbers swap). One Science chapter not revised.</span>
        <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--ok-text)', marginTop: 2 }}>Next week’s plan</span>
        <span style={{ fontSize: 13, lineHeight: 1.45 }}>Fractions practice daily · Science recap before the Thursday test.</span>
      </div>
      <div className="row spacer" style={{ gap: 10 }}>
        <div className="card col" style={{ flex: 1, gap: 0, padding: '8px 12px' }}><span className="small muted">AI cost this month</span><span className="display" style={{ fontWeight: 800, fontSize: 15 }}>₹0 <span className="small muted" style={{ fontFamily: 'var(--font)' }}>of ₹1,000</span></span></div>
        <button className="btn blue" style={{ flex: 1.3, height: 54, fontFamily: 'var(--font)', fontSize: 13, boxShadow: '0 4px 0 var(--orange)' }} onClick={() => alert('Note for teacher: coming in the working app')}>Note for teacher</button>
      </div>
    </div>
  );
}

export function BookLibrary() {
  const { state } = useStore();
  return state.mode === 'cloud' ? <LibraryLive header={<ParentHeader title="Book library" current="library" />} /> : <BookLibrarySample />;
}

function BookLibrarySample() {
  const { state } = useStore();
  const toast = useToast();
  const [school, setSchool] = useState(0);
  const [status, setStatus] = useState<string[]>(CLASS3_BOOKS.map(() => 'none'));
  const has = school === 0;
  const sharedWith = state.children.filter((c) => c.cls === 3 && c.school.toLowerCase().includes(SCHOOLS[school].split(' ')[0].toLowerCase())).map((c) => c.name);
  const look: Record<string, [string, string, string]> = {
    read: ['Read · ready', 'var(--ok-text)', '#2E377A'],
    reading: ['Reading…', '#C9CDF2', '#2E377A'],
    none: ['Not uploaded', 'var(--muted-2)', 'var(--orange)'],
  };
  const upload = (i: number) => {
    setStatus((s) => s.map((x, j) => (j === i ? 'reading' : x)));
    setTimeout(() => setStatus((s) => s.map((x, j) => (j === i ? 'read' : x))), 1500);
  };
  return (
    <div className="screen navy" style={{ gap: 12 }}>
      <ParentHeader title="Book library" current="library" />
      <span className="small muted" style={{ marginTop: -6 }}>Upload once · every child in the same school, class and session gets it</span>
      <div style={{ display: 'grid', gridTemplateColumns: '1.6fr 1fr 1fr', gap: 8 }}>
        {[
          { l: 'School', v: SCHOOLS[school], on: () => setSchool((school + 1) % SCHOOLS.length) },
          { l: 'Class', v: '3', on: () => toast.show('Prototype: only Class 3 for now') },
          { l: 'Session', v: '2026–27', on: () => {} },
        ].map((p) => (
          <button key={p.l} onClick={p.on} style={{ height: 54, borderRadius: 14, border: 0, background: 'var(--navy-card)', boxShadow: 'inset 0 0 0 2px var(--navy-line)', color: '#fff', textAlign: 'left', padding: '0 10px', display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 2, minWidth: 0 }}>
            <span style={{ fontSize: 10, fontWeight: 700, color: '#FF8A57', textTransform: 'uppercase', letterSpacing: '0.06em' }}>{p.l}</span>
            <span style={{ fontSize: 13, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.v}</span>
          </button>
        ))}
      </div>
      <div className="card hot row" style={{ gap: 12, padding: '12px 14px', boxShadow: 'none' }}>
        <span className="display" style={{ fontWeight: 900, fontSize: 26, color: '#fff', textShadow: '2px 2px 0 var(--blue-deep)' }}>{has ? status.filter((s) => s === 'read').length : 0}/10</span>
        <span className="col" style={{ gap: 2 }}>
          <span style={{ fontSize: 14, fontWeight: 800 }}>books ready for the teacher</span>
          <span style={{ fontSize: 12, fontWeight: 600, color: '#3A1A0A' }}>Shared with: {sharedWith.length ? sharedWith.join(', ') : 'no child yet'}</span>
        </span>
      </div>
      {!has ? (
        <div className="card col" style={{ gap: 10, padding: 18, alignItems: 'flex-start' }}>
          <span style={{ fontSize: 15, fontWeight: 700 }}>This school’s Class 3 book list isn’t added yet</span>
          <span className="muted" style={{ fontSize: 13, lineHeight: 1.45 }}>Upload the school’s book-list PDF first. Then each book appears here to scan and upload.</span>
          <label className="btn primary" style={{ height: 46, width: 'auto', fontFamily: 'var(--font)', fontSize: 14, cursor: 'pointer' }}>
            Upload book list PDF<input type="file" accept="application/pdf" className="sr-only" onChange={() => toast.show('Prototype: list reading comes in the working app')} />
          </label>
        </div>
      ) : (
        <>
          <div className="row" style={{ justifyContent: 'space-between' }}><span style={{ fontSize: 13, fontWeight: 700 }}>Class 3 book list · 2026–27</span><span className="note">Tap ↑ to upload a scanned PDF</span></div>
          <div className="col" style={{ gap: 6 }}>
            {CLASS3_BOOKS.map((b, i) => (
              <div key={b.title} className="row" style={{ height: 44, borderRadius: 12, background: 'var(--navy-card)', gap: 10, padding: '0 6px 0 10px' }}>
                <span style={{ fontSize: 10, fontWeight: 800, width: 52, flex: 'none' }} className="muted">{b.subject}</span>
                <span className="grow" style={{ fontSize: 12.5, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{b.title}</span>
                <span className="pill" style={{ fontSize: 10, background: look[status[i]][1] }}>{look[status[i]][0]}</span>
                <label aria-label={`Upload PDF for ${b.title}`} style={{ width: 32, height: 32, borderRadius: 10, background: look[status[i]][2], display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none', cursor: 'pointer' }}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6" /></svg>
                  <input type="file" accept="application/pdf" className="sr-only" onChange={() => upload(i)} />
                </label>
              </div>
            ))}
          </div>
        </>
      )}
      <span className="note spacer">Family use only: scans stay inside your family account and are never shared with other families. Prototype: files are not stored yet.</span>
      {toast.node}
    </div>
  );
}
