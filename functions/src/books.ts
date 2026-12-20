// Book library maintenance that the app can't do safely on its own.
// moveChapter: a parent uploaded a chapter into the wrong book → move it (pages, number, title and the
// teacher's notes) to the right book, without uploading again. Only the signed-in parent can call it;
// the app only shows it inside the PIN-protected Parent Zone.
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import { onCall, HttpsError } from 'firebase-functions/v2/https';

type PageFile = { path: string; type: 'pdf' | 'image'; name?: string; start?: number; end?: number; digest?: string };
const keyOf = (files: PageFile[]) => JSON.stringify(files.map((f) => [f.path, f.start, f.end]));
const safeId = (s: unknown) => typeof s === 'string' && s.length > 0 && s.length < 200 && !s.includes('/');

export const moveChapter = onCall({ region: 'asia-south1', timeoutSeconds: 120, memory: '512MiB' }, async (req) => {
  const uid = req.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Sign in first');
  const { fromBook, chapterId, toBook } = req.data ?? {};
  const no = Number(req.data?.no);
  const title = typeof req.data?.title === 'string' ? req.data.title.trim().slice(0, 80) : '';
  if (![fromBook, chapterId, toBook].every(safeId)) throw new HttpsError('invalid-argument', 'Book या chapter गलत है');
  if (!Number.isInteger(no) || no < 1 || no > 99) throw new HttpsError('invalid-argument', 'Chapter number 1 से 99 तक');

  const db = getFirestore();
  const fam = db.doc(`families/${uid}`);
  const fromRef = fam.collection('books').doc(fromBook).collection('chapters').doc(chapterId);
  const toBookRef = fam.collection('books').doc(toBook);
  const [src, target] = await Promise.all([fromRef.get(), toBookRef.get()]);
  if (!src.exists) throw new HttpsError('not-found', 'Chapter नहीं मिला');
  if (!target.exists) throw new HttpsError('not-found', 'Book नहीं मिली');
  const sameBook = fromBook === toBook;
  const clash = await toBookRef.collection('chapters').where('no', '==', no).get();
  if (clash.docs.some((d) => !(sameBook && d.id === chapterId)))
    throw new HttpsError('already-exists', `इस book में Ch ${no} पहले से है। दूसरा number चुनो, या पहले वाला chapter हटाओ।`);

  const data = src.data() as { no: number; title: string; files?: PageFile[]; brief?: string; briefKey?: string };
  const files = data.files ?? [];
  const oldPrefix = `families/${uid}/books/${fromBook}/${chapterId}/`;
  if (files.some((f) => !f.path.startsWith(oldPrefix))) throw new HttpsError('failed-precondition', 'Chapter की files ठीक नहीं हैं');

  // Same book: only the number/title changes, files stay where they are.
  if (sameBook) {
    await fromRef.update({ no, title: title || data.title, updatedAt: FieldValue.serverTimestamp() });
    return { bookId: toBook, chapterId };
  }

  const newRef = toBookRef.collection('chapters').doc();
  const newPrefix = `families/${uid}/books/${toBook}/${newRef.id}/`;
  const bucket = getStorage().bucket();
  const moved: PageFile[] = files.map((f) => ({ ...f, path: newPrefix + f.path.slice(oldPrefix.length) }));
  await Promise.all(files.map((f, i) => bucket.file(f.path).copy(bucket.file(moved[i].path))));
  const briefStillValid = !!data.brief && data.briefKey === keyOf(files);
  await db.runTransaction(async (tx) => {
    const now = await tx.get(fromRef);
    if (!now.exists || keyOf((now.get('files') as PageFile[]) ?? []) !== keyOf(files)) throw new HttpsError('aborted', 'Chapter बदल गया, फिर से try करो');
    tx.set(newRef, {
      no, title: title || data.title, files: moved,
      ...(briefStillValid ? { brief: data.brief, briefKey: keyOf(moved), briefStatus: 'ready' } : {}),
      movedFrom: fromBook, createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(),
    });
    tx.delete(fromRef);
  }).catch(async (e) => {
    await Promise.all(moved.map((f) => bucket.file(f.path).delete().catch(() => undefined)));
    throw e;
  });
  await Promise.all(files.map((f) => bucket.file(f.path).delete().catch(() => undefined)));
  return { bookId: toBook, chapterId: newRef.id };
});
