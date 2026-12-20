// "Priya Ma'am is checking the book" — progress for a chapter the teacher is still reading.
import { useEffect, useState } from 'react';
import { briefInfo, type ChapterDoc } from '../library';

function useNow(ms = 5000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), ms); return () => clearInterval(t); }, [ms]);
  return now;
}

/** Badge + bar. `parent` wording is Hindi for the Parent Zone; otherwise Roman Hinglish for the child. */
export function BriefProgress({ ch, parent }: { ch: ChapterDoc; parent?: boolean }) {
  const now = useNow();
  const b = briefInfo(ch, now);
  if (b.state === 'ready') return <span style={{ fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 999, background: '#14A38B', color: '#fff', whiteSpace: 'nowrap' }}>✓ {parent ? 'Teacher तैयार' : 'Ready'}</span>;
  if (b.state === 'error') return <span style={{ fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 999, background: '#E5484D', color: '#fff', whiteSpace: 'nowrap' }}>⚠ {parent ? 'पढ़ नहीं पाई' : 'Abhi ready nahi'}</span>;
  return (
    <span className="col" style={{ gap: 3, minWidth: 120, alignItems: 'stretch' }} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={b.pct} aria-label="Teacher is checking the book">
      <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--peach)', whiteSpace: 'nowrap' }}>Checking the book · {b.pct}%</span>
      <span style={{ height: 6, borderRadius: 3, background: 'rgba(255,255,255,0.15)', overflow: 'hidden' }}>
        <span style={{ display: 'block', height: '100%', width: `${b.pct}%`, background: 'var(--orange)', transition: 'width .6s ease' }} />
      </span>
      <span style={{ fontSize: 10, opacity: 0.75, whiteSpace: 'nowrap' }}>{b.minsLeft ? `~${b.minsLeft} min ${parent ? 'और' : 'aur'}` : parent ? 'बस थोड़ा और…' : 'bas thoda aur…'}</span>
    </span>
  );
}
