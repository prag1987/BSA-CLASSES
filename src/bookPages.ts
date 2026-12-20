import {runTransaction,serverTimestamp,getDocFromServer,deleteField,type DocumentReference} from 'firebase/firestore';
import {uploadBytesResumable,type UploadTask,getMetadata,deleteObject,ref,type FirebaseStorage} from 'firebase/storage';

export type PageFile={path:string;type:'pdf'|'image';name:string;start?:number;end?:number;digest?:string;src?:string};
/** SHA-256 of a file's bytes (hex). `src` = hash of the parent's original file, used to spot the same file uploaded again. */
export async function sha256(b:Blob){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await b.arrayBuffer())),x=>x.toString(16).padStart(2,'0')).join('');}
export type PageRange={start:number;end:number};
export function mergePages(old:PageFile[],incoming:PageFile[]){
  const sorted=[...old,...incoming].sort((a,b)=>(a.start??Infinity)-(b.start??Infinity));
  if(sorted.length>30)throw Error('Maximum 30 files per chapter');
  const hashes=new Set<string>();
  let end=0;
  for(const f of sorted){
    if(f.digest && hashes.has(f.digest))throw Error('ये file पहले से इसी chapter में है');
    if(f.digest)hashes.add(f.digest);
    if(f.start==null)continue;
    if(!Number.isInteger(f.start)||!Number.isInteger(f.end)||f.start<1||!f.end||f.end<f.start||f.end>9999)throw Error('Check printed page number');
    if(f.start<=end)throw Error('Page '+f.start+' पहले से इस chapter में है');
    end=f.end;
  }
  return sorted;
}

export function gaps(files:PageFile[]){
  return files.slice(1).flatMap((f,i)=>{
    const last=files[i].end;
    if(!last || !f.start || f.start<=last+1)return [];
    return [last+1===f.start-1?String(last+1):String(last+1)+'–'+String(f.start-1)];
  });
}

// Never create an empty chapter. Keep uploads immutable and publish the manifest atomically.
export async function persistPages(chapter:DocumentReference, storage:FirebaseStorage, no:number, title:string,
  inputs:{body:Blob;name:string;type:'image'|'pdf';range:PageRange;src?:string}[],progress:(n:number,total:number)=>void,
  controls?:(task:UploadTask|null)=>void){
  if (!inputs.length) throw Error('No pages');
  const uploaded:PageFile[]=[];
  let committing=false;
  try{
    const bytes=inputs.reduce((sum,i)=>sum+i.body.size,0);
    let sent=0;
    for(const input of inputs){
      const digest=await sha256(input.body);
      const path=chapter.path.replace('/chapters/','/')+'/'+crypto.randomUUID()+(input.type==='pdf'?'.pdf':'.jpg');
      const file=ref(storage,path);
      const task=uploadBytesResumable(file,input.body,{contentType:input.type==='pdf'?'application/pdf':'image/jpeg'});
      controls?.(task);
      const off=task.on('state_changed',s=>progress(sent+s.bytesTransferred,bytes));
      try { await task; } finally { off(); controls?.(null); }
      sent+=input.body.size;
      uploaded.push({path,type:input.type,name:input.name.slice(0,80),digest,...(input.src?{src:input.src}:{}),...input.range});
      const meta=await getMetadata(file);
      if(!meta.size || meta.size!==input.body.size)throw Error('File verification failed');
      progress(sent,bytes);
    }
    committing=true;
    await runTransaction(chapter.firestore,async tx=>{
      const book=await tx.get(chapter.parent.parent!);
      const prev=await tx.get(chapter);
      if(!book.exists())throw Error('Book missing');
      if(prev.exists() && prev.get('no')!==no)throw Error('Chapter number changed');
      const files=mergePages(prev.data()?.files??[],uploaded);
      const data={no,title:(title.trim()||prev.data()?.title||'Chapter '+no).slice(0,80),files,updatedAt:serverTimestamp()};
      if(prev.exists())tx.update(chapter,{...data,brief:deleteField(),briefFiles:deleteField(),briefKey:deleteField(),briefStatus:deleteField()});
      else tx.set(chapter,{...data,createdAt:serverTimestamp()});
    });
    const verify=await getDocFromServer(chapter);
    if(!uploaded.every(f=>verify.data()?.files?.some((x:PageFile)=>x.path===f.path)))throw Error('Server did not confirm pages');
  }catch(err){
    // After an ambiguous commit never delete a file referenced by a successful write.
    let unused=!committing;
    if(committing)try{
      const snap=await getDocFromServer(chapter);
      unused=uploaded.every(f=>!snap.data()?.files?.some((x:PageFile)=>x.path===f.path));
    }catch{ /* offline: preserve until reconciliation */ }
    if(unused)await Promise.allSettled(uploaded.map(f=>deleteObject(ref(storage,f.path))));
    throw err;
  }
}
