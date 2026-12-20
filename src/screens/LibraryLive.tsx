// Book library (cloud mode): pick a child → their class's books → upload any chapter (photos page by page, or a PDF).
import type { UploadTask } from 'firebase/storage';
import { useEffect, useState } from 'react';
import { ChildChips, Icon, useToast } from '../components';
import { useStore } from '../store';
import { CLASS3_BOOKS } from '../data';
import { gaps, mergePages } from '../bookPages';
import { previewLabels, addBooks, addChapter, deleteChapter, fileUrl, useBooks, useChapters, type BookDoc, type ChapterDoc } from '../library';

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
    <div className="screen navy" style={{ gap: 12 }}>
      {header}
      <ChildChips value={child?.id ?? null} onChange={setChildId} />
      {!child ? (
        <span className="muted">पहले एक बच्चा जोड़ो।</span>
      ) : book ? (
        <BookView book={book} onBack={() => setBookId(null)} />
      ) : (
        books===undefined ? <p role="alert">Books could not load. Check network and sign-in.</p> : <BookList cls={child.cls} books={books} onOpen={setBookId} />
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
  const nextNo = 0;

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
      {adding && <ChapterForm chapters={chapters??[]} bookId={book.id} defaultNo={nextNo} onDone={(msg) => { setAdding(false); if (msg) toast.show(msg); }} />}

      {chapters === undefined ? <p role="alert">Cannot read saved chapters. Check sign-in and connection.</p> : chapters === null ? (
        <span className="muted">Loading…</span>
      ) : chapters.length === 0 && !adding ? (
        <span className="muted" style={{ fontSize: 13 }}>अभी कोई chapter upload नहीं हुआ। किसी भी chapter से शुरू कर सकते हो, क्रम ज़रूरी नहीं।</span>
      ) : (
        <div className="col" style={{ gap: 6 }}>
          {chapters.map((c) => (
            <ChapterRow key={c.id+c.files.map(f=>f.path).join()} bookId={book.id} ch={c} open={openId === c.id} onToggle={() => setOpenId(openId === c.id ? null : c.id)} />
          ))}
        </div>
      )}
      {toast.node}
    </>
  );
}

