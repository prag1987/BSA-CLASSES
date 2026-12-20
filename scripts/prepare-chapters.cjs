// One-off: ask the teacher to pre-read every uploaded chapter it hasn't read yet (chapters uploaded
// before the background reader existed). Touching the chapter fires the prepareChapter function.
// Cloud Shell:  node ~/BSA-CLASSES/scripts/prepare-chapters.cjs
const path = require('path');
const admin = require('module').createRequire(path.join(__dirname, '..', 'functions', 'package.json'))('firebase-admin');
admin.initializeApp({ projectId: 'bsa-classes' });
const db = admin.firestore();
const keyOf = (files) => JSON.stringify(files.map((f) => [f.path, f.start, f.end]));
(async () => {
  const chapters = await db.collectionGroup('chapters').get();
  let n = 0;
  for (const d of chapters.docs) {
    const c = d.data();
    if (!c.files?.length || c.briefKey === keyOf(c.files) || c.briefStatus === 'reading') continue;
    await d.ref.update({ briefStatus: admin.firestore.FieldValue.delete(), briefRequestedAt: admin.firestore.FieldValue.serverTimestamp() });
    n++;
    await new Promise((r) => setTimeout(r, 4000)); // gentle: a few at a time
  }
  console.log(`Asked teacher to read ${n} of ${chapters.size} chapters.`);
})().catch((e) => { console.error(e.message); process.exit(1); });
