import { useEffect, useState } from 'react';
import { Avatar, Doodles, Icon, Logo, Toggle, Wordmark, useToast } from '../components';
import { go } from '../router';
import { useStore, type Family } from '../store';
import { AVATAR_COLORS, SCHOOLS } from '../data';

export function Welcome() {
  const { state, actions } = useStore();
  const next = () => {
    actions.markWelcomed();
    if (!state.loggedIn) go('login');
    else if (!state.family?.pinHash) go('parent-setup');
    else if (state.children.length === 0) go('add-child');
    else go('who');
  };
  return (
    <button
      type="button"
      onClick={next}
      aria-label="Start: tap anywhere"
      className="screen orange narrow"
      style={{ border: 0, width: '100%', justifyContent: 'space-between', alignItems: 'center', padding: '72px 24px 48px', textAlign: 'center' }}
    >
      <span aria-hidden="true" style={{ position: 'absolute', width: 420, height: 420, borderRadius: '50%', background: 'var(--orange-soft)', top: 150, left: '50%', marginLeft: -210, zIndex: -1 }} />
      <span style={{ height: 30 }} />
      <span className="col" style={{ alignItems: 'center', gap: 24 }}>
        <span style={{ animation: 'bob 2.4s ease-in-out 2.2s infinite alternate' }}><Logo size={200} animated /></span>
        <span className="rise-in" style={{ animationDelay: '1.6s' }}><Wordmark size={40} /></span>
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
  const { state, actions } = useStore();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  // Once signed in (and the family record has loaded), move on.
  useEffect(() => {
    if (state.loggedIn && state.ready) go(state.family?.pinHash ? (state.children.length ? 'who' : 'add-child') : 'parent-setup');
  }, [state.loggedIn, state.ready, state.family?.pinHash, state.children.length]);
  const login = async () => {
    setBusy(true);
    try {
      await actions.login();
      if (state.mode === 'local') toast.show('Prototype: signed in as a test parent');
    } catch (e) {
      const code = (e as { code?: string }).code ?? '';
      toast.show(code === 'auth/popup-closed-by-user' ? 'Sign-in band ho gaya. Phir try karo.' : 'Sign in nahi hua. Internet check karke phir try karo.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="screen orange flush narrow">
      <div style={{ height: 330, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 16, position: 'relative', overflow: 'hidden' }}>
        <span aria-hidden="true" style={{ position: 'absolute', width: 300, height: 300, borderRadius: '50%', background: 'var(--orange-soft)', top: -40, right: -90 }} />
        <span aria-hidden="true" style={{ position: 'absolute', width: 140, height: 140, borderRadius: '50%', background: 'var(--orange-soft)', bottom: 10, left: -50 }} />
        <div className="col" style={{ alignItems: 'center', gap: 16, position: 'relative' }}>
          <Logo size={128} />
          <Wordmark size={30} />
        </div>
      </div>
      <div className="navy" style={{ flex: 1, background: 'var(--navy)', color: '#fff', borderRadius: '32px 32px 0 0', padding: '32px 26px 26px', display: 'flex', flexDirection: 'column', gap: 18, position: 'relative', isolation: 'isolate', overflow: 'hidden' }}>
        <Doodles />
        <div className="col">
          <h1 style={{ fontSize: 25 }}>Welcome, parent!</h1>
          <p className="muted" style={{ fontSize: 15, lineHeight: 1.45 }}>Log in with your Google account to set up a tutor for your kids.</p>
        </div>
        <button className="btn primary" onClick={login} disabled={busy} style={{ height: 60, marginTop: 8 }}>
          <span style={{ width: 34, height: 34, borderRadius: 10, background: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="mail" size={20} color="var(--ink)" stroke={2} /></span>
          Continue with Google
        </button>
        <p className="muted" style={{ fontSize: 13, textAlign: 'center' }}>One parent account, all your kids inside it.</p>
        {state.mode === 'local' && <p className="note spacer" style={{ textAlign: 'center' }}>Prototype: Google sign-in is simulated. Data stays in this browser only.</p>}
      </div>
      {toast.node}
    </div>
  );
}

export function ParentSetup() {
  const { state, actions } = useStore();
  const f = state.family;
  const resetOnly = !!f && !f.pinHash; // came here from "PIN भूल गए?"
  const [step, setStep] = useState(0);
  const [name, setName] = useState(f?.name ?? '');
  const [pin, setPin] = useState('');
  const [pin2, setPin2] = useState('');
  const [lang, setLang] = useState<Family['lang']>(f?.lang ?? 'hi-en');
  const [perm, setPerm] = useState({ mic: f?.mic ?? true, cam: f?.cam ?? true, rec: f?.rec ?? false });
  const [saving, setSaving] = useState(false);
  const pinOk = /^\d{4}$/.test(pin);
  const match = pinOk && pin === pin2;
  const steps = resetOnly ? 1 : 3;
  const save = async () => {
    setSaving(true);
    try {
      await actions.saveFamily({ name, pin, lang, ...perm });
      go(state.children.length ? 'who' : 'add-child');
    } finally {
      setSaving(false);
    }
  };
  const next = () => (step + 1 < steps ? setStep(step + 1) : save());
  const back = () => (step > 0 ? setStep(step - 1) : go('login'));
  const langs: { id: Family['lang']; title: string; sub: string }[] = [
    { id: 'hi-en', title: 'हिंदी में समझाना + English terms', sub: 'Recommended · Hindi subject in Hindi' },
    { id: 'en', title: 'English only', sub: 'Explain and answer in English' },
  ];
  const perms: { k: keyof typeof perm; t: string; s: string }[] = [
    { k: 'mic', t: 'Microphone', s: 'To talk with the teacher' },
    { k: 'cam', t: 'Camera', s: 'For diary and copy photos' },
    { k: 'rec', t: 'Save voice recordings', s: 'Off by default' },
  ];
  const pinInput = (id: string, label: string, value: string, set: (v: string) => void, good: boolean) => (
    <div className="col">
      <label className="label" htmlFor={id}>{label}</label>
      <input
        id={id} className="input pin-input" type="password" inputMode="numeric" autoComplete="off" maxLength={4} placeholder="Enter 4 digits" value={value}
        onChange={(e) => set(e.target.value.replace(/\D/g, '').slice(0, 4))}
        style={{ letterSpacing: '0.6em', fontFamily: 'var(--display)', fontWeight: 800, fontSize: 22, height: 58, boxShadow: good ? 'inset 0 0 0 2px var(--ok)' : undefined }}
      />
    </div>
  );
  const titles = resetOnly ? ['Set a new PIN'] : ['Set up your family', 'How should the teacher explain?', 'Allow mic and camera'];
  const canNext = step === 0 ? match : true;
  return (
    <div className="screen navy narrow" style={{ gap: 18 }}>
      <Doodles />
      <div className="row">
        <button className="icon-btn" onClick={back} aria-label="Back"><Icon name="back" stroke={2.5} /></button>
        <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--peach)' }}>{resetOnly ? 'Reset PIN' : `Step ${step + 1} of ${steps + 1}`}</span>
        {!resetOnly && (
          <span className="grow" style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }} aria-hidden="true">
            {[0, 1, 2, 3].map((i) => <span key={i} style={{ width: i === step ? 22 : 8, height: 8, borderRadius: 4, background: i <= step ? 'var(--orange)' : 'var(--navy-line)', transition: 'width .2s' }} />)}
          </span>
        )}
      </div>
      <h1 style={{ fontSize: 24 }}>{titles[step]}</h1>

      {step === 0 && (
        <>
          {!resetOnly && (
            <div className="col">
              <label className="label" htmlFor="ps-family">Family name</label>
              <input id="ps-family" className="input" placeholder="e.g. Mishra family" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
          )}
          {pinInput('ps-pin', 'Parent Zone PIN (4 digits)', pin, setPin, pinOk)}
          {pinInput('ps-pin2', 'Type the PIN again', pin2, setPin2, match)}
          <span className="small muted" style={{ lineHeight: 1.5 }}>
            {pin2.length === 4 && !match ? 'The two PINs don’t match.' : 'Reports, spend and settings open only with this PIN. Kids can’t open them.'}
          </span>
        </>
      )}

      {step === 1 && (
        <div className="col" role="radiogroup" aria-label="How should the teacher explain?" style={{ gap: 12 }}>
          {langs.map((l) => {
            const on = l.id === lang;
            return (
              <button key={l.id} type="button" role="radio" aria-checked={on} onClick={() => setLang(l.id)}
                style={{ border: 0, textAlign: 'left', borderRadius: 18, padding: '16px', display: 'flex', alignItems: 'center', gap: 14, color: '#fff', background: on ? 'var(--blue)' : 'var(--navy-card)', boxShadow: on ? '0 4px 0 var(--orange)' : 'inset 0 0 0 2px var(--navy-line)' }}>
                <span style={{ width: 24, height: 24, borderRadius: '50%', boxShadow: 'inset 0 0 0 2px #fff', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}>
                  {on && <span style={{ width: 12, height: 12, borderRadius: '50%', background: '#fff' }} />}
                </span>
                <span className="col" style={{ gap: 4 }}>
                  <span style={{ fontSize: 16, fontWeight: 700 }}>{l.title}</span>
                  <span style={{ fontSize: 13, color: '#D5D9F2' }}>{l.sub}</span>
                </span>
              </button>
            );
          })}
          <span className="small muted">You can change this later.</span>
        </div>
      )}

      {step === 2 && (
        <>
          <div className="card" style={{ padding: '6px 16px' }}>
            {perms.map((p) => (
              <div key={p.k} className="row" style={{ height: 64, justifyContent: 'space-between', cursor: 'pointer' }} onClick={(e) => { if ((e.target as HTMLElement).closest('button')) return; setPerm({ ...perm, [p.k]: !perm[p.k] }); }}>
                <span className="col" style={{ gap: 2 }}>
                  <span style={{ fontSize: 15, fontWeight: 600 }}>{p.t}</span>
                  <span style={{ fontSize: 12 }} className="muted">{p.s}</span>
                </span>
                <Toggle on={perm[p.k]} label={p.t} onChange={(v) => setPerm({ ...perm, [p.k]: v })} />
              </div>
            ))}
          </div>
          <span className="small muted" style={{ lineHeight: 1.5 }}>The phone will also ask once before using the mic or camera.</span>
        </>
      )}

      {!canNext && <span className="note" role="status" style={{ marginTop: 'auto' }}>{pin.length < 4 ? '4-digit PIN भरो' : pin2.length < 4 ? 'PIN दोबारा भरो' : 'दोनों PIN एक जैसे नहीं हैं'}</span>}
      <button className={`btn primary${canNext ? ' spacer' : ''}`} disabled={!canNext || saving} onClick={next}>
        {step + 1 < steps ? 'Next' : resetOnly ? 'Save new PIN' : state.children.length ? 'Save' : 'Next · Add child'}
      </button>
    </div>
  );
}

export function AddChild() {
  const { state, actions } = useStore();
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const [color, setColor] = useState(AVATAR_COLORS[0][0]);
  const [cls, setCls] = useState(3);
  const [school, setSchool] = useState(SCHOOLS[0]);
  const valid = name.trim().length > 0 && school.trim().length > 0;
  const save = async () => {
    setSaving(true);
    try {
      await actions.addChild({ name: name.trim(), color, cls, school: school.trim(), session: '2026–27', medium: 'English' });
      go('who');
    } finally {
      setSaving(false);
    }
  };
  return (
    <div className="screen navy flush narrow">
      <Doodles />
      <div style={{ background: 'var(--orange)', borderRadius: '0 0 32px 32px', padding: '20px 22px 56px', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <a className="icon-btn" href={state.children.length ? '#/parent' : '#/parent-setup'} aria-label="Back" style={{ background: 'var(--orange-soft)', color: 'var(--ink)' }}><Icon name="back" stroke={2.5} /></a>
          <span style={{ fontSize: 13, fontWeight: 700, color: '#3A1A0A' }}>{state.children.length ? 'Parent Zone' : 'Step 4 of 4'}</span>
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
              style={{ width: 44, height: 44, borderRadius: '50%', border: 0, background: hex, color: '#fff', fontSize: 20, fontWeight: 900, boxShadow: hex === color ? '0 0 0 3px var(--navy), 0 0 0 5px #fff' : 'none' }}>{hex === color ? '✓' : ''}</button>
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
        <button className="btn primary spacer" disabled={!valid || saving} onClick={save}>Add child <Icon name="plus" size={20} stroke={2.8} /></button>
      </div>
    </div>
  );
}
