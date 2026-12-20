import {useEffect,useState} from 'react';
import {collection,doc,onSnapshot,query,where} from 'firebase/firestore';
import {cloud} from './store';
import { LoadError } from './components';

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
  if(error) return <LoadError what="Homework" />;
  return first?<a className="card chalk" href="#/copy">Homework · {first.prompt} → Check copy</a>:null;
}

type Lesson={topic:string;summary:string;nextStep?:string;endedAt?:{toMillis():number};homework?:string;stuckOn?:string;kind?:string;chapter?:string|null;minutes?:number;testCorrect?:number|null;testTotal?:number|null};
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
const LEVEL:Record<string,[string,string]>={Secure:['#14A38B','पक्का'],Practising:['#3445E6','सीख रहा है'],Review:['#E5484D','दोहराना है']};

function RecordCard({lessons,checks,done,pending,last}:{lessons:Lesson[];checks:Check[];done:number;pending:number;last?:Lesson}){
  const [all,setAll]=useState(false);
  const from=new Date(); from.setDate(1); from.setHours(0,0,0,0);
  const inRange=<T extends {endedAt?:{toMillis():number};checkedAt?:{toMillis():number}}>(r:T)=>all||((r.endedAt??r.checkedAt)?.toMillis()??Date.now())>=from.getTime();
  const ls=lessons.filter(inRange), cs=(checks as (Check&{checkedAt?:{toMillis():number}})[]).filter(inRange);
  const g=cs.filter(c=>c.readable&&c.total>0).reduce((a,c)=>({ok:a.ok+c.correct,n:a.n+c.total}),{ok:0,n:0});
  const mins=ls.reduce((m,l)=>m+(l.minutes??0),0);
  const tab=(on:boolean)=>({flex:1,height:36,borderRadius:10,border:0,fontSize:13,fontWeight:700,background:on?'var(--blue)':'transparent',color:on?'#fff':'var(--muted)'});
  return (
    <section className="card col" style={{gap:8,padding:16}}>
      <div className="row" style={{gap:4,padding:3,borderRadius:12,background:'var(--navy)'}} role="tablist" aria-label="Time range">
        <button role="tab" aria-selected={!all} style={tab(!all)} onClick={()=>setAll(false)}>This month</button>
        <button role="tab" aria-selected={all} style={tab(all)} onClick={()=>setAll(true)}>All time</button>
      </div>
      <div className="grid3" style={{gap:8}}>
        {[[ls.length,'classes'],[mins,'minutes'],[g.n?Math.round(g.ok/g.n*100)+'%':'–','copy में सही']].map(([v,l])=>(
          <div key={String(l)} className="col" style={{gap:0,alignItems:'center',padding:'8px 4px',borderRadius:12,background:'#2A2F72'}}>
            <span className="display" style={{fontWeight:900,fontSize:22}}>{v}</span><span className="small muted">{l}</span>
          </div>
        ))}
      </div>
      <span style={{fontSize:13}}>Homework · {done} पूरे · {pending} बाक़ी · {cs.length} copy checks</span>
      {last && <><b style={{fontSize:14,marginTop:4}}>पिछली class: {last.topic || last.chapter || 'Class'}</b><span style={{fontSize:13,lineHeight:1.5}}>{last.summary || 'Summary अभी नहीं बनी'}</span></>}
    </section>
  );
}

