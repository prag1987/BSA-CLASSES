import { useState } from 'react';
import { Avatar, Doodles, Icon, Logo, Toggle, Wordmark, useToast } from '../components';
import { go } from '../router';
import { useStore, todayISO, defaultTiming, type Family } from '../store';
import { AVATAR_COLORS, SCHOOLS } from '../data';

export function Welcome() {
  const { state, update } = useStore();
  const next = () => {
    update((s) => ({ ...s, welcomed: true }));
    if (!state.loggedIn) go('login');
    else if (!state.family?.pin) go('parent-setup');
    else if (state.children.length === 0) go('add-child');
    else go('who');
  };
  return (
    <button
      type="button"
      onClick={next}
      aria-label="Start: tap anywhere"
      className="screen orange"
      style={{ border: 0, width: '100%', justifyContent: 'space-between', alignItems: 'center', padding: '72px 24px 48px', textAlign: 'center' }}
    >
      <span aria-hidden="true" style={{ position: 'absolute', width: 420, height: 420, borderRadius: '50%', background: 'var(--orange-soft)', top: 150, left: '50%', marginLeft: -210, zIndex: -1 }} />
      <span style={{ height: 30 }} />
      <span className="col" style={{ alignItems: 'center', gap: 24 }}>
        <span style={{ animation: 'bob 2.4s ease-in-out 2.2s infinite alternate' }}><Logo size={200} animated /></span>
        <span className="rise-in" style={{ animationDelay: '1.6s' }}><Wordmark size={44} /></span>
        <span className="rise-in" style={{ fontSize: 17, fontWeight: 700, letterSpacing: '0.02em', animationDelay: '1.8s' }}>BSA Home Tutor</span>
        <span className="rise-in" style={{ padding: '8px 16px', borderRadius: 999, background: 'var(--orange-soft)', fontWeight: 700, fontSize: 14, animationDelay: '2s' }}>
          श्री भगवत शरण जी को समर्पित
        </span>
      </span>
      <span className="col" style={{ alignItems: 'center', gap: 12 }}>
        <span style={{ display: 'flex', gap: 8 }} aria-hidden="true">
          {[0, 0.3, 0.6].map((d) => (
            <span key={d} style={{ width: 10, height: 10, borderRadius: '50%', background: 'var(--ink)', animation: `dot .9s ease-in-out ${d}s infinite alternate` }} />
          ))}
        </span>
        <span style={{ fontSize: 14, fontWeight: 500, color: '#3A1A0A' }}>Tap anywhere to start</span>
      </span>
    </button>
  );
}

