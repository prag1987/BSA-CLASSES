// Book library (cloud mode): pick a child → their class's books → upload any chapter (photos page by page, or a PDF).
import type { UploadTask } from 'firebase/storage';
import { useEffect, useState } from 'react';
import { ChildChips, Icon, LoadError, useToast } from '../components';
import { useStore } from '../store';
import { classAway } from '../engine';
import { CLASS3_BOOKS } from '../data';
import { gaps, mergePages, sha256 } from '../bookPages';
import { BriefProgress } from './BriefProgress';
import { previewLabels, addBooks, addChapter, deleteChapter, fileUrl, saveContents, useBooks, useChapters, chapterReady, briefInfo, retryBrief, useAllBooks, moveChapter, updateBook, deleteBook, type BookDoc, type ChapterDoc } from '../library';

const MAX_FILES = 30;
const MAX_PDF_MB = 22;
const box = { width: '100%', height: 48, borderRadius: 14, border: '1px solid rgba(255,255,255,0.25)', padding: '0 14px', fontSize: 16, background: 'rgba(255,255,255,0.08)', color: 'inherit' } as const;

export function LibraryLive({ header }: { header: React.ReactNode }) {
  const { state } = useStore();
  const [childId, setChildId] = useState<string | null>(state.activeChildId ?? state.children[0]?.id ?? null);
  const child = state.children.find((c) => c.id === childId) ?? state.children[0] ?? null;
  const books = useBooks(child?.cls);
  const [bookId, setBookId] = useState<string | null>(null);
  const book = books?.find((b) => b.id === bookId) ?? null;
  useEffect(() => setBookId(null), [child?.cls]);

  return (
    <div className="screen navy" style={{ gap: 12 }} data-wide="library">
      {header}
      {classAway.label && (
        <a href="#/classroom" onClick={() => { classAway.label = ''; classAway.back = true; }} className="row" style={{ gap: 10, padding: '12px 14px', borderRadius: 16, background: 'var(--orange)', color: 'var(--ink)', textDecoration: 'none', fontWeight: 800, fontSize: 14 }}>
          <span aria-hidden="true">←</span><span className="grow">Books add karke bachche ki class par wapas jao</span>
        </a>
      )}
      <ChildChips value={child?.id ?? null} onChange={setChildId} />
      {!child ? (
        <span className="muted">पहले एक बच्चा जोड़ो।</span>
      ) : book ? (
        <BookView book={book} onBack={() => setBookId(null)} />
      ) : (
        books===undefined ? <LoadError what="Books" /> : <BookList cls={child.cls} books={books} onOpen={setBookId} />
      )}
      <span className="note spacer">Family use only: किताबों के scans सिर्फ़ आपके family account में रहते हैं, किसी और family के साथ share नहीं होते।</span>
    </div>
  );
}

function BookProgress({ book }: { book: BookDoc }) {
  const chapters = useChapters(book.id);
  if (!chapters) return null;
  const total = book.contents?.length ?? 0;
  const ready = chapters.filter(chapterReady).length;
  return (
    <span className="small muted">
      {total ? `${chapters.length} of ${total} chapters uploaded` : `${chapters.length} chapters uploaded · Index नहीं`}
      {chapters.length > 0 && ready < chapters.length ? ` · ${chapters.length - ready} पढ़े जा रहे` : ''}
    </span>
  );
}

function BookEdit({ book, empty, onDone }: { book: BookDoc; empty: boolean; onDone: (msg?: string, deleted?: boolean) => void }) {
  const [title, setTitle] = useState(book.title);
  const [subject, setSubject] = useState(book.subject);
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false);
  const [err, setErr] = useState('');
  const run = async (f: () => Promise<void>, msg: string, deleted?: boolean) => {
    setBusy(true); setErr('');
    try { await f(); onDone(msg, deleted); } catch { setErr('Save नहीं हुआ। Internet check करके फिर try करो।'); } finally { setBusy(false); }
  };
  return (
    <div className="card col" style={{ gap: 8, padding: 14 }}>
      <label className="small" htmlFor="be-title" style={{ fontWeight: 700 }}>Book का नाम</label>
      <input id="be-title" style={box} value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} />
      <label className="small" htmlFor="be-subject" style={{ fontWeight: 700 }}>Subject</label>
      <input id="be-subject" style={box} value={subject} maxLength={30} list="subjects-edit" onChange={(e) => setSubject(e.target.value)} />
      <datalist id="subjects-edit">{['English', 'Hindi', 'Maths', 'Science', 'EVS', 'Social Studies', 'Computer', 'ICT', 'GK'].map((s) => <option key={s} value={s} />)}</datalist>
      {err && <span role="alert" className="note">{err}</span>}
      <div className="row" style={{ gap: 8 }}>
        <button className="btn" style={{ height: 44, flex: 1, background: 'transparent', color: '#fff', boxShadow: 'inset 0 0 0 2px var(--navy-line)', fontSize: 14 }} onClick={() => onDone()}>रहने दो</button>
        <button className="btn primary" style={{ height: 44, flex: 1, fontSize: 14 }} disabled={busy || !title.trim() || (title.trim() === book.title && subject.trim() === book.subject)} onClick={() => run(() => updateBook(book.id, { title, subject }), 'Book update हो गई ✓')}>Save</button>
      </div>
      {!empty ? <span className="small muted">Book हटाने के लिए पहले इसके chapters हटाओ या दूसरी book में भेजो।</span> : !sure ? (
        <button className="small" style={{ alignSelf: 'flex-start', border: 0, background: 'transparent', color: '#FF8A8A', fontWeight: 700, padding: 4 }} onClick={() => setSure(true)}>Book हटाओ</button>
      ) : (
        <div className="row" style={{ gap: 8 }}>
          <span className="small grow">"{book.title}" हट जाएगी (Index भी)।</span>
          <button className="small" style={{ border: 0, borderRadius: 10, background: 'transparent', color: '#fff', padding: '6px 10px', boxShadow: 'inset 0 0 0 1px var(--navy-line)' }} onClick={() => setSure(false)}>रहने दो</button>
          <button className="small" disabled={busy} style={{ border: 0, borderRadius: 10, background: '#C9302C', color: '#fff', padding: '6px 10px', fontWeight: 700 }} onClick={() => run(() => deleteBook(book.id), 'Book हट गई', true)}>हाँ, हटाओ</button>
        </div>
      )}
    </div>
  );
}

function BookList({ cls, books, onOpen }: { cls: number; books: BookDoc[] | null; onOpen: (id: string) => void }) {
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('');
  const [busy, setBusy] = useState(false);

  const add = async (list: { title: string; subject: string }[]) => {
    setBusy(true);
    try {
      await addBooks(list, cls);
      setTitle(''); setSubject(''); setAdding(false);
    } catch (e) {
      toast.show(`Book नहीं जुड़ पाई: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  if (books === null) return <span className="muted">Loading…</span>;
  return (
    <>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <span style={{ fontSize: 14, fontWeight: 800 }}>Class {cls} की books</span>
        <button className="btn blue" style={{ width: 'auto', height: 40, padding: '0 14px', fontSize: 13 }} onClick={() => setAdding(!adding)}>+ Book जोड़ो</button>
      </div>

      {adding && (
        <form className="card col" style={{ gap: 8, padding: 14 }} onSubmit={(e) => { e.preventDefault(); if (title.trim()) void add([{ title: title.trim(), subject: subject.trim() || 'Other' }]); }}>
          <label className="sr-only" htmlFor="book-title">Book का नाम</label>
          <input id="book-title" style={box} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Book का नाम, जैसे Math Craft Plus 3" maxLength={80} autoComplete="off" />
          <label className="sr-only" htmlFor="book-subject">Subject</label>
          <input id="book-subject" style={box} value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Subject, जैसे Maths" maxLength={30} autoComplete="off" list="subjects" />
          <datalist id="subjects">{['English', 'Hindi', 'Maths', 'Science', 'EVS', 'Social Studies', 'Computer', 'GK'].map((s) => <option key={s} value={s} />)}</datalist>
          <button className="btn primary" style={{ height: 46 }} disabled={busy || !title.trim()}>{busy ? 'जोड़ रहे हैं…' : 'Book जोड़ो'}</button>
        </form>
      )}

      {books.length === 0 && !adding && (
        <div className="card col" style={{ gap: 10, padding: 16 }}>
          <span style={{ fontSize: 15, fontWeight: 700 }}>अभी Class {cls} की कोई book नहीं है</span>
          <span className="muted" style={{ fontSize: 13, lineHeight: 1.45 }}>"+ Book जोड़ो" से books जोड़ो, फिर हर book में chapter-wise pages upload करो।</span>
          {cls === 3 && (
            <button className="btn primary" style={{ height: 46 }} disabled={busy} onClick={() => add(CLASS3_BOOKS.map((b) => ({ title: b.title, subject: b.subject })))}>
              Class 3 की booklist (10 books) एक साथ जोड़ो
            </button>
          )}
        </div>
      )}

      <div className="col tile-grid" style={{ gap: 6 }}>
        {books.map((b) => (
          <button key={b.id} onClick={() => onOpen(b.id)} className="row" style={{ minHeight: 52, borderRadius: 12, border: 0, background: 'var(--navy-card)', color: '#fff', gap: 10, padding: '8px 12px', textAlign: 'left' }}>
            <span style={{ fontSize: 11, fontWeight: 800, width: 60, flex: 'none' }} className="muted">{b.subject}</span>
            <span className="grow col" style={{ gap: 2 }}>
              <span style={{ fontSize: 14, fontWeight: 600 }}>{b.title}</span>
              <BookProgress book={b} />
            </span>
            <span aria-hidden="true" style={{ fontSize: 18, opacity: 0.7 }}>›</span>
          </button>
        ))}
      </div>
      {toast.node}
    </>
  );
}

function BookView({ book, onBack }: { book: BookDoc; onBack: () => void }) {
  const chapters = useChapters(book.id);
  const toast = useToast();
  const [adding, setAdding] = useState<{ no?: number; title?: string } | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const uploaded = new Map((chapters ?? []).map((c) => [c.no, c]));

  return (
    <>
      <div className="row" style={{ gap: 10 }}>
        <button className="icon-btn" aria-label="Books पर वापस" onClick={onBack} style={{ background: 'var(--navy-card)', color: '#fff' }}>‹</button>
        <div className="col grow" style={{ gap: 2 }}>
          <span style={{ fontSize: 16, fontWeight: 800 }}>{book.title}</span>
          <span className="small muted">{book.subject} · Class {book.cls} · {book.contents?.length ? `${chapters?.length ?? 0} of ${book.contents.length} chapters uploaded` : `${chapters?.length ?? 0} chapters uploaded`}</span>
        </div>
        <button className="icon-btn" aria-label="Book का नाम बदलो या हटाओ" aria-expanded={editing} onClick={() => setEditing(!editing)} style={{ background: 'var(--navy-card)', color: '#fff' }}><Icon name="pen" size={18} /></button>
      </div>
      {editing && <BookEdit book={book} empty={(chapters ?? []).length === 0} onDone={(m, deleted) => { setEditing(false); if (m) toast.show(m); if (deleted) onBack(); }} />}

      {adding ? (
        <ChapterForm book={book} chapters={chapters ?? []} start={adding} onDone={(msg) => { setAdding(null); if (msg) toast.show(msg); }} />
      ) : (
        <>
          <IndexCard book={book} />
          <button className="btn primary" style={{ height: 50 }} onClick={() => setAdding({})}>+ Chapter के pages upload करो</button>

          {chapters === undefined ? <p role="alert">Saved chapters नहीं खुल पाए। Internet और login check करें।</p> : chapters === null ? (
            <span className="muted">Loading…</span>
          ) : book.contents?.length ? (
            <div className="col" style={{ gap: 6 }}>
              <span style={{ fontSize: 13, fontWeight: 800 }}>Chapters</span>
              {book.contents.map((e) => {
                const c = uploaded.get(e.no);
                return c ? (
                  <ChapterRow key={c.id + c.files.map((f) => f.path).join()} bookId={book.id} ch={c} open={openId === c.id} onToggle={() => setOpenId(openId === c.id ? null : c.id)} notify={toast.show} />
                ) : (
                  <div key={e.no} className="row" style={{ minHeight: 50, borderRadius: 12, background: 'rgba(255,255,255,0.04)', boxShadow: 'inset 0 0 0 1px var(--navy-line)', gap: 10, padding: '6px 6px 6px 12px' }}>
                    <span className="display" style={{ fontWeight: 800, fontSize: 13, width: 44, flex: 'none', color: '#FF8A57' }}>Ch {e.no}</span>
                    <span className="grow" style={{ fontSize: 14 }}>{e.title}<span className="small muted">{e.page ? ` · p. ${e.page}` : ''} · सिर्फ़ Index</span></span>
                    <button className="btn blue" style={{ width: 'auto', height: 38, padding: '0 12px', fontSize: 12 }} onClick={() => setAdding({ no: e.no, title: e.title })}>Pages जोड़ो</button>
                  </div>
                );
              })}
              {(chapters ?? []).filter((c) => !book.contents!.some((e) => e.no === c.no)).map((c) => (
                <ChapterRow key={c.id + c.files.map((f) => f.path).join()} bookId={book.id} ch={c} open={openId === c.id} onToggle={() => setOpenId(openId === c.id ? null : c.id)} notify={toast.show} />
              ))}
            </div>
          ) : chapters.length === 0 ? (
            <span className="muted" style={{ fontSize: 13 }}>अभी कोई chapter upload नहीं हुआ। किसी भी chapter से शुरू कर सकते हो, क्रम ज़रूरी नहीं।</span>
          ) : (
            <div className="col" style={{ gap: 6 }}>
              {chapters.map((c) => (
                <ChapterRow key={c.id + c.files.map((f) => f.path).join()} bookId={book.id} ch={c} open={openId === c.id} onToggle={() => setOpenId(openId === c.id ? null : c.id)} notify={toast.show} />
              ))}
            </div>
          )}
        </>
      )}
      {toast.node}
    </>
  );
}

// Index / Contents page: lets the teacher follow the book's chapter order even before chapters are uploaded.
function IndexCard({ book }: { book: BookDoc }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(!book.contents?.length);
  const has = !!book.contents?.length;
  const pick = async (list: FileList | null) => {
    const files = Array.from(list ?? []);
    if (!files.length) return;
    setError(''); setBusy(true);
    try { await saveContents(book.id, files); setOpen(false); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  };
  return (
    <section className="card col" style={{ gap: 8, padding: 14 }}>
      <button onClick={() => setOpen(!open)} aria-expanded={open} className="row" style={{ border: 0, background: 'transparent', color: '#fff', padding: 0, gap: 10, textAlign: 'left' }}>
        <span style={{ fontSize: 22 }} aria-hidden="true">📑</span>
        <span className="col grow" style={{ gap: 2 }}>
          <b style={{ fontSize: 14 }}>किताब का Index / Contents</b>
          <span className="small muted">{has ? `${book.contents!.length} chapters मिल गए ✓` : 'पहले Index जोड़ें: पूरी किताब बाद में भी चलेगी'}</span>
        </span>
        <span aria-hidden="true">{open ? '▴' : '▾'}</span>
      </button>
      {open && (
        <>
          <span className="small" style={{ lineHeight: 1.45 }}>Contents वाले page की सीधी, साफ़ photo लें (2 pages हों तो दोनों)। Teacher को chapters का नाम और क्रम मिल जाएगा। जिन chapters के pages नहीं होंगे, वहाँ teacher साफ़ बताएगी कि उसके पास सिर्फ़ chapter का नाम है और बच्चे से page दिखाने को कहेगी।</span>
          <div className="row" style={{ gap: 8 }}>
            <label className="btn chalk" style={{ flex: 1, height: 48, fontFamily: 'var(--font)', fontSize: 14, cursor: busy ? 'wait' : 'pointer', opacity: busy ? 0.6 : 1 }}>
              <Icon name="camera" size={18} color="var(--orange-deep)" /> {busy ? 'Index पढ़ रहे हैं…' : 'Photo लो'}
              <input className="sr-only" type="file" accept="image/*" capture="environment" disabled={busy} onChange={(e) => { void pick(e.target.files); e.target.value = ''; }} />
            </label>
            <label className="btn chalk" style={{ flex: 1, height: 48, fontFamily: 'var(--font)', fontSize: 14, cursor: busy ? 'wait' : 'pointer', opacity: busy ? 0.6 : 1 }}>
              <Icon name="book" size={18} color="var(--orange-deep)" /> Gallery / PDF
              <input className="sr-only" type="file" accept="image/*,application/pdf" multiple disabled={busy} onChange={(e) => { void pick(e.target.files); e.target.value = ''; }} />
            </label>
          </div>
          {busy && <span role="status" className="small">AI contents page पढ़ रही है… 20–40 second लग सकते हैं।</span>}
          {error && <div role="alert" style={{ background: 'var(--peach)', color: 'var(--ink)', borderRadius: 12, padding: '8px 10px', fontSize: 13, fontWeight: 600 }}>{error}</div>}
          {has && <span className="small muted">नया Index डालने पर पुरानी list बदल जाएगी।</span>}
        </>
      )}
    </section>
  );
}

const STEPS = ['Chapter', 'Pages', 'Page order', 'Save'];

function ChapterForm({ book, chapters, start, onDone }: { book: BookDoc; chapters: ChapterDoc[]; start: { no?: number; title?: string }; onDone: (msg?: string) => void }) {
  const bookId = book.id;
  const [step, setStep] = useState(start.no ? 2 : 1);
  const [no, setNo] = useState(start.no ? String(start.no) : '');
  const [title, setTitle] = useState(start.title ?? '');
  const [ranges, setRanges] = useState<{ start: number; end: number }[]>([]);
  const [scanning, scan] = useState(false);
  const [notice, notify] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [srcs, setSrcs] = useState<string[]>([]);
  const [dupes, setDupes] = useState('');
  const [dragging, drag] = useState(false);
  const [transfer, setTransfer] = useState<UploadTask | null>(null);
  const [paused, pause] = useState(false);
  const [progress, setProgress] = useState<[number, number] | null>(null);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');

  const add = async (list: FileList | null) => {
    if (!list?.length) return;
    const ok = Array.from(list).filter((f) => f.type.startsWith('image/') || f.type === 'application/pdf');
    const big = ok.find((f) => f.type === 'application/pdf' && f.size > MAX_PDF_MB * 1024 * 1024);
    if (big) { setError(`${big.name} ${MAX_PDF_MB} MB से बड़ी है। PDF को छोटे हिस्सों में बाँटें या photos लें।`); return; }
    if (!ok.length) { setError('सिर्फ़ photo या PDF चुनें।'); return; }
    if (files.length + ok.length > MAX_FILES) { setError(`एक chapter में ज़्यादा से ज़्यादा ${MAX_FILES} files।`); return; }
    setError('');
    // Same file already in this book (any chapter)? Don't upload it again: the teacher has it.
    const known = new Map<string, ChapterDoc>();
    chapters.forEach((c) => c.files.forEach((f) => { if (f.src) known.set(f.src, c); }));
    const keep: File[] = [], keepSrc: string[] = [], skipped: string[] = [];
    for (const f of ok) {
      const h = await sha256(f).catch(() => '');
      const hit = h ? known.get(h) : undefined;
      if (hit) skipped.push(`${f.name} पहले से Ch ${hit.no} "${hit.title}" में है${chapterReady(hit) ? ' (Priya Ma\'am पढ़ चुकी हैं)' : ''}`);
      else if (h && (srcs.includes(h) || keepSrc.includes(h))) skipped.push(`${f.name} दो बार चुनी गई`);
      else { keep.push(f); keepSrc.push(h); }
    }
    setDupes(skipped.length ? `⚠ ${skipped.join(' · ')}। ये file दोबारा upload नहीं होगी।` : '');
    if (!keep.length) return;
    setFiles((f) => [...f, ...keep]);
    setSrcs((x) => [...x, ...keepSrc]);
    setRanges((r) => [...r, ...keep.map(() => ({ start: 0, end: 0 }))]);
  };

  const read = async () => {
    scan(true); setError(''); notify('');
    const result = [...ranges], notes: string[] = [];
    for (const [i, file] of files.entries()) {
      if (result[i]?.start) continue;
      try {
        const r = await previewLabels(file);
        if (r.mixed) { notes.push(`${file.name}: इसमें अलग-अलग chapters लगते हैं`); continue; }
        if (r.start && (r.count === 1 || r.end - r.start + 1 === r.count)) result[i] = { start: r.start, end: r.count === 1 ? r.start : r.end };
        else notes.push(`${file.name}: page number खुद डालें`);
        if (!title && r.title && i === 0) setTitle(r.title);
      } catch { notes.push(`${file.name}: page number नहीं पढ़ पाए, खुद डालें`); }
    }
    setRanges(result); notify(notes.join(' · ')); scan(false);
  };

  const n = parseInt(no, 10);
  const existing = chapters.find((c) => c.no === n);
  let warning = '';
  let missing: string[] = [];
  try {
    missing = gaps(mergePages(existing?.files ?? [], ranges.map((r, i) => ({ ...r, path: 'new' + i, type: 'image', name: '' }))));
  } catch (e) { warning = (e as Error).message; }
  const allNumbered = ranges.length > 0 && ranges.every((r) => r.start > 0 && r.end >= r.start);
  const overlapOther = chapters.filter((c) => c.no !== n).flatMap((c) => c.files.filter((f) => f.start && ranges.some((r) => r.start && r.start <= (f.end ?? f.start!) && r.end >= f.start!)).map(() => c))
    .filter((c, i, a) => a.indexOf(c) === i);
  if (!warning && overlapOther.length) warning = `ये pages पहले से ${overlapOther.map((c) => `Ch ${c.no} "${c.title}"`).join(', ')} में हैं। Page number या chapter number check करो।`;

  const save = async () => {
    if (!n || n < 1 || !files.length || warning || !allNumbered) return;
    setStep(4); pause(false); setProgress([0, 1]); setError('');
    try {
      await addChapter(bookId, n, title.trim(), files, ranges, (d, t) => setProgress([d, t]), setTransfer, srcs);
      const pages = [...ranges].sort((a, b) => a.start - b.start).map((r) => (r.start === r.end ? r.start : `${r.start}–${r.end}`)).join(', ');
      setDone(`Ch ${n}${title.trim() ? ` · ${title.trim()}` : ''} · pages ${pages}`);
    } catch (e) {
      setProgress(null); setStep(3);
      setError(`Save नहीं हुआ: ${(e as { code?: string; message?: string }).code ?? (e as Error).message}. आपकी files अभी चुनी हुई हैं, फिर Save दबाएँ।`);
    }
  };

  const busy = progress !== null || scanning;
  const percent = progress ? Math.floor((100 * progress[0]) / Math.max(progress[1], 1)) : 0;
  useEffect(() => {
    if (!busy) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = true; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [busy]);
  const pick = { fontFamily: 'var(--font)', fontSize: 14, cursor: 'pointer', height: 50, flex: 1 } as const;
  const ghost = { height: 48, flex: 1, background: 'transparent', color: '#fff', boxShadow: 'inset 0 0 0 2px var(--navy-line)' } as const;

  if (done) return (
    <div className="card col" style={{ gap: 12, padding: 18, alignItems: 'center', textAlign: 'center' }}>
      <span style={{ fontSize: 40 }} aria-hidden="true">✅</span>
      <b style={{ fontSize: 17 }}>Chapter save हो गया</b>
      <span>{done}</span>
      {!!missing.length && <span className="small">कुछ pages बाक़ी हैं: {missing.join(', ')}। बाद में "Pages जोड़ो" से जोड़ सकते हैं।</span>}
      <span className="small muted">Priya Ma'am अब ये chapter check कर रही हैं; chapter list में % और बचे minutes दिखेंगे। "✓ Teacher तैयार" होते ही बच्चा class में ये chapter चुन सकेगा।</span>
      <div className="row" style={{ gap: 8, width: '100%' }}>
        <button className="btn" style={ghost} onClick={() => onDone(`Ch ${n} saved ✓`)}>Done</button>
        <button className="btn primary" style={{ height: 48, flex: 1 }} onClick={() => { setDone(''); setFiles([]); setSrcs([]); setDupes(''); setRanges([]); setNo(''); setTitle(''); setProgress(null); notify(''); setStep(1); }}>एक और chapter</button>
      </div>
    </div>
  );

  return (
    <div className="card col" style={{ gap: 12, padding: 14 }}>
      <div className="row" style={{ gap: 6 }} aria-label={`Step ${step} of 4`}>
        {STEPS.map((label, i) => (
          <div key={label} className="col" style={{ flex: 1, gap: 4, alignItems: 'center' }}>
            <span style={{ height: 4, width: '100%', borderRadius: 2, background: i < step ? 'var(--orange)' : 'var(--navy-line)' }} />
            <span style={{ fontSize: 10, fontWeight: 700, color: i + 1 === step ? '#FF8A57' : 'var(--muted-2)' }}>{label}</span>
          </div>
        ))}
      </div>

      {step === 1 && (
        <>
          <b>Step 1 · कौन सा chapter?</b>
          {!!book.contents?.length && (
            <div className="col" style={{ gap: 6, maxHeight: 260, overflowY: 'auto' }}>
              {book.contents.map((e) => {
                const has = chapters.find((c) => c.no === e.no);
                const on = n === e.no;
                return (
                  <button key={e.no} onClick={() => { setNo(String(e.no)); setTitle(e.title); }} aria-pressed={on}
                    className="row" style={{ minHeight: 46, borderRadius: 12, border: 0, gap: 10, padding: '6px 12px', textAlign: 'left', color: '#fff', background: on ? '#3c4788' : 'var(--navy-card)', boxShadow: on ? 'inset 0 0 0 2px #FF8A57' : 'none' }}>
                    <span className="display" style={{ width: 44, flex: 'none', fontWeight: 800, fontSize: 13, color: '#FF8A57' }}>Ch {e.no}</span>
                    <span className="grow" style={{ fontSize: 14 }}>{e.title}</span>
                    {has && <span className="small muted">{has.files.length} files</span>}
                  </button>
                );
              })}
            </div>
          )}
          <span className="small muted">{book.contents?.length ? 'List में नहीं है? खुद लिखें:' : 'Chapter का number और नाम लिखें:'}</span>
          <div className="row" style={{ gap: 8 }}>
            <div className="col" style={{ gap: 4, width: 90, flex: 'none' }}>
              <label htmlFor="ch-no" className="small muted">Chapter no.</label>
              <input id="ch-no" style={box} inputMode="numeric" value={no} onChange={(e) => setNo(e.target.value.replace(/\D/g, '').slice(0, 3))} />
            </div>
            <div className="col grow" style={{ gap: 4 }}>
              <label htmlFor="ch-title" className="small muted">Chapter का नाम</label>
              <input id="ch-title" style={box} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="जैसे Money" maxLength={80} autoComplete="off" />
            </div>
          </div>
          {existing && (chapterReady(existing)
            ? <span role="alert" className="note" style={{ boxShadow: 'inset 0 0 0 2px #14A38B' }}>✓ Ch {existing.no} "{existing.title}" पहले से है और Priya Ma'am इसे पढ़ चुकी हैं ({existing.files.length} files)। दोबारा upload की ज़रूरत नहीं; सिर्फ़ छूटे हुए pages जोड़ने हों तो आगे बढ़ो।</span>
            : <span className="small">Ch {existing.no} पहले से है ({existing.files.length} files)। नए pages उसी में जुड़ेंगे।</span>)}
          <div className="row" style={{ gap: 8 }}>
            <button className="btn" style={ghost} onClick={() => onDone()}>Cancel</button>
            <button className="btn primary" style={{ height: 48, flex: 1 }} disabled={!n} onClick={() => setStep(2)}>अगला →</button>
          </div>
        </>
      )}

      {step === 2 && (
        <>
          <b>Step 2 · Ch {n}{title ? ` · ${title}` : ''} के pages जोड़ें</b>
          <div className="row" style={{ gap: 8 }}>
            <label className="btn chalk" style={pick}>
              <Icon name="camera" size={20} color="var(--orange-deep)" /> {files.length ? 'अगला page' : 'Photo लो'}
              <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => { add(e.target.files); e.target.value = ''; }} />
            </label>
            <label className="btn chalk" style={pick}>
              <Icon name="book" size={20} color="var(--orange-deep)" /> Gallery / PDF
              <input type="file" accept="image/*,application/pdf" multiple className="sr-only" onChange={(e) => { add(e.target.files); e.target.value = ''; }} />
            </label>
          </div>
          <label style={{ border: '2px dashed ' + (dragging ? '#ffac56' : '#8797ee'), borderRadius: 16, textAlign: 'center', padding: 12, background: dragging ? '#3c4788' : '#202965', fontSize: 13 }}
            onDragOver={(e) => { e.preventDefault(); drag(true); }} onDragLeave={() => drag(false)}
            onDrop={(e) => { e.preventDefault(); drag(false); add(e.dataTransfer.files); }}>
            Computer पर: files यहाँ drop करें · {files.length} files · {(files.reduce((t, f) => t + f.size, 0) / 1048576).toFixed(1)} MB
            <input className="sr-only" type="file" multiple accept="image/*,application/pdf" onChange={(e) => { add(e.target.files); e.target.value = ''; }} />
          </label>
          {files.map((f, i) => (
            <div key={i} className="row" style={{ gap: 8, fontSize: 13, background: 'rgba(255,255,255,0.06)', borderRadius: 10, padding: '6px 10px' }}>
              <span className="muted" style={{ width: 22 }}>{i + 1}</span>
              <span className="grow" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.type === 'application/pdf' ? '📄 ' : '🖼 '}{f.name}</span>
              <button aria-label={`${f.name} हटाओ`} onClick={() => { setFiles((x) => x.filter((_, j) => j !== i)); setRanges((x) => x.filter((_, j) => j !== i)); setSrcs((x) => x.filter((_, j) => j !== i)); }} style={{ border: 0, background: 'transparent', color: '#fff', fontSize: 18, width: 36, height: 36 }}>×</button>
            </div>
          ))}
          <span className="note">हर page की photo सीधी और साफ़ लें, या पूरा chapter एक PDF में। एक बार में एक ही chapter। ज़्यादा से ज़्यादा {MAX_FILES} files।</span>
          {dupes && <div role="alert" style={{ background: '#14A38B', color: '#fff', borderRadius: 12, padding: '8px 10px', fontSize: 13, fontWeight: 600 }}>{dupes}</div>}
          {error && <div role="alert" style={{ background: 'var(--peach)', color: 'var(--ink)', borderRadius: 12, padding: '8px 10px', fontSize: 13, fontWeight: 600 }}>{error}</div>}
          <div className="row" style={{ gap: 8 }}>
            <button className="btn" style={ghost} onClick={() => setStep(1)}>← पीछे</button>
            <button className="btn primary" style={{ height: 48, flex: 1 }} disabled={!files.length || scanning} onClick={async () => { setStep(3); await read(); }}>अगला →</button>
          </div>
        </>
      )}

      {step === 3 && (
        <>
          <b>Step 3 · Page numbers और क्रम जाँचें</b>
          {scanning ? <span role="status">AI किताब पर छपे page numbers पढ़ रही है…</span> : (
            <span className="small" style={{ lineHeight: 1.45 }}>हर file के आगे किताब पर छपा page number देखें (PDF के लिए पहला और आख़िरी)। गलत हो तो ठीक कर दें।</span>
          )}
          {notice && <span role="status" className="small">{notice}</span>}
          {files.map((f, i) => (
            <div key={i} className="row" style={{ gap: 8, fontSize: 13, background: 'rgba(255,255,255,0.06)', borderRadius: 10, padding: '6px 10px' }}>
              <span className="grow" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.type === 'application/pdf' ? '📄 ' : '🖼 '}{f.name}</span>
              <label className="sr-only" htmlFor={`pg-from-${i}`}>First page {i + 1}</label>
              <input id={`pg-from-${i}`} placeholder="Page" inputMode="numeric" style={{ width: 64, height: 40, borderRadius: 10, border: 0, textAlign: 'center', fontSize: 16 }} disabled={scanning} value={ranges[i]?.start || ''}
                onChange={(e) => { const v = +e.target.value.replace(/\D/g, ''); setRanges((rs) => rs.map((r, j) => (j === i ? { start: v, end: f.type === 'application/pdf' ? r.end : v } : r))); }} />
              {f.type === 'application/pdf' && <>
                <span>–</span>
                <label className="sr-only" htmlFor={`pg-to-${i}`}>Last page {i + 1}</label>
                <input id={`pg-to-${i}`} placeholder="तक" inputMode="numeric" style={{ width: 64, height: 40, borderRadius: 10, border: 0, textAlign: 'center', fontSize: 16 }} disabled={scanning} value={ranges[i]?.end || ''}
                  onChange={(e) => { const v = +e.target.value.replace(/\D/g, ''); setRanges((rs) => rs.map((r, j) => (j === i ? { ...r, end: v } : r))); }} />
              </>}
            </div>
          ))}
          {warning && <span role="alert" className="small" style={{ color: '#FFB4A0' }}>{warning}</span>}
          {!warning && allNumbered && <span className="small">Save क्रम: {[...ranges].sort((a, b) => a.start - b.start).map((r) => (r.start === r.end ? r.start : `${r.start}–${r.end}`)).join(', ')}</span>}
          {!!missing.length && <span className="small">बीच के pages नहीं हैं: {missing.join(', ')} · अभी जोड़ें या बाद में।</span>}
          {error && <div role="alert" style={{ background: 'var(--peach)', color: 'var(--ink)', borderRadius: 12, padding: '8px 10px', fontSize: 13, fontWeight: 600, overflowWrap: 'anywhere' }}>{error}</div>}
          <div className="row" style={{ gap: 8 }}>
            <button className="btn" style={ghost} disabled={scanning} onClick={() => setStep(2)}>← Files बदलें</button>
            <button className="btn primary" style={{ height: 48, flex: 1 }} disabled={scanning || !!warning || !allNumbered} onClick={save}>✓ Save करो</button>
          </div>
          {!allNumbered && !scanning && <span className="small muted">Save से पहले हर file का page number भरें।</span>}
        </>
      )}

      {step === 4 && (
        <>
          <b>Step 4 · Save हो रहा है…</b>
          <progress style={{ width: '100%' }} value={percent} max={100} />
          <span role="status">{paused ? 'रुका हुआ' : percent === 100 ? 'Cloud में confirm हो रहा है…' : `${percent}% upload`}</span>
          {transfer && (
            <div className="row" style={{ gap: 8 }}>
              <button className="btn chalk" style={{ flex: 1 }} onClick={() => { if (paused ? transfer.resume() : transfer.pause()) pause(!paused); }}>{paused ? 'फिर शुरू' : 'रोको'}</button>
              <button className="btn chalk" style={{ flex: 1 }} onClick={() => transfer.cancel()}>Upload बंद करो</button>
            </div>
          )}
          <span className="small muted">Upload पूरा होने तक यह screen खुली रखें।</span>
        </>
      )}
    </div>
  );
}

function MoveChapter({ bookId, ch, onDone }: { bookId: string; ch: ChapterDoc; onDone: (msg?: string) => void }) {
  const books = useAllBooks();
  const [to, setTo] = useState(bookId);
  const [no, setNo] = useState(String(ch.no));
  const [title, setTitle] = useState(ch.title);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const target = books?.find((b) => b.id === to);
  const changed = to !== bookId || Number(no) !== ch.no || title.trim() !== ch.title;
  const input = { height: 44, borderRadius: 12, border: '1px solid rgba(255,255,255,0.25)', padding: '0 10px', fontSize: 15, background: 'rgba(255,255,255,0.08)', color: '#fff', minWidth: 0 } as const;
  const submit = async () => {
    setBusy(true); setErr('');
    try {
      await moveChapter(bookId, ch.id, to, Number(no), title.trim());
      onDone(to === bookId ? `Ch ${no} update हो गया ✓` : `Ch ${no} "${target?.title}" में चला गया ✓`);
    } catch (e) {
      const m = (e as { message?: string }).message ?? '';
      setErr(/not-found|internal|NOT_FOUND/i.test(m) && !/[\u0900-\u097F]/.test(m) ? 'Move नहीं हो पाया। Server update बाकी हो सकता है, थोड़ी देर बाद try करो।' : m || 'Move नहीं हो पाया');
    } finally { setBusy(false); }
  };
  return (
    <div className="col" style={{ gap: 8, padding: 12, borderRadius: 12, background: '#2A2F72' }}>
      <span style={{ fontSize: 14, fontWeight: 800 }}>Chapter सही book में भेजो</span>
      <label className="small" htmlFor={`mv-b-${ch.id}`} style={{ fontWeight: 700 }}>किस book में?</label>
      {books === null ? <span className="small muted">Loading…</span> : (
        <select id={`mv-b-${ch.id}`} value={to} onChange={(e) => setTo(e.target.value)} style={{ ...input, width: '100%' }}>
          {books.map((b) => <option key={b.id} value={b.id} style={{ color: '#000' }}>Class {b.cls} · {b.subject} · {b.title}{b.id === bookId ? ' (अभी यहाँ)' : ''}</option>)}
        </select>
      )}
      <div className="row" style={{ gap: 8 }}>
        <span className="col" style={{ gap: 4, width: 90, flex: 'none' }}>
          <label className="small" htmlFor={`mv-n-${ch.id}`} style={{ fontWeight: 700 }}>Chapter no.</label>
          <input id={`mv-n-${ch.id}`} type="number" inputMode="numeric" min={1} max={99} value={no} onChange={(e) => setNo(e.target.value)} style={input} />
        </span>
        <span className="col grow" style={{ gap: 4, minWidth: 0 }}>
          <label className="small" htmlFor={`mv-t-${ch.id}`} style={{ fontWeight: 700 }}>Chapter का नाम</label>
          <input id={`mv-t-${ch.id}`} value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} style={input} />
        </span>
      </div>
      {target && target.contents?.length ? (
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {target.contents.slice(0, 30).map((e) => (
            <button key={e.no} type="button" onClick={() => { setNo(String(e.no)); setTitle(e.title); }}
              style={{ border: 0, borderRadius: 999, padding: '4px 10px', fontSize: 12, fontWeight: 600, background: Number(no) === e.no ? 'var(--orange)' : 'rgba(255,255,255,0.1)', color: Number(no) === e.no ? 'var(--ink)' : '#fff' }}>Ch {e.no}</button>
          ))}
        </div>
      ) : null}
      <span className="small muted">Pages दोबारा upload नहीं करने पड़ेंगे। Teacher के notes भी साथ जाएँगे।</span>
      {err && <span role="alert" className="note">{err}</span>}
      <div className="row" style={{ gap: 8 }}>
        <button className="btn" style={{ height: 44, flex: 1, background: 'transparent', color: '#fff', boxShadow: 'inset 0 0 0 2px var(--navy-line)', fontSize: 14 }} onClick={() => onDone()}>रहने दो</button>
        <button className="btn primary" style={{ height: 44, flex: 1, fontSize: 14 }} disabled={busy || !changed || !(Number(no) >= 1 && Number(no) <= 99)} onClick={submit}>{busy ? 'Moving…' : to === bookId ? 'Save' : 'Move करो'}</button>
      </div>
    </div>
  );
}

function ChapterRow({ bookId, ch, open, onToggle, notify }: { bookId: string; ch: ChapterDoc; open: boolean; onToggle: () => void; notify?: (m: string) => void }) {
  const [urls, setUrls] = useState<string[] | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [moving, setMoving] = useState(false);
  const toast = useToast();
  useEffect(() => {
    if (!open || urls) return;
    Promise.all(ch.files.map((f) => fileUrl(f.path).catch(() => ''))).then(setUrls);
  }, [open, urls, ch.files]);

  return (
    <div style={{ borderRadius: 12, background: 'var(--navy-card)' }}>
      <button onClick={onToggle} aria-expanded={open} className="row" style={{ width: '100%', minHeight: 50, border: 0, background: 'transparent', color: '#fff', gap: 10, padding: '8px 12px', textAlign: 'left' }}>
        <span className="display" style={{ fontWeight: 800, fontSize: 13, width: 44, flex: 'none', color: '#FF8A57' }}>Ch {ch.no}</span>
        <span className="grow" style={{ fontSize: 14, fontWeight: 600 }}>{ch.title}</span>
        <span className="col" style={{ alignItems: 'flex-end', gap: 2, flex: 'none' }}>
          <span className="small muted">{ch.files.length} {ch.files.length === 1 ? 'file' : 'files'}</span>
          <BriefProgress ch={ch} parent />
        </span>
      </button>
      {open && (
        <div className="col" style={{ gap: 8, padding: '0 12px 12px' }}>
          {briefInfo(ch).state === 'error' && (
            <div className="col" style={{ gap: 6 }}>
              <span className="note">Priya Ma'am ये pages नहीं पढ़ पाईं{ch.briefError ? `: ${ch.briefError}` : ''}। फिर से पढ़वाओ; ना हो तो साफ़ photo से pages दोबारा जोड़ो।</span>
              <button className="btn blue" style={{ width: 'auto', alignSelf: 'flex-start', height: 38, padding: '0 14px', fontSize: 13 }} onClick={() => retryBrief(bookId, ch.id).then(() => toast.show('Teacher फिर से पढ़ रही है…')).catch(() => toast.show('नहीं हो पाया, internet check करो'))}>↻ फिर से पढ़वाओ</button>
            </div>
          )}
          <small>Pages: {ch.files.map(f=>f.start?(f.start===f.end?f.start:f.start+'–'+f.end):'unknown').join(', ')} {gaps(ch.files).length?' · Missing '+gaps(ch.files).join(', '):''}</small>
          {!urls ? <span className="small muted">Loading…</span> : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(72px, 1fr))', gap: 6 }}>
              {ch.files.map((f, i) => (
                <a key={f.path} href={urls[i] || undefined} target="_blank" rel="noreferrer" style={{ aspectRatio: '3 / 4', borderRadius: 8, overflow: 'hidden', background: '#2E377A', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: 12, textDecoration: 'none' }}>
                  {!urls[i]?<span>File unavailable</span>:f.type === 'image' ? <img src={urls[i]} alt={`Page ${i + 1}`} style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <span>📄 PDF {f.start}–{f.end}</span>}
                </a>
              ))}
            </div>
          )}
          {moving ? <MoveChapter bookId={bookId} ch={ch} onDone={(m) => { setMoving(false); if (m) (notify ?? toast.show)(m); }} /> : !confirm ? (
            <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
              <button className="btn blue" style={{ width: 'auto', height: 40, padding: '0 14px', fontSize: 13 }} onClick={() => setMoving(true)}>↔ दूसरी book में भेजो / number बदलो</button>
              <button className="small" style={{ border: 0, background: 'transparent', color: '#FF8A8A', fontWeight: 700, padding: 4 }} onClick={() => setConfirm(true)}>Chapter हटाओ</button>
            </div>
          ) : (
            <div className="row" style={{ gap: 8 }}>
              <span className="small grow">Chapter {ch.no} और उसके सारे pages हमेशा के लिए हट जाएँगे।</span>
              <button className="small" style={{ border: 0, borderRadius: 10, background: 'transparent', color: '#fff', padding: '6px 10px', boxShadow: 'inset 0 0 0 1px var(--navy-line)' }} onClick={() => setConfirm(false)}>रहने दो</button>
              <button className="small" style={{ border: 0, borderRadius: 10, background: '#C9302C', color: '#fff', padding: '6px 10px', fontWeight: 700 }} onClick={() => deleteChapter(bookId, ch).catch((e) => toast.show(`नहीं हट पाया: ${(e as Error).message}`))}>हाँ, हटाओ</button>
            </div>
          )}
        </div>
      )}
      {toast.node}
    </div>
  );
}
