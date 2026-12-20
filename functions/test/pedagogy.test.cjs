const test=require('node:test');
const assert=require('node:assert/strict');
const {attemptFor,updateSkills,mastery,lessonPhase,emptyProgress}=require('../lib/pedagogy');
test('lesson timing adapts to parent duration and keeps orientation separate',()=>{
 const phase=(s,n=30,o=false)=>lessonPhase(s,n,o,emptyProgress()).name;
 assert.deepEqual([0,300,720,1100,1500,1750].map(s=>phase(s)),['Recall','Explain','Guided practice','Independent','Exit check','Wrap up']);
 assert.equal(phase(1100,60),'Explain');
 assert.equal(phase(500,30,true),'Orientation');
});
test('uncertainty is not a wrong answer, a hint is never independent',()=>{
 const grade=(v,h=false)=>attemptFor('Maths','Count','2+2?','4',v,h);
 assert.equal(grade('unclear'),null);
 assert.equal(grade('none'),null);
 let skills=updateSkills([],grade('correct',true));
 assert.equal(skills[0].assisted,1);
 assert.equal(mastery(skills[0]),'Collecting evidence');
 for(let i=0;i<4;i++)skills=updateSkills(skills,grade('correct'));
 assert.equal(mastery(skills[0]),'Secure');
 for(let i=0;i<2;i++)skills=updateSkills(skills,grade('incorrect'));
 assert.equal(mastery(skills[0]),'Review');
});
