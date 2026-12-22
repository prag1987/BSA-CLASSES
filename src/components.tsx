import { useEffect, useId, useState, type ReactNode } from 'react';
import { canInstall, installApp, isInstalled, isIos, onInstallChange } from './install';
import { go } from './router';
import { useStore } from './store';

const B_PATH = 'M20 22H118C158 22 180 46 180 76C180 96 170 110 156 118C180 126 196 148 196 176C196 212 170 230 128 230H20Z';
const S_PATH = 'M56 188C72 194 88 196 104 196C134 196 152 182 152 160C152 138 134 129 104 122C78 116 60 108 60 88C60 68 78 58 104 58H132';
const ARROW = '206,4 186,84 158,56 130,28';

/** The final "Rise" monogram, tilted 3D version. */
export function Logo({ size = 120, arrow = '#FFFFFF', label = 'BSA Home Tutor logo', animated = false }: { size?: number; arrow?: string; label?: string; animated?: boolean }) {
  const id = useId().replace(/:/g, '');
  const layers = [12, 9, 6, 3, 1];
  return (
    <div style={{ perspective: 800, display: 'inline-block' }} className={animated ? 'logo-anim' : undefined}>
      <svg
        width={size}
        height={size * 1.07}
        viewBox="-6 -8 236 252"
        role="img"
        aria-label={label}
        className="logo-svg"
        style={{ transform: 'rotateY(-28deg) rotateX(14deg) rotateZ(-4deg)', overflow: 'visible' }}
      >
        <defs>
          <mask id={`cut${id}`} maskUnits="userSpaceOnUse" x="-20" y="-20" width="280" height="290">
            <rect x="-20" y="-20" width="280" height="290" fill="#fff" />
            <path d={S_PATH} fill="none" stroke="#000" strokeWidth="24" strokeLinecap="round" />
          </mask>
          <linearGradient id={`face${id}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#6E7CFF" />
            <stop offset="1" stopColor="#2B3BD1" />
          </linearGradient>
        </defs>
        {layers.map((o) => (
          <path key={o} d={B_PATH} mask={`url(#cut${id})`} fill={o === 1 ? '#1D2899' : '#151E78'} transform={`translate(${o} ${o * 0.8})`} />
        ))}
        <path d={B_PATH} mask={`url(#cut${id})`} fill={`url(#face${id})`} />
        <g className="logo-arrow">
          {[8, 5, 2].map((o) => (
            <polygon key={o} points={ARROW} fill={arrow === '#FFFFFF' ? '#C9B3A3' : '#A8360B'} transform={`translate(${o} ${o * 0.85})`} />
          ))}
          <polygon points={ARROW} fill={arrow} />
        </g>
      </svg>
    </div>
  );
}

/** Logo on an orange tile, for green (student zone) screens where blue on green looks weak. */
/** Loading screen: the BSA logo drops in and bounces three times (same as the splash). */
export function LogoLoader({ text = 'Loading…', tone = 'green' }: { text?: string; tone?: 'green' | 'orange' }) {
  return (
    <div className={`screen ${tone}`} style={{ justifyContent: 'center', alignItems: 'center', gap: 18, overflow: 'hidden' }} role="status" aria-live="polite">
      <Logo size={140} animated />
      <span style={{ fontWeight: 700, fontSize: 15, opacity: 0.85, animation: 'riseIn .5s ease-out 1.6s both' }}>{text}</span>
    </div>
  );
}

export function LogoTile({ size = 58 }: { size?: number }) {
  return (
    <span style={{ width: size, height: size, borderRadius: size * 0.3, background: 'var(--orange)', boxShadow: '0 4px 0 var(--orange-deep)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}>
      <Logo size={size * 0.72} label="BSA Home Tutor" />
    </span>
  );
}

export function Wordmark({ size = 30, classesColor = 'var(--ink)' }: { size?: number; classesColor?: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'baseline', gap: size * 0.28, lineHeight: 1 }}>
      <span
        style={{
          fontFamily: 'var(--display)',
          fontWeight: 900,
          fontSize: size,
          color: '#fff',
          textShadow: '1px 1px 0 #2B3BD1, 2px 2px 0 #1D2899, 3px 3px 0 #151E78',
        }}
      >
        BSA
      </span>
      <span className="serif" style={{ fontSize: size * 1.2, color: classesColor, whiteSpace: 'nowrap' }}>
        home tutor
      </span>
    </div>
  );
}

export function Doodles({ opacity = 0.08 }: { opacity?: number }) {
  return (
    <svg className="doodles" viewBox="0 0 390 844" preserveAspectRatio="xMidYMid slice" aria-hidden="true" fill="none" stroke="#fff" strokeOpacity={opacity} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M28 70h22M39 59v22" />
      <path d="M338 54l16 16M354 54l-16 16" />
      <circle cx="352" cy="250" r="15" />
      <path d="M22 300l22-38 22 38z" />
      <path d="M300 430c10-12 20 12 30 0s20 12 30 0" />
      <path d="M30 520l6 14 15 2-11 10 3 15-13-7-13 7 3-15-11-10 15-2z" />
      <path d="M330 600l28-28 10 10-28 28h-10z" />
      <path d="M40 720h30M40 732h30" />
      <path d="M300 780a14 14 0 1 1 28 0" />
      <text x="300" y="170" fontSize="34" fontFamily="Instrument Serif, serif" fontStyle="italic" fill="#fff" fillOpacity={opacity} stroke="none">½</text>
      <text x="40" y="420" fontSize="26" fontFamily="Unbounded, sans-serif" fill="#fff" fillOpacity={opacity * 0.9} stroke="none">A+B</text>
      <text x="180" y="820" fontSize="28" fontFamily="Instrument Serif, serif" fontStyle="italic" fill="#fff" fillOpacity={opacity} stroke="none">π</text>
    </svg>
  );
}

type IconName =
  | 'back' | 'lock' | 'play' | 'plus' | 'camera' | 'book' | 'diary' | 'clock' | 'chart' | 'upload'
  | 'mic' | 'pen' | 'bulb' | 'stop' | 'pause' | 'switch' | 'check' | 'mail' | 'calendar' | 'close' | 'chev' | 'gear';

export function Icon({ name, size = 22, color = 'currentColor', stroke = 2.2 }: { name: IconName; size?: number; color?: string; stroke?: number }) {
  const p = { fill: 'none', stroke: color, strokeWidth: stroke, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  const paths: Record<IconName, ReactNode> = {
    back: <path {...p} d="M15 6l-6 6 6 6" />,
    chev: <path {...p} d="M6 9l6 6 6-6" />,
    lock: <g {...p}><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></g>,
    play: <path d="M8 5v14l11-7z" fill={color} />,
    pause: <g fill={color}><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></g>,
    stop: <rect x="6" y="6" width="12" height="12" rx="2" fill={color} />,
    plus: <path {...p} d="M12 5v14M5 12h14" />,
    camera: <g {...p}><rect x="3" y="7" width="18" height="13" rx="3" /><path d="M8 7l2-3h4l2 3" /><circle cx="12" cy="13.5" r="3.5" /></g>,
    book: <g {...p}><path d="M4 5a2 2 0 0 1 2-2h12v16H6a2 2 0 0 0-2 2z" /><path d="M4 19V5" /></g>,
    upload: <g {...p}><path d="M4 5a2 2 0 0 1 2-2h12v16H6a2 2 0 0 0-2 2z" /><path d="M4 19V5M12 7v6M9 10l3-3 3 3" /></g>,
    diary: <g {...p}><path d="M4 4h12a2 2 0 0 1 2 2v14H6a2 2 0 0 1-2-2z" /><path d="M8 8h6M8 12h6" /></g>,
    clock: <g {...p}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></g>,
    calendar: <g {...p}><rect x="3" y="5" width="18" height="16" rx="3" /><path d="M3 10h18M8 3v4M16 3v4" /></g>,
    chart: <path {...p} d="M5 20V10M12 20V4M19 20v-7" />,
    mic: <g {...p}><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></g>,
    pen: <g {...p}><path d="M4 20l4-1 11-11-3-3L5 16z" /><path d="M14 6l3 3" /></g>,
    bulb: <path {...p} d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z" />,
    switch: <path {...p} d="M7 7h11l-3-3M17 17H6l3 3" />,
    check: <path {...p} d="M5 12l5 5 9-10" />,
    mail: <g {...p}><rect x="3" y="5" width="18" height="14" rx="3" /><path d="M3 7l9 6 9-6" /></g>,
    close: <path {...p} d="M6 6l12 12M18 6L6 18" />,
    gear: <g {...p}><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1L7 17M17 7l2.1-2.1" /></g>,
  };
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      {paths[name]}
    </svg>
  );
}

