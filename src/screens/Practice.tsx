import { WeeklyTestLive, ExamPrepLive } from './TestsLive';
import { useLearning } from '../learning';
import { useState } from 'react';
import { Doodles, Header, Icon, useToast } from '../components';
import { useActiveChild, useStore } from '../store';
import { go } from '../router';
import { checkCopy, classAway, nextClass, photoToBase64, type CopyResult } from '../engine';

const scoreColor = (r: number, hi = 0.8, mid = 0.6) => (r >= hi ? 'var(--ok-text)' : r >= mid ? 'var(--peach)' : 'var(--bad-text)');

export function CopyCheck() {
  const { state } = useStore();
  return state.mode === 'cloud' ? <CopyCheckLive key={state.activeChildId} /> : <CopyCheckSample />;
}

// Real copy check: photos of the notebook (1–10 pages) → the AI reads and marks each question (no grades).
const MAX_PAGES = 10;
type Page = { id: number; b64: string; url: string };

function CopyCheckLive() {
  const child = useActiveChild();
  const toast = useToast();
  const {data} = useLearning(child?.id);
  const [taskId,choose] = useState('');
  const [pages, setPages] = useState<Page[]>([]);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<CopyResult | null>(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(0);
  if (!child) { go('who'); return null; }

  const add = async (files: FileList | null) => {
    if (!files?.length) return;
    const room = MAX_PAGES - pages.length;
    if (room <= 0) { toast.show(`Ek baar mein zyada se zyada ${MAX_PAGES} pages`); return; }
    const list = Array.from(files).slice(0, room);
    if (files.length > room) toast.show(`Sirf ${MAX_PAGES} pages tak, baaki chhod diye`);
    setAdding(true);
    try {
      const made = await Promise.all(list.map(async (f, i) => ({ id: Date.now() + i, b64: await photoToBase64(f, 1280), url: URL.createObjectURL(f) })));
      setPages((p) => [...p, ...made]);
      setRes(null);
      setError('');
    } catch {
      toast.show('Photo nahi khul payi, phir se lo');
    } finally {
      setAdding(false);
    }
  };

  const remove = (id: number) => setPages((p) => p.filter((x) => { if (x.id === id) URL.revokeObjectURL(x.url); return x.id !== id; }));

  const check = async () => {
    if (!pages.length || busy) return;
    setBusy(true);
    setRes(null);
    setError('');
    try {
      const r = await checkCopy({ taskId, childId: child.id, images: pages.map((p) => p.b64) });
      setRes(r);
      setOpen(r.items.findIndex((i) => !i.correct));
    } catch (e) {
      const err = e as { code?: string; message?: string };
      const code = err.code ?? '';
      console.warn('checkCopy failed', code, err.message);
      setError(code.includes('resource-exhausted') ? 'Aaj ki limit poori ho gayi' : code.includes('not-found') ? 'Copy check abhi chalu nahi hai. Mummy/Papa ko batao.' : `Check nahi ho paya: ${err.message || code || 'photo नहीं पढ़ी जा सकी'} (${code || 'app'})`);
    } finally {
      setBusy(false);
    }
  };

  const restart = () => { choose(''); pages.forEach((p) => URL.revokeObjectURL(p.url)); setPages([]); setRes(null); setError(''); };
  const fileBtn = { fontFamily: 'var(--font)', fontSize: 14, cursor: 'pointer', height: 52, flex: 1 } as const;

  return (
    <div className="screen green" style={{ gap: 12 }}>
      {classAway.label && (
        <a href="#/classroom" onClick={() => { classAway.label = ''; classAway.back = true; }} className="row" style={{ gap: 10, padding: '10px 14px', borderRadius: 16, background: 'var(--orange)', color: 'var(--ink)', textDecoration: 'none', fontWeight: 800, fontSize: 14 }}>
          <span aria-hidden="true">←</span><span className="grow">Class par wapas · {classAway.label}</span>
        </a>
      )}
      <Header back={classAway.label ? 'classroom' : 'home'} title="Copy check" sub={`${child.name} · photo se homework check`} right={res && res.total > 0 ? <span style={{ fontSize: 13, fontWeight: 700, padding: '6px 10px', borderRadius: 10, background: '#2a5c48' }}>{res.correct} of {res.total} सही</span> : undefined} />

      {!res && !!data?.homework.some(t=>t.status!=='complete') && (
        <section className="card chalk col" style={{ gap: 8, padding: 14 }}>
          <b style={{ fontSize: 14 }}>Kaun sa kaam check karna hai?</b>
          {data.homework.filter(t=>t.status!=='complete').map(t=>(
            <button key={t.id} disabled={busy} onClick={()=>choose(taskId===t.id?'':t.id)} aria-pressed={taskId===t.id}
              className="row" style={{ gap: 10, minHeight: 48, borderRadius: 12, border: 0, padding: '8px 10px', textAlign: 'left', background: taskId===t.id ? '#FFE3CF' : '#EEF2EC', boxShadow: taskId===t.id ? 'inset 0 0 0 2px var(--orange)' : 'none', color: 'var(--green)' }}>
              <span className="pill" style={{ background: t.status==='retry' ? '#C9302C' : '#B5651D', color: '#fff', flex: 'none' }}>{t.status==='retry' ? 'Dobara' : 'Homework'}</span>
              <span className="grow" style={{ fontSize: 14 }}>{t.subject} · {t.prompt}{t.feedback ? <span style={{ display: 'block', fontSize: 12, color: '#7A4A1D' }}>{t.feedback}</span> : null}</span>
              <span aria-hidden="true">{taskId===t.id ? '✓' : ''}</span>
            </button>
          ))}
          <span className="small" style={{ color: '#3D5C4F' }}>{taskId ? 'Isi homework ki photo lo.' : 'Koi nahi chuna: school copy ki tarah check hoga.'}</span>
        </section>
      )}
      {res?.taskStatus && (
        <div className="card col" style={{ gap: 4, padding: 12, background: res.taskStatus==='complete' ? '#0E7C69' : '#7A3B12' }}>
          <b>{res.taskStatus==='complete' ? '✅ Homework complete!' : '↻ Homework abhi baaki hai'}</b>
          {res.taskStatus!=='complete' && <span className="small">Galat sawal theek karo aur poori exercise ki photo dobara bhejo.</span>}
        </div>
      )}
      {!res && (
        <>
          <div className="row" style={{ gap: 8 }}>
            <label className="btn chalk" style={{ ...fileBtn, opacity: busy || adding || pages.length >= MAX_PAGES ? 0.6 : 1 }}>
              <Icon name="camera" size={20} color="var(--orange-deep)" /> {pages.length ? 'Agla page' : 'Photo lo'}
              <input type="file" accept="image/*" capture="environment" className="sr-only" disabled={busy || adding || pages.length >= MAX_PAGES} onChange={(e) => { void add(e.target.files); e.target.value = ''; }} />
            </label>
            <label className="btn chalk" style={{ ...fileBtn, opacity: busy || adding || pages.length >= MAX_PAGES ? 0.6 : 1 }}>
              <Icon name="book" size={20} color="var(--orange-deep)" /> Gallery se
              <input type="file" accept="image/*" multiple className="sr-only" disabled={busy || adding || pages.length >= MAX_PAGES} onChange={(e) => { void add(e.target.files); e.target.value = ''; }} />
            </label>
          </div>

          {pages.length > 0 && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(84px, 1fr))', gap: 8 }}>
              {pages.map((p, i) => (
                <div key={p.id} style={{ position: 'relative', aspectRatio: '3 / 4', borderRadius: 12, overflow: 'hidden', background: '#2a5c48' }}>
                  <img src={p.url} alt={`Page ${i + 1}`} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  <span style={{ position: 'absolute', left: 6, bottom: 6, fontSize: 11, fontWeight: 800, padding: '2px 6px', borderRadius: 8, background: 'rgba(0,0,0,0.6)', color: '#fff' }}>{i + 1}</span>
                  {!busy && (
                    <button type="button" aria-label={`Page ${i + 1} hatao`} onClick={() => remove(p.id)}
                      style={{ position: 'absolute', top: 4, right: 4, width: 28, height: 28, borderRadius: '50%', border: 0, background: 'rgba(0,0,0,0.65)', color: '#fff', fontSize: 16, lineHeight: '28px' }}>×</button>
                  )}
                </div>
              ))}
            </div>
          )}

          {pages.length > 0 && (
            <button className="btn primary" disabled={busy || adding} onClick={check}>
              {busy ? `Priya Ma'am ${pages.length} ${pages.length > 1 ? 'pages' : 'page'} dekh rahi hain…` : `✓ Check karo · ${pages.length} ${pages.length > 1 ? 'pages' : 'page'}`}
            </button>
          )}
          {busy && pages.length > 3 && <span className="note">Zyada pages hain, 1–2 minute lag sakte hain.</span>}
        </>
      )}

      {error && <div role="alert" style={{ background: 'var(--peach)', color: 'var(--ink)', borderRadius: 14, padding: '10px 12px', fontSize: 13, fontWeight: 600, lineHeight: 1.4, overflowWrap: 'anywhere' }}>{error}</div>}
      {!res && !busy && <span className="note">Har page ki alag photo lo, kram se (zyada se zyada {MAX_PAGES}). Copy seedhi rakho, achhi roshni mein, poora page frame mein. Sirf copy ki photo, chehra nahi. Photos save nahi hoti, sirf result report mein jata hai.</span>}

      {res && !res.readable && <div className="card chalk">Photo saaf nahi dikhi. Copy seedhi rakhkar phir se photo lo.</div>}
      {res && res.readable && (
        <>
          {res.praise && <div className="card chalk" style={{ fontSize: 15, lineHeight: 1.45 }}>⭐ {res.praise}</div>}
          <div className="col" style={{ gap: 8 }}>
            {res.items.map((q, i) => {
              const on = i === open;
              return (
                <button key={i} type="button" aria-expanded={on} onClick={() => setOpen(on ? -1 : i)}
                  style={{ border: 0, textAlign: 'left', borderRadius: 16, padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 6, color: 'var(--chalk)', background: on ? 'var(--green-card-on)' : 'var(--green-card)', boxShadow: on ? 'inset 0 0 0 3px #FF8A57' : 'inset 0 0 0 1px rgba(255,255,255,0.12)' }}>
                  <span className="row" style={{ gap: 10, width: '100%' }}>
                    <span className="display" style={{ fontWeight: 800, fontSize: 12, color: 'var(--chalk-muted)', whiteSpace: 'nowrap' }}>{res.pages > 1 && q.page ? `P${q.page} · ` : ''}Q{i + 1}</span>
                    <span className="grow" style={{ fontSize: 14, fontWeight: 600 }}>{q.question}</span>
                    <span className="pill" style={{ background: q.correct ? '#0E7C69' : '#C9302C', color: '#fff' }}>{q.uncertain?'Retake photo':q.correct ? 'Sahi' : 'Not yet'}</span>
                  </span>
                  {on && (
                    <>
                      <span style={{ fontSize: 13 }} className="muted">Copy mein likha: <b style={{ color: 'var(--chalk)' }}>{q.childAnswer}</b></span>
                      {q.fix && <span style={{ fontSize: 13, lineHeight: 1.45, color: 'var(--peach)' }}>{q.fix}</span>}
                    </>
                  )}
                </button>
              );
            })}
          </div>
          {res.neatness && <span className="note">✍ {res.neatness}</span>}
          {(() => {
            const wrong = res.items.filter((q) => !q.uncertain && !q.correct);
            return wrong.length > 0 ? (
              <button className="btn primary" style={{ height: 52 }} onClick={() => {
                nextClass.plan = { label: `Practice · ${wrong.length} galat sawal`, mode: 'practice', focus: wrong.slice(0, 8).map((q) => `${q.question} | child wrote: ${q.childAnswer}${q.fix ? ` | correct idea: ${q.fix}` : ''}`) };
                go('classroom');
              }}>✏ Galat sawalon ki practice karo ({wrong.length})</button>
            ) : res.total > 0 ? <div className="card chalk" style={{ textAlign: 'center', fontWeight: 700 }}>🌟 Sab sahi! Bahut badhiya.</div> : null;
          })()}
          <button className="btn chalk" style={{ fontFamily: 'var(--font)', fontSize: 15 }} onClick={restart}>Nayi copy check karo</button>
        </>
      )}
      {toast.node}
    </div>
  );
}

