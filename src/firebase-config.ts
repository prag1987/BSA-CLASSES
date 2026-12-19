import type { FirebaseOptions } from 'firebase/app';

// Firebase web-app config for project "bsa-classes".
// Get it from Firebase console → Project settings → General → Your apps → Web app (</>) → "SDK setup and configuration".
// These values are public identifiers (not secrets); access is protected by Firestore security rules.
// Leave as null to run the app in local prototype mode (data only in this browser).
const fromFile: FirebaseOptions | null = {
  apiKey: 'AIzaSyBrfW5mkMSB5iHJL5_VembRZfvizkc4I1I',
  authDomain: 'bsa-classes.firebaseapp.com',
  projectId: 'bsa-classes',
  storageBucket: 'bsa-classes.firebasestorage.app',
  messagingSenderId: '505077731190',
  appId: '1:505077731190:web:9fd1bbab5e02b5518e7457',
  // measurementId left out on purpose: no Google Analytics on a kids' app.
};

const env = import.meta.env;
const fromEnv: FirebaseOptions | null = env.VITE_FIREBASE_API_KEY
  ? {
      apiKey: env.VITE_FIREBASE_API_KEY,
      authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
      projectId: env.VITE_FIREBASE_PROJECT_ID,
      storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
      messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
      appId: env.VITE_FIREBASE_APP_ID,
    }
  : null;

export const firebaseConfig: FirebaseOptions | null = fromEnv ?? fromFile;
