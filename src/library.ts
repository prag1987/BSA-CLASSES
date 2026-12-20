import {getFunctions,httpsCallable} from 'firebase/functions';
import {getDocsFromServer} from 'firebase/firestore';
import {persistPages,type PageFile,type PageRange} from './bookPages';
// Book library (cloud mode): books per class, chapters per book, chapter pages (photos or a PDF) in Firebase Storage.
// Layout:
//   Firestore  families/{uid}/books/{bookId}                     { title, subject, cls, createdAt }
//              families/{uid}/books/{bookId}/chapters/{chId}     { no, title, files: [{ path, type, name }], createdAt }
//   Storage    families/{uid}/books/{bookId}/{chId}/{n}-{time}.jpg|pdf
// Scans stay inside the family account (copyright): nothing is shared with other families.
import { useEffect, useState } from 'react';
import { addDoc, collection, deleteDoc, deleteField, doc, onSnapshot, orderBy, query, serverTimestamp, updateDoc, where } from 'firebase/firestore';
import { deleteObject, getDownloadURL, getStorage, ref, uploadBytes } from 'firebase/storage';
import { cloud } from './store';

export type ContentsEntry = { no: number; title: string; page?: number };
export type BookDoc = { id: string; title: string; subject: string; cls: number; contents?: ContentsEntry[] };
export type ChapterFile = PageFile;
export type ChapterDoc = { id: string; no: number; title: string; files: ChapterFile[]; briefStatus?: 'reading' | 'ready' | 'error'; briefError?: string; briefKey?: string;
  briefDone?: number; briefTotal?: number; briefStartedAt?: { toMillis(): number } };
/** Has the teacher already read this chapter's pages (done in the background after upload)? */
export const chapterReady = (c: ChapterDoc) => (!!c.briefKey && c.briefKey === JSON.stringify(c.files.map((f) => [f.path, f.start, f.end]))) || (c.briefStatus === 'ready' && !c.briefKey);
/** Where the teacher is with reading a chapter: percent and a rough minutes-left. */
export function briefInfo(c: ChapterDoc, now = Date.now()): { state: 'ready' | 'reading' | 'error' | 'waiting'; pct: number; minsLeft: number } {
  if (chapterReady(c)) return { state: 'ready', pct: 100, minsLeft: 0 };
  if (c.briefStatus === 'error') return { state: 'error', pct: 0, minsLeft: 0 };
  const total = c.briefTotal || c.files.length || 1;
  const done = Math.min(c.briefDone ?? 0, total);
  const started = c.briefStartedAt?.toMillis();
  const elapsed = started ? Math.max(0, now - started) / 1000 : 0;
  if (c.briefStatus === 'reading' && started && elapsed > 10 * 60) return { state: 'error', pct: 0, minsLeft: 0 }; // stuck
  // Expected time: a PDF section takes the AI about two minutes, a photo about 15 seconds.
  const expected = Math.max(20, c.files.reduce((t, f) => t + (f.type === 'pdf' ? 120 : 15), 0));
  const fromFiles = done > 0 ? (done / total) * 100 : 0;
  const fromTime = Math.min(92, (elapsed / expected) * 92);
  const pct = Math.max(5, Math.round(Math.max(fromFiles, fromTime)));
  const left = done > 0 ? (elapsed / done) * (total - done) : expected - elapsed;
  return { state: c.briefStatus === 'reading' ? 'reading' : 'waiting', pct, minsLeft: left > 0 ? Math.max(1, Math.ceil(left / 60)) : 0 };
}
/** Ask the teacher to read a chapter again (after an error). */
export async function retryBrief(bookId: string, chapterId: string) {
  await updateDoc(doc(booksCol(), bookId, 'chapters', chapterId), { briefStatus: deleteField(), briefError: deleteField(), briefRequestedAt: serverTimestamp() });
}

const uid = () => cloud?.auth.currentUser?.uid ?? '';
const storage = () => getStorage(cloud!.app);
const booksCol = () => collection(cloud!.db, 'families', uid(), 'books');

export function useBooks(cls: number | undefined) {
  const [books, setBooks] = useState<BookDoc[] | null | undefined>(null);
  useEffect(() => {
    setBooks(null);
    if (!cloud || !uid() || !cls) return;
    return onSnapshot(
      query(booksCol(), where('cls', '==', cls)),
      (s) => setBooks(s.docs.map((d) => ({ ...(d.data() as Omit<BookDoc, 'id'>), id: d.id })).sort((a, b) => a.subject.localeCompare(b.subject) || a.title.localeCompare(b.title))),
      () => setBooks(undefined),
    );
  }, [cls]);
  return books;
}

export function useChapters(bookId: string | null) {
  const [chapters, setChapters] = useState<ChapterDoc[] | null | undefined>(null);
  useEffect(() => {
    setChapters(null);
    if (!cloud || !uid() || !bookId) return;
    return onSnapshot(
      query(collection(booksCol(), bookId, 'chapters'), orderBy('no')),
      (s) => setChapters(s.docs.map((d) => ({ ...(d.data() as Omit<ChapterDoc, 'id'>), id: d.id }))),
      () => setChapters(undefined),
    );
  }, [bookId]);
  return chapters;
}

