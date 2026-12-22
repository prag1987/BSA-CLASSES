// The live AI class (cloud mode): the teaching engine runs the lesson turn by turn.
// The first class for a child is an orientation class (the server decides from past lessons).
import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { Icon, LoadError, LogoLoader, PinModal, parentLock, useToast } from '../components';
import { go } from '../router';
import { cloud, useActiveChild, useStore, todayISO, classesOn } from '../store';
import { PhoneSnapSheet, isDesktop, type SnapPurpose } from './PhoneSnap';
import { noVoice, onSpeaking, onVoiceEnded, sayText, stopVoice } from '../voice';
import { checkCopy, classAway, recoverClass, type SavedClass, endClass, hasLessons, photoToBase64, teacherTurn, nextClass, type ClassExtras, type TeacherTurn, type Turn } from '../engine';
import { useBooks, useChapters, chapterReady, type ChapterDoc } from '../library';
import { BriefProgress } from './BriefProgress';
import { BookPage } from './BookPage';
import { BookList } from './BookList';

type Rec = { start(): void; stop(): void; abort(): void; lang: string; interimResults: boolean; continuous?: boolean; onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal?: boolean }> }) => void) | null; onend: (() => void) | null; onerror: ((e: { error?: string }) => void) | null };
const SpeechRec = (window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec }).SpeechRecognition
  ?? (window as unknown as { webkitSpeechRecognition?: new () => Rec }).webkitSpeechRecognition;

type Plan = ClassExtras & { bookId?: string; chapterId?: string; label: string };

