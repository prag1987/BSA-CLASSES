import { updateSkills, emptyProgress, mastery, type Attempt, type Progress } from './pedagogy';
import { FieldValue, type DocumentReference, type Transaction } from 'firebase-admin/firestore';
import { HttpsError } from 'firebase-functions/v2/https';

export type Version = { sessionId: string; revision: number };
export type Snapshot = Version & {
  childId: string; bookId: string; chapterId: string; label: string;
  seconds: number; history: { role: 'teacher' | 'child'; text: string }[];
  subject:string; concept:string; hinted:boolean; questionsAsked:number; selfSolved:number;
  turn: { say: string }; hasAnswer: boolean;
  mode?: string; contentsNo?: number; focus?: string[]; chapterIds?: string[];
  special?: { kind: string; when: string; game?: string }; activities?: string[];
};

export function checkVersion(current: Version | undefined, expected: Version) {
  if (current ? current.sessionId !== expected.sessionId || current.revision !== expected.revision
      : expected.revision !== 0) {
    throw new HttpsError('aborted', 'Class changed on another device. Reopen to resume.');
  }
}

export async function checkpoint(family: DocumentReference, snapshot: Snapshot, attempt:Attempt|null=null) {
  const active = family.collection('activeClasses').doc(snapshot.childId);
  return family.firestore.runTransaction(async tx => {
    const [child, completed, current] = await tx.getAll(
      family.collection('children').doc(snapshot.childId),
      family.collection('lessons').doc(snapshot.sessionId), active);
    if (!child.exists || completed.exists) throw new HttpsError('aborted','Session closed');
    checkVersion(current.data() as Version | undefined, snapshot);
    const revision = snapshot.revision + 1;
    if (attempt) {
      const ref = family.collection('progress').doc(snapshot.childId);
      const previous = (await tx.get(ref)).data() as Progress | undefined;
      const skills = updateSkills(previous?.skills ?? [],attempt);
      tx.set(ref,{...(previous ?? emptyProgress()),skills:skills.map(s=>({...s,level:mastery(s)}))});
      tx.create(family.collection('attempts').doc(snapshot.sessionId+'_'+revision),{
        childId:snapshot.childId,sessionId:snapshot.sessionId,revision,...attempt,at:FieldValue.serverTimestamp()
      });
    }
    // Firestore refuses undefined values (e.g. a turn without diary/dictation): drop them.
    const clean = JSON.parse(JSON.stringify(snapshot)) as Snapshot;
    tx.set(active, { ...clean, revision, updatedAt: FieldValue.serverTimestamp() });
    return revision;
  });
}

export async function finishCheckpoint(tx: Transaction, family: DocumentReference, childId: string, version: Version) {
  const active = family.collection('activeClasses').doc(childId);
  const record = await tx.get(active);
  if (!record.exists) throw new HttpsError('aborted','Session not active');
  checkVersion(record.data() as Version, version);
  tx.delete(active);
}
