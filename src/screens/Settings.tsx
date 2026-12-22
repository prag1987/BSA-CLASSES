// Parent Zone → Settings: edit or remove a child, phone alerts, sign out, and a first-run setup checklist.
import { useEffect, useState } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { Avatar, Doodles, Icon, InstallApp, useToast } from '../components';
import { AVATAR_COLORS, SCHOOLS } from '../data';
import { go } from '../router';
import { cloud, useStore, type Child } from '../store';
import { ParentHeader } from './Parent';

const field = { height: 46, borderRadius: 14, border: '1px solid rgba(255,255,255,0.25)', padding: '0 12px', fontSize: 15, background: 'rgba(255,255,255,0.08)', color: 'inherit', width: '100%', minWidth: 0 } as const;

function EditChild({ child, onDone }: { child: Child; onDone: () => void }) {
  const { actions } = useStore();
  const [name, setName] = useState(child.name);
  const [cls, setCls] = useState(child.cls);
  const [school, setSchool] = useState(child.school);
  const [color, setColor] = useState(child.color);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const valid = name.trim().length > 0 && school.trim().length > 0;
  const save = async () => {
    setBusy(true); setErr('');
    try {
      await actions.updateChild(child.id, { name: name.trim().slice(0, 40), cls, school: school.trim(), color });
      onDone();
    } catch {
      setErr('Save नहीं हुआ। Internet check करके फिर try करो।');
    } finally { setBusy(false); }
  };
  return (
    <div className="col" style={{ gap: 10, paddingTop: 6 }}>
      <label className="small" htmlFor={`en-${child.id}`} style={{ fontWeight: 700 }}>Name or nickname</label>
      <input id={`en-${child.id}`} style={field} value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
      <span className="small" style={{ fontWeight: 700 }}>Class</span>
      <div role="group" aria-label="Class" style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 6 }}>
        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
          <button key={n} type="button" aria-pressed={n === cls} onClick={() => setCls(n)}
            style={{ height: 40, borderRadius: 12, border: 0, color: '#fff', font: '800 15px var(--display)', background: n === cls ? 'var(--blue)' : 'var(--navy)', boxShadow: n === cls ? '0 3px 0 var(--orange)' : 'inset 0 0 0 2px var(--navy-line)' }}>{n}</button>
        ))}
      </div>
      {cls !== child.cls && <span className="note">Class बदलने पर उस class की books दिखेंगी। पुरानी class history report में रहेगी।</span>}
      <label className="small" htmlFor={`es-${child.id}`} style={{ fontWeight: 700 }}>School and branch</label>
      <input id={`es-${child.id}`} style={field} list="es-schools" value={school} onChange={(e) => setSchool(e.target.value)} />
      <datalist id="es-schools">{SCHOOLS.map((s) => <option key={s} value={s} />)}</datalist>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }} role="group" aria-label="Avatar colour">
        {AVATAR_COLORS.map(([hex, label]) => (
          <button key={hex} type="button" aria-label={label} aria-pressed={hex === color} onClick={() => setColor(hex)}
            style={{ width: 44, height: 44, borderRadius: '50%', border: 0, background: hex, color: '#fff', fontSize: 20, fontWeight: 900, boxShadow: hex === color ? '0 0 0 3px var(--navy-card), 0 0 0 5px #fff' : 'none' }}>{hex === color ? '✓' : ''}</button>
        ))}
      </div>
      {err && <span role="alert" className="note">{err}</span>}
      <div className="grid2" style={{ gap: 8 }}>
        <button className="btn ghost" style={{ height: 46, fontSize: 14 }} onClick={onDone}>Cancel</button>
        <button className="btn primary" style={{ height: 46, fontSize: 14 }} disabled={!valid || busy} onClick={save}>{busy ? 'Saving…' : 'Save'}</button>
      </div>
    </div>
  );
}

