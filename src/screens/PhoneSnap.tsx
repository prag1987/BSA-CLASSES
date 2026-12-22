// "Phone se photo bhejo" — laptop side (QR sheet) and phone side (camera page).
// The laptop (signed in) makes a one-time token; the phone (not signed in) uploads through the
// snapUpload server function; the laptop hears it arrive and passes the photos to the class.
import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { deleteDoc, doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { deleteObject, getBlob, getStorage, ref } from 'firebase/storage';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { cloud } from '../store';
import { photoToBase64 } from '../engine';
import { Logo } from '../components';

export type SnapPurpose = 'copy' | 'teacher';
const LIFE_MS = 20 * 60 * 1000;

/** Laptops and desktops (mouse, no touch screen) can't open the back camera: use the phone instead. */
export const isDesktop = () => typeof window !== 'undefined' && !window.matchMedia?.('(pointer: coarse)').matches;

function newToken() {
  const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  return Array.from(crypto.getRandomValues(new Uint8Array(28)), (b) => abc[b % abc.length]).join('');
}

/** Laptop: QR sheet. Calls onPhotos with the phone's pictures, or onFile to pick from this computer instead. */
export function PhoneSnapSheet({ purpose, onPhotos, onFile, onClose }: { purpose: SnapPurpose; onPhotos: (files: File[]) => void; onFile: () => void; onClose: () => void }) {
  const [qr, setQr] = useState('');
  const [status, setStatus] = useState<'making' | 'waiting' | 'opened' | 'receiving' | 'old' | 'error'>('making');
  const [round, setRound] = useState(0);
  const done = useRef(false);
  useEffect(() => {
    const uid = cloud?.auth.currentUser?.uid;
    if (!cloud || !uid) { setStatus('error'); return; }
    const db = cloud.db;
    const token = newToken();
    const snapDoc = doc(db, 'families', uid, 'snaps', token);
    const url = `${location.origin}${location.pathname}#/snap/${uid}/${token}`;
    let off = () => {};
    let alive = true;
    setStatus('making');
    void (async () => {
      try {
        await setDoc(snapDoc, { purpose, status: 'waiting', createdAt: serverTimestamp() });
        const img = await QRCode.toDataURL(url, { margin: 1, width: 280, color: { dark: '#14352A', light: '#FFFFFF' } });
        if (!alive) return;
        setQr(img); setStatus('waiting');
        off = onSnapshot(snapDoc, async (s) => {
          const st = s.get('status');
          if (st === 'opened') setStatus((x) => (x === 'waiting' ? 'opened' : x));
          if (st !== 'sent' || done.current) return;
          done.current = true;
          setStatus('receiving');
          try {
            const storage = getStorage(cloud!.app);
            const paths = (s.get('files') as string[]) ?? [];
            const files = await Promise.all(paths.map(async (p, i) => new File([await getBlob(ref(storage, p))], `copy-${i + 1}.jpg`, { type: 'image/jpeg' })));
            onPhotos(files);
            void Promise.allSettled([...paths.map((p) => deleteObject(ref(storage, p))), deleteDoc(snapDoc)]);
          } catch {
            done.current = false;
            setStatus('error');
          }
        });
      } catch {
        if (alive) setStatus('error');
      }
    })();
    const expire = window.setTimeout(() => { if (!done.current) setStatus('old'); }, LIFE_MS);
    return () => { alive = false; off(); window.clearTimeout(expire); if (!done.current) void deleteDoc(snapDoc).catch(() => undefined); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [round]);

  const what = purpose === 'copy' ? 'copy' : 'copy, book ya diary';
  return (
    <div role="dialog" aria-modal="true" aria-label="Phone se photo bhejo" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      style={{ position: 'fixed', inset: 0, zIndex: 60, background: 'rgba(6,24,17,0.82)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
      <div className="col" style={{ width: '100%', maxWidth: 440, gap: 14, padding: 24, borderRadius: 24, background: 'var(--chalk)', color: 'var(--green)', alignItems: 'center', textAlign: 'center' }}>
        <span className="display" style={{ fontSize: 22, fontWeight: 900 }}>📱 Phone se photo bhejo</span>
        <span style={{ fontSize: 15, lineHeight: 1.4, color: '#3c5a4d' }}>Ghar ke kisi bhi phone ke camera se ye QR scan karo. Phone par {what} ki photo kheencho aur <b>Bhejo</b> dabao. Photo yahin aa jayegi.</span>
        <div style={{ width: 280, height: 280, borderRadius: 18, background: '#fff', display: 'grid', placeItems: 'center', boxShadow: 'inset 0 0 0 2px #d9e2dc', position: 'relative' }}>
          {qr && status !== 'old' ? <img src={qr} alt="QR code: phone ke camera se scan karo" width={260} height={260} style={{ opacity: status === 'receiving' ? 0.25 : 1 }} /> : null}
          {status === 'making' && <span style={{ fontWeight: 700 }}>QR ban raha hai…</span>}
          {status === 'receiving' && <span style={{ position: 'absolute', fontWeight: 900, fontSize: 18 }}>📥 Photo aa rahi hai…</span>}
          {status === 'old' && <button className="btn primary" style={{ width: 'auto', padding: '0 22px', height: 52 }} onClick={() => { done.current = false; setQr(''); setRound((r) => r + 1); }}>QR purana ho gaya · Naya banao</button>}
          {status === 'error' && <div className="col" style={{ gap: 10, alignItems: 'center', padding: 16 }}><span style={{ fontWeight: 700 }}>QR nahi ban paya ya photo nahi aayi.</span><button className="btn primary" style={{ width: 'auto', padding: '0 22px', height: 48 }} onClick={() => { done.current = false; setQr(''); setRound((r) => r + 1); }}>Phir try karo</button></div>}
        </div>
        <span style={{ fontSize: 15, fontWeight: 800, minHeight: 22, color: status === 'opened' ? '#1f7a4c' : '#5d7a6d' }}>
          {status === 'waiting' ? '⏳ Phone ka intezaar…' : status === 'opened' ? '✓ Phone jud gaya · ab photo kheencho' : ''}
        </span>
        <div className="row" style={{ gap: 10, width: '100%' }}>
          <button className="btn" style={{ flex: 1, height: 50, fontSize: 15 }} onClick={onFile}>💻 Is computer se chuno</button>
          <button className="btn" style={{ flex: 1, height: 50, fontSize: 15 }} onClick={onClose}>Band karo</button>
        </div>
      </div>
    </div>
  );
}

/** Phone: opened from the QR. No sign-in: the token in the link allows one upload. */
export function SnapPage({ uid, token }: { uid: string; token: string }) {
  const [state, setState] = useState<'checking' | 'ready' | 'sending' | 'sent' | 'error'>('checking');
  const [error, setError] = useState('');
  const [purpose, setPurpose] = useState<SnapPurpose>('copy');
  const [photos, setPhotos] = useState<{ url: string; b64: string }[]>([]);
  const input = useRef<HTMLInputElement>(null);
  const call = cloud ? httpsCallable<Record<string, unknown>, { ok: boolean; purpose?: SnapPurpose }>(getFunctions(cloud.app, 'asia-south1'), 'snapUpload', { timeout: 60000 }) : null;
  useEffect(() => {
    if (!call) { setState('error'); setError('App set up nahi hai.'); return; }
    call({ uid, token, action: 'open' })
      .then((r) => { setPurpose(r.data.purpose === 'teacher' ? 'teacher' : 'copy'); setState('ready'); })
      .catch((e: { message?: string }) => { setState('error'); setError(e.message || 'QR code kaam nahi kar raha.'); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const add = async (list: FileList | null) => {
    if (!list) return;
    const next = [...photos];
    for (const f of Array.from(list).slice(0, 4 - photos.length)) {
      try { const b64 = await photoToBase64(f, 1600); next.push({ b64, url: `data:image/jpeg;base64,${b64}` }); } catch { /* not a photo */ }
    }
    setPhotos(next);
  };
  const send = async () => {
    if (!call || !photos.length) return;
    setState('sending');
    try { await call({ uid, token, images: photos.map((p) => p.b64) }); setState('sent'); }
    catch (e) { setState('ready'); setError((e as { message?: string }).message || 'Photo nahi gayi, phir try karo.'); }
  };
  const what = purpose === 'copy' ? 'copy' : 'copy, book ya diary';
  return (
    <div className="screen" style={{ minHeight: '100dvh', alignItems: 'center', justifyContent: 'center', gap: 18, padding: 24, textAlign: 'center', background: 'var(--green)', color: 'var(--chalk)' }}>
      <Logo size={64} />
      <span className="display" style={{ fontSize: 24, fontWeight: 900 }}>BSA Home Tutor</span>
      {state === 'checking' && <span>Jod rahe hain…</span>}
      {state === 'error' && <span style={{ fontSize: 17, fontWeight: 700, maxWidth: 340 }}>{error}</span>}
      {state === 'sent' && (
        <div className="col" style={{ gap: 10, alignItems: 'center' }}>
          <span style={{ fontSize: 56 }}>✅</span>
          <span style={{ fontSize: 20, fontWeight: 900 }}>Photo bhej di!</span>
          <span style={{ fontSize: 16 }}>Ab laptop par dekho, Priya Ma'am check kar rahi hain.</span>
        </div>
      )}
      {(state === 'ready' || state === 'sending') && (
        <div className="col" style={{ gap: 14, width: '100%', maxWidth: 380, alignItems: 'stretch' }}>
          <span style={{ fontSize: 17, fontWeight: 700 }}>{what[0].toUpperCase() + what.slice(1)} seedhi rakho, achhi roshni mein, aur poora page photo mein aaye.</span>
          {photos.length > 0 && (
            <div className="row" style={{ gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
              {photos.map((p, i) => (
                <div key={i} style={{ position: 'relative' }}>
                  <img src={p.url} alt={`Page ${i + 1}`} style={{ width: 96, height: 128, objectFit: 'cover', borderRadius: 10, border: '2px solid var(--chalk)' }} />
                  <button aria-label={`Page ${i + 1} hatao`} onClick={() => setPhotos(photos.filter((_, k) => k !== i))} style={{ position: 'absolute', top: -8, right: -8, width: 28, height: 28, borderRadius: 14, border: 0, background: '#c0392b', color: '#fff', fontWeight: 900 }}>×</button>
                </div>
              ))}
            </div>
          )}
          <input ref={input} type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => { void add(e.target.files); e.target.value = ''; }} />
          {photos.length < 4 && (
            <button className={`btn ${photos.length ? '' : 'primary'}`} style={{ height: 60, fontSize: 18 }} disabled={state === 'sending'} onClick={() => input.current?.click()}>
              📷 {photos.length ? 'Ek aur page' : 'Photo kheencho'}
            </button>
          )}
          {photos.length > 0 && (
            <button className="btn primary" style={{ height: 60, fontSize: 18 }} disabled={state === 'sending'} onClick={() => void send()}>
              {state === 'sending' ? 'Bhej rahe hain…' : `Bhejo ➤ (${photos.length} page)`}
            </button>
          )}
          {error && <span style={{ fontWeight: 700, color: '#ffd3cc' }}>{error}</span>}
        </div>
      )}
    </div>
  );
}