export function BackButton({ to, label = 'Back' }: { to: string; label?: string }) {
  return (
    <a className="icon-btn" href={`#/${to}`} aria-label={label}>
      <Icon name="back" stroke={2.5} />
    </a>
  );
}

export function Header({ back, title, sub, right }: { back?: string; title: ReactNode; sub?: ReactNode; right?: ReactNode }) {
  return (
    <div className="row">
      {back && <BackButton to={back} />}
      <div className="grow col" style={{ gap: 2 }}>
        <h1>{title}</h1>
        {sub && <span className="small muted">{sub}</span>}
      </div>
      {right}
    </div>
  );
}

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" className="toggle" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)}>
      <span />
    </button>
  );
}

export function Avatar({ name, color, size = 56 }: { name: string; color: string; size?: number }) {
  return (
    <span className="avatar" style={{ width: size, height: size, background: color, fontSize: size * 0.45 }}>
      {name.trim() ? name.trim()[0].toUpperCase() : '?'}
    </span>
  );
}

/** Parent Zone unlock lasts until the user leaves the zone (App resets it). */
export const parentLock = { unlocked: false };

/** Parent Zone gate: asks for the 4-digit PIN, then goes to `to`. */
export function usePinGate() {
  const [target, setTarget] = useState<string | null>(null);
  const gate = (to: string) => setTarget(to);
  const modal = target ? <PinModal onClose={() => setTarget(null)} onOk={() => { const t = target; setTarget(null); parentLock.unlocked = true; go(t); }} /> : null;
  return { gate, modal };
}

export function PinModal({ onClose, onOk }: { onClose: () => void; onOk: () => void }) {
  const { actions } = useStore();
  // Forgot PIN: only the parent's Google account can reset it, so sign in again, then set a new PIN.
  const forgot = async () => {
    parentLock.unlocked = false;
    await actions.forgotPin();
    go('login');
  };
  const [digits, setDigits] = useState('');
  const [error, setError] = useState(false);
  useEffect(() => {
    if (digits.length !== 4) return;
    let live = true;
    actions.checkPin(digits).then((ok) => {
      if (!live) return;
      if (ok) onOk();
      else {
        setError(true);
        setTimeout(() => { setDigits(''); setError(false); }, 700);
      }
    });
    return () => { live = false; };
  }, [digits]);
  const press = (k: string) => setDigits((d) => (k === '⌫' ? d.slice(0, -1) : d.length < 4 ? d + k : d));
  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-label="Parent PIN" onClick={(e) => e.stopPropagation()}>
        <div className="row">
          <div className="grow col" style={{ gap: 2 }}>
            <h2>Parent Zone</h2>
            <span className="small muted">{error ? 'Wrong PIN, try again' : 'Enter your 4-digit PIN'}</span>
          </div>
          <button className="icon-btn" aria-label="Close" onClick={onClose}><Icon name="close" /></button>
        </div>
        <div className="pin-dots" aria-live="polite">
          {[0, 1, 2, 3].map((i) => <span key={i} className={i < digits.length ? 'on' : ''} style={error ? { background: 'var(--bad)', boxShadow: 'none' } : undefined} />)}
        </div>
        <div className="keypad">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'].map((k, i) =>
            k ? <button key={i} type="button" onClick={() => press(k)} aria-label={k === '⌫' ? 'Delete' : k}>{k}</button> : <span key={i} />
          )}
        </div>
        <button type="button" onClick={forgot} style={{ border: 0, background: 'transparent', color: 'var(--peach)', fontSize: 14, fontWeight: 700, padding: 8 }}>
          PIN भूल गए? Reset with Google
        </button>
      </div>
    </div>
  );
}

export function useToast() {
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(null), 2600);
    return () => clearTimeout(t);
  }, [msg]);
  return { show: setMsg, node: msg ? <div className="toast" role="status">{msg}</div> : null };
}