export async function addBooks(list: { title: string; subject: string }[], cls: number) {
  for (const b of list) await addDoc(booksCol(), { title: b.title.slice(0, 80), subject: b.subject.slice(0, 30), cls, createdAt: serverTimestamp() });
}

export async function updateBook(bookId: string, patch: { title: string; subject: string }) {
  await updateDoc(doc(booksCol(), bookId), { title: patch.title.trim().slice(0, 80), subject: patch.subject.trim().slice(0, 30) || 'Other' });
}
/** Deletes an empty book (no chapters). The app asks to move or delete chapters first. */
export async function deleteBook(bookId: string) {
  await deleteDoc(doc(booksCol(), bookId));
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

export async function previewLabels(file: File) {
  const pdf=file.type==='application/pdf';
  let blob:Blob;
  let count=1;
  if(pdf){
    const {PDFDocument}=await import('pdf-lib');
    const source=await PDFDocument.load(await file.arrayBuffer());
    count=source.getPageCount();
    const sample=await PDFDocument.create();
    const pages=await sample.copyPages(source,count===1?[0]:[0,count-1]);
    pages.forEach(p=>sample.addPage(p));
    blob=new Blob([await sample.save()],{type:'application/pdf'});
  } else blob=await shrink(file);
  if(blob.size>6000000) throw Error('Preview too large');
  const data=await new Promise<string>((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(String(reader.result).split(',')[1]);
    reader.onerror=()=>reject(reader.error);
    reader.readAsDataURL(blob);
  });
  const call=httpsCallable<{data:string;pdf:boolean},{start:number;end:number;chapter:number;title:string;mixed:boolean}>(getFunctions(cloud!.app,'asia-south1'),'readPages');
  return {...(await call({data,pdf})).data,count};
}

export async function addChapter(bookId:string, no:number, title:string, files:File[],
  ranges:PageRange[], onProgress:(done:number,total:number)=>void, controls:(task:import('firebase/storage').UploadTask|null)=>void, srcs:string[]=[]) {
  const chapters=collection(booksCol(),bookId,'chapters');
  const existing=await getDocsFromServer(query(chapters,where('no','==',no)));
  if(existing.size>1)throw Error('Multiple chapters with this number. Review existing records first.');
  const chapter=existing.docs[0]?.ref ?? doc(chapters,'chapter-'+no);
  const uploads=[];
  for(const [i,f] of files.entries()){
    const pdf=f.type==='application/pdf';
    uploads.push({name:f.name,body:pdf?f:await shrink(f),type:pdf?'pdf' as const:'image' as const,range:ranges[i],src:srcs[i]});
  }
  await persistPages(chapter,storage(),no,title,uploads,onProgress,controls);
}
export async function deleteChapter(bookId: string, ch: ChapterDoc) {
  await Promise.all(ch.files.map((f) => deleteObject(ref(storage(), f.path)).catch(() => undefined)));
  await deleteDoc(doc(booksCol(), bookId, 'chapters', ch.id));
}

export const fileUrl = (path: string) => getDownloadURL(ref(storage(), path));

const toBase64 = (blob: Blob) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result).split(',')[1]);
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(blob);
});

/** Read a book's Index / Contents page (1–4 photos, or one PDF) into its chapter list, saved on the book. */
export async function saveContents(bookId: string, files: File[]) {
  const pdf = files.find((f) => f.type === 'application/pdf');
  if (pdf && pdf.size > 8 * 1024 * 1024) throw Error('Index की PDF 8 MB से छोटी रखें, या सिर्फ़ contents page की photo लें।');
  const payload = pdf
    ? { bookId, pdf: await toBase64(pdf) }
    : { bookId, images: await Promise.all(files.filter((f) => f.type.startsWith('image/')).slice(0, 4).map(async (f) => toBase64(await shrink(f)))) };
  const call = httpsCallable<typeof payload, { entries: ContentsEntry[] }>(getFunctions(cloud!.app, 'asia-south1'), 'readContents', { timeout: 200000 });
  try {
    return (await call(payload)).data.entries;
  } catch (e) {
    throw Error((e as Error).message || 'Index नहीं पढ़ा जा सका');
  }
}

/** All books in the family library (every class), for moving a chapter to the right book. */
export function useAllBooks() {
  const [books, setBooks] = useState<BookDoc[] | null>(null);
  useEffect(() => {
    if (!cloud || !uid()) return;
    return onSnapshot(booksCol(), (s) => setBooks(s.docs.map((d) => ({ ...(d.data() as Omit<BookDoc, 'id'>), id: d.id })).sort((a, b) => a.cls - b.cls || a.subject.localeCompare(b.subject) || a.title.localeCompare(b.title))), () => setBooks([]));
  }, []);
  return books;
}

/** Move a chapter (pages + teacher notes) to another book, or change its number/title. Parent Zone only. */
export async function moveChapter(fromBook: string, chapterId: string, toBook: string, no: number, title: string) {
  const call = httpsCallable<{ fromBook: string; chapterId: string; toBook: string; no: number; title: string }, { bookId: string; chapterId: string }>(getFunctions(cloud!.app, 'asia-south1'), 'moveChapter', { timeout: 130000 });
  return (await call({ fromBook, chapterId, toBook, no, title })).data;
}
