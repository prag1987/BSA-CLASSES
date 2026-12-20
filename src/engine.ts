// Client side of the teaching engine (server functions "teach" and "checkCopy").
import { getFunctions, httpsCallable } from 'firebase/functions';
import { cloud } from './store';

export type Turn = { role: 'teacher' | 'child'; text: string };
export type TeacherTurn = { say: string; text?: string; board: { title: string; lines: string[] }; options: string[]; selfSolved: boolean; orientation: boolean };
export type CopyResult = {
  pages: number;
  subject: string; readable: boolean; praise: string; neatness: string; correct: number; total: number;
  items: { page?: number; question: string; childAnswer: string; correct: boolean; fix: string }[];
};

export const engineAvailable = () => !!cloud?.auth.currentUser;

function fn<I, O>(name: string) {
  if (!cloud) throw new Error('prototype');
  return httpsCallable<I, O>(getFunctions(cloud.app, 'asia-south1'), name, { timeout: name === 'checkCopy' ? 310000 : 130000 });
}

export async function teacherTurn(input: { action: 'start' | 'reply'; childId: string; history: Turn[]; message?: string; image?: string; subject?: string }) {
  return (await fn<typeof input, TeacherTurn>('teach')(input)).data;
}

export async function endClass(input: { childId: string; history: Turn[]; minutes: number; subject?: string }) {
  return (await fn<typeof input & { action: 'end' }, { summary: string; topic: string }>('teach')({ ...input, action: 'end' })).data;
}

export async function checkCopy(input: { childId: string; images: string[] }) {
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
