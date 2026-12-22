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
  window.clearTimeout(watchdog);
  current?.pause();
  current = null;
  try { window.speechSynthesis?.cancel(); } catch { /* none */ }
  setSpeaking(false);
}

// Safety net: if a voice never reports its end (some phones and browsers drop the event),
// still tell the class the teacher has finished, so the mic opens and the class never gets stuck.
let watchdog: number | undefined;
function armWatchdog(ms: number, mine: number) {
  window.clearTimeout(watchdog);
  watchdog = window.setTimeout(() => { if (mine === token) voiceEnded(); }, ms);
}
/** Nothing will be spoken this turn: let the class move on to listening. */
export function noVoice() {
  const mine = token;
  window.setTimeout(() => { if (mine === token) voiceEnded(); }, 300);
}

function phoneVoice(text: string, lang: string, mine: number) {
  try {
    const synth = window.speechSynthesis;
    if (!synth) { voiceEnded(); return; }
    synth.cancel();
    // Chrome cuts off long utterances after ~15 seconds and then never says "end": speak sentence by sentence.
    const parts = text.split(/(?<=[.!?।])\s+/).map((p) => p.trim()).filter(Boolean);
    const v = synth.getVoices().find((x) => x.lang.toLowerCase().startsWith(lang.slice(0, 2)));
    const next = (k: number) => {
      if (mine !== token) return;
      if (k >= parts.length) { window.clearTimeout(watchdog); voiceEnded(); return; }
      const u = new SpeechSynthesisUtterance(parts[k]);
      u.lang = lang;
      u.rate = 0.95;
      if (v) u.voice = v;
      u.onstart = () => setSpeaking(true);
      u.onend = () => next(k + 1);
      u.onerror = () => next(k + 1);
      armWatchdog(parts[k].length * 110 + 4000, mine);
      synth.speak(u);
    };
    if (!parts.length) { voiceEnded(); return; }
    next(0);
  } catch {
    voiceEnded();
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
      audio.onended = () => { window.clearTimeout(watchdog); if (mine === token) voiceEnded(); };
      audio.onerror = () => { window.clearTimeout(watchdog); if (mine === token) voiceEnded(); };
      audio.onpause = () => setSpeaking(false);
      // If the phone interrupts the audio and never says "ended", finish a little after its length.
      audio.onloadedmetadata = () => { if (Number.isFinite(audio.duration)) armWatchdog(audio.duration * 1000 + 2500, mine); };
      armWatchdog(text.length * 110 + 6000, mine);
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