// Before class: pick today's subject (book) and chapter. A child's very first class is always the orientation.
export function AiClass({ onUnavailable }: { onUnavailable: (reason: string) => void }) {
  const child = useActiveChild();
  return <ChildClass key={JSON.stringify([cloud?.auth.currentUser?.uid, child?.id])} onUnavailable={onUnavailable} />;
}
function ChildClass({ onUnavailable }: { onUnavailable: (reason: string) => void }) {
  const child = useActiveChild();
  const [saved, setSaved] = useState<SavedClass | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [first, setFirst] = useState<boolean | null>(null);
  const [plan, setPlan] = useState<Plan | null>(null);
  useEffect(() => {
    if (!child) return;
    let cancelled = false;
    void Promise.all([recoverClass(child.id),hasLessons(child.id)]).then(([old,has])=>{
      if (cancelled) return;
      setFirst(!has);
      const asked = nextClass.plan; nextClass.plan = null;
      const back = classAway.back; classAway.back = false;
      if (old) { setSaved(old); if (back) setPlan({ label: old.label, bookId: old.bookId, chapterId: old.chapterId }); }
      else if (!has) setPlan({label:'Pehli class · Orientation'});
      else if (asked) setPlan(asked);
    }).catch(()=>{if (!cancelled) setLoadError(true);});
    return ()=>{cancelled=true;};
  }, [child?.id]);
  if (!child) { go('who'); return null; }
  if (loadError) return (
    <div className="screen green" style={{ background: 'var(--green-deep)', justifyContent: 'center', gap: 14, textAlign: 'center' }}>
      <span aria-hidden="true" style={{ fontSize: 44 }}>📶</span>
      <h2 style={{ fontSize: 20 }}>Class nahi khul payi</h2>
      <p role="alert" style={{ margin: 0, lineHeight: 1.5 }}>Internet check karo aur phir try karo.</p>
      <button className="btn primary" onClick={() => location.reload()}>↻ Phir try karo</button>
      <button className="btn chalk" onClick={() => go('home')}>Home</button>
    </div>
  );
  if (saved && !plan) {
    const mins = Math.floor(saved.seconds / 60);
    const goal = Math.max(mins, 30);
    const last = (saved.turn.text || saved.turn.say || '').slice(0, 180);
    return (
      <div className="screen green" style={{ background: 'var(--green-deep)', justifyContent: 'center', alignItems: 'center' }}>
        <div style={{ width: '100%', maxWidth: 520, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="row" style={{ gap: 12 }}>
            <span aria-hidden="true" style={{ width: 52, height: 52, borderRadius: 16, background: 'var(--orange)', color: 'var(--ink)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 26, flex: 'none' }}>👩‍🏫</span>
            <span className="col" style={{ gap: 2 }}>
              <span style={{ fontSize: 13, fontWeight: 800, color: 'var(--peach)', letterSpacing: '0.04em', textTransform: 'uppercase' }}>Adhoori class</span>
              <span className="display" style={{ fontSize: 22, fontWeight: 900, lineHeight: 1.2 }}>{saved.label}</span>
            </span>
          </div>
          <div style={{ background: '#2B5F48', borderRadius: 18, boxShadow: '0 0 0 6px #8A5A33, 0 0 0 8px #6B4224', margin: '6px 4px', padding: '18px 16px', display: 'flex', flexDirection: 'column', gap: 10 }}>
            <span className="serif" style={{ fontSize: 18, opacity: 0.85 }}>Priya Ma'am ne poochha tha…</span>
            {last && <span style={{ fontSize: 18, fontWeight: 600, lineHeight: 1.45 }}>“{last}”</span>}
          </div>
          <div className="col" style={{ gap: 6 }}>
            <div className="row" style={{ justifyContent: 'space-between', fontSize: 13, fontWeight: 700 }}>
              <span>{child.name} · {mins} min ho chuke</span><span className="muted">{goal} min ki class</span>
            </div>
            <span style={{ height: 8, borderRadius: 4, background: 'rgba(255,255,255,0.12)', overflow: 'hidden' }}>
              <span style={{ display: 'block', height: '100%', width: `${Math.min(100, (mins / goal) * 100)}%`, background: 'var(--orange)' }} />
            </span>
          </div>
          <div className="resume-actions" style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 10 }}>
            <button className="btn primary" style={{ height: 58 }} onClick={() => setPlan({ label: saved.label, bookId: saved.bookId, chapterId: saved.chapterId })}>▶ Wahi class jaari rakho</button>
            <button className="btn chalk" style={{ height: 50 }} onClick={() => go('home')}>Home</button>
          </div>
        </div>
      </div>
    );
  }
  if (plan) return <AiClassRun saved={saved} plan={plan} onUnavailable={onUnavailable} />;
  if (first === null) return <LogoLoader text="Class taiyaar ho rahi hai…" />;
  return <LessonPicker childId={child.id} cls={child.cls} name={child.name} onPick={setPlan} />;
}

function LessonPicker({ childId, cls, name, onPick, onClose }: { childId: string; cls: number; name: string; onPick: (p: Plan) => void; onClose?: () => void }) {
  const books = useBooks(cls);
  const [bookId, setBookId] = useState<string | null>(null);
  const chapters = useChapters(bookId);
  const book = books?.find((b) => b.id === bookId);
  const tile = { minHeight: 54, borderRadius: 16, border: 0, background: '#24533F', color: 'var(--chalk)', padding: '10px 14px', textAlign: 'left', display: 'flex', alignItems: 'center', gap: 10, fontSize: 15, fontWeight: 600 } as const;
  return (
    <div className="screen green" style={{ background: 'var(--green-deep)', gap: 12, ...(onClose ? { position: 'fixed', inset: 0, zIndex: 60, overflowY: 'auto' } : {}) }} role={onClose ? 'dialog' : undefined} aria-modal={onClose ? true : undefined}>
      <div className="row" style={{ gap: 10 }}>
        <button className="icon-btn" aria-label="Back" onClick={() => (bookId ? setBookId(null) : onClose ? onClose() : go('home'))} style={{ background: '#24533F', color: 'var(--chalk)' }}>‹</button>
        <div className="col" style={{ gap: 2 }}>
          <span className="display" style={{ fontSize: 18, fontWeight: 800 }}>{bookId ? 'Kaun sa chapter?' : onClose ? 'Book ya chapter badlo' : 'Aaj kya padhenge?'}</span>
          <span className="small muted">{name} · Class {cls}{book ? ` · ${book.subject}` : ''}</span>
        </div>
      </div>

      {!bookId && (
        <>
          {books === undefined ? <LoadError what="Books" /> : books === null ? <span className="muted">Loading…</span> : books.length === 0 ? (
            <span className="note">Abhi Class {cls} ki koi book nahi hai. Mummy/Papa se Parent Zone → Books mein book add karwao. Tab tak Priya Ma'am khud topic chunengi.</span>
          ) : (
            <BookList childId={childId} books={books} tileStyle={tile} onOpen={(b) => setBookId(b.id)} />
          )}
          {!onClose && <button className="btn chalk" style={{ fontFamily: 'var(--font)', fontSize: 15 }} onClick={() => onPick({ label: 'Class' })}>Priya Ma'am khud chunein</button>}
        </>
      )}

      {bookId && (
        chapters === undefined ? <p role="alert">Chapters nahi khul paye. Internet check karo.</p> : chapters === null ? <span className="muted">Loading…</span> : (() => {
          const rows = [
            ...chapters.map((c) => ({ no: c.no, title: c.title, pages: c.files.length, id: c.id as string | undefined, ready: chapterReady(c), ch: c as ChapterDoc | undefined })),
            ...(book?.contents ?? []).filter((e) => !chapters.some((c) => c.no === e.no)).map((e) => ({ no: e.no, title: e.title, pages: 0, id: undefined, ready: false, ch: undefined as ChapterDoc | undefined })),
          ].sort((a, b) => a.no - b.no);
          return rows.length === 0 ? (
            <>
              <span className="note">Is book ka Index ya chapter abhi upload nahi hua. Mummy/Papa se Parent Zone → Books mein Index ki photo add karwao.</span>
              <button className="btn chalk" style={{ fontFamily: 'var(--font)', fontSize: 15 }} onClick={() => onPick({ label: book?.subject ?? 'Class' })}>Phir bhi {book?.subject} padho</button>
            </>
          ) : (
            <div className="col tile-grid" style={{ gap: 8 }}>
              {rows.map((c) => (
                <button key={c.no} style={{ ...tile, opacity: c.id && !c.ready ? 0.65 : 1 }} disabled={!!c.id && !c.ready} onClick={() => onPick(c.id ? { bookId, chapterId: c.id, label: `${book?.subject ?? ''} · Ch ${c.no}: ${c.title}` } : { bookId, contentsNo: c.no, label: `${book?.subject ?? ''} · Ch ${c.no}: ${c.title}` })}>
                  <span className="display" style={{ width: 48, flex: 'none', color: 'var(--peach)', fontWeight: 800, fontSize: 13 }}>Ch {c.no}</span>
                  <span className="grow">{c.title}</span>
                  {c.ch ? <BriefProgress ch={c.ch} /> : <span className="small muted">Index only</span>}
                </button>
              ))}
              <span className="small muted">"Checking the book" wale chapters Priya Ma'am ke padhne ke baad khulenge. "Index only": Ma'am ke paas sirf naam hai, woh book ka page camera se dikhane ko kahengi.</span>
            </div>
          );
        })()
      )}
    </div>
  );
}

function AiClassRun({ onUnavailable, plan, saved }: { saved: SavedClass | null; onUnavailable: (reason: string) => void; plan: Plan }) {
  const child = useActiveChild();
  const { state } = useStore();
  const [sessionId] = useState(() => saved?.sessionId ?? crypto.randomUUID());
  const revision = useRef(saved?.revision ?? 0);
  const active = useRef(false);
  const closing = useRef(false);
  const toast = useToast();
  const hindi = state.family?.lang !== 'en';
  const voiceLang = hindi ? 'hi-IN' : 'en-IN';

  const [history, setHistory] = useState<Turn[]>(saved?.history ?? []);
  const [turn, setTurn] = useState<TeacherTurn | null>(saved?.turn ?? null);
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [typing, setTyping] = useState(false);
  const [micMessage, setMicMessage] = useState('');
  const [stars, setStars] = useState(0);
  const [autoPending, setAutoPending] = useState(false);
  const [draft, setDraft] = useState('');
  const [heard, setHeard] = useState('');
  // A spoken answer waits 1.5 seconds before it is sent, so a child who fumbles ("5… nahi, 15") can add to it or fix it.
  const [pending, setPending] = useState('');
  const pendingTimer = useRef<number | undefined>(undefined);
  // The question being asked right now. If the board still shows an older sum (its numbers differ), put this question on the board too.
  const askNow = (() => {
    if (!turn || turn.showPage) return '';
    const qs = (turn.text ?? '').split(/(?<=[.!?])\s+/).map((q) => q.trim()).filter((q) => q.endsWith('?'));
    const q = (qs[qs.length - 1] ?? '').replace(/^(ab|aur|achha|accha|now|ok|okay|so)[,\s]+/i, '').trim();
    if (!q) return '';
    const nums = q.match(/\d+(?:\.\d+)?/g) ?? [];
    const onBoard = turn.board.lines.join(' ');
    if (!nums.length) return /\?/.test(onBoard) ? '' : q.length <= 70 ? q : '';
    return nums.every((n) => onBoard.includes(n)) ? '' : q;
  })();
  // What the board shows: the key fact, then the question being asked right now (an older sum is wiped off).
  const boardLines = !turn ? [] : askNow
    ? [...turn.board.lines.filter((l) => !/\?/.test(l)).slice(0, 1), askNow]
    : turn.board.lines.slice(0, 2);
  const [paused, setPaused] = useState(false);
  const [secs, setSecs] = useState(saved?.seconds ?? 0);
  const [saving, setSaving] = useState(false);
  const [speaking, setSpeakingState] = useState(false);
  const [startError, setStartError] = useState('');
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [confirmCopy, setConfirmCopy] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [more, setMore] = useState(false);
  const [booksPin, setBooksPin] = useState(false);
  // Notebook work: questions to solve in the copy, a countdown, then a photo of the copy is checked.
  const [work, setWork] = useState<{ questions: string[]; left: number; extra: number; checking: boolean; dictation?: boolean } | null>(null);
  const copyInput = useRef<HTMLInputElement | null>(null);
  const workRef = useRef(false);
  const [snap, setSnap] = useState<SnapPurpose | null>(null);
  // Photo: on a phone/tablet open the camera; on a laptop show the QR so a phone takes the photo.
  const askPhoto = (purpose: SnapPurpose) => {
    stopVoice(); window.clearTimeout(autoListenTimer.current); setAutoPending(false);
    if (isDesktop()) setSnap(purpose);
    else (purpose === 'copy' ? copyInput : cameraInput).current?.click();
  };
  const sendTeacherPhoto = async (f: File) => {
    try { await step('reply', undefined, await photoToBase64(f)); } catch { toast.show('Photo nahi khul payi, phir se lo'); }
  };
  const turnRef = useRef<TeacherTurn | null>(null);
  turnRef.current = turn;
  // Read aloud: the child reads the lines; what the mic hears goes back to Ma'am to correct.
  const [reading, setReading] = useState<{ text: string; heard: string; on: boolean } | null>(null);
  const readRec = useRef<Rec | null>(null);
  useEffect(() => { workRef.current = !!work; }, [work]);
  const timeUp = work?.left === 0;
  useEffect(() => { if (timeUp) sayText(hindi ? 'Time ho gaya! Jitna hua, copy ki photo bhejo.' : 'Time is up! Send a photo of what you have done.', voiceLang); }, [timeUp]); // eslint-disable-line react-hooks/exhaustive-deps
  const [confirmRestart, setConfirmRestart] = useState(false);
  const cameraInput = useRef<HTMLInputElement | null>(null);
  const [label, setLabel] = useState(plan.label);
  const [cur, setCur] = useState({ bookId: plan.bookId ?? '', chapterId: plan.chapterId ?? '' });
  useEffect(() => onSpeaking(setSpeakingState), []);
  const rec = useRef<Rec | null>(null);
  const listenTimer = useRef<number | undefined>(undefined);
  const autoListenTimer = useRef<number | undefined>(undefined);
  const started = useRef(false);

  useEffect(() => {
    if (paused || saving) return;
    const t = setInterval(() => {
      if (!navigator.onLine) return;
      setSecs((s) => s + 1);
      setWork((w) => (w && !w.checking && w.left > 0 ? { ...w, left: w.left - 1 } : w));
    }, 1000);
    return () => clearInterval(t);
  }, [paused, saving]);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      window.clearTimeout(listenTimer.current);
      window.clearTimeout(autoListenTimer.current);
      stopVoice();
      rec.current?.abort();
    };
  }, []);

  // One teacher turn: send what the child said/showed, show and speak the reply.
  const step = async (action: 'start' | 'reply', message?: string, image?: string, help=false, switchTo?: { bookId: string; chapterId?: string; contentsNo?: number; label: string }) => {
    if (!active.current || closing.current || !child || busy || paused) return;
    setBusy(true);
    if (action === 'start') setStartError('');
    stopVoice();
    setHeard(message ?? '');
    const sent: Turn[] = message ? [...history, { role: 'child', text: message }] : image ? [...history, { role: 'child', text: '(Book ka page dikhaya)' }] : history;
    try {
      const t = await teacherTurn({ action, help, protocol:2, revision:revision.current, seconds:secs, label:label, sessionId, childId: child.id, history, message, image, switchTo, bookId: plan.bookId, chapterId: plan.chapterId, mode: plan.mode, contentsNo: plan.contentsNo, focus: plan.focus, chapterIds: plan.chapterIds });
      if (!active.current || closing.current) return;
      if (!t.revision) throw new Error('Update teaching backend first');
      revision.current = t.revision;
      if (t.notebook?.questions.length) setWork({ questions: t.notebook.questions, left: t.notebook.minutes * 60, extra: 0, checking: false });
      else if (t.dictation?.length) setWork({ questions: t.dictation, left: Math.max(3, t.dictation.length) * 60, extra: 0, checking: false, dictation: true });
      setReading(t.readAloud ? { text: t.readAloud, heard: '', on: false } : null);
      if (switchTo) { setLabel(switchTo.label); setCur({ bookId: switchTo.bookId, chapterId: switchTo.chapterId ?? '' }); }
      setTurn(t);
      if (t.stars) setStars((n) => n + (t.stars ?? 0));
      setHistory([...sent, { role: 'teacher', text: t.say }]);
      if (t.say) void sayText(t.say, voiceLang); else noVoice();
    } catch (e) {
      if (!active.current) return;
      const err = e as { code?: string; message?: string };
      const code = err.code ?? '';
      console.warn('teach failed', code, err.message);
      if (code.includes('aborted')) location.reload();
      else if (action === 'start') setStartError(code.includes('resource-exhausted') ? 'Aaj ki class limit poori ho gayi. Kal phir milte hain!' : code.includes('unavailable') || code.includes('deadline') || code.includes('internal') ? 'Teacher tak pahunch nahi paye. Internet check karo aur phir try karo.' : err.message && code.includes('failed-precondition') ? err.message : 'Class shuru nahi ho payi. Thodi der baad phir try karo.');
      else toast.show(code.includes('resource-exhausted') ? 'Aaj ki class limit poori ho gayi' : err.message && code.includes('failed-precondition') ? err.message : 'Priya Ma\'am tak pahunch nahi paye. Internet dekho aur phir try karo.');
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (started.current || !child) return;
    started.current = true;
    if (!saved) void step('start');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [child]);

  if (!child) { go('who'); return null; }

  const startReading = () => {
    if (!SpeechRec || !reading) { setTyping(true); return; }
    stopVoice(); window.clearTimeout(autoListenTimer.current); setAutoPending(false);
    const r = new SpeechRec();
    r.lang = /hindi|हिंदी|हिन्दी/i.test(label) || /[\u0900-\u097F]/.test(reading.text) ? 'hi-IN' : 'en-IN';
    r.continuous = true; r.interimResults = true;
    let finalText = '';
    r.onresult = (e) => {
      let interim = '';
      for (let k = e.resultIndex; k < e.results.length; k++) {
        const t = e.results[k][0]?.transcript ?? '';
        if (e.results[k].isFinal) finalText += ' ' + t; else interim += ' ' + t;
      }
      setReading((x) => (x ? { ...x, heard: (finalText + interim).trim() } : x));
    };
    r.onend = () => setReading((x) => (x ? { ...x, on: false } : x));
    r.onerror = () => setReading((x) => (x ? { ...x, on: false } : x));
    readRec.current = r;
    try { r.start(); setReading({ ...reading, heard: '', on: true }); window.setTimeout(() => { try { r.stop(); } catch { /* stopped */ } }, 45000); }
    catch { setMicMessage('Mic shuru nahi hua. Phir try karo.'); }
  };
  const finishReading = () => {
    try { readRec.current?.stop(); } catch { /* stopped */ }
    const heardText = reading?.heard.trim();
    setReading(null);
    void step('reply', heardText ? `(Read aloud: "${heardText}")` : '(Read aloud: mic ne kuch nahi suna)');
  };


  const listen = () => {
    window.clearTimeout(autoListenTimer.current);
    setAutoPending(false);
    if (!SpeechRec) { setTyping(true); setMicMessage('Is browser mein voice input nahi hai. Type karke jawab do.'); return; }
    if (listening) { rec.current?.stop(); return; }
    stopVoice();
    // First time on a computer or phone: the browser asks for the mic. Say what to press.
    void navigator.permissions?.query({ name: 'microphone' as PermissionName }).then((p) => {
      if (p.state === 'prompt') setMicMessage('Browser mic ki permission maangega: "Allow" dabao, taaki Ma\'am aapki baat sun sakein.');
    }).catch(() => undefined);
    const r = new SpeechRec();
    // English-medium child: listen in Indian English (Hindi words come out in Roman letters, which the teacher understands).
    // Hindi-medium child, or a Hindi lesson: listen in Hindi.
    r.lang = /hindi/i.test(child?.medium ?? '') || /hindi|हिंदी|हिन्दी/i.test(label) ? 'hi-IN' : 'en-IN';
    // One mic session = one answer. The mic waits up to 30 seconds for the child to start; once they
    // speak, it waits 1.5 seconds of quiet (so "5… nahi 15" stays one answer), then sends.
    r.continuous = true;
    r.interimResults = true;
    let heardText = '';
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      window.clearTimeout(pendingTimer.current);
      window.clearTimeout(listenTimer.current);
      try { r.stop(); } catch { /* stopped */ }
      setListening(false);
      const text = heardText.trim();
      setPending('');
      if (text) void step('reply', text);
      else setMicMessage((m) => m || 'Kuch sunai nahi diya. Mic dabakar phir bolo, ya Type karo.');
    };
    r.onresult = (e) => {
      setMicMessage('');
      // Some browsers repeat the words they already sent: keep one clean line.
      let finals = '';
      let interim = '';
      for (let k = 0; k < e.results.length; k++) {
        const t = (e.results[k][0]?.transcript ?? '').trim();
        if (!t) continue;
        if (e.results[k].isFinal) {
          if (t.toLowerCase().startsWith(finals.toLowerCase())) finals = t;
          else if (!finals.toLowerCase().includes(t.toLowerCase())) finals = `${finals} ${t}`.trim();
        } else interim = t;
      }
      heardText = interim && !interim.toLowerCase().startsWith(finals.toLowerCase()) ? `${finals} ${interim}`.trim() : (interim || finals);
      setPending(heardText);
      window.clearTimeout(listenTimer.current);
      window.clearTimeout(pendingTimer.current);
      pendingTimer.current = window.setTimeout(finish, interim ? 2500 : 1500);
    };
    r.onend = () => { if (!finished) finish(); };
    r.onerror = (e) => {
      const code = e?.error ?? '';
      if (code === 'no-speech' && !finished && !heardText) {
        // Chrome gives up after a few quiet seconds: keep listening until 30 seconds are up.
        return;
      }
      finished = true;
      window.clearTimeout(listenTimer.current); window.clearTimeout(pendingTimer.current);
      setListening(false); setPending('');
      if (code === 'not-allowed' || code === 'service-not-allowed') { setTyping(true); setMicMessage('Mic ki permission nahi mili. Browser settings mein Microphone "Allow" karo. Tab tak Type karke jawab do.'); }
      else if (code === 'network') { setTyping(true); setMicMessage('Voice ke liye internet chahiye. Type karke jawab do.'); }
      else if (code !== 'aborted') setMicMessage('Mic nahi chala. Mic dabakar phir try karo, ya Type karo.');
    };
    rec.current = r;
    setListening(true);
    setMicMessage('');
    setPending('');
    const startedAt = Date.now();
    const begin = () => { try { r.start(); } catch { /* already running */ } };
    // When Chrome stops early on silence, start again until 30 seconds have passed without a word.
    r.onend = () => {
      if (finished) return;
      if (!heardText && Date.now() - startedAt < 30000) { begin(); return; }
      finish();
    };
    try { r.start(); } catch { setListening(false); setMicMessage('Mic shuru nahi hua. Mic dabakar phir try karo.'); return; }
    window.clearTimeout(listenTimer.current);
    listenTimer.current = window.setTimeout(finish, 30000);
  };

  useEffect(() => {
    const unsubscribe = onVoiceEnded(() => {
      window.clearTimeout(autoListenTimer.current);
      if (paused || busy || saving || listening || typing || closing.current || workRef.current) return;
      // A reading card or the books card has its own buttons: don't open the answer mic over them.
      if (turnRef.current?.readAloud || turnRef.current?.askBooks) return;
      // The child asked for time ("ruko, 2 minute"): don't open the mic; they press it when ready.
      if (turnRef.current?.wait) { setMicMessage('Apna time lo. Jab ready ho, mic dabakar bolo.'); return; }
      setAutoPending(true);
      autoListenTimer.current = window.setTimeout(() => {
        setAutoPending(false);
        if (active.current && !closing.current) listen();
      }, 1000);
    });
    return () => { unsubscribe(); window.clearTimeout(autoListenTimer.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paused, busy, saving, listening, typing]);

  const submitCopy = async (file: File | File[]) => {
    const files = Array.isArray(file) ? file : [file];
    if (!work || !child || !files.length) return;
    const qs = work.questions;
    setWork({ ...work, checking: true });
    try {
      const imgs = await Promise.all(files.slice(0, 4).map((f) => photoToBase64(f, 1600)));
      const r = await checkCopy({ childId: child.id, images: imgs, questions: work.dictation ? qs.map((w) => `Dictation: write "${w}" (check the spelling)`) : qs });
      const wrong = r.items.filter((i) => !i.correct && !i.uncertain);
      const unsure = r.items.filter((i) => i.uncertain).length;
      const msg = !r.readable
        ? '(Copy checked: photo saaf nahi thi, kuch padha nahi gaya.)'
        : `(Copy checked: ${r.correct}/${r.total || qs.length} sahi.${wrong.length ? ' Galat: ' + wrong.map((i) => `"${i.question}" mein likha "${i.childAnswer}" (sahi: ${i.fix})`).join('; ') + '.' : ''}${unsure ? ` ${unsure} saaf nahi dikhe.` : ''})`;
      setWork(null);
      if (!r.readable) toast.show('Photo saaf nahi aayi. Copy seedhi rakhkar phir bhejo');
      await step('reply', msg);
    } catch (e) {
      setWork((w) => (w ? { ...w, checking: false } : w));
      toast.show((e as Error).message || 'Copy check nahi hua, phir try karo');
    }
  };

  const end = async () => {
    if (saving || closing.current || busy) return;
    if (!turn) { go('home'); return; }
    closing.current = true;
    window.clearTimeout(autoListenTimer.current);
    setSaving(true);
    stopVoice();
    rec.current?.abort();
    const minutes = Math.floor(secs / 60);
    const already = classesOn(state, child.id, todayISO()) > 0;
    const counts = minutes >= state.presentMinutes;
    try {
      const result = await endClass({ protocol:2, revision:revision.current, seconds:secs, childId: child.id, sessionId, history, minutes, bookId: plan.bookId, chapterId: plan.chapterId, mode: plan.mode, contentsNo: plan.contentsNo, focus: plan.focus, chapterIds: plan.chapterIds });
      if (!active.current) return;
      if (result.summaryStatus === 'empty') toast.show('Abhi koi jawab nahi tha. Class band.');
      else if (result.summaryStatus === 'unavailable') toast.show('Class save ho gayi ✓');
      else toast.show(!counts ? `Class save ho gayi (${minutes} min). Attendance ke liye ${state.presentMinutes} min chahiye.` : already ? 'Extra class save ho gayi · shabash!' : 'Class save ho gayi · aaj ki attendance lag gayi ✓');
      setTimeout(() => { if (active.current) go('home'); }, 1500);
    } catch {
      closing.current = false;
      if (!active.current) return;
      toast.show('Save nahi hua. Internet check karke End phir dabao.');
      setSaving(false);
    }
  };

  if (startError && !turn) return (
    <div className="screen green" style={{ background: 'var(--green-deep)', justifyContent: 'center', gap: 14, textAlign: 'center' }}>
      <span aria-hidden="true" style={{ fontSize: 44 }}>😕</span>
      <h2 style={{ fontSize: 20 }}>Class shuru nahi hui</h2>
      <p role="alert" style={{ fontSize: 15, lineHeight: 1.5, margin: 0 }}>{startError}</p>
      <span className="small muted">{plan.label}</span>
      <button className="btn primary" disabled={busy} onClick={() => void step('start')}>{busy ? 'Try kar rahe hain…' : '↻ Phir try karo'}</button>
      <button className="btn chalk" onClick={() => go('home')}>Home</button>
    </div>
  );

  const barBtn = { width: 56, border: 0, background: 'transparent', color: 'var(--chalk)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, fontSize: 11, fontWeight: 600 } as const;
  const barIcon = { width: 44, height: 44, borderRadius: 14, background: '#24533F', display: 'flex', alignItems: 'center', justifyContent: 'center' } as const;

  return (
    <div className="screen green ai-wide" style={{ background: 'var(--green-deep)', padding: '16px 16px 18px', gap: 12 }}>
      <div className="row" style={{ gap: 8 }}>
        <span className="display grow" style={{ fontSize: 15, fontWeight: 800, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{turn?.orientation ? 'Pehli class' : label !== 'Class' ? label : turn?.board.title || 'Class'}</span>
        <span className="display" style={{ fontWeight: 700, fontSize: 13, opacity: 0.8 }}>{paused ? '⏸ ' : ''}{String(Math.floor(secs / 60)).padStart(2, '0')}:{String(secs % 60).padStart(2, '0')}</span>
        <button className="icon-btn" style={{ background: '#5A2420', color: '#fff', width: 40, height: 40 }} aria-label="Class khatam karo" disabled={busy || saving} onClick={() => (turn ? setConfirmEnd(true) : go('home'))}>
          <Icon name="close" size={18} color="#fff" />
        </button>
      </div>

      <div className="ai-split"><div className="ai-left">
      <div style={{ position: 'relative', background: '#2B5F48', borderRadius: 18, boxShadow: '0 0 0 8px #8A5A33, 0 0 0 10px #6B4224, inset 0 0 40px rgba(0,0,0,0.25)', margin: '8px 6px 4px', padding: '16px 14px', minHeight: 140, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 10, textAlign: 'center' }}>
        {turn?.activity && (turn.activity === 'quiz' || turn.activity === 'game') && (
          <span style={{ position: 'absolute', top: -14, left: '50%', transform: 'translateX(-50%)', padding: '4px 12px', borderRadius: 999, background: 'var(--orange)', color: 'var(--ink)', fontWeight: 800, fontSize: 13, whiteSpace: 'nowrap' }}>
            {turn.activity === 'quiz' ? '🎯 Quiz' : '🎲 Game'}{stars > 0 ? ` · ${'⭐'.repeat(Math.min(stars, 5))}` : ''}
          </span>
        )}
        {!turn ? (
          <span className="serif" style={{ fontSize: 22, opacity: 0.85 }}>{busy ? (plan.chapterId ? "Priya Ma'am book check kar rahi hain…" : "Priya Ma'am aa rahi hain…") : 'Namaste!'}</span>
        ) : (
          <>
            {!!turn.showPage && cur.bookId && cur.chapterId
              ? <><span className="serif board-title" style={{ fontSize: 26 }}>{turn.board.title}</span><BookPage bookId={cur.bookId} chapterId={cur.chapterId} page={turn.showPage} /></>
              : <ChalkWriting title={turn.board.title} lines={boardLines} />}
          </>
        )}
      </div>
      </div><div className="ai-right">
      {micMessage && !listening && (
        <div role="status" className="row" style={{ gap: 8, background: '#3B2A12', color: '#FFE2C2', borderRadius: 14, padding: '8px 12px', fontSize: 13, lineHeight: 1.4 }}>
          <span className="grow">{micMessage}</span>
          {!typing && <button className="btn chalk" style={{ width: 'auto', height: 36, padding: '0 12px', fontSize: 12 }} onClick={() => setTyping(true)}>⌨ Type</button>}
        </div>
      )}
      {autoPending && <button className="btn chalk" style={{ height: 40, fontSize: 13, fontFamily: 'var(--font)' }} onClick={() => { window.clearTimeout(autoListenTimer.current); setAutoPending(false); }}>Abhi mat suno</button>}
      {pending && !busy && (
        <div className="row" style={{ alignSelf: 'flex-end', maxWidth: '90%', gap: 8, background: '#3B6E57', borderRadius: '18px 18px 4px 18px', padding: '8px 8px 8px 14px' }}>
          <span style={{ fontSize: 17, fontWeight: 700 }}>{pending}</span>
          <button aria-label="Badlo" title="Badlo" onClick={() => { const t = pending; try { rec.current?.abort(); } catch { /* stopped */ } window.clearTimeout(pendingTimer.current); setListening(false); setPending(''); setDraft(t); setTyping(true); }}
            style={{ flex: 'none', width: 36, height: 36, borderRadius: 10, border: 0, background: 'rgba(0,0,0,0.2)', color: 'var(--chalk)', fontSize: 15 }}>✏️</button>
        </div>
      )}
      {heard && <div style={{ alignSelf: 'flex-end', maxWidth: '85%', background: '#3B6E57', borderRadius: '18px 18px 4px 18px', padding: '8px 12px', fontSize: 14 }}>{heard}</div>}
      {busy && turn ? (
        <div role="status" className="row" style={{ background: '#24533F', borderRadius: 18, padding: '14px', fontSize: 17, gap: 10 }}>
          <span style={{ display: 'flex', gap: 3, height: 16 }} aria-hidden="true">{[0, 0.15, 0.3].map((d) => <span key={d} style={{ width: 4, height: 16, borderRadius: 2, background: 'var(--peach)', animation: `bars .5s ease-in-out ${d}s infinite alternate` }} />)}</span>
          Ma'am soch rahi hain…
        </div>
      ) : (turn?.text || turn?.say) && (
        <div className="row" style={{ background: '#24533F', borderRadius: 18, padding: '12px 10px 12px 14px', fontSize: 18, fontWeight: 600, lineHeight: 1.45, gap: 8, alignItems: 'flex-start' }}>
          <span className="grow">{turn.text || turn.say}</span>
          <button aria-label={speaking ? "Ma'am, ruko" : 'Phir se suno'} onClick={() => (speaking ? stopVoice() : sayText(turn.say, voiceLang))} style={{ flex: 'none', width: 44, height: 44, borderRadius: 12, border: 0, background: '#2F6B52', color: 'var(--chalk)', fontSize: 18 }}>{speaking ? '⏹' : '🔊'}</button>
        </div>
      )}

      {!work && reading && (
        <div className="col" style={{ gap: 10, padding: 16, borderRadius: 20, background: 'var(--chalk)', color: 'var(--green)' }}>
          <span className="display" style={{ fontSize: 18, fontWeight: 900 }}>📖 Zor se padho</span>
          <p style={{ margin: 0, fontSize: 22, fontWeight: 700, lineHeight: 1.5 }}>{reading.text}</p>
          {reading.heard && <span style={{ fontSize: 14, color: '#3D5C4F' }}>Suna: {reading.heard}</span>}
          {!reading.on
            ? <button className="btn primary" style={{ height: 56, fontSize: 17 }} disabled={busy} onClick={startReading}>🎤 {reading.heard ? 'Phir se padho' : 'Padhna shuru karo'}</button>
            : <span className="row" style={{ gap: 8, fontSize: 15, fontWeight: 700, color: 'var(--orange-deep)' }}>🎙 Sun rahi hoon… padhte raho</span>}
          {(reading.on || reading.heard) && <button className="btn chalk" style={{ height: 48, fontSize: 15, boxShadow: 'inset 0 0 0 2px #a9b8ae' }} disabled={busy} onClick={finishReading}>✓ Ho gaya</button>}
        </div>
      )}
      {!work && !reading && turn?.askDiary && !busy && (
        <div className="col" style={{ gap: 10, padding: 16, borderRadius: 20, background: '#FFF4D6', color: '#3A2A08' }}>
          <span className="display" style={{ fontSize: 18, fontWeight: 900 }}>📔 School diary dikhao</span>
          <span style={{ fontSize: 14 }}>Aaj school se homework mila? Diary ya copy ki photo bhejo.</span>
          <button className="btn primary" style={{ height: 52, fontSize: 16 }} onClick={() => askPhoto('teacher')}>📷 Diary ki photo bhejo</button>
          <button className="btn chalk" style={{ height: 46, fontSize: 15, boxShadow: 'inset 0 0 0 2px #d8c48a' }} onClick={() => void step('reply', "Ma'am, aaj school se koi homework nahi mila")}>Aaj koi homework nahi</button>
        </div>
      )}
      {work && (() => {
        const mm = Math.floor(work.left / 60), ss = work.left % 60;
        const over = work.left === 0;
        return (
          <div className="col" style={{ gap: 10, padding: 16, borderRadius: 20, background: 'var(--chalk)', color: 'var(--green)' }}>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <span className="display" style={{ fontSize: 18, fontWeight: 900 }}>{work.dictation ? '✍️ Dictation' : '📒 Copy work'}</span>
              <span className="display" aria-live="polite" style={{ fontSize: 26, fontWeight: 900, color: over ? '#C9302C' : work.left <= 60 ? 'var(--orange-deep)' : 'var(--green)' }}>{over ? 'Time!' : `${mm}:${String(ss).padStart(2, '0')}`}</span>
            </div>
            <ol style={{ margin: 0, paddingLeft: 24, display: 'flex', flexDirection: 'column', gap: 8 }}>
              {work.questions.map((q, i) => work.dictation
                ? <li key={i} style={{ fontSize: 17, fontWeight: 700 }}><button onClick={() => sayText(q, /[\u0900-\u097F]/.test(q) ? 'hi-IN' : 'en-IN')} style={{ height: 44, padding: '0 16px', borderRadius: 12, border: 0, background: '#E7EADF', color: 'var(--green)', fontSize: 16, fontWeight: 800 }}>🔊 Word {i + 1} suno</button></li>
                : <li key={i} style={{ fontSize: 19, fontWeight: 700, lineHeight: 1.35 }}>{q}</li>)}
            </ol>
            <span style={{ fontSize: 13, color: '#3D5C4F' }}>{over ? 'Time khatam! Jitna hua utna photo bhejo.' : work.dictation ? 'Har word suno aur copy mein likho. Phir photo bhejo.' : 'Copy mein likho. Ho jaaye to photo bhejo.'}</span>
            <button className="btn primary" style={{ height: 56, fontSize: 17 }} disabled={work.checking || busy} onClick={() => askPhoto('copy')}>
              {work.checking ? "Ma'am copy check kar rahi hain…" : '📷 Copy ki photo bhejo'}
            </button>
            {work.extra < 2 && !work.checking && (
              <button className="btn chalk" style={{ height: 46, fontSize: 15, boxShadow: 'inset 0 0 0 2px #a9b8ae' }}
                onClick={() => { setWork({ ...work, left: work.left + 300, extra: work.extra + 1 }); sayText(hindi ? 'Theek hai, paanch minute aur.' : 'Okay, five more minutes.', voiceLang); toast.show('5 minute aur mil gaye'); }}>
                ⏰ 5 minute aur chahiye
              </button>
            )}
          </div>
        );
      })()}
      <input ref={copyInput} type="file" accept="image/*" capture="environment" className="sr-only" aria-hidden="true" tabIndex={-1}
        onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void submitCopy(f); }} />
      {!work && !!turn?.diary?.length && (
        <div className="col" style={{ gap: 10, padding: 16, borderRadius: 20, background: '#FFF4D6', color: '#3A2A08' }}>
          <span className="display" style={{ fontSize: 18, fontWeight: 900 }}>📔 Diary mein likho</span>
          <ol style={{ margin: 0, paddingLeft: 24, display: 'flex', flexDirection: 'column', gap: 6 }}>
            {turn.diary.map((d, i) => <li key={i} style={{ fontSize: 18, fontWeight: 700, lineHeight: 1.35 }}>{d}</li>)}
          </ol>
          <button className="btn primary" style={{ height: 52, fontSize: 16 }} disabled={busy} onClick={() => void step('reply', "Ma'am, diary mein likh liya")}>✓ Likh liya</button>
        </div>
      )}
      {turn?.askBooks && !busy && (
        <button className="btn" onClick={() => { stopVoice(); setBooksPin(true); }}
          style={{ height: 64, borderRadius: 18, background: 'var(--chalk)', color: 'var(--green)', fontSize: 17, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, boxShadow: '0 5px 0 #a9b8ae' }}>
          📚 Books add karo <span style={{ fontSize: 13, fontWeight: 600 }}>(Papa / Mummy)</span>
        </button>
      )}
      {!work && !reading && !turn?.diary?.length && turn && turn.options.length > 0 && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {turn.options.map((o) => (
            <button key={o} className="btn chalk" disabled={busy} style={{ width: 'auto', minWidth: 72, height: 54, padding: '0 20px', fontFamily: 'var(--font)', fontSize: 20, fontWeight: 800 }} onClick={() => step('reply', o)}>{o}</button>
          ))}
        </div>
      )}

      {typing && (
        <form className="row" style={{ gap: 8 }} onSubmit={(e) => { e.preventDefault(); if (draft.trim()) { void step('reply', draft.trim()); setDraft(''); } }}>
          <label className="sr-only" htmlFor="ai-answer">Your answer</label>
          <input id="ai-answer" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Yahan likho…" autoComplete="off"
            style={{ flex: 1, height: 48, borderRadius: 14, border: 0, padding: '0 14px', fontSize: 16, background: 'var(--chalk)', color: 'var(--green)' }} />
          <button className="btn primary" style={{ width: 'auto', height: 48, padding: '0 18px', fontSize: 14 }} disabled={busy || !draft.trim()}>Bhejo</button>
        </form>
      )}

      </div></div>
      <div className="spacer class-bar" style={{ background: '#0F2A1F', borderRadius: 24, padding: '10px 14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 'auto' }}>
        <button onClick={() => askPhoto(work ? 'copy' : 'teacher')} disabled={busy || !!work?.checking} style={barBtn} aria-label="Copy ya book ki photo Ma'am ko bhejo"><span style={barIcon}><Icon name="camera" color="var(--chalk)" stroke={2} /></span>Photo</button>
        <span className="col" style={{ alignItems: 'center', gap: 6 }}>
          <button aria-pressed={listening} aria-label={listening ? 'Stop listening' : 'Talk to teacher'} onClick={listen} disabled={busy || paused}
            style={{ width: 80, height: 80, borderRadius: '50%', border: 0, background: listening ? 'var(--peach)' : 'var(--orange)', boxShadow: listening ? '0 0 0 8px rgba(255,180,138,0.35), 0 5px 0 var(--orange-deep)' : '0 5px 0 var(--orange-deep)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginTop: -30, animation: listening ? 'pulse 1.2s ease-out infinite' : undefined }}>
            <Icon name="mic" size={34} color="var(--ink)" stroke={2.4} />
          </button>
          <span style={{ fontSize: 12, fontWeight: 700, color: listening ? 'var(--peach)' : 'var(--chalk)' }}>{paused ? 'Ruki hui' : listening ? 'Bolo…' : busy ? '…' : autoPending ? 'Abhi khulega' : 'Dabao aur bolo'}</span>
        </span>
        <button onClick={() => { stopVoice(); setMore(true); }} style={barBtn} aria-haspopup="dialog"><span style={{ ...barIcon, fontSize: 22, color: 'var(--chalk)', fontWeight: 900 }}>⋯</span>More</button>
      </div>
      {booksPin && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 80, background: 'var(--navy)' }}>
          <PinModal onClose={() => setBooksPin(false)} onOk={() => { setBooksPin(false); parentLock.unlocked = true; classAway.label = label; rec.current?.abort(); go('library'); }} />
        </div>
      )}
      {paused && (
        <div role="dialog" aria-modal="true" aria-label="Class ruki hui hai" style={{ position: 'fixed', inset: 0, zIndex: 45, background: 'rgba(6,24,17,0.85)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24, textAlign: 'center' }}>
          <span className="display" style={{ fontSize: 22, fontWeight: 900 }}>Class ruki hui hai</span>
          <button className="btn primary" style={{ maxWidth: 320, height: 64, fontSize: 20 }} autoFocus onClick={() => setPaused(false)}>▶ Class jaari rakho</button>
        </div>
      )}
      <input ref={cameraInput} type="file" accept="image/*" capture="environment" className="sr-only" aria-hidden="true" tabIndex={-1}
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          await sendTeacherPhoto(f);
        }} />
      {snap && (
        <PhoneSnapSheet purpose={snap}
          onClose={() => setSnap(null)}
          onFile={() => { const p = snap; setSnap(null); (p === 'copy' ? copyInput : cameraInput).current?.click(); }}
          onPhotos={(files) => { const p = snap; setSnap(null); if (p === 'copy') void submitCopy(files); else if (files[0]) void sendTeacherPhoto(files[0]); }} />
      )}
      {more && (() => {
        const item = (icon: string, text: string, onClick: () => void, disabled = false) => (
          <button key={text} disabled={disabled} onClick={() => { setMore(false); onClick(); }}
            style={{ display: 'flex', alignItems: 'center', gap: 14, minHeight: 56, padding: '0 16px', borderRadius: 16, border: 0, background: '#E7EADF', color: 'var(--green)', fontSize: 16, fontWeight: 700, textAlign: 'left', opacity: disabled ? 0.5 : 1 }}>
            <span aria-hidden="true" style={{ fontSize: 22, width: 28, textAlign: 'center' }}>{icon}</span>{text}
          </button>
        );
        const canSwitch = !turn?.orientation && plan.mode !== 'test';
        return (
          <div role="dialog" aria-modal="true" aria-label="More" style={{ position: 'fixed', inset: 0, zIndex: 50, background: 'rgba(0,0,0,0.55)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }} onClick={() => setMore(false)}>
            <div onClick={(e) => e.stopPropagation()} style={{ width: '100%', maxWidth: 480, background: 'var(--chalk)', borderRadius: '24px 24px 0 0', padding: '18px 16px 24px', display: 'flex', flexDirection: 'column', gap: 8 }}>
              {item(paused ? '▶️' : '⏸️', paused ? 'Class phir shuru karo' : 'Class thodi der roko', () => { window.clearTimeout(autoListenTimer.current); setAutoPending(false); setPaused(!paused); stopVoice(); })}
              {item('💡', 'Hint chahiye', () => void step('reply', 'Main atak gaya hoon, ek hint dijiye', undefined, true), busy || !turn)}
              {item('⌨️', typing ? 'Type band karo' : 'Type karke jawab do', () => setTyping(!typing))}
              {item('🗣️', 'Hindi mein samjhao', () => void step('reply', 'Samajh nahi aaya, phir se Hindi mein aasaan karke samjhaiye', undefined, true), busy || !turn)}
              {canSwitch && item('📚', 'Book ya chapter badlo', () => setSwitching(true), busy || !turn)}
              {canSwitch && !!cur.bookId && item('↺', 'Chapter shuru se padho', () => setConfirmRestart(true), busy || !turn)}
              {item('📒', 'Copy check karo', () => (turn ? setConfirmCopy(true) : go('copy')))}
              <button className="btn chalk" style={{ height: 48, marginTop: 4 }} onClick={() => setMore(false)}>Band karo</button>
            </div>
          </div>
        );
      })()}
      {confirmRestart && (
        <div role="dialog" aria-modal="true" aria-labelledby="restart-title" style={{ position: 'fixed', inset: 0, zIndex: 50, background: 'rgba(0,0,0,0.55)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }} onClick={() => setConfirmRestart(false)}>
          <div onClick={(e) => e.stopPropagation()} style={{ width: '100%', maxWidth: 480, background: 'var(--chalk)', color: 'var(--green)', borderRadius: '24px 24px 0 0', padding: '20px 18px 24px', display: 'flex', flexDirection: 'column', gap: 10 }}>
            <span id="restart-title" className="display" style={{ fontSize: 19, fontWeight: 900 }}>Chapter shuru se?</span>
            <span style={{ fontSize: 14, lineHeight: 1.5 }}>Priya Ma'am {label} pehle idea se dobara padhayengi. Class ka time chalta rahega.</span>
            <button className="btn primary" autoFocus onClick={() => { setConfirmRestart(false); void step('reply', "Ma'am, ye chapter shuru se padhaiye", undefined, false, { bookId: cur.bookId, chapterId: cur.chapterId || undefined, contentsNo: plan.contentsNo, label }); }}>Haan, shuru se</button>
            <button className="btn chalk" onClick={() => setConfirmRestart(false)}>Nahi, aage chalo</button>
          </div>
        </div>
      )}
      {switching && (
        <LessonPicker childId={child.id} cls={child.cls} name={child.name} onClose={() => setSwitching(false)}
          onPick={(p) => { setSwitching(false); if (p.bookId) void step('reply', `Ma'am, ab ${p.label} padhna hai`, undefined, false, { bookId: p.bookId, chapterId: p.chapterId, contentsNo: p.contentsNo, label: p.label }); }} />
      )}
      {confirmCopy && (
        <div role="dialog" aria-modal="true" aria-labelledby="copy-title" style={{ position: 'fixed', inset: 0, zIndex: 50, background: 'rgba(0,0,0,0.55)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }} onClick={() => setConfirmCopy(false)}>
          <div onClick={(e) => e.stopPropagation()} style={{ width: '100%', maxWidth: 480, background: 'var(--chalk)', color: 'var(--green)', borderRadius: '24px 24px 0 0', padding: '20px 18px 24px', display: 'flex', flexDirection: 'column', gap: 10 }}>
            <span id="copy-title" className="display" style={{ fontSize: 19, fontWeight: 900 }}>Copy check karein?</span>
            <span style={{ fontSize: 14, lineHeight: 1.5 }}>Class yahin ruk jayegi. Copy check ke baad "Class par wapas" dabao, wahi se shuru hogi.</span>
            <button className="btn primary" autoFocus onClick={() => { setConfirmCopy(false); stopVoice(); rec.current?.abort(); classAway.label = label; go('copy'); }}>Haan, copy dikhao</button>
            <button className="btn chalk" onClick={() => setConfirmCopy(false)}>Class mein raho</button>
          </div>
        </div>
      )}
      {confirmEnd && (() => {
        const m = Math.floor(secs / 60);
        const short = m < state.presentMinutes;
        return (
          <div role="dialog" aria-modal="true" aria-labelledby="end-title" style={{ position: 'fixed', inset: 0, zIndex: 50, background: 'rgba(0,0,0,0.55)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }} onClick={() => setConfirmEnd(false)}>
            <div onClick={(e) => e.stopPropagation()} style={{ width: '100%', maxWidth: 480, background: 'var(--chalk)', color: 'var(--green)', borderRadius: '24px 24px 0 0', padding: '20px 18px 24px', display: 'flex', flexDirection: 'column', gap: 10 }}>
              <span id="end-title" className="display" style={{ fontSize: 19, fontWeight: 900 }}>Class khatam karein?</span>
              <span style={{ fontSize: 14, lineHeight: 1.5 }}>{m} min ho gaye.{short ? ` Attendance ke liye ${state.presentMinutes} min chahiye, abhi ${state.presentMinutes - m} min aur.` : ' Attendance lag jayegi ✓'}</span>
              <button className="btn primary" autoFocus onClick={() => setConfirmEnd(false)}>Class jaari rakho</button>
              <button className="btn" style={{ background: '#C9302C', color: '#fff' }} onClick={() => { setConfirmEnd(false); void end(); }}>Haan, khatam karo</button>
            </div>
          </div>
        );
      })()}
      {toast.node}
    </div>
  );
}

/** The board's words, written like chalk: when they change, a duster wipes the old ones off,
 *  then each line is written left to right, with the chalk moving along it. */
function ChalkWriting({ title, lines }: { title: string; lines: string[] }) {
  const key = JSON.stringify([title, lines]);
  const [shown, setShown] = useState({ key, title, lines });
  const [phase, setPhase] = useState<'write' | 'erase' | 'still'>('write');
  const calm = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  useEffect(() => {
    if (key === shown.key) return;
    if (calm) { setShown({ key, title, lines }); setPhase('still'); return; }
    setPhase('erase');
    const t = window.setTimeout(() => { setShown({ key, title, lines }); setPhase('write'); }, 650);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  // Time to write each line grows with its length, one after another.
  const parts = [shown.title, ...shown.lines];
  let at = 0.1;
  const timing = parts.map((p) => { const d = Math.min(1.8, Math.max(0.45, p.length * 0.045)); const r = { delay: at, dur: d }; at += d + 0.15; return r; });
  const writing = phase === 'write';
  const lineStyle = (k: number): CSSProperties => writing ? { animationDelay: `${timing[k].delay}s`, animationDuration: `${timing[k].dur}s` } : {};
  return (
    <div className={`chalk-area ${phase}`} key={shown.key}>
      {shown.title && (
        <span className="chalk-wrap"><span className={`serif board-title ${writing ? 'chalk-write' : ''}`} style={{ fontSize: 26, ...lineStyle(0) }}>{shown.title}</span>
          {writing && <span className="chalk-tip" style={lineStyle(0)} />}</span>
      )}
      {shown.lines.map((l, i) => (
        <span key={i} className="chalk-wrap">
          <span className={`board-line chalk-hand ${l.length > 26 ? 'long' : ''} ${writing ? 'chalk-write' : ''}`} style={{ fontSize: l.length > 26 ? 19 : 22, fontWeight: 700, color: i === 0 && shown.lines.length > 1 ? 'var(--peach)' : 'var(--chalk)', ...lineStyle(i + 1) }}>{l}</span>
          {writing && <span className="chalk-tip" style={lineStyle(i + 1)} />}
        </span>
      ))}
      {phase === 'erase' && <span className="duster" aria-hidden="true" />}
    </div>
  );
}

