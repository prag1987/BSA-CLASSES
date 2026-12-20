// Book library (cloud mode): books per class, chapters per book, chapter pages (photos or a PDF) in Firebase Storage.
// Layout:
//   Firestore  families/{uid}/books/{bookId}                     { title, subject, cls, createdAt }
//              families/{uid}/books/{bookId}/chapters/{chId}     { no, title, files: [{ path, type, name }], createdAt }
//   Storage    families/{uid}/books/{bookId}/{chId}/{n}-{time}.jpg|pdf
// Scans stay inside the family account (copyright): nothing is shared with other families.
import { useEffect, useState } from 'react';
import { addDoc, collection, deleteDoc, doc, onSnapshot, orderBy, query, serverTimestamp, updateDoc, where } from 'firebase/firestore';
import { deleteObject, getDownloadURL, getStorage, ref, uploadBytes } from 'firebase/storage';
import { cloud } from './store';

export type BookDoc = { id: string; title: string; subject: string; cls: number };
export type ChapterFile = { path: string; type: 'image' | 'pdf'; name: string };
export type ChapterDoc = { id: string; no: number; title: string; files: ChapterFile[] };

const uid = () => cloud?.auth.currentUser?.uid ?? '';
const storage = () => getStorage(cloud!.app);
const booksCol = () => collection(cloud!.db, 'families', uid(), 'books');

export function useBooks(cls: number | undefined) {
  const [books, setBooks] = useState<BookDoc[] | null>(null);
  useEffect(() => {
    if (!cloud || !uid() || !cls) return;
    return onSnapshot(
      query(booksCol(), where('cls', '==', cls)),
      (s) => setBooks(s.docs.map((d) => ({ ...(d.data() as Omit<BookDoc, 'id'>), id: d.id })).sort((a, b) => a.subject.localeCompare(b.subject) || a.title.localeCompare(b.title))),
      () => setBooks([]),
    );
  }, [cls]);
  return books;
}

export function useChapters(bookId: string | null) {
  const [chapters, setChapters] = useState<ChapterDoc[] | null>(null);
  useEffect(() => {
    setChapters(null);
    if (!cloud || !uid() || !bookId) return;
    return onSnapshot(
      query(collection(booksCol(), bookId, 'chapters'), orderBy('no')),
      (s) => setChapters(s.docs.map((d) => ({ ...(d.data() as Omit<ChapterDoc, 'id'>), id: d.id }))),
      () => setChapters([]),
    );
  }, [bookId]);
  return chapters;
}

export async function addBooks(list: { title: string; subject: string }[], cls: number) {
  for (const b of list) await addDoc(booksCol(), { title: b.title.slice(0, 80), subject: b.subject.slice(0, 30), cls, createdAt: serverTimestamp() });
}

/** Shrink a photo to a JPEG (max 1600px) so a chapter of 10 pages uploads fast. */
async function shrink(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * scale);
  c.height = Math.round(bmp.height * scale);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  return await new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('jpeg'))), 'image/jpeg', 0.85));
}

/** Upload a chapter's pages (photos in order, or PDFs) and save the chapter. Reports progress as (done, total). */
export async function addChapter(bookId: string, no: number, title: string, files: File[], onProgress: (done: number, total: number) => void) {
  const chRef = await addDoc(collection(booksCol(), bookId, 'chapters'), { no, title: title.slice(0, 80), files: [], createdAt: serverTimestamp() });
  const saved: ChapterFile[] = [];
  onProgress(0, files.length);
  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    const isPdf = f.type === 'application/pdf';
    const body = isPdf ? f : await shrink(f);
    const path = `families/${uid()}/books/${bookId}/${chRef.id}/${String(i + 1).padStart(2, '0')}-${Date.now()}.${isPdf ? 'pdf' : 'jpg'}`;
    await uploadBytes(ref(storage(), path), body, { contentType: isPdf ? 'application/pdf' : 'image/jpeg' });
    saved.push({ path, type: isPdf ? 'pdf' : 'image', name: f.name.slice(0, 80) });
    await updateDoc(chRef, { files: saved });
    onProgress(i + 1, files.length);
  }
}

export async function deleteChapter(bookId: string, ch: ChapterDoc) {
  await Promise.all(ch.files.map((f) => deleteObject(ref(storage(), f.path)).catch(() => undefined)));
  await deleteDoc(doc(booksCol(), bookId, 'chapters', ch.id));
}

export const fileUrl = (path: string) => getDownloadURL(ref(storage(), path));
