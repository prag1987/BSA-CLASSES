// Client side of the teaching engine (server functions "teach" and "checkCopy").
import { getFunctions, httpsCallable } from 'firebase/functions';
import { doc, getDocFromServer, collection, getDocs, limit, query, where } from 'firebase/firestore';
import { cloud } from './store';

/** Has this child had any AI class yet? (No → the first class is the orientation.) */
export async function hasLessons(childId: string) {
  const uid = cloud?.auth.currentUser?.uid;
  if (!cloud || !uid) return false;
  const s = await getDocs(query(collection(cloud.db, 'families', uid, 'lessons'), where('childId', '==', childId), limit(1)));
  return !s.empty;
}

export type Turn = { role: 'teacher' | 'child'; text: string };
export type TeacherTurn = { activity?: 'none'|'chat'|'quiz'|'game'; stars?: number; showPage?: number; askBooks?: boolean; notebook?: { questions: string[]; minutes: number }; diary?: string[]; readAloud?: string; dictation?: string[]; askDiary?: boolean; wait?: boolean; phase?:string; revision: number; say: string; text?: string; board: { title: string; lines: string[] }; options: string[]; selfSolved: boolean; orientation: boolean };
export type CopyResult = {
  taskStatus?:string; pages: number;
  subject: string; readable: boolean; praise: string; neatness: string; correct: number; total: number;
  items: { uncertain?:boolean; page?: number; question: string; childAnswer: string; correct: boolean; fix: string }[];
};

export const engineAvailable = () => !!cloud?.auth.currentUser;

function fn<I, O>(name: string) {
  if (!cloud) throw new Error('prototype');
  return httpsCallable<I, O>(getFunctions(cloud.app, 'asia-south1'), name, { timeout: 310000 });
}

export type SavedClass = {
  childId:string; sessionId:string; revision:number; label:string; bookId:string; chapterId:string;
  turn:TeacherTurn; history:Turn[]; seconds:number;
};
export async function recoverClass(childId:string) {
  const uid = cloud?.auth.currentUser?.uid;
  if (!uid || !cloud) throw new Error('Sign in');
  const snap = await getDocFromServer(doc(cloud.db,'families',uid,'activeClasses',childId));
  if (!snap.exists()) return null;
  const saved = snap.data() as SavedClass;
  if (saved.childId !== childId) throw new Error('Wrong student');
  return saved;
}

export type ClassMode = 'class' | 'practice' | 'test' | 'revision';
export type ClassExtras = { mode?: ClassMode; contentsNo?: number; focus?: string[]; chapterIds?: string[] };
/** A class that another screen (copy check, weekly test, exam prep) asks the classroom to start next. */
/** Set when the child leaves a running class to check their copy; the copy screen shows "Class par wapas". */
export const classAway = { label: '', back: false };
export const nextClass: { plan: null | ({ label: string; bookId?: string; chapterId?: string } & ClassExtras) } = { plan: null };

export async function teacherTurn(input: ClassExtras & { action: 'start' | 'reply'; revision:number; seconds:number; label:string; protocol:2; help?:boolean; sessionId: string; childId: string; history: Turn[]; message?: string; image?: string; subject?: string; bookId?: string; chapterId?: string; switchTo?: { bookId: string; chapterId?: string; contentsNo?: number; label: string } }) {
  return (await fn<typeof input, TeacherTurn>('teach')(input)).data;
}

export async function endClass(input: ClassExtras & { revision:number; seconds:number; protocol:2; sessionId: string; childId: string; history: Turn[]; minutes: number; subject?: string; bookId?: string; chapterId?: string }) {
  return (await fn<typeof input & { action: 'end' }, { summary: string; topic: string; summaryStatus: string }>('teach')({ ...input, action: 'end' })).data;
}

export async function checkCopy(input: { taskId?:string; childId: string; images: string[]; questions?: string[] }) {
  return (await fn<typeof input, CopyResult>('checkCopy')(input)).data;
}

/** Shrink a camera photo to a JPEG (max 1280px) as base64, so it uploads fast on a phone. */
export async function photoToBase64(file: File, max = 1280): Promise<string> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.82).split(',')[1];
}