export function AcademicReport({id}:{id:string}){
  const {data,error}=useLearning(id);
  const lessons=useRecords<Lesson>(id,'lessons'), checks=useRecords<Check>(id,'copyChecks');
  if(error||lessons.failed||checks.failed) return <LoadError what="Report" />;
  if(!data||!lessons.rows||!checks.rows) return <p>Loading report…</p>;
  const last=[...lessons.rows].sort((a,b)=>(b.endedAt?.toMillis()??0)-(a.endedAt?.toMillis()??0))[0];
  const graded=checks.rows.filter(c=>c.readable&&c.total>0);
  const totals=graded.reduce((a,c)=>({ok:a.ok+c.correct,n:a.n+c.total}),{ok:0,n:0});
  const done=new Set(checks.rows.filter(c=>c.taskStatus==='complete').map(c=>c.taskId)).size;
  const pending=data.homework.filter(t=>t.status!=='complete');
  const weekAgo=Date.now()-7*86400000;
  const week=lessons.rows.filter(l=>(l.endedAt?.toMillis()??0)>=weekAgo && l.kind!=='orientation');
  const weekMin=week.reduce((m,l)=>m+(l.minutes??0),0);
  const topics=[...new Set(week.map(l=>l.chapter||l.topic).filter(Boolean))].slice(0,4) as string[];
  const stuck=[...new Set(week.map(l=>l.stuckOn).filter((x):x is string=>!!x&&x.trim().length>2))].slice(0,3);
  const review=data.skills.filter(s=>s.level==='Review').slice(0,3);
  const tests=week.filter(l=>l.kind==='test'&&l.testTotal);
  const plan=[last?.nextStep, pending[0]?`Homework check: ${pending[0].prompt}`:'', review[0]?`Revise: ${review[0].subject} · ${review[0].concept}`:''].filter(Boolean) as string[];
  return <>
    <section className="card hot col" style={{gap:6,padding:16}}>
      <b style={{fontSize:15}}>इस हफ्ते का focus</b>
      <span style={{fontSize:13,fontWeight:600}}>{week.length} classes · {weekMin} min{tests.length?` · test ${tests.map(t=>t.testCorrect+'/'+t.testTotal).join(', ')}`:''}</span>
      {topics.length ? <span style={{fontSize:13}}>पढ़ा: {topics.join(' · ')}</span> : <span style={{fontSize:13}}>इस हफ्ते अभी कोई class नहीं हुई।</span>}
      {(stuck.length>0||review.length>0) && <span style={{fontSize:13}}>ध्यान दें: {[...stuck,...review.map(s=>s.subject+' · '+s.concept)].slice(0,3).join(' · ')}</span>}
    </section>
    <section className="card col" style={{gap:6,padding:16,boxShadow:'inset 0 0 0 2px #FF8A57'}}>
      <b style={{fontSize:15}}>अगली class का plan</b>
      {plan.length ? plan.map(p=><span key={p} style={{fontSize:13}}>• {p}</span>) : <span style={{fontSize:13}}>पहली कुछ classes के बाद teacher यहाँ plan बताएगी।</span>}
      <a href="#/classroom" className="btn primary" style={{height:44,fontSize:14,marginTop:4}}>Class शुरू करो</a>
    </section>
    <RecordCard lessons={lessons.rows} checks={checks.rows} done={done} pending={pending.length} last={last} />
    {pending.map(t=><div className="card col" key={t.id} style={{gap:4}}><b style={{fontSize:13}}>{t.status==='retry'?'↻ Dobara karna hai':'📒 Homework baaki'}</b><span style={{fontSize:13}}>{t.prompt}</span>{t.feedback && <span className="small muted">{t.feedback}</span>}</div>)}
    <b style={{fontSize:15}}>Topics · कितना पक्का हुआ</b>
    {!data.skills.length ? (
      <section className="card col" style={{gap:6,padding:16}}>
        <span style={{fontSize:14,fontWeight:700}}>अभी कोई topic data नहीं</span>
        <span className="small muted" style={{lineHeight:1.5}}>Class में बच्चा सवालों के जवाब देगा, तो यहाँ हर topic दिखेगा: खुद से सही, hint के बाद सही, और कहाँ गलती हुई।</span>
      </section>
    ) : [...new Set(data.skills.map(s=>s.subject))].map(sub=>(
      <section key={sub} className="card col" style={{gap:8,padding:14}}>
        <b style={{fontSize:14,color:'var(--peach)'}}>{sub}</b>
        {data.skills.filter(s=>s.subject===sub).map(s=>{
          const look=LEVEL[s.level]??['#5B6299',s.level];
          return (
            <div key={s.key} className="col" style={{gap:3,paddingTop:6,borderTop:'1px solid var(--navy-line)'}}>
              <div className="row" style={{gap:8,justifyContent:'space-between'}}>
                <span style={{fontSize:14,fontWeight:700}}>{s.concept}</span>
                <span style={{fontSize:11,fontWeight:800,padding:'2px 8px',borderRadius:999,background:look[0],color:'#fff',whiteSpace:'nowrap'}}>{look[1]}</span>
              </div>
              <span className="small muted">✓ खुद से सही {s.independent} · 💡 hint के बाद {s.assisted} · ✗ गलत {s.wrong}</span>
            </div>
          );
        })}
      </section>
    ))}
  </>;
}
