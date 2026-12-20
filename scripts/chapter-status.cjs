// Read-only: where the teacher is with reading each uploaded chapter.  node ~/BSA-CLASSES/scripts/chapter-status.cjs
const path = require('path');
const admin = require('module').createRequire(path.join(__dirname, '..', 'functions', 'package.json'))('firebase-admin');
admin.initializeApp({ projectId: 'bsa-classes' });
const keyOf = (files) => JSON.stringify(files.map((f) => [f.path, f.start, f.end]));
admin.firestore().collectionGroup('chapters').get().then((s) => {
  console.log('now', new Date().toISOString());
  s.docs.forEach((d) => {
    const c = d.data(); const files = c.files || [];
    console.log('CH', c.no, c.title, '| files', files.map((f) => f.type).join(','), '| status', c.briefStatus, '| done', c.briefDone, '/', c.briefTotal,
      '| started', c.briefStartedAt && c.briefStartedAt.toDate().toISOString(), '| updated', c.updatedAt && c.updatedAt.toDate().toISOString(),
      '| keyMatch', c.briefKey === keyOf(files), '| hasBrief', !!c.brief, '| err', c.briefError || '-');
  });
}).catch((e) => { console.error(e.message); process.exit(1); });
