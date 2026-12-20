// Book library (cloud mode): pick a child → their class's books → upload any chapter (photos page by page, or a PDF).
import { useEffect, useState } from 'react';
import { ChildChips, Icon, useToast } from '../components';
import { useStore } from '../store';
import { CLASS3_BOOKS } from '../data';
import { addBooks, addChapter, deleteChapter, fileUrl, useBooks, useChapters, type BookDoc, type ChapterDoc } from '../library';

const MAX_FILES = 30;
const MAX_PDF_MB = 25;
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
    <div className="screen navy" style={{ gap: 12 }}>
      {header}
      <ChildChips value={child?.id ?? null} onChange={setChildId} />
      {!child ? (
        <span className="muted">पहले एक बच्चा जोड़ो।</span>
      ) : book ? (
        <BookView book={book} onBack={() => setBookId(null)} />
      ) : (
        <BookList cls={child.cls} books={books} onOpen={setBookId} />
      )}
      <span className="note spacer">Family use only: किताबों के scans सिर्फ़ आपके family account में रहते हैं, किसी और family के साथ share नहीं होते।</span>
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

      <div className="col" style={{ gap: 6 }}>
        {books.map((b) => (
          <button key={b.id} onClick={() => onOpen(b.id)} className="row" style={{ minHeight: 52, borderRadius: 12, border: 0, background: 'var(--navy-card)', color: '#fff', gap: 10, padding: '8px 12px', textAlign: 'left' }}>
            <span style={{ fontSize: 11, fontWeight: 800, width: 60, flex: 'none' }} className="muted">{b.subject}</span>
            <span className="grow" style={{ fontSize: 14, fontWeight: 600 }}>{b.title}</span>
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
  const [adding, setAdding] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const nextNo = (chapters ?? []).reduce((m, c) => Math.max(m, c.no), 0) + 1;

  return (
    <>
      <div className="row" style={{ gap: 10 }}>
        <button className="icon-btn" aria-label="Books पर वापस" onClick={onBack} style={{ background: 'var(--navy-card)', color: '#fff' }}>‹</button>
        <div className="col grow" style={{ gap: 2 }}>
          <span style={{ fontSize: 16, fontWeight: 800 }}>{book.title}</span>
          <span className="small muted">{book.subject} · Class {book.cls} · {chapters?.length ?? 0} chapters</span>
        </div>
      </div>

      {!adding && <button className="btn primary" style={{ height: 48 }} onClick={() => setAdding(true)}>+ Chapter upload करो</button>}
      {adding && <ChapterForm bookId={book.id} defaultNo={nextNo} onDone={(msg) => { setAdding(false); if (msg) toast.show(msg); }} />}

      {chapters === null ? (
        <span className="muted">Loading…</span>
      ) : chapters.length === 0 && !adding ? (
        <span className="muted" style={{ fontSize: 13 }}>अभी कोई chapter upload नहीं हुआ। किसी भी chapter से शुरू कर सकते हो, क्रम ज़रूरी नहीं।</span>
      ) : (
        <div className="col" style={{ gap: 6 }}>
          {chapters.map((c) => (
            <ChapterRow key={c.id} bookId={book.id} ch={c} open={openId === c.id} onToggle={() => setOpenId(openId === c.id ? null : c.id)} />
          ))}
        </div>
      )}
      {toast.node}
    </>
  );
}

function ChapterForm({ bookId, defaultNo, onDone }: { bookId: string; defaultNo: number; onDone: (msg?: string) => void }) {
  const [no, setNo] = useState(String(defaultNo));
  const [title, setTitle] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [progress, setProgress] = useState<[number, number] | null>(null);
  const [error, setError] = useState('');

  const add = (list: FileList | null) => {
    if (!list?.length) return;
    const ok = Array.from(list).filter((f) => f.type.startsWith('image/') || f.type === 'application/pdf');
    const big = ok.find((f) => f.type === 'application/pdf' && f.size > MAX_PDF_MB * 1024 * 1024);
    if (big) { setError(`${big.name} ${MAX_PDF_MB} MB से बड़ी है। छोटी PDF या photos भेजो।`); return; }
    setError('');
    setFiles((f) => [...f, ...ok].slice(0, MAX_FILES));
  };

  const save = async () => {
    const n = parseInt(no, 10);
    if (!n || n < 1 || !files.length) return;
    setError('');
    try {
      await addChapter(bookId, n, title.trim() || `Chapter ${n}`, files, (d, t) => setProgress([d, t]));
      onDone(`Chapter ${n} upload हो गया ✓`);
    } catch (e) {
      setProgress(null);
      setError(`Upload नहीं हो पाया: ${(e as { code?: string; message?: string }).code ?? (e as Error).message}. Internet देखो और फिर try करो।`);
    }
  };

  const busy = progress !== null;
  const pick = { fontFamily: 'var(--font)', fontSize: 14, cursor: 'pointer', height: 50, flex: 1 } as const;
  return (
    <div className="card col" style={{ gap: 10, padding: 14 }}>
      <div className="row" style={{ gap: 8 }}>
        <div className="col" style={{ gap: 4, width: 90, flex: 'none' }}>
          <label htmlFor="ch-no" className="small muted">Chapter no.</label>
          <input id="ch-no" style={box} inputMode="numeric" value={no} onChange={(e) => setNo(e.target.value.replace(/\D/g, '').slice(0, 3))} disabled={busy} />
        </div>
        <div className="col grow" style={{ gap: 4 }}>
          <label htmlFor="ch-title" className="small muted">Chapter का नाम</label>
          <input id="ch-title" style={box} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="जैसे Money" maxLength={80} autoComplete="off" disabled={busy} />
        </div>
      </div>

      <div className="row" style={{ gap: 8 }}>
        <label className="btn chalk" style={{ ...pick, opacity: busy ? 0.6 : 1 }}>
          <Icon name="camera" size={20} color="var(--orange-deep)" /> {files.length ? 'अगला page' : 'Photo लो'}
          <input type="file" accept="image/*" capture="environment" className="sr-only" disabled={busy} onChange={(e) => { add(e.target.files); e.target.value = ''; }} />
        </label>
        <label className="btn chalk" style={{ ...pick, opacity: busy ? 0.6 : 1 }}>
          <Icon name="book" size={20} color="var(--orange-deep)" /> Gallery / PDF
          <input type="file" accept="image/*,application/pdf" multiple className="sr-only" disabled={busy} onChange={(e) => { add(e.target.files); e.target.value = ''; }} />
        </label>
      </div>

      {files.length > 0 && (
        <div className="col" style={{ gap: 4 }}>
          {files.map((f, i) => (
            <div key={i} className="row" style={{ gap: 8, fontSize: 13, background: 'rgba(255,255,255,0.06)', borderRadius: 10, padding: '6px 10px' }}>
              <span className="muted" style={{ width: 22 }}>{i + 1}</span>
              <span className="grow" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.type === 'application/pdf' ? '📄 ' : '🖼 '}{f.name}</span>
              {!busy && <button aria-label={`${f.name} हटाओ`} onClick={() => setFiles((x) => x.filter((_, j) => j !== i))} style={{ border: 0, background: 'transparent', color: '#fff', fontSize: 18, width: 32, height: 32 }}>×</button>}
            </div>
          ))}
        </div>
      )}

      {error && <div role="alert" style={{ background: 'var(--peach)', color: 'var(--ink)', borderRadius: 12, padding: '8px 10px', fontSize: 13, fontWeight: 600, overflowWrap: 'anywhere' }}>{error}</div>}

      <div className="row" style={{ gap: 8 }}>
        <button className="btn" style={{ height: 46, flex: 1, background: 'transparent', color: '#fff', boxShadow: 'inset 0 0 0 2px var(--navy-line)' }} disabled={busy} onClick={() => onDone()}>Cancel</button>
        <button className="btn primary" style={{ height: 46, flex: 2 }} disabled={busy || !files.length || !parseInt(no, 10)} onClick={save}>
          {busy ? `Upload… ${progress![0]}/${progress![1]}` : `Upload करो · ${files.length} ${files.length === 1 ? 'file' : 'files'}`}
        </button>
      </div>
      <span className="note">हर page की photo क्रम से लो, या पूरा chapter एक PDF में। ज़्यादा से ज़्यादा {MAX_FILES} files।</span>
    </div>
  );
}

function ChapterRow({ bookId, ch, open, onToggle }: { bookId: string; ch: ChapterDoc; open: boolean; onToggle: () => void }) {
  const [urls, setUrls] = useState<string[] | null>(null);
  const [confirm, setConfirm] = useState(false);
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
        <span className="small muted">{ch.files.length} {ch.files.length === 1 ? 'file' : 'files'}</span>
      </button>
      {open && (
        <div className="col" style={{ gap: 8, padding: '0 12px 12px' }}>
          {!urls ? <span className="small muted">Loading…</span> : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(72px, 1fr))', gap: 6 }}>
              {ch.files.map((f, i) => (
                <a key={f.path} href={urls[i] || undefined} target="_blank" rel="noreferrer" style={{ aspectRatio: '3 / 4', borderRadius: 8, overflow: 'hidden', background: '#2E377A', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: 12, textDecoration: 'none' }}>
                  {f.type === 'image' && urls[i] ? <img src={urls[i]} alt={`Page ${i + 1}`} style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <span>📄 PDF</span>}
                </a>
              ))}
            </div>
          )}
          {!confirm ? (
            <button className="small" style={{ alignSelf: 'flex-start', border: 0, background: 'transparent', color: '#FF8A8A', fontWeight: 700, padding: 4 }} onClick={() => setConfirm(true)}>Chapter हटाओ</button>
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
