// firebase emulators:exec --only firestore --project demo-bsa-memory "node --test functions/test/firestore.cjs"
const test = require('node:test');
const assert = require('node:assert/strict');
const {initializeApp,deleteApp} = require('firebase-admin/app');
const {getFirestore,FieldValue} = require('firebase-admin/firestore');
const client = require('firebase/app');
const fs = require('firebase/firestore');
const {readMemory,commitLesson,teacherNotes,needsOrientation} = require('../lib/memory');

test('transaction, isolation, duplicate & concurrent saves, client rules',async () => {
  const host = process.env.FIRESTORE_EMULATOR_HOST;
  assert.match(host || '',/^(127\.0\.0\.1|localhost):\d+$/);
  const projectId = 'demo-bsa-memory';
  const app = initializeApp({projectId});
  const db = getFirestore(app);
  const parent = client.initializeApp({projectId,apiKey:'demo-only'});
  const browser = fs.getFirestore(parent);
  fs.connectFirestoreEmulator(browser,host.split(':')[0],Number(host.split(':')[1]),{mockUserToken:{sub:'demo-parent'}});
  try {
    const family = db.doc('families/demo-parent');
    for (const id of ['A','B']) await family.collection('children').doc(id).set({cls:3});
    const a = await readMemory(family,'A'), b = await readMemory(family,'B');
    const save = (m,id,summary,status='ready') => commitLesson(family,m,{
      childId:m.childId, kind:'class', summary, summaryStatus:status,
      minutes:30, endedAt:FieldValue.serverTimestamp()
    },id);
    await Promise.all([save(a,'first','fractions'),save(a,'first','fractions'),save(b,'second','plants')]);
    for (const c of ['lessons','sessions','teachingMemory']) assert.equal((await family.collection(c).get()).size,2);
    await assert.rejects(save(b,'first','wrong'));
    await Promise.all([save(a,'third','add'),save(a,'fourth','subtract')]);
    await save(a,'fifth','','unavailable');
    const fresh = await readMemory(family,'A');
    assert.deepEqual(fresh.recent.map(x=>x.summary).sort(),['add','fractions','subtract']);
    assert.doesNotMatch(teacherNotes(await readMemory(family,'B')),/fractions/);
    assert.equal((await family.collection('sessions').get()).size,5);
    assert.equal((await family.collection('lessons').doc('fifth').get()).data().summaryStatus,'unavailable');
    const ref = fs.doc(browser,'families/demo-parent/teachingMemory/A');
    assert.ok((await fs.getDoc(fs.doc(browser,'families/demo-parent/children/A'))).exists());
    await assert.rejects(fs.getDoc(ref),{code:'permission-denied'});
    await assert.rejects(fs.setDoc(ref,{childId:'B'}),{code:'permission-denied'});
    await assert.rejects(save({...a,childId:'unknown'},'unknown','bad'));
    const {checkpoint}=require('../lib/checkpoint');
    const run={childId:'A',sessionId:'class-001',revision:0,turn:{say:'two plus two?'},seconds:20,history:[],bookId:'',chapterId:'',label:'Maths',hasAnswer:false};
    assert.equal(await checkpoint(family,run),1);
    const active=family.collection('activeClasses').doc('A');
    const resumed=(await active.get()).data();
    assert.equal(resumed.turn.say,'two plus two?');
    assert.equal((await family.collection('activeClasses').doc('B').get()).exists,false);
    const attempt={subject:'Maths',concept:'addition',outcome:'assisted',question:'2+2',response:'4'};
    const both=await Promise.allSettled([checkpoint(family,resumed,attempt),checkpoint(family,resumed,attempt)]);
    assert.equal(both.filter(x=>x.status==='fulfilled').length,1);
    const progress=family.collection('progress').doc('A');
    assert.equal((await progress.get()).data().skills[0].assisted,1);
    await assert.rejects(commitLesson(family,fresh,{childId:'A',summaryStatus:'ready',minutes:20,endedAt:1},run.sessionId,1));
    await commitLesson(family,fresh,{childId:'A',summary:'Addition',summaryStatus:'ready',homework:'Write 5+6',minutes:20,endedAt:1},run.sessionId,2);
    assert.equal((await active.get()).exists,false);
    assert.equal((await progress.get()).data().homework[0].prompt,'Write 5+6');
    assert.equal((await family.collection('progress').doc('B').get()).exists,false);
    await assert.rejects(checkpoint(family,run));
    const readable=fs.doc(browser,'families/demo-parent/progress/A');
    assert.equal((await fs.getDoc(readable)).data().skills[0].assisted,1);
    await assert.rejects(fs.setDoc(readable,{skills:[]}),{code:'permission-denied'});
  } finally {
    await fs.terminate(browser);
    await client.deleteApp(parent);
    await deleteApp(app);
  }
});