function CopyCheckSample() {
  const [open, setOpen] = useState(1);
  const toast = useToast();
  const items = [
    { no: 'Q4', q: 'Colour ½ of the circle', written: '½', read: '½', status: 'Correct', kind: 'ok', hint: 'Well done — you did this on your own.' },
    { no: 'Q5', q: '3 out of 4 parts = ?', written: '4/3', read: '4/3', status: 'Not yet', kind: 'no', hint: 'Hint: ऊपर वाला number = कितने parts coloured हैं। Count the coloured parts first, then write it on top.' },
    { no: 'Q6', q: 'Write ¼ in words', written: 'one f…', read: 'Not clear', status: 'Show again', kind: 'blur', hint: 'साफ़ नहीं दिखा। Copy सीधी रखकर फिर से photo लो — no marks are cut for this.' },
  ];
  const look: Record<string, [string, string]> = { ok: ['#0E7C69', '✓'], no: ['#C9302C', '!'], blur: ['#B5651D', '?'] };
  const cur = items[open];
  return (
    <div className="screen green" style={{ gap: 12 }}>
      <Header back="home" title="Copy check" sub="Maths · Fractions worksheet (sample)" right={<span style={{ fontSize: 13, fontWeight: 700, padding: '6px 10px', borderRadius: 10, background: '#2a5c48' }}>1 of 3 done</span>} />
      <div className="row" style={{ gap: 8 }}>
        <button style={{ width: 54, height: 64, borderRadius: 10, border: 0, background: '#FBF8EF', boxShadow: 'inset 0 0 0 2px var(--chalk-muted)', fontWeight: 700, fontSize: 12, color: 'var(--green)' }}>P1 ✓</button>
        <button aria-current="true" style={{ width: 54, height: 64, borderRadius: 10, border: 0, background: '#FBF8EF', boxShadow: 'inset 0 0 0 3px var(--orange)', fontWeight: 700, fontSize: 12, color: 'var(--green)' }}>P2</button>
        <label style={{ flex: 1, height: 64, borderRadius: 10, boxShadow: 'inset 0 0 0 2px rgba(243,241,231,0.35)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
          <Icon name="camera" size={20} color="var(--peach)" /> Add page · camera / gallery
          <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={() => toast.show('Page added (prototype: the AI check comes in the working app)')} />
        </label>
      </div>
      <div style={{ height: 236, borderRadius: 14, background: '#FBF8EF', backgroundImage: 'repeating-linear-gradient(to bottom, transparent 0, transparent 33px, #C7D6EE 33px, #C7D6EE 34px)', boxShadow: '0 6px 0 rgba(0,0,0,0.25)', position: 'relative', padding: '14px 16px 0 52px', color: '#1F2A6B', overflow: 'hidden' }}>
        <span aria-hidden="true" style={{ position: 'absolute', left: 40, top: 0, bottom: 0, width: 2, background: '#E8A0A0' }} />
        {items.map((q) => (
          <div key={q.no} style={{ height: 68, display: 'flex', alignItems: 'center', position: 'relative' }}>
            <span style={{ position: 'absolute', left: -44, width: 28, height: 28, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', font: '800 13px var(--font)', background: look[q.kind][0], color: '#fff' }}>{look[q.kind][1]}</span>
            <span className="serif" style={{ fontSize: 24, filter: q.kind === 'blur' ? 'blur(1.6px)' : 'none' }}>{q.written}</span>
          </div>
        ))}
      </div>
      <div className="col" style={{ gap: 8 }}>
        {items.map((q, i) => {
          const on = i === open;
          return (
            <button key={q.no} type="button" aria-expanded={on} onClick={() => setOpen(i)}
              style={{ border: 0, textAlign: 'left', borderRadius: 16, padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 6, color: 'var(--chalk)', background: on ? 'var(--green-card-on)' : 'var(--green-card)', boxShadow: on ? 'inset 0 0 0 3px #FF8A57' : 'inset 0 0 0 1px rgba(255,255,255,0.12)' }}>
              <span className="row" style={{ gap: 10, width: '100%' }}>
                <span className="display" style={{ fontWeight: 800, fontSize: 12, color: 'var(--chalk-muted)' }}>{q.no}</span>
                <span className="grow" style={{ fontSize: 14, fontWeight: 600 }}>{q.q}</span>
                <span className="pill" style={{ background: look[q.kind][0], color: '#fff' }}>{q.status}</span>
              </span>
              {on && (
                <>
                  <span style={{ fontSize: 13 }} className="muted">Read from copy: <b style={{ color: 'var(--chalk)' }}>{q.read}</b></span>
                  <span style={{ fontSize: 13, lineHeight: 1.45, color: 'var(--peach)' }}>{q.hint}</span>
                </>
              )}
            </button>
          );
        })}
      </div>
      <div className="row spacer" style={{ gap: 10 }}>
        <button className="btn chalk" style={{ fontFamily: 'var(--font)', fontSize: 14 }} onClick={() => setOpen((open + 1) % items.length)}>{cur.kind === 'blur' ? 'Retake photo' : 'Next question'}</button>
        <a href="#/classroom" className="btn primary" style={{ fontSize: 14 }}>Try it again</a>
      </div>
      {toast.node}
    </div>
  );
}

export function WeeklyTests() {
  const { state } = useStore();
  return state.mode === 'cloud' ? <WeeklyTestLive /> : <WeeklyTestsSample />;
}

function WeeklyTestsSample() {
  const [day, setDay] = useState(0);
  const plan = [
    { dow: 'Mon', title: 'Maths test', mark: '+−', color: '#FF6B2C', detail: 'Chapters from this week’s class. Teacher reads each question aloud; write on your copy, then show the photo.', tags: ['10 questions', '15 min', 'No hints'], test: true },
    { dow: 'Tue', title: 'English test', mark: 'En', color: '#3445E6', detail: 'Spellings and this week’s grammar. Speak or write your answers.', tags: ['10 questions', '15 min'], test: true },
    { dow: 'Wed', title: 'हिंदी test', mark: 'हि', color: '#D63F7A', detail: 'इस हफ़्ते का पाठ और व्याकरण। Questions हिंदी में होंगे।', tags: ['10 questions', '15 min'], test: true },
    { dow: 'Thu', title: 'Science test', mark: 'Sc', color: '#0E7C69', detail: 'This week’s chapter. Picture questions plus short answers.', tags: ['10 questions', '15 min'], test: true },
    { dow: 'Fri', title: 'ICT test', mark: '</>', color: '#3445E6', detail: 'Computer basics from this week’s ICT lesson.', tags: ['8 questions', '10 min'], test: true },
    { dow: 'Sat', title: 'Revision mix', mark: '★', color: '#9B4DFF', detail: 'Short mixed quiz from the whole week. Mistakes go to “My mistakes”.', tags: ['10 questions', '15 min'], test: true },
    { dow: 'Sun', title: 'Weekly off', mark: '—', color: '#7E9488', detail: 'Rest day. The week’s report goes to parents tonight.', tags: ['Day off'], test: false },
  ];
  const p = plan[day];
  const results: [string, number, number][] = [['Maths', 8, 10], ['English', 7, 10], ['हिंदी', 9, 10], ['Science', 6, 10], ['ICT', 8, 8]];
  return (
    <div className="screen green">
      <Doodles opacity={0.1} />
      <Header back="home" title="Weekly tests" sub="One subject a day · after class" />
      <div role="tablist" aria-label="Days this week" style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 5 }}>
        {plan.map((d, i) => {
          const on = i === day;
          return (
            <button key={d.dow} role="tab" aria-selected={on} onClick={() => setDay(i)}
              style={{ height: 64, borderRadius: 14, border: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6, background: on ? 'var(--orange)' : 'var(--green-card)', color: on ? 'var(--ink)' : 'var(--chalk)', boxShadow: on ? '0 4px 0 var(--orange-deep)' : 'inset 0 0 0 1px rgba(255,255,255,0.12)' }}>
              <span style={{ fontSize: 12, fontWeight: 700 }}>{d.dow}</span>
              <span style={{ width: 22, height: 6, borderRadius: 3, background: d.test ? (on ? 'var(--ink)' : d.color) : 'transparent' }} />
            </button>
          );
        })}
      </div>
      <div className="card chalk col" style={{ gap: 12, padding: 18 }}>
        <div className="row">
          <span className="avatar" style={{ width: 52, height: 52, background: p.color, fontSize: 17 }}>{p.mark}</span>
          <div className="col" style={{ gap: 2 }}>
            <span className="display" style={{ fontSize: 18, fontWeight: 800 }}>{p.title}</span>
            <span style={{ fontSize: 13, color: '#3D5C4F' }}>{p.test ? `${p.dow} · right after class` : p.dow}</span>
          </div>
        </div>
        <span style={{ fontSize: 14, lineHeight: 1.5 }}>{p.detail}</span>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>{p.tags.map((t) => <span key={t} style={{ fontSize: 12, fontWeight: 700, padding: '5px 10px', borderRadius: 999, background: '#DDE6DF' }}>{t}</span>)}</div>
        <a href="#/classroom" className="btn" style={{ height: 50, background: p.test ? 'var(--green)' : '#DDE6DF', color: p.test ? 'var(--chalk)' : '#3D5C4F', fontSize: 14 }}>{p.test ? 'Opens after class' : 'Nothing to do today'}</a>
      </div>
      <div className="card col" style={{ gap: 8 }}>
        <span style={{ fontSize: 14, fontWeight: 700 }}>Last week’s scores <span className="small muted">(sample)</span></span>
        {results.map(([n, s, t]) => (
          <div key={n} className="row" style={{ gap: 10, height: 30 }}>
            <span style={{ width: 76, fontSize: 13, fontWeight: 600 }}>{n}</span>
            <span className="bar"><span style={{ width: `${(s / t) * 100}%`, background: scoreColor(s / t) }} /></span>
            <span className="display" style={{ width: 44, textAlign: 'right', fontWeight: 800, fontSize: 13 }}>{s}/{t}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ExamPrep() {
  const { state } = useStore();
  return state.mode === 'cloud' ? <ExamPrepLive /> : <ExamPrepSample />;
}

function ExamPrepSample() {
  const [mode, setMode] = useState(0);
  const panels = [
    { label: 'Revise', kicker: 'Today’s revision · 20 min', title: 'Weakest first: Science, then Maths', steps: ['Science · quick recap of this term', 'Maths · 5 fraction questions', 'Redo 2 old mistakes'], cta: 'Start revision' },
    { label: 'Mock test', kicker: 'Full mock test · 30 min', title: 'Like the real exam, no hints', steps: ['Mixed questions from chapters done so far', 'Write on copy, show photo at the end', 'Teacher checks and explains mistakes'], cta: 'Start mock test' },
    { label: 'My mistakes', kicker: '12 mistakes saved (sample)', title: 'Fix them once, then they disappear', steps: ['Maths · 4/3 written for ¾', 'English · plural of “child”', 'हिंदी · सर्वनाम पहचानना'], cta: 'Practise mistakes' },
  ];
  const p = panels[mode];
  const ready: [string, number, number][] = [['Maths', 7, 11], ['English', 8, 10], ['हिंदी', 6, 9], ['Science', 4, 10], ['ICT', 5, 6]];
  return (
    <div className="screen green">
      <Doodles opacity={0.1} />
      <Header back="home" title="Exam prep" />
      <div className="card hot row" style={{ gap: 16, padding: '16px 18px', position: 'relative', overflow: 'hidden' }}>
        <span aria-hidden="true" style={{ position: 'absolute', width: 130, height: 130, borderRadius: '50%', background: 'var(--orange-soft)', right: -30, top: -40 }} />
        <span className="col" style={{ alignItems: 'center', gap: 2, lineHeight: 1, position: 'relative' }}>
          <span className="display" style={{ fontWeight: 900, fontSize: 40, color: '#fff', textShadow: '2px 2px 0 var(--blue-deep)' }}>42</span>
          <span style={{ fontSize: 12, fontWeight: 700 }}>days left</span>
        </span>
        <span className="col" style={{ gap: 4, position: 'relative' }}>
          <span className="display" style={{ fontSize: 16, fontWeight: 800 }}>Term II exams</span>
          <span style={{ fontSize: 13, fontWeight: 600, color: '#3A1A0A' }}>Date set by parent (sample)</span>
        </span>
      </div>
      <div className="grid3" role="tablist" aria-label="Prep mode" style={{ gap: 8 }}>
        {panels.map((m, i) => (
          <button key={m.label} role="tab" aria-selected={i === mode} onClick={() => setMode(i)}
            style={{ height: 42, borderRadius: 14, border: 0, fontSize: 13, fontWeight: 700, background: i === mode ? 'var(--chalk)' : 'var(--green-card)', color: i === mode ? 'var(--green)' : 'var(--chalk)', boxShadow: i === mode ? '0 4px 0 #a9b8ae' : 'inset 0 0 0 1px rgba(255,255,255,0.14)' }}>{m.label}</button>
        ))}
      </div>
      <div className="card chalk col" style={{ gap: 10 }}>
        <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--orange-deep)' }}>{p.kicker}</span>
        <span className="display" style={{ fontSize: 16, fontWeight: 800, lineHeight: 1.3 }}>{p.title}</span>
        {p.steps.map((s, i) => (
          <div key={s} className="row" style={{ gap: 10, fontSize: 14 }}>
            <span style={{ width: 24, height: 24, borderRadius: 8, background: 'var(--green)', color: 'var(--chalk)', display: 'flex', alignItems: 'center', justifyContent: 'center', font: '800 11px var(--display)', flex: 'none' }}>{i + 1}</span>{s}
          </div>
        ))}
        <a href="#/classroom" className="btn primary" style={{ height: 50, fontSize: 14, marginTop: 4 }}>{p.cta}</a>
      </div>
      <div className="card col" style={{ gap: 6 }}>
        <span style={{ fontSize: 14, fontWeight: 700 }}>How ready am I? <span className="small muted">(sample)</span></span>
        {ready.map(([n, d, t]) => (
          <div key={n} className="row" style={{ gap: 10, height: 30 }}>
            <span style={{ width: 70, fontSize: 13, fontWeight: 600 }}>{n}</span>
            <span className="bar"><span style={{ width: `${(d / t) * 100}%`, background: scoreColor(d / t, 0.75, 0.5) }} /></span>
            <span className="small muted" style={{ width: 64, textAlign: 'right' }}>{d}/{t} ch.</span>
          </div>
        ))}
      </div>
    </div>
  );
}
