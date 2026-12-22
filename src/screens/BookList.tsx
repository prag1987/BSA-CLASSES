// Book list used before class, in My books and in tests: subject tabs + the last-read book on top.
// "Last read" comes from the child's class records (works on every device) plus this phone's last pick.
// The subject tab of the last-read book (or the tab the child last tapped) opens first next time.
import { useEffect, useMemo, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { cloud } from '../store';
import type { BookDoc } from '../library';

const keyFor = (childId: string) => `bsa-books-${childId}`;
type Saved = { bookId?: string; subject?: string; at?: number };

function readSaved(childId: string): Saved {
  try { return JSON.parse(localStorage.getItem(keyFor(childId)) || '{}') as Saved; } catch { return {}; }
}
function writeSaved(childId: string, patch: Saved) {
  try { localStorage.setItem(keyFor(childId), JSON.stringify({ ...readSaved(childId), ...patch })); } catch { /* private mode */ }
}

/** Remember which book the child opened (call when a book is picked). */
export function rememberBook(childId: string, book: BookDoc) {
  writeSaved(childId, { bookId: book.id, subject: book.subject, at: Date.now() });
}

/** bookId → last time it was studied (ms), from class records. */
function useLastStudied(childId: string) {
  const [map, setMap] = useState<Record<string, number>>({});
  useEffect(() => {
    const uid = cloud?.auth.currentUser?.uid;
    if (!cloud || !uid) return;
    return onSnapshot(query(collection(cloud.db, 'families', uid, 'lessons'), where('childId', '==', childId)), (s) => {
      const m: Record<string, number> = {};
      s.docs.forEach((d) => {
        const r = d.data() as { bookId?: string | null; endedAt?: { toMillis(): number } };
        const t = r.endedAt?.toMillis() ?? 0;
        if (r.bookId && t > (m[r.bookId] ?? 0)) m[r.bookId] = t;
      });
      setMap(m);
    }, () => undefined);
  }, [childId]);
  return map;
}

export function BookList({ childId, books, onOpen, tileStyle }: { childId: string; books: BookDoc[]; onOpen: (b: BookDoc) => void; tileStyle: React.CSSProperties }) {
  const studied = useLastStudied(childId);
  const saved = useMemo(() => readSaved(childId), [childId]);
  const last = (b: BookDoc) => Math.max(studied[b.id] ?? 0, saved.bookId === b.id ? saved.at ?? 0 : 0);
  const sorted = useMemo(() => [...books].sort((a, b) => last(b) - last(a)), [books, studied]); // eslint-disable-line react-hooks/exhaustive-deps
  const subjects = useMemo(() => [...new Set(books.map((b) => b.subject))], [books]);
  const recent = sorted[0] && last(sorted[0]) > 0 ? sorted[0] : null;
  const preferred = saved.subject && (saved.subject === 'All' || subjects.includes(saved.subject)) ? saved.subject : recent?.subject ?? 'All';
  const [tab, setTab] = useState<string | null>(null);
  const current = tab ?? preferred;
  const pickTab = (s: string) => { setTab(s); writeSaved(childId, { subject: s }); };
  const shown = current === 'All' ? sorted : sorted.filter((b) => b.subject === current);
  const chip = (on: boolean): React.CSSProperties => ({ flex: 'none', height: 38, padding: '0 14px', borderRadius: 999, border: 0, fontSize: 13, fontWeight: 700, background: on ? 'var(--orange)' : 'rgba(255,255,255,0.08)', color: on ? 'var(--ink)' : 'var(--chalk)', boxShadow: on ? 'none' : 'inset 0 0 0 1.5px rgba(243,241,231,0.25)' });
  return (
    <div className="col" style={{ gap: 10 }}>
      {subjects.length > 1 && (
        <div role="tablist" aria-label="Subjects" style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 2, margin: '0 -2px' }}>
          {['All', ...subjects].map((s) => (
            <button key={s} role="tab" aria-selected={s === current} style={chip(s === current)} onClick={() => pickTab(s)}>{s}</button>
          ))}
        </div>
      )}
      <div className="col tile-grid" style={{ gap: 8 }}>
        {shown.map((b) => (
          <button key={b.id} style={{ ...tileStyle, ...(recent?.id === b.id ? { boxShadow: 'inset 0 0 0 2px #FF8A57' } : {}) }} onClick={() => { rememberBook(childId, b); onOpen(b); }}>
            <span className="small" style={{ width: 64, flex: 'none', color: 'var(--peach)', fontWeight: 800 }}>{b.subject}</span>
            <span className="grow col" style={{ gap: 2 }}>
              <span>{b.title}</span>
              {recent?.id === b.id && <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--peach)' }}>Pichhli baar yahi padhi</span>}
            </span>
            <span aria-hidden="true">›</span>
          </button>
        ))}
      </div>
    </div>
  );
}
