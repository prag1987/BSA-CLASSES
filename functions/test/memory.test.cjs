const {test}=require('node:test');
const assert=require('node:assert/strict');
const {advance,readMemory,commitLesson,teacherNotes}=require('../lib/memory');
function fake() {
  const rows=new Map();
  const get=async k=>({exists:rows.has(k),data:()=>rows.get(k)});
  const family={
    collection:c=>({
      doc:id=>({key:c+'/'+id,get:()=>get(c+'/'+id)}),
      where:(field,op,id)=>({get:async()=>({docs:[...rows].filter(([key,r])=>key.startsWith(c+'/')&&r[field]===id).map(([,r])=>({data:()=>r}))})})
    }),
    firestore:{runTransaction:fn=>fn({get:r=>get(r.key),create:(r,v)=>{assert.ok(!rows.has(r.key)); rows.set(r.key,v)},set:(r,v)=>rows.set(r.key,v)})}
  };
  for(const id of ['a','b']) rows.set('children/'+id,{});
  return {family,rows};
}
const lesson=(childId,summary)=>({childId,summary,summaryStatus:'ready',minutes:25,endedAt:1});
test('siblings and legacy orientation stay separate beyond three lessons',async()=>{
  const {family,rows}=fake();
  rows.set('lessons/old',{...lesson('a','hello'),kind:'orientation',profile:{likes:'cricket'}});
  rows.set('lessons/other',lesson('b','music'));
  let m=await readMemory(family,'a');
  for(let i=0;i<5;i++) m=advance(m,lesson('a','fractions'));
  assert.equal(m.profile.likes,'cricket');
  assert.equal(m.recent.length,3);
  assert.doesNotMatch(teacherNotes(m),/music/);
  assert.doesNotMatch(teacherNotes(await readMemory(family,'b')),/cricket/);
  assert.throws(()=>advance(m,lesson('b','oops')));
});
test('double submit does not duplicate lesson, attendance or memory',async()=>{
  const {family,rows}=fake(), m=await readMemory(family,'a');
  for(let i=0;i<2;i++) await commitLesson(family,m,lesson('a','division'),'one');
  assert.equal(rows.size,5);
  assert.equal(rows.get('teachingMemory/a').recent.length,1);
  await assert.rejects(commitLesson(family,await readMemory(family,'b'),lesson('b','x'),'one'));
});
test('stale snapshot cannot overwrite a newer memory',async()=>{
  const {family}=fake(), m=await readMemory(family,'a');
  await commitLesson(family,m,lesson('a','one'),'one');
  await commitLesson(family,m,lesson('a','two'),'two');
  assert.deepEqual((await readMemory(family,'a')).recent.map(r=>r.summary),['two','one']);
});
test('unavailable summary preserves attendance and prior learning',async()=>{
  const {family,rows}=fake(), m=await readMemory(family,'a');
  await commitLesson(family,m,{...lesson('a','ok'),stuckOn:'carry'},'one');
  await commitLesson(family,m,{...lesson('a',''),summaryStatus:'unavailable'},'two');
  assert.equal(rows.get('sessions/two').minutes,25);
  assert.equal(rows.get('lessons/two').summaryStatus,'unavailable');
  assert.deepEqual((await readMemory(family,'a')).review,['carry']);
});
test('missing child and invalid identifiers fail closed',async()=>{
  const {family}=fake();
  await assert.rejects(readMemory(family,'a/b/c'));
  await assert.rejects(commitLesson(family,await readMemory(family,'c'),lesson('c','x'),'one'));
});
test('failed orientation retries once without an endless loop',async()=>{
  const {needsOrientation}=require('../lib/memory');
  const {family}=fake();
  const failed={childId:'a',kind:'orientation',summaryStatus:'unavailable'};
  const retry=advance(await readMemory(family,'a'),failed);
  assert.equal(needsOrientation(retry),true);
  assert.equal(needsOrientation(advance(retry,failed)),false);
});