function ChapterForm({ bookId, defaultNo, onDone,chapters }: { chapters:ChapterDoc[]; bookId: string; defaultNo: number; onDone: (msg?: string) => void }) {
  const [no, setNo] = useState(defaultNo?String(defaultNo):'');
  const [title, setTitle] = useState('');
  const [ranges,setRanges]=useState<{start:number;end:number}[]>([]);
  const [scanning,scan]=useState(false);
  const [notice,notify]=useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [dragging,drag]=useState(false);
  const [transfer,setTransfer]=useState<UploadTask|null>(null);
  const [paused,pause]=useState(false);
  const [progress, setProgress] = useState<[number, number] | null>(null);
  const [error, setError] = useState('');

  const add = (list: FileList | null) => {
    if (!list?.length) return;
    const ok = Array.from(list).filter((f) => f.type.startsWith('image/') || f.type === 'application/pdf');
    const big = ok.find((f) => f.type === 'application/pdf' && f.size > MAX_PDF_MB * 1024 * 1024);
    if (big) { setError(`${big.name} ${MAX_PDF_MB} MB से बड़ी है। छोटी PDF या photos भेजो।`); return; }
    setError('');
    if(files.length+ok.length>MAX_FILES){setError('Maximum 30 files. No files added.');return;}
    if(!ok.length){setError('Select an image or PDF.');return;}
    setFiles(f=>[...f,...ok]);
    setRanges(r=>[...r,...ok.map(()=>({start:0,end:0}))]);
  };

  const read=async()=>{
    scan(true); setError(''); notify('');
    const result=[...ranges], notes:string[]=[];
    const chaptersFound=new Set<number>();
    for (const [i,file] of files.entries()){
      try{
        const r=await previewLabels(file);
        if(r.chapter) chaptersFound.add(r.chapter);
        if(r.mixed){notes.push(file.name+' · split different chapters before saving');continue;}
        if(r.start && (r.count===1||r.end-r.start+1===r.count)){
          result[i]={start:r.start,end:r.count===1?r.start:r.end};
        } else notes.push(file.name+' · confirm page numbers manually');
        if(!title && r.title && i===0) setTitle(r.title);
      }catch{notes.push(file.name+' · could not detect. Enter numbers manually.');}
    }
    if(!no && chaptersFound.size===1)setNo(String([...chaptersFound][0]));
    if(chaptersFound.size)notes.push('Detected chapter(s): '+[...chaptersFound].join(', ')+'. Check Chapter no. above.');
    setRanges(result); notify(notes.join(' ')||'Check page numbers before saving.');scan(false);
  };
  const existing=chapters.find(c=>c.no===Number(no));
  let warning='';
  let missing:string[]=[];
  try{
    const combined=mergePages(existing?.files??[],ranges.map((r,i)=>({...r,path:'new'+i,type:'image',name:''})));
    missing=gaps(combined);
  }catch(e){warning=(e as Error).message;}
  const save = async () => {
    const n = parseInt(no, 10);
    if (!n || n < 1 || !files.length || warning) return;
    pause(false); setProgress([0,1]);
    setError('');
    try {
      await addChapter(bookId, n, title.trim(), files, ranges, (d, t) => setProgress([d, t]),setTransfer);
      onDone(`Chapter ${n} upload हो गया ✓`);
    } catch (e) {
      setProgress(null);
      setError(`Save failed: ${(e as { code?: string; message?: string }).code ?? (e as Error).message}. Files selected हैं, फिर कोशिश करें।`);
    }
  };

  const busy = progress !== null || scanning;
  const percent=progress?Math.floor(100*progress[0]/Math.max(progress[1],1)):0;
  useEffect(()=>{
    if(!busy)return;
    const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue=true;};
    window.addEventListener('beforeunload',warn);
    return ()=>window.removeEventListener('beforeunload',warn);
  },[busy]);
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

      <label style={{border:'2px dashed '+(dragging?'#ffac56':'#8797ee'),borderRadius:20,
        textAlign:'center',padding:18,cursor:busy?'wait':'pointer',background:dragging?'#3c4788':'#202965',display:'grid',gap:6}}
        onDragOver={e=>{e.preventDefault();if(!busy)drag(true);}} onDragLeave={()=>drag(false)}
        onDrop={e=>{e.preventDefault();drag(false);if(!busy)add(e.dataTransfer.files);}}>
        <span style={{fontSize:28,color:'#ffae64'}}>⊕</span>
        <b>Drop PDFs & photos here</b><span>or tap to choose files</span>
        <small>PDF up to 22 MB · {files.length} files · {(files.reduce((n,f)=>n+f.size,0)/1048576).toFixed(1)} MB</small>
        <input className="sr-only" type="file" multiple accept="image/*,application/pdf" disabled={busy} onChange={e=>{add(e.target.files);e.target.value='';}}/>
      </label>
      {progress && <div className="col" style={{gap:6}}>
        <progress style={{width:'100%'}} value={percent} max={100}/>
        <span role="status">{paused?'Paused':percent===100?'Verifying cloud save…':percent+'% uploaded'}</span>
        {transfer && <div className="row" style={{gap:10}}>
          <button className="btn chalk" onClick={()=>{if(paused?transfer.resume():transfer.pause())pause(!paused);}}>{paused?'Resume':'Pause'}</button>
          <button className="btn chalk" onClick={()=>transfer.cancel()}>Stop upload</button>
        </div>}
      </div>}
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
          <button className="btn chalk" disabled={busy} onClick={read}>{scanning?'Reading…':'Read printed pages with AI'}</button>
          <small>One chapter per upload. Check printed page numbers, not PDF index. For PDF enter first and last. AI checks outer pages only.</small>
          {notice && <span role="status">{notice}</span>}
          {existing && <small>Adding pages to Ch {existing.no} · {existing.title}</small>}
          {files.map((f, i) => (
            <div key={i} className="row" style={{ gap: 8, fontSize: 13, background: 'rgba(255,255,255,0.06)', borderRadius: 10, padding: '6px 10px' }}>
              <span className="muted" style={{ width: 22 }}>{i + 1}</span>
              <span className="grow" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.type === 'application/pdf' ? '📄 ' : '🖼 '}{f.name}</span>
              <input aria-label={'First page '+(i+1)} placeholder="From" style={{width:52,height:36}} type="number" min="1" disabled={busy} value={ranges[i]?.start||''} onChange={e=>{const start=+e.target.value;setRanges(rs=>rs.map((r,j)=>j===i?{start,end:f.type==='application/pdf'?r.end:start}:r));}}/>
              {f.type==='application/pdf'&&<input aria-label={'Last page '+(i+1)} placeholder="To" style={{width:52,height:36}} type="number" min="1" disabled={busy} value={ranges[i]?.end||''} onChange={e=>{const end=+e.target.value;setRanges(rs=>rs.map((r,j)=>j===i?{...r,end}:r));}}/>}
              {!busy && <button aria-label={`${f.name} हटाओ`} onClick={() => {setFiles(x=>x.filter((_,j)=>j!==i));setRanges(x=>x.filter((_,j)=>j!==i));}} style={{ border: 0, background: 'transparent', color: '#fff', fontSize: 18, width: 32, height: 32 }}>×</button>}
            </div>
          ))}
        </div>
      )}

      {warning && <small role="alert">{warning}</small>}
      {!!missing.length && <small>Missing pages: {missing.join(', ')} · Add now or later.</small>}
      {!!files.length&&!warning&&<small>Save order: {[...ranges].sort((a,b)=>a.start-b.start).map(r=>r.start===r.end?r.start:r.start+'–'+r.end).join(', ')}</small>}
      {error && <div role="alert" style={{ background: 'var(--peach)', color: 'var(--ink)', borderRadius: 12, padding: '8px 10px', fontSize: 13, fontWeight: 600, overflowWrap: 'anywhere' }}>{error}</div>}

      <div className="row" style={{ gap: 8 }}>
        <button className="btn" style={{ height: 46, flex: 1, background: 'transparent', color: '#fff', boxShadow: 'inset 0 0 0 2px var(--navy-line)' }} disabled={busy} onClick={() => onDone()}>Cancel</button>
        <button className="btn primary" style={{ height: 46, flex: 2 }} disabled={busy || !!warning || !files.length || !parseInt(no, 10)} onClick={save}>
          {scanning ? 'Reading…' : busy ? 'Saving…' : `Upload करो · ${files.length} ${files.length === 1 ? 'file' : 'files'}`}
        </button>
      </div>
      <span className="note">किसी भी क्रम में pages जोड़ें। एक बार में एक chapter रखें। ज़्यादा से ज़्यादा {MAX_FILES} files।</span>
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
