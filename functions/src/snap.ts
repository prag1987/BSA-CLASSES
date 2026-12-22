// "Phone se photo bhejo": the class runs on a laptop, which shows a QR code; any phone scans it,
// takes the copy photo with its back camera and sends it here. The phone is not signed in, so the
// one-time token in the QR (made by the signed-in laptop, valid 20 minutes) is what allows the upload.
import { getFirestore, FieldValue, Timestamp } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import { onCall, HttpsError } from 'firebase-functions/v2/https';

const ID = /^[A-Za-z0-9]{20,40}$/;
const LIFE_MS = 20 * 60 * 1000;
const MAX_IMAGES = 4;
const MAX_B64 = 4_000_000; // about 3 MB per photo (the phone shrinks it first)

export const snapUpload = onCall({ region: 'asia-south1', maxInstances: 5, memory: '256MiB' }, async (req) => {
  const { uid, token, action, images } = (req.data ?? {}) as { uid?: string; token?: string; action?: string; images?: unknown };
  if (!uid || !token || !ID.test(uid) || !ID.test(token)) throw new HttpsError('invalid-argument', 'QR code galat hai.');
  const ref = getFirestore().doc(`families/${uid}/snaps/${token}`);
  const snap = await ref.get();
  const created = snap.get('createdAt') as Timestamp | undefined;
  if (!snap.exists || !created || Date.now() - created.toMillis() > LIFE_MS) throw new HttpsError('not-found', 'Ye QR code purana ho gaya. Laptop par naya QR banao.');
  if (snap.get('status') === 'sent') throw new HttpsError('already-exists', 'Photo pehle hi bhej di gayi hai.');

  if (action === 'open') {
    if (snap.get('status') === 'waiting') await ref.update({ status: 'opened' });
    return { ok: true, purpose: String(snap.get('purpose') ?? 'copy') };
  }

  if (!Array.isArray(images) || !images.length || images.length > MAX_IMAGES) throw new HttpsError('invalid-argument', `1 se ${MAX_IMAGES} photo bhejo.`);
  const bucket = getStorage().bucket();
  const paths: string[] = [];
  for (const [i, b64] of images.entries()) {
    if (typeof b64 !== 'string' || b64.length > MAX_B64) throw new HttpsError('invalid-argument', 'Photo bahut badi hai.');
    const buf = Buffer.from(b64, 'base64');
    const jpeg = buf[0] === 0xff && buf[1] === 0xd8;
    if (!jpeg) throw new HttpsError('invalid-argument', 'Sirf photo bhej sakte hain.');
    const path = `families/${uid}/snaps/${token}/${i + 1}.jpg`;
    await bucket.file(path).save(buf, { contentType: 'image/jpeg', resumable: false });
    paths.push(path);
  }
  await ref.update({ status: 'sent', files: paths, sentAt: FieldValue.serverTimestamp() });
  return { ok: true, count: paths.length };
});
