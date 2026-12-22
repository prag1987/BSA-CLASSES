import { useEffect, useState } from 'react';
import { sayText, stopVoice } from '../voice';
import { Avatar, Doodles, Header, Icon, InstallApp, LogoTile, Medal, usePinGate, useToast } from '../components';
import { go } from '../router';
import { useActiveChild, useStore, todayISO, formatTime, timingOf, classesOn } from '../store';
import { CLASS3_BOOKS } from '../data';
import { HomeworkLink, useLearning } from '../learning';
import { AiClass } from './AiClass';
import { BooksLive } from './TestsLive';

export function Who() {
  const { state, actions } = useStore();
  const { gate, modal } = usePinGate();
  const active = useActiveChild();
  if (state.children.length === 0) {
    return (
      <div className="screen green" style={{ justifyContent: 'center', alignItems: 'center', textAlign: 'center' }}>
        <Doodles opacity={0.1} />
        <LogoTile size={96} />
        <h1>No children yet</h1>
        <p className="muted">A parent adds each child once.</p>
        <button className="btn primary" style={{ maxWidth: 300 }} onClick={() => gate('add-child')}>Add child (parent PIN)</button>
        {modal}
      </div>
    );
  }
  return (
    <div className="screen green who" style={{ gap: 22 }}>
      <Doodles opacity={0.1} />
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <LogoTile size={58} />
        <span className="row" style={{ gap: 8 }}>
          <InstallApp pill />
          <button className="icon-btn" style={{ width: 'auto', padding: '0 12px', gap: 6, fontSize: 13, fontWeight: 600 }} onClick={() => gate('parent')} aria-label="Parent zone, needs PIN">
            <Icon name="lock" size={18} color="var(--peach)" /> Parent
          </button>
        </span>
      </div>
      <div className="col">
        <h1 style={{ fontSize: 26 }}>Who’s learning <span style={{ color: '#FF8A57' }}>now?</span></h1>
        <p className="muted" style={{ fontSize: 15 }}>Tap your picture to start. One child at a time on this device.</p>
      </div>
      <div className="grid2 who-grid">
        {state.children.map((c) => {
          const on = c.id === active?.id;
          return (
            <button key={c.id} type="button" aria-pressed={on} onClick={() => actions.setActiveChild(c.id)}
              style={{ height: 140, borderRadius: 24, border: 0, color: 'var(--chalk)', background: on ? 'var(--green-card-on)' : 'var(--green-card)', boxShadow: on ? 'inset 0 0 0 3px #FF8A57' : 'inset 0 0 0 1px rgba(255,255,255,0.12)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
              <Avatar name={c.name} color={c.color} size={56} />
              <span className="display" style={{ fontWeight: 700, fontSize: 15 }}>{c.name}</span>
              <span style={{ fontSize: 12, fontWeight: 600, padding: '3px 10px', borderRadius: 999, background: classesOn(state, c.id, todayISO()) > 0 ? '#14A38B' : 'rgba(255,255,255,0.14)' }}>Class {c.cls}{classesOn(state, c.id, todayISO()) > 0 ? ' · ✓ aaj ho gayi' : ''}</span>
            </button>
          );
        })}
        <button type="button" onClick={() => gate('add-child')}
          style={{ height: 140, borderRadius: 24, border: 0, background: 'transparent', color: 'var(--chalk-muted)', boxShadow: 'inset 0 0 0 2px rgba(255,255,255,0.28)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          <span style={{ width: 52, height: 52, borderRadius: 18, background: '#2a5c48', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="plus" color="#FF8A57" stroke={2.5} /></span>
          <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--chalk)' }}>Add child</span>
          <span style={{ fontSize: 11, display: 'flex', gap: 4, alignItems: 'center' }}><Icon name="lock" size={12} /> Parent PIN</span>
        </button>
      </div>
      <button className="btn primary spacer who-go" style={{ height: 58 }} onClick={() => go('home')}>
        I’m {active?.name} — let’s go <Icon name="play" size={20} color="var(--ink)" />
      </button>
      {modal}
    </div>
  );
}

export function StudentHome() {
  const child = useActiveChild();
  const { state } = useStore();
  const toast = useToast();
  if (!child) { go('who'); return null; }
  const timing = timingOf(state, child);
  const doneToday = classesOn(state, child.id, todayISO()) > 0;
  const mine = state.sessions.filter((s) => s.childId === child.id && s.minutes >= state.presentMinutes);
  const days = new Set(mine.map((s) => s.date));
  const extra = mine.length - days.size;
  const badges = [
    { name: 'First Class', color: '#FFC93C', got: mine.length >= 1, how: `Pehli poori class karo (${Math.min(mine.length, 1)}/1)` },
    { name: '5 Classes', color: '#3DD6B5', got: days.size >= 5, how: `5 din class karo (${Math.min(days.size, 5)}/5)` },
    { name: 'Extra Effort', color: '#FFB48A', got: extra >= 1, how: 'Ek din mein 2 classes karo' },
    { name: '20 Classes', color: '#7FA8FF', got: days.size >= 20, how: `20 din class karo (${Math.min(days.size, 20)}/20)` },
  ];
  return (
    <div className="screen green home" style={{ gap: 18 }}>
      <Doodles opacity={0.1} />
      <div className="row span-all">
        <Avatar name={child.name} color={child.color} size={52} />
        <div className="grow col" style={{ gap: 2 }}>
          <span className="display" style={{ fontSize: 20, fontWeight: 800 }}>Hi {child.name}!</span>
          <span className="small muted">Class {child.cls} · {child.session}</span>
        </div>
        <a className="icon-btn" href="#/who" aria-label="Switch child"><Icon name="switch" /></a>
      </div>
      {state.mode==='cloud' && <HomeworkLink key={child.id} id={child.id}/>}
      <a href="#/classroom" className="home-main" style={{ background: 'var(--orange)', borderRadius: 26, padding: 20, display: 'flex', alignItems: 'center', gap: 16, textDecoration: 'none', color: 'var(--ink)', boxShadow: '0 6px 0 var(--orange-deep)', position: 'relative', overflow: 'hidden' }}>
        <span aria-hidden="true" style={{ position: 'absolute', width: 160, height: 160, borderRadius: '50%', background: 'var(--orange-soft)', right: -40, top: -50 }} />
        <span className="col grow" style={{ gap: 6, position: 'relative' }}>
          <span style={{ fontSize: 13, fontWeight: 700, color: '#3A1A0A' }}>Your tuition · {formatTime(timing.mins)} · {timing.len} min</span>
          <span className="display" style={{ fontSize: 24, fontWeight: 900, color: '#fff', textShadow: '2px 2px 0 var(--blue-deep)', lineHeight: 1.15 }}>{doneToday ? 'Class again' : 'Start class'}</span>
          <span style={{ fontSize: 14, fontWeight: 600 }}>{doneToday ? 'Today’s class is done ✓ · extra class welcome' : 'Continue with your teacher'}</span>
        </span>
        <span style={{ width: 68, height: 68, borderRadius: '50%', background: 'var(--ink)', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none', position: 'relative', animation: 'pulse 1.6s ease-out infinite' }}><Icon name="play" size={30} color="#fff" /></span>
      </a>
      <div className="card col home-side" style={{ gap: 10, padding: '12px 14px' }}>
        <div className="row" style={{ justifyContent: 'space-between' }}><h2 style={{ fontSize: 15 }}>My badges</h2><span className="small muted">{badges.filter((b) => b.got).length} earned</span></div>
        <div style={{ display: 'flex', gap: 10, overflowX: 'auto' }}>
          {badges.map((b) => (
            <button key={b.name} type="button" className="col" onClick={() => toast.show(b.got ? `${b.name} mil gaya! 🎉` : b.how)} aria-label={`${b.name}: ${b.got ? 'mil gaya' : b.how}`}
              style={{ alignItems: 'center', gap: 4, width: 76, flex: 'none', opacity: b.got ? 1 : 0.45, border: 0, background: 'transparent', color: 'inherit', padding: 0 }}>
              <Medal color={b.color} size={40} label={`${b.name}${b.got ? '' : ' (locked)'}`} />
              <span style={{ fontSize: 12, fontWeight: 700, textAlign: 'center', lineHeight: 1.2 }}>{b.name}</span>
            </button>
          ))}
        </div>
      </div>
      <TodayStrip childId={child.id} doneToday={doneToday} />
      {toast.node}
      <div className="grid2 spacer home-main" style={{ gap: 10 }}>
        <a href="#/tests" className="card col" style={{ gap: 2, textDecoration: 'none', padding: '12px 14px' }}><span style={{ fontSize: 14, fontWeight: 700 }}>Weekly test</span><span className="small" style={{ color: 'var(--peach)' }}>One subject a day</span></a>
        <a href="#/exam" className="card col" style={{ gap: 2, textDecoration: 'none', padding: '12px 14px' }}><span style={{ fontSize: 14, fontWeight: 700 }}>Exam prep</span><span className="small" style={{ color: 'var(--peach)' }}>Revise · mock · mistakes</span></a>
      </div>
      <HomeTiles childId={child.id} />
    </div>
  );
}

function TodayStrip({ childId, doneToday }: { childId: string; doneToday: boolean }) {
  const { data } = useLearning(childId);
  const pending = data?.homework.filter((t) => t.status !== 'complete').length ?? 0;
  const item = (ok: boolean, text: string) => (
    <span className="row" style={{ gap: 8, fontSize: 14, fontWeight: 600 }}>
      <span aria-hidden="true" style={{ width: 22, height: 22, borderRadius: 11, flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', background: ok ? '#14A38B' : 'transparent', boxShadow: ok ? 'none' : 'inset 0 0 0 2px var(--chalk-muted)' }}>{ok && <Icon name="check" size={14} color="#fff" stroke={3} />}</span>
      {text}
    </span>
  );
  return (
    <div className="card col home-side" style={{ gap: 8, padding: '12px 14px' }}>
      <h2 style={{ fontSize: 15 }}>Aaj</h2>
      {item(doneToday, doneToday ? 'Class ho gayi' : 'Class abhi baaki hai')}
      {item(pending === 0, pending ? `${pending} homework baaki · Check copy dabao` : 'Koi homework baaki nahi')}
    </div>
  );
}

function HomeTiles({ childId }: { childId: string }) {
  const { data } = useLearning(childId);
  const pending = data?.homework.filter((t) => t.status !== 'complete').length ?? 0;
  const tiles = [
    { to: 'copy', label: 'Check copy', sub: pending ? `${pending} homework baaki` : 'Copy ki photo dikhao', icon: 'camera' as const, bg: 'var(--blue)', fg: '#fff', sh: 'var(--blue-deep)', badge: pending },
    { to: 'books', label: 'My books', sub: 'Chapters dekho', icon: 'book' as const, bg: 'var(--peach)', fg: 'var(--ink)', sh: '#c9733f', badge: 0 },
  ];
  return (
    <div className="grid2 home-main" style={{ gap: 10 }}>
      {tiles.map((t) => (
        <a key={t.label} href={`#/${t.to}`} aria-label={`${t.label}${t.badge ? `, ${t.badge} homework pending` : ''}`}
          style={{ position: 'relative', minHeight: 104, borderRadius: 20, background: t.bg, color: t.fg, textDecoration: 'none', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6, boxShadow: `0 5px 0 ${t.sh}`, padding: '10px 8px', textAlign: 'center' }}>
          {t.badge > 0 && <span aria-hidden="true" style={{ position: 'absolute', top: 8, right: 10, minWidth: 24, height: 24, borderRadius: 12, background: 'var(--orange)', color: '#fff', font: '800 13px var(--font)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 6px' }}>{t.badge}</span>}
          <Icon name={t.icon} size={28} color={t.fg} stroke={2} />
          <span style={{ fontSize: 15, fontWeight: 800 }}>{t.label}</span>
          <span style={{ fontSize: 12, fontWeight: 600, opacity: 0.85 }}>{t.sub}</span>
        </a>
      ))}
    </div>
  );
}

export function Classroom() {
  const { state } = useStore();
  const [reason, setReason] = useState('');
  // Cloud mode: the AI teacher always runs the class (no demo). Local prototype mode keeps the demo lesson.
  if (state.mode === 'cloud') {
    if (reason) return (
      <div className="screen green" style={{ justifyContent: 'center', gap: 14, textAlign: 'center' }}>
        <h2 style={{ fontSize: 20 }}>Class shuru nahi hui</h2>
        <p role="alert" style={{ margin: 0 }}>{reason}</p>
        <button className="btn primary" onClick={() => setReason('')}>↻ Phir try karo</button>
        <button className="btn chalk" onClick={() => go('home')}>Home</button>
      </div>
    );
    return <AiClass onUnavailable={setReason} />;
  }
  return <DemoClassroom />;
}

function DemoClassroom({ notice }: { notice?: string }) {
  const child = useActiveChild();
  const { actions, state } = useStore();
  const toast = useToast();
  const [saving, setSaving] = useState(false);
  const [parts, setParts] = useState([true, false, false, false]);
  const [mic, setMic] = useState(true);
  const [paused, setPaused] = useState(false);
  const [secs, setSecs] = useState(0);
  useEffect(() => {
    if (paused) return;
    const t = setInterval(() => setSecs((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [paused]);
  const hindi = state.family?.lang !== 'en';
  // Teacher voice: Google voice in cloud mode, phone's free voice as fallback (see voice.ts).
  const say = (text: string, lang: 'hi-IN' | 'en-IN') => void sayText(text, lang);
  const teach = () =>
    hindi
      ? say('इस square को 4 equal parts में बाँटा है। अब 3 parts colour करो।', 'hi-IN')
      : say('This square is cut into 4 equal parts. Now colour 3 parts.', 'en-IN');
  useEffect(() => () => stopVoice(), []);
  if (!child) { go('who'); return null; }
  const count = parts.filter(Boolean).length;
  const end = async () => {
    if (saving) return;
    setSaving(true);
    stopVoice();
    const minutes = Math.floor(secs / 60);
    const already = classesOn(state, child.id, todayISO()) > 0;
    const counts = minutes >= state.presentMinutes;
    try {
      await actions.addSession(child.id, minutes);
      toast.show(
        !counts
          ? `Class saved (${minutes} min). Attendance needs ${state.presentMinutes} min.`
          : already
            ? 'Extra class saved · well done!'
            : 'Class saved · attendance marked for today',
      );
      setTimeout(() => go('home'), 1100);
    } catch {
      toast.show('Could not save. Check the internet and press End again.');
      setSaving(false);
    }
  };
  const chip = { height: 40, padding: '0 14px', borderRadius: 999, border: 0, background: 'transparent', color: 'var(--chalk)', boxShadow: 'inset 0 0 0 2px rgba(243,241,231,0.35)', fontSize: 13, fontWeight: 600 } as const;
  return (
    <div className="screen green" style={{ background: 'var(--green-deep)', padding: '16px 16px 18px', gap: 12 }}>
      {notice && <div role="status" style={{ background: 'var(--peach)', color: 'var(--ink)', borderRadius: 14, padding: '10px 12px', fontSize: 13, fontWeight: 600, lineHeight: 1.4, overflowWrap: 'anywhere' }}>{notice}</div>}
      <div className="row" style={{ gap: 10 }}>
        <div className="grow col" style={{ gap: 2 }}>
          <span className="display" style={{ fontSize: 16, fontWeight: 800 }}>Maths · Fractions</span>
          <span className="small muted">{child.name} · Class {child.cls} · Teach</span>
        </div>
        <span className="display" style={{ fontWeight: 700, fontSize: 15, padding: '8px 12px', borderRadius: 12, background: '#24533F' }}>
          {String(Math.floor(secs / 60)).padStart(2, '0')}:{String(secs % 60).padStart(2, '0')}
        </span>
        <button className="icon-btn" style={{ background: '#24533F', color: 'var(--chalk)' }} aria-label={paused ? 'Resume class' : 'Pause class'} onClick={() => setPaused(!paused)}>
          <Icon name={paused ? 'play' : 'pause'} size={20} color="var(--chalk)" />
        </button>
      </div>
      <div className="row" style={{ gap: 10, padding: '8px 12px', borderRadius: 999, background: '#24533F', alignSelf: 'flex-start' }}>
        <span style={{ width: 26, height: 26, borderRadius: '50%', background: 'var(--orange)', color: 'var(--ink)', display: 'flex', alignItems: 'center', justifyContent: 'center', font: '800 12px var(--display)' }}>T</span>
        <span style={{ fontSize: 13, fontWeight: 600 }}>{paused ? 'Class paused' : 'Demo class · ▶ Listen दबाओ'}</span>
        {!paused && (
          <span style={{ display: 'flex', gap: 3, height: 16 }} aria-hidden="true">
            {[0, 0.15, 0.3].map((d) => <span key={d} style={{ width: 3, height: 16, borderRadius: 2, background: 'var(--peach)', animation: `bars .5s ease-in-out ${d}s infinite alternate` }} />)}
          </span>
        )}
      </div>
      <div style={{ background: '#2B5F48', borderRadius: 18, boxShadow: '0 0 0 8px #8A5A33, 0 0 0 10px #6B4224, inset 0 0 40px rgba(0,0,0,0.25)', margin: '8px 6px 4px', padding: '18px 16px 14px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}>
        <span className="serif" style={{ fontSize: 22, opacity: 0.9 }}>Colour 3 equal parts</span>
        <div className="row" style={{ gap: 22 }}>
          <div role="group" aria-label="Square cut into 4 equal parts" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', width: 176, height: 176, boxShadow: '0 0 0 3px var(--chalk)' }}>
            {parts.map((v, i) => (
              <button key={i} type="button" aria-pressed={v} aria-label={`Part ${i + 1}${v ? ', coloured' : ''}`}
                onClick={() => {
                  const next = parts.map((p, j) => (j === i ? !p : p));
                  setParts(next);
                  if (next.filter(Boolean).length === 3) say(hindi ? 'शाबाश! 4 में से 3, यानी three-fourths.' : 'Well done! 3 out of 4 is three-fourths.', hindi ? 'hi-IN' : 'en-IN');
                }}
                style={{ border: 0, background: v ? '#FF8A57' : 'transparent', boxShadow: 'inset 0 0 0 1.5px var(--chalk)' }} />
            ))}
          </div>
          <div className="col" style={{ alignItems: 'center', gap: 0, lineHeight: 1 }}>
            <span className="serif" style={{ fontSize: 64, color: 'var(--peach)', fontStyle: 'normal' }}>{count}</span>
            <span style={{ width: 56, height: 3, background: 'var(--chalk)', borderRadius: 2, margin: '2px 0 6px' }} />
            <span className="serif" style={{ fontSize: 64, fontStyle: 'normal' }}>4</span>
          </div>
        </div>
        {count === 3 ? (
          <span style={{ fontSize: 15, fontWeight: 700, padding: '6px 14px', borderRadius: 999, background: 'var(--chalk)', color: 'var(--green)' }}>Yes! 3 out of 4 = ¾ · three-fourths</span>
        ) : (
          <span className="small muted">Tap a part to colour it</span>
        )}
      </div>
      <div style={{ background: '#24533F', borderRadius: 18, padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 6 }}>
        {hindi ? (
          <span style={{ fontSize: 15, lineHeight: 1.5 }}>इस <b>square</b> को <b>4 equal parts</b> में बाँटा है। अब <b>3 parts</b> colour करो।</span>
        ) : (
          <span style={{ fontSize: 15, lineHeight: 1.5 }}>This <b>square</b> is cut into <b>4 equal parts</b>. Now colour <b>3 parts</b>.</span>
        )}
        <span style={{ fontSize: 14, color: 'var(--peach)', fontWeight: 600 }}>{hindi ? 'कितने हिस्से रंगे हैं? ' : ''}How many parts are coloured?</span>
      </div>
      <label style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px', borderRadius: 18, background: 'var(--chalk)', color: 'var(--green)', cursor: 'pointer' }}>
        <Icon name="camera" size={24} color="var(--orange-deep)" />
        <span className="col grow" style={{ gap: 2 }}>
          <span style={{ fontSize: 14, fontWeight: 700 }}>{hindi ? 'अपनी किताब खोलो, page मुझे दिखाओ' : 'Open your book and show me the page'}</span>
          <span style={{ fontSize: 12, color: '#3D5C4F' }}>Tap to open the camera</span>
        </span>
        <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => { if (e.target.files?.length) toast.show('Page received · teacher will read it (working app)'); }} />
      </label>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button style={chip} onClick={teach}>▶ Listen</button>
        <button style={chip} onClick={() => { stopVoice(); setPaused(true); toast.show('Teacher stopped talking'); }}>मैम, रुको</button>
        <button style={chip} onClick={() => say('देखो, square के चार बराबर टुकड़े हैं। इनमें से तीन टुकड़ों में रंग भरो। फिर बताओ, कितने टुकड़े रंगे?', 'hi-IN')}>फिर से हिंदी में</button>
        <button style={chip} onClick={() => setParts([false, false, false, false])}>Try again</button>
      </div>
      <div className="spacer" style={{ background: '#0F2A1F', borderRadius: 24, padding: '10px 14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 'auto' }}>
        {[
          { label: 'Photo', icon: 'camera' as const, on: () => go('copy') },
          { label: 'Pen', icon: 'pen' as const, on: () => toast.show('Pen mode: draw on the board (coming in the working app)') },
        ].map((b) => (
          <button key={b.label} onClick={b.on} style={{ width: 56, border: 0, background: 'transparent', color: 'var(--chalk)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, fontSize: 11, fontWeight: 600 }}>
            <span style={{ width: 44, height: 44, borderRadius: 14, background: '#24533F', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name={b.icon} color="var(--chalk)" stroke={2} /></span>{b.label}
          </button>
        ))}
        <button aria-pressed={mic} aria-label="Microphone" onClick={() => setMic(!mic)}
          style={{ width: 72, height: 72, borderRadius: '50%', border: 0, background: mic ? 'var(--orange)' : 'var(--chalk-muted)', boxShadow: `0 5px 0 ${mic ? 'var(--orange-deep)' : '#7E9488'}`, display: 'flex', alignItems: 'center', justifyContent: 'center', marginTop: -26 }}>
          <Icon name="mic" size={30} color="var(--ink)" stroke={2.4} />
        </button>
        <button onClick={() => toast.show('Hint: count the parts you coloured. That number goes on top.')} style={{ width: 56, border: 0, background: 'transparent', color: 'var(--chalk)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, fontSize: 11, fontWeight: 600 }}>
          <span style={{ width: 44, height: 44, borderRadius: 14, background: '#24533F', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="bulb" color="var(--chalk)" stroke={2} /></span>Hint
        </button>
        <button onClick={end} style={{ width: 56, border: 0, background: 'transparent', color: 'var(--chalk)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, fontSize: 11, fontWeight: 600 }}>
          <span style={{ width: 44, height: 44, borderRadius: 14, background: '#C9302C', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="stop" size={20} color="#fff" /></span>End
        </button>
      </div>
      {toast.node}
    </div>
  );
}

export function Books() {
  const { state } = useStore();
  if (state.mode === 'cloud') return <BooksLive />;
  return <BooksSample />;
}

function BooksSample() {
  const child = useActiveChild();
  const [subject, setSubject] = useState('Maths');
  const [book, setBook] = useState(0);
  if (!child) { go('who'); return null; }
  const hasList = child.cls === 3 && /goenka/i.test(child.school);
  const subjects = [...new Set(CLASS3_BOOKS.map((b) => b.subject))];
  const list = CLASS3_BOOKS.filter((b) => b.subject === subject);
  const active = list[Math.min(book, list.length - 1)];
  return (
    <div className="screen green">
      <Doodles opacity={0.1} />
      <Header back="home" title="My books" sub={`Class ${child.cls} · ${child.session} book list`} />
      {!hasList ? (
        <div className="card chalk col" style={{ gap: 10 }}>
          <span className="display" style={{ fontWeight: 800, fontSize: 16 }}>Book list not added yet</span>
          <span style={{ fontSize: 14, lineHeight: 1.45 }}>{child.school}, Class {child.cls}: a parent uploads the school’s book list in the Parent Zone → Book library. Then the books appear here.</span>
        </div>
      ) : (
        <>
          <div className="chips" role="tablist" aria-label="Subjects">
            {subjects.map((s) => (
              <button key={s} className="chip" role="tab" aria-selected={s === subject} onClick={() => { setSubject(s); setBook(0); }}>{s}</button>
            ))}
          </div>
          <div className="col" style={{ gap: 10 }}>
            {list.map((b, i) => {
              const on = b === active;
              return (
                <button key={b.title} type="button" aria-pressed={on} onClick={() => setBook(i)}
                  style={{ border: 0, textAlign: 'left', borderRadius: 18, padding: '10px 12px', display: 'flex', alignItems: 'center', gap: 12, color: 'var(--chalk)', background: on ? 'var(--green-card-on)' : 'var(--green-card)', boxShadow: on ? 'inset 0 0 0 3px #FF8A57' : 'inset 0 0 0 1px rgba(255,255,255,0.12)' }}>
                  <span style={{ width: 46, height: 60, borderRadius: '4px 8px 8px 4px', background: b.cover, boxShadow: 'inset 6px 0 0 rgba(0,0,0,0.22), 0 3px 0 rgba(0,0,0,0.25)', flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', font: '900 15px var(--display)', color: '#fff' }}>{b.mark}</span>
                  <span className="grow col" style={{ gap: 3 }}>
                    <span style={{ fontSize: 14, fontWeight: 700, lineHeight: 1.3 }}>{b.title}</span>
                    <span className="small muted">{b.credit}</span>
                  </span>
                  <span className="pill" style={{ background: b.badge === 'To confirm' ? 'var(--peach)' : 'var(--chalk-muted)', fontSize: 10 }}>{b.badge}</span>
                </button>
              );
            })}
          </div>
          <div className="card chalk col spacer" style={{ gap: 12 }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--orange-deep)' }}>Selected book</span>
            <span className="display" style={{ fontSize: 16, fontWeight: 800, lineHeight: 1.3 }}>{active.title}</span>
            <span style={{ fontSize: 13, lineHeight: 1.45, color: '#3D5C4F' }}>Chapter list is not verified yet. Show the contents page once, then the teacher can open any lesson.</span>
            <a href="#/copy" className="btn" style={{ height: 46, background: 'var(--green)', color: 'var(--chalk)', fontFamily: 'var(--font)', fontSize: 14 }}><Icon name="camera" size={20} color="var(--peach)" /> Photo of contents page</a>
            <div className="row" style={{ gap: 8 }}>
              <label className="sr-only" htmlFor="bk-page">Page number</label>
              <input id="bk-page" type="number" inputMode="numeric" placeholder="Page no." style={{ width: 110, height: 48, borderRadius: 14, border: 0, boxShadow: 'inset 0 0 0 2px #A9B8AE', background: '#fff', padding: '0 14px', fontSize: 15, fontWeight: 600, color: 'var(--green)' }} />
              <a href="#/classroom" className="btn primary" style={{ height: 48, flex: 1, fontSize: 14 }}>Ask teacher</a>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
