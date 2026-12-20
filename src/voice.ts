// Teacher voice.
// Cloud mode: Google Cloud Text-to-Speech through our server function "speak" (natural voice).
// If that isn't available (prototype mode, offline, function not deployed yet, daily limit),
// it falls back to the phone's own free voice so the class never goes silent.
import { getFunctions, httpsCallable } from 'firebase/functions';
import { cloud } from './store';

let current: HTMLAudioElement | null = null;
let token = 0; // ignore late replies after stop() or a newer say()

// Lets the classroom show "बोल रही हैं" only while the teacher is really speaking.
let speaking = false;
const listeners = new Set<(on: boolean) => void>();
const endedListeners = new Set<() => void>();
export function onVoiceEnded(cb: () => void) {
  endedListeners.add(cb);
  return () => { endedListeners.delete(cb); };
}
function voiceEnded() {
  setSpeaking(false);
  endedListeners.forEach((listener) => listener());
}
function setSpeaking(on: boolean) {
  if (speaking === on) return;
  speaking = on;
  listeners.forEach((l) => l(on));
}
export function onSpeaking(cb: (on: boolean) => void) {
  listeners.add(cb);
  return () => { listeners.delete(cb); };
}

export function stopVoice() {
  token++;
  current?.pause();
  current = null;
  try { window.speechSynthesis?.cancel(); } catch { /* none */ }
  setSpeaking(false);
}

function phoneVoice(text: string, lang: string, mine: number) {
  try {
    const synth = window.speechSynthesis;
    if (!synth) return;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang;
    u.rate = 0.95;
    const v = synth.getVoices().find((x) => x.lang.toLowerCase().startsWith(lang.slice(0, 2)));
    if (v) u.voice = v;
    u.onstart = () => setSpeaking(true);
    u.onend = () => { if (mine === token) voiceEnded(); };
    u.onerror = () => setSpeaking(false);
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
      audio.onended = () => { if (mine === token) voiceEnded(); };
      audio.onpause = () => setSpeaking(false);
      setSpeaking(true);
      await audio.play();
      return 'cloud';
    } catch (e) {
      console.warn('Cloud voice unavailable, using phone voice', e);
      if (mine !== token) return 'phone';
    }
  }
  phoneVoice(text, lang, mine);
  return 'phone';
}