function RemoveChild({ child, onDone }: { child: Child; onDone: (removed: boolean) => void }) {
  const { actions } = useStore();
  const [busy, setBusy] = useState(false);
  return (
    <div className="col" role="alertdialog" aria-label={`Remove ${child.name}?`} style={{ gap: 10, paddingTop: 6 }}>
      <span style={{ fontSize: 14, fontWeight: 700 }}>{child.name} को app से हटाना है?</span>
      <span className="small muted">बच्चा "Who's learning" list और reports से हट जाएगा। ये वापस नहीं होगा; दोबारा चाहिए तो नया add करना पड़ेगा।</span>
      <div className="grid2" style={{ gap: 8 }}>
        <button className="btn ghost" style={{ height: 46, fontSize: 14 }} onClick={() => onDone(false)}>रहने दो</button>
        <button className="btn" disabled={busy} style={{ height: 46, fontSize: 14, background: '#E5484D', color: '#fff' }}
          onClick={async () => { setBusy(true); try { await actions.removeChild(child.id); onDone(true); } finally { setBusy(false); } }}>
          {busy ? 'हटा रहे हैं…' : 'हाँ, हटाओ'}
        </button>
      </div>
    </div>
  );
}

export function Settings() {
  const { state, actions } = useStore();
  const toast = useToast();
  const [open, setOpen] = useState<{ id: string; what: 'edit' | 'remove' } | null>(null);
  const [leaving, setLeaving] = useState(false);
  return (
    <div className="screen navy dash">
      <Doodles opacity={0.06} />
      <ParentHeader title="Settings" current="settings" />

      <div className="card col" style={{ gap: 10, padding: 16 }}>
        <span style={{ fontSize: 14, fontWeight: 700 }}>Children</span>
        {state.children.map((c) => {
          const o = open?.id === c.id ? open.what : null;
          return (
            <div key={c.id} className="col" style={{ gap: 4, padding: '10px 12px', borderRadius: 16, background: '#2A2F72' }}>
              <div className="row" style={{ gap: 10 }}>
                <Avatar name={c.name} color={c.color} size={42} />
                <span className="grow col" style={{ gap: 0, minWidth: 0 }}>
                  <span style={{ fontSize: 15, fontWeight: 800 }}>{c.name}</span>
                  <span className="small muted" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>Class {c.cls} · {c.school}</span>
                </span>
                {!o && <>
                  <button className="icon-btn" aria-label={`Edit ${c.name}`} onClick={() => setOpen({ id: c.id, what: 'edit' })}><Icon name="pen" size={18} /></button>
                  <button className="icon-btn" aria-label={`Remove ${c.name}`} onClick={() => setOpen({ id: c.id, what: 'remove' })}><Icon name="close" size={18} color="#FF8A8A" /></button>
                </>}
              </div>
              {o === 'edit' && <EditChild child={c} onDone={() => { setOpen(null); }} />}
              {o === 'remove' && <RemoveChild child={c} onDone={(r) => { setOpen(null); if (r) toast.show(`${c.name} हटा दिया`); }} />}
            </div>
          );
        })}
        <a href="#/add-child" className="btn ghost" style={{ height: 46, fontSize: 14 }}><Icon name="plus" size={18} /> Add another child</a>
        <span className="note">Teacher बच्चे को कैसे बुलाए (जैसे मानविक) और class का समय: Study time tab में।</span>
      </div>

      <div className="card col" style={{ gap: 8, padding: 16 }}>
        <span style={{ fontSize: 14, fontWeight: 700 }}>Phone app</span>
        <span className="small muted">App install करने पर ये phone पर अलग icon से, पूरी screen में खुलेगा, और हर update अपने आप मिलेगा।</span>
        <InstallApp />
      </div>

      <div className="card col" style={{ gap: 8, padding: 16 }}>
        <span style={{ fontSize: 14, fontWeight: 700 }}>Privacy</span>
        <span className="small muted" style={{ lineHeight: 1.5 }}>Teacher एक AI है, इंसान नहीं। AI को सिर्फ़ बच्चे का nickname, class और medium जाता है; school का नाम और चेहरे की photo नहीं। Copy की photos सिर्फ़ check के लिए पढ़ी जाती हैं।</span>
      </div>

      <div className="card col" style={{ gap: 10, padding: 16 }}>
        <span style={{ fontSize: 14, fontWeight: 700 }}>Account</span>
        <span className="small muted">{state.mode === 'cloud' ? `Signed in: ${cloud?.auth.currentUser?.email ?? 'Google account'}` : 'Prototype mode (data सिर्फ़ इस phone पर)'}</span>
        <button className="btn ghost" style={{ height: 46, fontSize: 14 }} onClick={async () => { await actions.forgotPin(); }}>Parent PIN बदलो</button>
        <span className="note">PIN बदलने के लिए दोबारा Google से sign in होगा, फिर नया PIN बनाओ।</span>
        {!leaving ? (
          <button className="btn" style={{ height: 46, fontSize: 14, background: 'transparent', color: '#FF8A8A', boxShadow: 'inset 0 0 0 2px #FF8A8A' }} onClick={() => setLeaving(true)}>Sign out</button>
        ) : (
          <div className="grid2" style={{ gap: 8 }}>
            <button className="btn ghost" style={{ height: 46, fontSize: 14 }} onClick={() => setLeaving(false)}>रहने दो</button>
            <button className="btn" style={{ height: 46, fontSize: 14, background: '#E5484D', color: '#fff' }} onClick={async () => { await actions.logout(); go('login'); }}>हाँ, sign out</button>
          </div>
        )}
      </div>
      {toast.node}
    </div>
  );
}

