// Read-only class count per child, for Cloud Shell:  node ~/BSA-CLASSES/scripts/class-stats.cjs
// (firebase-admin is loaded from functions/node_modules). Prints classes, minutes, days and AI lessons per child.
const path = require('path');
const admin = require('module').createRequire(path.join(__dirname, '..', 'functions', 'package.json'))('firebase-admin');
admin.initializeApp({ projectId: 'bsa-classes' });
const db = admin.firestore();

(async () => {
  const families = await db.collection('families').get();
  for (const fam of families.docs) {
    const [children, sessions, lessons] = await Promise.all([
      fam.ref.collection('children').get(),
      fam.ref.collection('sessions').get(),
      fam.ref.collection('lessons').get(),
    ]);
    const name = Object.fromEntries(children.docs.map((d) => [d.id, d.get('name')]));
    const rows = {};
    const row = (id) => (rows[name[id] || '?'] ??= { classes: 0, present: 0, minutes: 0, days: new Set(), ai: 0, kinds: {} });
    sessions.docs.forEach((d) => {
      const r = row(d.get('childId'));
      const m = Number(d.get('minutes')) || 0;
      r.classes++; r.minutes += m; if (m >= 20) r.present++; r.days.add(d.get('date'));
    });
    lessons.docs.forEach((d) => {
      const r = row(d.get('childId'));
      r.ai++; const k = d.get('kind') || 'class'; r.kinds[k] = (r.kinds[k] || 0) + 1;
    });
    console.log(`Family ${fam.id.slice(0, 6)}… · ${children.size} children · ${sessions.size} classes · ${lessons.size} AI lessons`);
    for (const [n, r] of Object.entries(rows)) {
      console.log(`  ${n}: ${r.classes} classes (${r.present} of 20+ min) · ${r.minutes} min · ${r.days.size} days · AI lessons ${r.ai} ${JSON.stringify(r.kinds)}`);
    }
  }
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });
