// Turn on missed-class notifications on this phone (Firebase Cloud Messaging, web push).
// iPhone: works only after "Add to Home Screen" (iOS 16.4+), opened from the home-screen icon.
import { getMessaging, getToken, isSupported } from 'firebase/messaging';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { cloud } from './store';

export type PushResult = 'on' | 'denied' | 'unsupported' | 'prototype';

export async function enablePush(): Promise<PushResult> {
  const user = cloud?.auth.currentUser;
  if (!cloud || !user) return 'prototype';
  if (!('Notification' in window) || !('serviceWorker' in navigator) || !(await isSupported())) return 'unsupported';
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') return 'denied';
  const reg = await navigator.serviceWorker.register('firebase-messaging-sw.js', { scope: './' });
  const token = await getToken(getMessaging(cloud.app), { serviceWorkerRegistration: reg });
  const id = await sha1(token);
  await setDoc(doc(cloud.db, 'families', user.uid, 'devices', id), {
    token,
    device: navigator.userAgent.slice(0, 120),
    addedAt: serverTimestamp(),
  });
  return 'on';
}

async function sha1(s: string) {
  const buf = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
