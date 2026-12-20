const test=require('node:test');
const assert=require('node:assert/strict');
const {initializeApp,deleteApp}=require('firebase/app');
const fs=require('firebase/firestore');
const st=require('firebase/storage');
const {PDFDocument}=require('pdf-lib');
const {persistPages,gaps,mergePages}=require('./bookPages.cjs');

test('real PDF upload, cold reopen, out-of-order append, duplicate rejection and family isolation',async()=>{
  function login(uid){
    const app=initializeApp({projectId:'demo-bsa-memory',storageBucket:'demo-bsa-memory.appspot.com',apiKey:'demo'},crypto.randomUUID());
    const db=fs.getFirestore(app), storage=st.getStorage(app);
    const token={mockUserToken:{sub:uid}};
    for(const [env,service,connect] of [
      ['FIRESTORE_EMULATOR_HOST',db,fs.connectFirestoreEmulator],
      ['FIREBASE_STORAGE_EMULATOR_HOST',storage,st.connectStorageEmulator]]){
      const value=process.env[env]||'';
      assert.match(value,/^(127\.0\.0\.1|localhost):\d+$/);
      const [host,port]=value.split(':');
      connect(service,host,Number(port),token);
    }
    const book=fs.doc(db,'families/demo-books/books/english');
    return {storage,book,chapter:fs.doc(book,'chapters/chapter-8'),close:()=>deleteApp(app)};
  }
  async function page(start){
    const file=await PDFDocument.create();
    file.addPage().drawText('Page '+start);
    return {name:'scan.pdf',body:new Blob([await file.save()],{type:'application/pdf'}),range:{start,end:start},type:'pdf'};
  }
  const first=login('demo-books');
  await fs.setDoc(first.book,{title:'English',subject:'English',cls:3});
  const p=await page(54);
  await persistPages(first.chapter,first.storage,8,'Poem',[p],()=>{});
  await first.close();
  const second=login('demo-books'),other=login('another-family');
  try{
    const saved=async()=>(await fs.getDocFromServer(second.chapter)).data().files;
    const key=(await saved())[0].path;
    assert.equal((await st.getMetadata(st.ref(second.storage,key))).size,p.body.size);
    await assert.rejects(fs.getDocFromServer(other.chapter),{code:'permission-denied'});
    await assert.rejects(st.getMetadata(st.ref(other.storage,key)),{code:'storage/unauthorized'});
    await persistPages(second.chapter,second.storage,8,'',[await page(52)],()=>{});
    assert.deepEqual(gaps(await saved()),['53']);
    await persistPages(second.chapter,second.storage,8,'',[await page(53)],()=>{});
    await assert.rejects(persistPages(second.chapter,second.storage,8,'',[p],()=>{}),/already saved/);
    assert.deepEqual((await saved()).map(f=>f.start),[52,53,54]);
    assert.deepEqual(gaps(await saved()),[]);
    assert.throws(()=>mergePages([],[{start:4,end:8},{start:7,end:10}]),/overlap/);
  }finally{await second.close();await other.close();}
});