/** All books in the family library (any class) — used by the setup checklist. */
function useAllBooks() {
  const [n, setN] = useState<{ cls: number; contents: boolean }[] | null>(null);
  useEffect(() => {
    const uid = cloud?.auth.currentUser?.uid;
    if (!cloud || !uid) return;
    return onSnapshot(collection(cloud.db, 'families', uid, 'books'),
      (s) => setN(s.docs.map((d) => ({ cls: d.data().cls as number, contents: !!(d.data().contents as unknown[] | undefined)?.length }))),
      () => setN([]));
  }, []);
  return n;
}

const HIDE_KEY = 'bsa-setup-hidden';

/** First-run checklist on the Parent Zone home. Hides itself when everything is done (or the parent closes it). */
export function SetupChecklist() {
  const { state } = useStore();
  const books = useAllBooks();
  const [hidden, setHidden] = useState(() => { try { return localStorage.getItem(HIDE_KEY) === '1'; } catch { return false; } });
  if (state.mode !== 'cloud' || hidden || !state.children.length) return null;
  const notif = typeof Notification !== 'undefined' && Notification.permission === 'granted';
  const classes = [...new Set(state.children.map((c) => c.cls))];
  const items = [
    { done: state.children.every((c) => !!c.spoken), label: 'Teacher बच्चे का नाम कैसे बोले', to: 'timing' },
    { done: !!books && classes.every((k) => books.some((b) => b.cls === k)), label: 'हर class की book add करो', to: 'library' },
    { done: !!books && classes.every((k) => books.some((b) => b.cls === k && b.contents)), label: 'Book का Index (contents page) upload करो', to: 'library' },
    { done: state.sessions.length > 0, label: 'पहली class (Orientation) लो', to: 'who' },
    { done: notif || !state.missedAlert, label: 'इस phone पर missed-class notification चालू करो', to: 'parent' },
  ];
  const left = items.filter((i) => !i.done).length;
  if (books === null || left === 0) return null;
  const close = () => { try { localStorage.setItem(HIDE_KEY, '1'); } catch { /* private mode */ } setHidden(true); };
  return (
    <div className="card col" style={{ gap: 8, padding: 14, boxShadow: 'inset 0 0 0 2px var(--orange)' }}>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <span style={{ fontSize: 14, fontWeight: 800 }}>Setup · {items.length - left}/{items.length} ready</span>
        <button className="icon-btn" style={{ width: 34, height: 34, background: 'transparent' }} aria-label="Hide setup checklist" onClick={close}><Icon name="close" size={16} color="var(--muted)" /></button>
      </div>
      {items.map((i) => (
        <a key={i.label} href={`#/${i.to}`} className="row" style={{ gap: 10, textDecoration: 'none', color: 'inherit', minHeight: 36 }}>
          <span aria-hidden="true" style={{ width: 22, height: 22, borderRadius: 11, flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', background: i.done ? '#14A38B' : 'transparent', boxShadow: i.done ? 'none' : 'inset 0 0 0 2px var(--muted)' }}>{i.done && <Icon name="check" size={14} color="#fff" stroke={3} />}</span>
          <span className="grow" style={{ fontSize: 13, fontWeight: 600, opacity: i.done ? 0.6 : 1, textDecoration: i.done ? 'line-through' : 'none' }}>{i.label}</span>
          {!i.done && <span aria-hidden="true" className="muted">›</span>}
        </a>
      ))}
      <span className="sr-only">{left} steps left</span>
    </div>
  );
}
