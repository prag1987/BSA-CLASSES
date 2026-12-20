// Weekly test and exam prep (cloud mode). Both run inside the AI class with a special class type:
// test = 6 questions, no hints, score at the end; revision = recap + exam-style questions across chapters;
// practice = redo saved mistakes. Results come from the class records (lessons).
import { useEffect, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { Doodles, Header } from '../components';
import { go } from '../router';
import { cloud, useActiveChild } from '../store';
import { nextClass } from '../engine';
import { useBooks, useChapters, chapterReady, type BookDoc, type ChapterDoc } from '../library';
import { BriefProgress } from './BriefProgress';
import { useLearning } from '../learning';
import { BookList } from './BookList';

type LessonRow = { kind?: string; topic?: string; chapter?: string | null; testCorrect?: number | null; testTotal?: number | null; endedAt?: { toMillis(): number } };

function useLessons(childId?: string) {
  const [rows, setRows] = useState<LessonRow[] | null>(null);
  useEffect(() => {
    const uid = cloud?.auth.currentUser?.uid;
    if (!cloud || !uid || !childId) return;
    return onSnapshot(query(collection(cloud.db, 'families', uid, 'lessons'), where('childId', '==', childId)),
      (s) => setRows(s.docs.map((d) => d.data() as LessonRow).sort((a, b) => (b.endedAt?.toMillis() ?? 0) - (a.endedAt?.toMillis() ?? 0))),
      () => setRows([]));
  }, [childId]);
  return rows;
}

export type Pick = { book: BookDoc; no: number; title: string; chapterId?: string };

/** Book → chapter(s) picker. Chapters come from uploads and from the book's Index. */
export function ChapterPicker({ childId, cls, multi, onPick }: { childId: string; cls: number; multi?: boolean; onPick: (p: Pick[]) => void }) {
  const books = useBooks(cls);
  const [bookId, setBookId] = useState<string | null>(null);
  const chapters = useChapters(bookId);
  const [chosen, setChosen] = useState<number[]>([]);
  const book = books?.find((b) => b.id === bookId);
  const tile = { minHeight: 52, borderRadius: 14, border: 0, background: 'var(--green-card)', color: 'var(--chalk)', padding: '8px 12px', textAlign: 'left', display: 'flex', alignItems: 'center', gap: 10, fontSize: 14, fontWeight: 600 } as const;

  if (books === null) return <span className="muted">Loading…</span>;
  if (!books?.length) return <span className="note">Abhi koi book nahi hai. Mummy/Papa se Parent Zone → Books mein book aur Index add karwao.</span>;
  if (!book) return <BookList childId={childId} books={books} tileStyle={tile} onOpen={(b) => setBookId(b.id)} />;
  const rows = [
    ...(chapters ?? []).map((c) => ({ no: c.no, title: c.title, chapterId: c.id as string | undefined, pages: c.files.length, ch: c as ChapterDoc | undefined })),
    ...(book.contents ?? []).filter((e) => !(chapters ?? []).some((c) => c.no === e.no)).map((e) => ({ no: e.no, title: e.title, chapterId: undefined, pages: 0, ch: undefined as ChapterDoc | undefined })),
  ].sort((a, b) => a.no - b.no);
  const toPick = (r: (typeof rows)[number]): Pick => ({ book, no: r.no, title: r.title, chapterId: r.chapterId });
  return (
    <div className="col" style={{ gap: 8 }}>
      <button className="btn chalk" style={{ height: 40, fontSize: 13, fontFamily: 'var(--font)' }} onClick={() => { setBookId(null); setChosen([]); }}>‹ {book.title}</button>
      {chapters === null ? <span className="muted">Loading…</span> : rows.length === 0 ? (
        <span className="note">Is book ka Index ya chapter abhi upload nahi hua.</span>
      ) : rows.map((r) => {
        const on = chosen.includes(r.no);
        const usable = (!multi || !!r.chapterId) && (!r.ch || chapterReady(r.ch));
        return (
          <button key={r.no} disabled={!usable} aria-pressed={multi ? on : undefined} style={{ ...tile, opacity: usable ? 1 : 0.5, boxShadow: on ? 'inset 0 0 0 3px #FF8A57' : 'none' }}
            onClick={() => (multi ? setChosen((c) => (on ? c.filter((x) => x !== r.no) : c.length < 4 ? [...c, r.no] : c)) : onPick([toPick(r)]))}>
            <span className="display" style={{ width: 46, flex: 'none', color: 'var(--peach)', fontWeight: 800, fontSize: 13 }}>Ch {r.no}</span>
            <span className="grow">{r.title}</span>
            {r.ch ? <BriefProgress ch={r.ch} /> : <span className="small muted">Index only</span>}
          </button>
        );
      })}
      {multi && <span className="small muted">4 chapters tak chuno (sirf uploaded chapters).</span>}
      {multi && chosen.length > 0 && (
        <button className="btn primary" style={{ height: 50 }} onClick={() => onPick(rows.filter((r) => chosen.includes(r.no)).map(toPick))}>Revision shuru karo · {chosen.length} chapters</button>
      )}
    </div>
  );
}

export function WeeklyTestLive() {
  const child = useActiveChild();
  const lessons = useLessons(child?.id);
  const [picking, setPicking] = useState(false);
  if (!child) { go('who'); return null; }
  const tests = (lessons ?? []).filter((l) => l.kind === 'test' && l.testTotal);
  const recent = (lessons ?? []).filter((l) => l.kind !== 'orientation' && l.kind !== 'test').slice(0, 5);
  const start = (p?: Pick) => {
    nextClass.plan = p
      ? { mode: 'test', label: `Weekly test · Ch ${p.no}: ${p.title}`, bookId: p.book.id, ...(p.chapterId ? { chapterId: p.chapterId } : { contentsNo: p.no }) }
      : { mode: 'test', label: 'Weekly test · is hafte ke topics' };
    go('classroom');
  };
  return (
    <div className="screen green">
      <Doodles opacity={0.1} />
      <Header back="home" title="Weekly test" sub={`${child.name} · 6 sawal · no hints`} />
      <div className="card chalk col" style={{ gap: 10, padding: 16 }}>
        <span className="display" style={{ fontSize: 17, fontWeight: 800 }}>Test kaise hoga?</span>
        <span style={{ fontSize: 14, lineHeight: 1.5 }}>Teacher 6 sawal ek-ek karke puchhegi. Test ke beech hint nahi milega. Aakhir mein score aur kya revise karna hai, woh batayegi.</span>
        {!picking ? (
          <>
            <button className="btn primary" style={{ height: 50 }} onClick={() => start()} disabled={!recent.length}>Is hafte padhe topics ka test</button>
            {!recent.length && <span className="small" style={{ color: '#7A4A1D' }}>Pehle kuch classes karo, phir yahan test milega. Ya neeche se chapter chuno.</span>}
            <button className="btn chalk" style={{ height: 48, fontFamily: 'var(--font)', fontSize: 14, boxShadow: 'inset 0 0 0 2px var(--green)' }} onClick={() => setPicking(true)}>Chapter chunkar test</button>
          </>
        ) : null}
      </div>
      {picking && <ChapterPicker childId={child.id} cls={child.cls} onPick={(p) => start(p[0])} />}
      <div className="card col" style={{ gap: 8 }}>
        <span style={{ fontSize: 14, fontWeight: 700 }}>Pichhle tests</span>
        {lessons === null ? <span className="muted">Loading…</span> : !tests.length ? <span className="small muted">Abhi koi test nahi hua.</span> : tests.slice(0, 6).map((t, i) => (
          <div key={i} className="row" style={{ gap: 10, minHeight: 30 }}>
            <span className="grow" style={{ fontSize: 13, fontWeight: 600 }}>{t.chapter || t.topic || 'Test'}</span>
            <span className="display" style={{ fontWeight: 800, fontSize: 13 }}>{t.testCorrect}/{t.testTotal}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ExamPrepLive() {
  const child = useActiveChild();
  const { data } = useLearning(child?.id);
  const [picking, setPicking] = useState(false);
  if (!child) { go('who'); return null; }
  const mistakes = data?.corrections ?? [];
  const weak = (data?.skills ?? []).filter((s) => s.level === 'Review' || s.wrong > s.independent).slice(0, 5);
  const revise = (p: Pick[]) => {
    nextClass.plan = { mode: 'revision', label: `Exam prep · ${p.map((x) => `Ch ${x.no}`).join(', ')}`, bookId: p[0].book.id, chapterIds: p.map((x) => x.chapterId!).filter(Boolean) };
    go('classroom');
  };
  const practise = () => {
    nextClass.plan = { mode: 'practice', label: 'Exam prep · meri galtiyan', focus: [...mistakes, ...weak.map((s) => `${s.subject}: ${s.concept}`)].slice(0, 8) };
    go('classroom');
  };
  return (
    <div className="screen green">
      <Doodles opacity={0.1} />
      <Header back="home" title="Exam prep" sub={child.name} />
      <div className="card chalk col" style={{ gap: 10, padding: 16 }}>
        <span className="display" style={{ fontSize: 17, fontWeight: 800 }}>1 · Chapters revise karo</span>
        <span style={{ fontSize: 14, lineHeight: 1.5 }}>4 chapters tak chuno. Teacher har chapter ka chhota recap karegi, phir exam jaise sawal puchhegi.</span>
        {!picking && <button className="btn primary" style={{ height: 50 }} onClick={() => setPicking(true)}>Chapters chuno</button>}
      </div>
      {picking && <ChapterPicker childId={child.id} cls={child.cls} multi onPick={revise} />}
      <div className="card chalk col" style={{ gap: 10, padding: 16 }}>
        <span className="display" style={{ fontSize: 17, fontWeight: 800 }}>2 · Meri galtiyan</span>
        {mistakes.length || weak.length ? (
          <>
            {[...mistakes.slice(0, 4), ...weak.slice(0, 3).map((s) => `${s.subject} · ${s.concept}`)].map((m) => (
              <span key={m} style={{ fontSize: 13, lineHeight: 1.4 }}>• {m}</span>
            ))}
            <button className="btn primary" style={{ height: 50 }} onClick={practise}>Galtiyon ki practice karo</button>
          </>
        ) : <span className="small" style={{ color: '#3D5C4F' }}>Copy check aur classes se galtiyan yahan aayengi.</span>}
      </div>
    </div>
  );
}

/** Student "My books" in cloud mode: the family's uploaded books for this class; tap a chapter to study it now. */
export function BooksLive() {
  const child = useActiveChild();
  if (!child) { go('who'); return null; }
  const study = (p: Pick[]) => {
    const x = p[0];
    nextClass.plan = { mode: 'class', label: `${x.book.subject} · Ch ${x.no}: ${x.title}`, bookId: x.book.id, ...(x.chapterId ? { chapterId: x.chapterId } : { contentsNo: x.no }) };
    go('classroom');
  };
  return (
    <div className="screen green">
      <Doodles opacity={0.1} />
      <Header back="home" title="My books" sub={`Class ${child.cls} · chapter chuno, teacher wahi padhayegi`} />
      <ChapterPicker childId={child.id} cls={child.cls} onPick={study} />
    </div>
  );
}