export function Login() {
  const { state, update } = useStore();
  const toast = useToast();
  const login = () => {
    // Prototype: no real Google sign-in yet. The working app uses Firebase Auth (Google).
    update((s) => ({ ...s, loggedIn: true }));
    toast.show('Prototype: signed in as a test parent');
    setTimeout(() => go(state.family?.pin ? (state.children.length ? 'who' : 'add-child') : 'parent-setup'), 600);
  };
  return (
    <div className="screen orange flush">
      <div style={{ height: 330, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 16, position: 'relative', overflow: 'hidden' }}>
        <span aria-hidden="true" style={{ position: 'absolute', width: 300, height: 300, borderRadius: '50%', background: 'var(--orange-soft)', top: -40, right: -90 }} />
        <span aria-hidden="true" style={{ position: 'absolute', width: 140, height: 140, borderRadius: '50%', background: 'var(--orange-soft)', bottom: 10, left: -50 }} />
        <Logo size={128} />
        <Wordmark size={30} />
      </div>
      <div className="navy" style={{ flex: 1, background: 'var(--navy)', color: '#fff', borderRadius: '32px 32px 0 0', padding: '32px 26px 26px', display: 'flex', flexDirection: 'column', gap: 18, position: 'relative', isolation: 'isolate', overflow: 'hidden' }}>
        <Doodles />
        <div className="col">
          <h1 style={{ fontSize: 25 }}>Welcome, parent!</h1>
          <p className="muted" style={{ fontSize: 15, lineHeight: 1.45 }}>Log in with your Google account to set up a tutor for your kids.</p>
        </div>
        <button className="btn primary" onClick={login} style={{ height: 60, marginTop: 8 }}>
          <span style={{ width: 34, height: 34, borderRadius: 10, background: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="mail" size={20} color="var(--ink)" stroke={2} /></span>
          Continue with Google
        </button>
        <p className="muted" style={{ fontSize: 13, textAlign: 'center' }}>One parent account, all your kids inside it.</p>
        <p className="note spacer" style={{ textAlign: 'center' }}>Prototype: Google sign-in is simulated. Data stays in this browser only.</p>
      </div>
      {toast.node}
    </div>
  );
}

export function ParentSetup() {
  const { state, update } = useStore();
  const f = state.family;
  const [name, setName] = useState(f?.name ?? '');
  const [pin, setPin] = useState(f?.pin ?? '');
  const [lang, setLang] = useState<Family['lang']>(f?.lang ?? 'hi-en');
  const [perm, setPerm] = useState({ mic: f?.mic ?? true, cam: f?.cam ?? true, rec: f?.rec ?? false });
  const valid = /^\d{4}$/.test(pin);
  const save = () => {
    update((s) => ({ ...s, family: { name: name.trim() || 'My family', pin, lang, ...perm } }));
    go(state.children.length ? 'who' : 'add-child');
  };
  const langs: { id: Family['lang']; title: string; sub: string }[] = [
    { id: 'hi-en', title: 'हिंदी में समझाना + English terms', sub: 'Recommended · Hindi subject in Hindi' },
    { id: 'en', title: 'English only', sub: 'Explain and answer in English' },
  ];
  const perms: { k: keyof typeof perm; t: string; s: string }[] = [
    { k: 'mic', t: 'Microphone', s: 'To talk with the teacher' },
    { k: 'cam', t: 'Camera', s: 'For diary and copy photos' },
    { k: 'rec', t: 'Save voice recordings', s: 'Off by default' },
  ];
  return (
    <div className="screen navy">
      <Doodles />
      <div className="row">
        <a className="icon-btn" href="#/login" aria-label="Back"><Icon name="back" stroke={2.5} /></a>
        <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--peach)' }}>Step 1 of 2</span>
      </div>
      <h1 style={{ fontSize: 23 }}>{f && !f.pin ? 'Set a new PIN' : 'Set up your family'}</h1>
      <div className="col">
        <label className="label" htmlFor="ps-family">Family name</label>
        <input id="ps-family" className="input" placeholder="e.g. Mishra family" value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <div className="col">
        <label className="label" htmlFor="ps-pin">Parent Zone PIN (4 digits)</label>
        <input
          id="ps-pin" className="input" type="password" inputMode="numeric" maxLength={4} placeholder="Enter 4 digits" value={pin}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
          style={{ letterSpacing: '0.6em', fontFamily: 'var(--display)', fontWeight: 800, fontSize: 22, boxShadow: valid ? 'inset 0 0 0 2px var(--ok)' : undefined }}
        />
        <span className="small muted">Reports, spend and settings open only with this PIN.</span>
      </div>
      <div className="col" role="radiogroup" aria-label="How should the teacher explain?">
        <span className="label">How should the teacher explain?</span>
        {langs.map((l) => {
          const on = l.id === lang;
          return (
            <button key={l.id} type="button" role="radio" aria-checked={on} onClick={() => setLang(l.id)}
              style={{ border: 0, textAlign: 'left', borderRadius: 16, padding: '10px 14px', display: 'flex', alignItems: 'center', gap: 12, color: '#fff', background: on ? 'var(--blue)' : 'var(--navy-card)', boxShadow: on ? '0 4px 0 var(--blue-deep)' : 'inset 0 0 0 2px var(--navy-line)' }}>
              <span style={{ width: 22, height: 22, borderRadius: '50%', boxShadow: 'inset 0 0 0 2px #fff', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}>
                {on && <span style={{ width: 12, height: 12, borderRadius: '50%', background: '#fff' }} />}
              </span>
              <span className="col" style={{ gap: 2 }}>
                <span style={{ fontSize: 14, fontWeight: 700 }}>{l.title}</span>
                <span style={{ fontSize: 12, color: '#D5D9F2' }}>{l.sub}</span>
              </span>
            </button>
          );
        })}
      </div>
      <div className="card" style={{ padding: '6px 14px' }}>
        {perms.map((p) => (
          <div key={p.k} className="row" style={{ height: 50, justifyContent: 'space-between' }}>
            <span className="col" style={{ gap: 0 }}>
              <span style={{ fontSize: 14, fontWeight: 600 }}>{p.t}</span>
              <span style={{ fontSize: 11 }} className="muted">{p.s}</span>
            </span>
            <Toggle on={perm[p.k]} label={p.t} onChange={(v) => setPerm({ ...perm, [p.k]: v })} />
          </div>
        ))}
      </div>
      <button className="btn primary spacer" disabled={!valid} onClick={save}>Continue · Add child</button>
    </div>
  );
}

export function AddChild() {
  const { state, update } = useStore();
  const [name, setName] = useState('');
  const [color, setColor] = useState(AVATAR_COLORS[0][0]);
  const [cls, setCls] = useState(3);
  const [school, setSchool] = useState(SCHOOLS[0]);
  const valid = name.trim().length > 0 && school.trim().length > 0;
  const save = () => {
    const id = Math.random().toString(36).slice(2, 9);
    update((s) => ({
      ...s,
      children: [...s.children, { id, name: name.trim(), color, cls, school: school.trim(), session: '2026–27', medium: 'English', addedOn: todayISO() }],
      timings: { ...s.timings, [id]: defaultTiming },
      activeChildId: s.activeChildId ?? id,
    }));
    go('who');
  };
  return (
    <div className="screen navy flush">
      <Doodles />
      <div style={{ background: 'var(--orange)', borderRadius: '0 0 32px 32px', padding: '20px 22px 56px', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <a className="icon-btn" href={state.children.length ? '#/parent' : '#/parent-setup'} aria-label="Back" style={{ background: 'var(--orange-soft)', color: 'var(--ink)' }}><Icon name="back" stroke={2.5} /></a>
          <span style={{ fontSize: 13, fontWeight: 700, color: '#3A1A0A' }}>{state.children.length ? 'Parent Zone' : 'Step 2 of 2'}</span>
        </div>
        <div className="col" style={{ gap: 4 }}>
          <h1 style={{ fontSize: 24, color: '#fff', textShadow: '2px 2px 0 var(--blue-deep)' }}>Add your child</h1>
          <p style={{ fontSize: 14, color: '#3A1A0A' }}>Only a parent can add a child.</p>
        </div>
      </div>
      <div className="col" style={{ alignItems: 'center', gap: 10, marginTop: -44 }}>
        <span style={{ boxShadow: '0 0 0 5px var(--navy)', borderRadius: '30%' }}><Avatar name={name} color={color} size={88} /></span>
        <div style={{ display: 'flex', gap: 10 }} role="group" aria-label="Avatar colour">
          {AVATAR_COLORS.map(([hex, label]) => (
            <button key={hex} type="button" aria-label={label} aria-pressed={hex === color} onClick={() => setColor(hex)}
              style={{ width: 30, height: 30, borderRadius: '50%', border: 0, background: hex, boxShadow: hex === color ? '0 0 0 3px var(--navy), 0 0 0 5px #fff' : 'none' }} />
          ))}
        </div>
      </div>
      <div style={{ padding: '16px 22px 24px', display: 'flex', flexDirection: 'column', gap: 14, flex: 1 }}>
        <div className="col">
          <label className="label" htmlFor="ac-name">Name or nickname</label>
          <input id="ac-name" className="input" placeholder="Child's name" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="col">
          <span className="label" id="ac-class">Class</span>
          <div role="group" aria-labelledby="ac-class" style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 8 }}>
            {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
              <button key={n} type="button" aria-pressed={n === cls} onClick={() => setCls(n)}
                style={{ height: 46, borderRadius: 14, border: 0, color: '#fff', fontFamily: 'var(--display)', fontWeight: 800, fontSize: 17, background: n === cls ? 'var(--blue)' : 'var(--navy-card)', boxShadow: n === cls ? '0 4px 0 var(--orange)' : 'inset 0 0 0 2px var(--navy-line)' }}>
                {n}
              </button>
            ))}
          </div>
        </div>
        <div className="col">
          <label className="label" htmlFor="ac-school">School and branch</label>
          <input id="ac-school" className="input" list="ac-schools" value={school} onChange={(e) => setSchool(e.target.value)} />
          <datalist id="ac-schools">{SCHOOLS.map((s) => <option key={s} value={s} />)}</datalist>
        </div>
        <div className="grid2">
          <div className="col"><span className="label">Session</span><span className="input" style={{ display: 'flex', alignItems: 'center' }}>2026–27</span></div>
          <div className="col"><span className="label">Medium</span><span className="input" style={{ display: 'flex', alignItems: 'center' }}>English</span></div>
        </div>
        <button className="btn primary spacer" disabled={!valid} onClick={save}>Add child <Icon name="plus" size={20} stroke={2.8} /></button>
      </div>
    </div>
  );
}
