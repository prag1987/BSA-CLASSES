// Teacher voice.
// Cloud mode: Google Cloud Text-to-Speech through our server function "speak" (natural voice).
// If that isn't available (prototype mode, offline, function not deployed yet, daily limit),
// it falls back to the phone's own free voice so the class never goes silent.
import { getFunctions, httpsCallable } from 'firebase/functions';
import { cloud } from './store';

let current: HTMLAudioElement | null = null;
let token = 0; // ignore late replies after stop() or a newer say()

export function stopVoice() {
  token++;
  current?.pause();
  current = null;
  try { window.speechSynthesis?.cancel(); } catch { /* none */ }
}

function phoneVoice(text: string, lang: string) {
  try {
    const synth = window.speechSynthesis;
    if (!synth) return;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang;
    u.rate = 0.95;
    const v = synth.getVoices().find((x) => x.lang.toLowerCase().startsWith(lang.slice(0, 2)));
    if (v) u.voice = v;
    synth.speak(u);
  } catch {
    /* no voice on this device */
  }
}

export async function sayText(text: string, lang: 'hi-IN' | 'en-IN'): Promise<'cloud' | 'phone'> {
  stopVoice();
  const mine = token;
  if (cloud?.auth.currentUser) {
    try {
      const speak = httpsCallable<{ text: string; lang: string }, { audio: string }>(getFunctions(cloud.app, 'asia-south1'), 'speak', { timeout: 20000 });
      const { data } = await speak({ text, lang });
      if (mine !== token) return 'cloud';
      const audio = new Audio(`data:audio/mpeg;base64,${data.audio}`);
      current = audio;
      await audio.play();
      return 'cloud';
    } catch (e) {
      console.warn('Cloud voice unavailable, using phone voice', e);
      if (mine !== token) return 'phone';
    }
  }
  phoneVoice(text, lang);
  return 'phone';
}
