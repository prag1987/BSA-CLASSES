// BSA Home Tutor — server functions (region asia-south1).
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
initializeApp();
// Optional fields (diary, dictation, notebook…) are often missing: never fail a write over an undefined value.
getFirestore().settings({ ignoreUndefinedProperties: true });

export { speak } from './voice';
export { teach, checkCopy, readPages, readContents, prepareChapter } from './teacher';
export { missedClassCheck } from './alerts';
export { moveChapter } from './books';
export { snapUpload } from './snap';
