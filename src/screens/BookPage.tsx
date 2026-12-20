// The real book page on the board: when Priya Ma'am says "Board par book ka page dekho", the child sees
// the page itself (photo, or the page rendered from the chapter's PDF). Tap to see it full screen.
import { useEffect, useState } from 'react';
import { fileUrl, useChapters } from '../library';

const cache = new Map<string, string>();

async function renderPdfPage(url: string, pageNo: number): Promise<string> {
  const pdfjs = await import('pdfjs-dist');
  const worker = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  pdfjs.GlobalWorkerOptions.workerSrc = worker;
  const doc = await pdfjs.getDocument({ url }).promise;
  const page = await doc.getPage(Math.min(Math.max(1, pageNo), doc.numPages));
  const base = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: Math.min(2, 1100 / base.width) });
  const canvas = document.createElement('canvas');
  canvas.width = viewport.width; canvas.height = viewport.height;
  await page.render({ canvasContext: canvas.getContext('2d')!, viewport }).promise;
  const out = canvas.toDataURL('image/jpeg', 0.85);
  void doc.destroy();
  return out;
}

export function BookPage({ bookId, chapterId, page }: { bookId: string; chapterId: string; page: number }) {
  const chapters = useChapters(bookId);
  const ch = chapters?.find((c) => c.id === chapterId);
  const file = ch?.files.find((f) => f.start && f.start <= page && page <= (f.end ?? f.start));
  const key = `${file?.path}#${page}`;
  const [src, setSrc] = useState<string | null>(cache.get(key) ?? null);
  const [failed, setFailed] = useState(false);
  const [big, setBig] = useState(false);
  useEffect(() => {
    if (!file) return;
    if (cache.has(key)) { setSrc(cache.get(key)!); return; }
    let live = true;
    setSrc(null); setFailed(false);
    (async () => {
      const url = await fileUrl(file.path);
      const img = file.type === 'image' ? url : await renderPdfPage(url, page - (file.start ?? page) + 1);
      cache.set(key, img);
      if (live) setSrc(img);
    })().catch((e) => { console.warn('book page', e); if (live) setFailed(true); });
    return () => { live = false; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!file || failed) return null;
  return (
    <>
      <button onClick={() => src && setBig(true)} aria-label={`Book page ${page}, bada karke dekho`}
        style={{ border: 0, padding: 8, borderRadius: 16, background: 'var(--chalk)', display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'stretch', cursor: 'zoom-in' }}>
        <span style={{ fontSize: 12, fontWeight: 800, color: 'var(--green)', textAlign: 'left' }}>📖 Book · page {page} <span style={{ fontWeight: 600, opacity: 0.7 }}>(tap karke bada karo)</span></span>
        {src ? <img src={src} alt={`Book page ${page}`} style={{ width: '100%', maxHeight: 220, objectFit: 'contain', borderRadius: 10, background: '#fff' }} />
          : <span style={{ height: 160, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--green)', fontSize: 13 }}>Page khul raha hai…</span>}
      </button>
      {big && src && (
        <div role="dialog" aria-modal="true" aria-label={`Book page ${page}`} onClick={() => setBig(false)}
          style={{ position: 'fixed', inset: 0, zIndex: 70, background: 'rgba(0,0,0,0.9)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 8, overflow: 'auto' }}>
          <img src={src} alt={`Book page ${page}`} style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} />
          <span style={{ position: 'fixed', top: 12, right: 16, color: '#fff', fontSize: 14, fontWeight: 700 }}>✕ Band karo</span>
        </div>
      )}
    </>
  );
}