export function ChildChips({ value, onChange }: { value: string | null; onChange: (id: string) => void }) {
  const { state } = useStore();
  return (
    <div className="chips" role="group" aria-label="Choose child">
      {state.children.map((c) => (
        <button key={c.id} type="button" className="chip" aria-pressed={c.id === value} onClick={() => onChange(c.id)} style={{ paddingLeft: 6 }}>
          <span className="mini-avatar" style={{ background: c.color }}>{c.name[0]}</span>
          {c.name}
        </button>
      ))}
    </div>
  );
}

/** Badges instead of grades: kids earn badges, never A1/B2 marks. */
export function badgeFor(avgOutOf10: number) {
  if (avgOutOf10 >= 9) return { name: 'Super Star', color: '#FFC93C' };
  if (avgOutOf10 >= 8) return { name: 'Star', color: '#3DD6B5' };
  if (avgOutOf10 >= 7) return { name: 'Rising Star', color: '#7FA8FF' };
  if (avgOutOf10 >= 6) return { name: 'Climber', color: '#FFB48A' };
  return { name: 'Keep Going', color: '#C9A7FF' };
}

export function Medal({ color, size = 44, label }: { color: string; size?: number; label?: string }) {
  return (
    <svg width={size} height={size * 1.15} viewBox="0 0 40 46" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <path d="M12 2h6l3 12h-6z" fill="#3445E6" />
      <path d="M28 2h-6l-3 12h6z" fill="#FF6B2C" />
      <circle cx="20" cy="28" r="15" fill={color} stroke="#0E1340" strokeWidth="2.5" />
      <path d="M20 19l2.7 5.6 6.1.8-4.5 4.2 1.1 6-5.4-3-5.4 3 1.1-6-4.5-4.2 6.1-.8z" fill="#fff" stroke="#0E1340" strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  );
}

/** One look for "couldn't load" everywhere: a plain Hinglish message and a Retry button. */
export function LoadError({ what, onRetry }: { what: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="card col" style={{ gap: 8, padding: 14, boxShadow: 'inset 0 0 0 2px #E5484D' }}>
      <span style={{ fontSize: 14, fontWeight: 800 }}>{what} nahi khul paye</span>
      <span className="small muted">Internet check karo, phir Retry dabao.</span>
      <button className="btn ghost" style={{ height: 42, fontSize: 14 }} onClick={onRetry ?? (() => location.reload())}>↻ Retry</button>
    </div>
  );
}

/** "📲 App install karo" — shows only when the phone can install the app (Android Chrome) or on iPhone (steps). */
export function InstallApp({ compact, pill }: { compact?: boolean; pill?: boolean }) {
  const [, tick] = useState(0);
  useEffect(() => onInstallChange(() => tick((n) => n + 1)), []);
  const [iosHelp, setIosHelp] = useState(false);
  if (pill) {
    // Small header button next to "Parent": only when this device can actually install the app.
    if (isInstalled() || (!canInstall() && !isIos())) return null;
    return (
      <span style={{ position: 'relative' }}>
        <button className="icon-btn" style={{ width: 'auto', padding: '0 12px', gap: 6, fontSize: 13, fontWeight: 600, background: 'var(--blue)', color: '#fff' }}
          onClick={() => (canInstall() ? void installApp() : setIosHelp(!iosHelp))} aria-label="App install karo">
          📲 <span>App install</span>
        </button>
        {iosHelp && <span className="note" style={{ position: 'absolute', right: 0, top: 50, width: 240, zIndex: 5, padding: 10, borderRadius: 12, background: 'var(--navy)', color: '#fff' }}>Safari में नीचे Share (⬆) दबाओ → "Add to Home Screen" → Add।</span>}
      </span>
    );
  }
  if (isInstalled()) return compact ? null : <span className="small muted">✓ App इस phone पर install है।</span>;
  if (canInstall()) return (
    <button className="btn blue" style={{ height: compact ? 44 : 48, fontSize: 14 }} onClick={() => void installApp()}>📲 Phone पर App install करो</button>
  );
  if (isIos()) return (
    <div className="col" style={{ gap: 6 }}>
      <button className="btn ghost" style={{ height: 44, fontSize: 14 }} onClick={() => setIosHelp(!iosHelp)}>📲 iPhone पर App कैसे लगाएँ</button>
      {iosHelp && <span className="note">Safari में नीचे Share (⬆) दबाओ → "Add to Home Screen" → Add।</span>}
    </div>
  );
  return compact ? null : <span className="note">Android: Chrome में ⋮ menu → "Install app" / "Add to Home screen"।</span>;
}
