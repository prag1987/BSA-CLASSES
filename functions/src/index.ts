// BSA Home Tutor — server functions (region asia-south1).
import { initializeApp } from 'firebase-admin/app';
initializeApp();

export { speak } from './voice';
export { teach, checkCopy } from './teacher';
export { missedClassCheck } from './alerts';
