// BSA Home Tutor — server-side voice.
// The teacher's lines are turned into speech with Google Cloud Text-to-Speech (Chirp 3 HD).
// Runs with the project's own service account, so no API key is stored anywhere.
import { createHash } from 'node:crypto';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { TextToSpeechClient } from '@google-cloud/text-to-speech';

initializeApp();
const tts = new TextToSpeechClient();

// The AI teacher's voice. WaveNet: 4 million characters free each month.
// To switch to the more natural (paid after 1M chars) Chirp 3 HD voice, set VOICE_TIER = 'chirp'.
const VOICE_TIER: 'wavenet' | 'chirp' = 'wavenet';
const VOICES: Record<string, Record<string, string>> = {
  wavenet: { 'hi-IN': 'hi-IN-Wavenet-A', 'en-IN': 'en-IN-Wavenet-A' }, // female
  chirp: { 'hi-IN': 'hi-IN-Chirp3-HD-Callirrhoe', 'en-IN': 'en-IN-Chirp3-HD-Callirrhoe' }, // female
};
const MAX_TEXT = 1200; // characters per request
const DAILY_LIMIT = 40000; // characters per family per day (≈2–3 classes), a cost guard

export const speak = onCall({ region: 'asia-south1', maxInstances: 5, memory: '256MiB' }, async (req) => {
  const uid = req.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Sign in first.');

  const text = typeof req.data?.text === 'string' ? req.data.text.trim() : '';
  const lang = req.data?.lang === 'en-IN' ? 'en-IN' : 'hi-IN';
  if (!text) throw new HttpsError('invalid-argument', 'No text.');
  if (text.length > MAX_TEXT) throw new HttpsError('invalid-argument', `Text longer than ${MAX_TEXT} characters.`);
  const voice = VOICES[VOICE_TIER][lang];

  // Same line, same voice → reuse the saved audio (no new charge).
  const key = createHash('sha256').update(`${voice}|${text}`).digest('hex');
  const file = getStorage().bucket().file(`tts-cache/${voice}/${key}.mp3`);
  const [cached] = await file.exists();
  if (cached) {
    const [buf] = await file.download();
    return { audio: buf.toString('base64'), cached: true };
  }

  // Cost guard: count new characters per family per day.
  const day = new Date().toISOString().slice(0, 10);
  const usage = getFirestore().doc(`usage/${uid}_${day}`);
  await getFirestore().runTransaction(async (t) => {
    const used = ((await t.get(usage)).data()?.chars as number | undefined) ?? 0;
    if (used + text.length > DAILY_LIMIT) throw new HttpsError('resource-exhausted', 'Daily voice limit reached.');
    t.set(usage, { uid, day, chars: FieldValue.increment(text.length) }, { merge: true });
  });

  const [res] = await tts.synthesizeSpeech({
    input: { text },
    voice: { languageCode: lang, name: voice },
    audioConfig: { audioEncoding: 'MP3', ...(VOICE_TIER === 'wavenet' ? { speakingRate: 0.95 } : {}) },
  });
  const audio = Buffer.from(res.audioContent as Uint8Array);
  await file.save(audio, { contentType: 'audio/mpeg', resumable: false });
  return { audio: audio.toString('base64'), cached: false };
});
