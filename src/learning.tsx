import {useEffect,useState} from 'react';
import {collection,doc,onSnapshot,query,where} from 'firebase/firestore';
import {cloud} from './store';

type Progress = {
  skills:{key:string;concept:string;subject:string;level:string;total:number;independent:number;assisted:number;wrong:number}[];
  homework:{id:string;subject:string;prompt:string;status:string;feedback:string}[];
  corrections:string[];
};
export function useLearning(id?:string) {
  const uid=cloud?.auth.currentUser?.uid;
  const key=JSON.stringify([uid,id]);
  const [value,set]=useState<{key:string;data?:Progress;error?:boolean}>();
  useEffect(()=>{
    if(!uid||!id||!cloud) return;
    return onSnapshot(doc(cloud.db,'families',uid,'progress',id),
      s=>set({key,data:s.exists()?s.data() as Progress:{skills:[],homework:[],corrections:[]}}),
      ()=>set({key,error:true}));
  },[uid,id,key]);
  return value?.key===key?value:{key,data:undefined,error:false};
}

export function HomeworkLink({id}:{id:string}) {
  const {data,error}=useLearning(id);
  const first=data?.homework.find(t=>t.status!=='complete');
  if(error) return <span role="alert">Homework could not load</span>;
  return first?<a className="card chalk" href="#/copy">Homework · {first.prompt} → Check copy</a>:null;
}

type Lesson={topic:string;summary:string;nextStep?:string;endedAt?:{toMillis():number};homework?:string};
type Check={readable:boolean;correct:number;total:number;taskId?:string;taskStatus?:string};
function useRecords<T>(id:string,name:string) {
  const [rows,set]=useState<T[]|null>(null);
  const [failed,fail]=useState(false);
  useEffect(()=>{
    const uid=cloud?.auth.currentUser?.uid;
    if(!uid||!cloud){fail(true);return;}
    return onSnapshot(query(collection(cloud.db,'families',uid,name),where('childId','==',id)),
      snapshot=>set(snapshot.docs.map(d=>d.data() as T)),()=>fail(true));
  },[name,id]);
  return {rows,failed};
}
export function AcademicReport({id}:{id:string}){
  const {data,error}=useLearning(id);
  const lessons=useRecords<Lesson>(id,'lessons'), checks=useRecords<Check>(id,'copyChecks');
  if(error||lessons.failed||checks.failed) return <p role="alert">Report could not load. Check connection and retry.</p>;
  if(!data||!lessons.rows||!checks.rows) return <p>Loading report…</p>;
  const last=[...lessons.rows].sort((a,b)=>(b.endedAt?.toMillis()??0)-(a.endedAt?.toMillis()??0))[0];
  const graded=checks.rows.filter(c=>c.readable&&c.total>0);
  const totals=graded.reduce((a,c)=>({ok:a.ok+c.correct,n:a.n+c.total}),{ok:0,n:0});
  const done=new Set(checks.rows.filter(c=>c.taskStatus==='complete').map(c=>c.taskId)).size;
  const pending=data.homework.filter(t=>t.status!=='complete');
  return <>
    <section className="card col" style={{gap:8}}>
      <b>Learning record · All time</b>
      <span>{lessons.rows.length} lessons · {checks.rows.length} copy checks</span>
      <span>{totals.n?totals.ok+' of '+totals.n+' checked answers correct (includes retries)':'No readable copy results yet'}</span>
      <span>Homework · {done} completed · {pending.length} open</span>
      {last && <><b>{last.topic || 'Last lesson'}</b><span>{last.summary || 'Summary unavailable'}</span>
        {last.nextStep && <span>Next · {last.nextStep}</span>}</>}
    </section>
    {pending.map(t=><div className="card col" key={t.id}>{t.status==='retry'?'Try again':'Pending'} · {t.prompt} {t.feedback}</div>)}
    <b>Concepts · AI assessment</b>
    {!data.skills.length && <p>No assessed answers yet. Older lessons have no question-level data.</p>}
    {data.skills.map(s=><section key={s.key} className="card col" style={{gap:6}}>
      <b>{s.subject} · {s.concept} · {s.level}</b>
      <span>{s.total} attempts · {s.independent} independent · {s.assisted} assisted · {s.wrong} incorrect</span>
    </section>)}
  </>;
}
