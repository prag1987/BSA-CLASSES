// Family use only: download an NCERT book (chapter PDFs) from ncert.nic.in into the family library,
// one chapter per PDF. The teacher then pre-reads each chapter by itself (prepareChapter).
// NCERT's terms do not allow hosting its books in an app for other people: do not use this for paying users.
//
// Cloud Shell:
//   node ~/BSA-CLASSES/scripts/add-ncert-book.cjs "https://ncert.nic.in/textbook.php?iemh2=0-6"
// Options (optional): --cls 9  --subject Maths  --title "Ganita Manjari Part 2"  --uid <family uid>
const path = require('path');
const crypto = require('crypto');
const req = require('module').createRequire(path.join(__dirname, '..', 'functions', 'package.json'));
const admin = req('firebase-admin');
admin.initializeApp({ projectId: 'bsa-classes', storageBucket: 'bsa-classes.firebasestorage.app' });
const db = admin.firestore();
const bucket = admin.storage().bucket();

const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf('--' + name); return i >= 0 ? args[i + 1] : undefined; };
const link = args.find((a) => a.startsWith('http'));
if (!link) { console.error('Give the NCERT link, e.g. "https://ncert.nic.in/textbook.php?iemh2=0-6"'); process.exit(1); }
const m = link.match(/\?([a-z]{3,5}\d{0,2})=(\d+)-(\d+)/i);
if (!m) { console.error('Link not understood. It should look like textbook.php?iemh2=0-6'); process.exit(1); }
const code = m[1].toLowerCase();
const first = Math.max(1, Number(m[2]));
const last = Number(m[3]);
const cls = Number(opt('cls')) || 'abcdefghijkl'.indexOf(code[0]) + 1;
const SUBJECTS = { mh: 'Maths', sc: 'Science', ss: 'Social Science', en: 'English', hn: 'Hindi', ev: 'EVS', sk: 'Sanskrit', ph: 'Physics', ch: 'Chemistry', bo: 'Biology', ec: 'Economics' };
const subject = opt('subject') || SUBJECTS[code.slice(2, 4)] || 'Other';
const UA = { 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36', Referer: 'https://ncert.nic.in/textbook.php' };

async function download(name) {
  const url = `https://ncert.nic.in/textbook/pdf/${name}.pdf`;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(url, { headers: UA });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.subarray(0, 4).toString() !== '%PDF') throw new Error('not a PDF');
      return buf;
    } catch (e) {
      if (attempt === 3) throw new Error(`${url}: ${e.message}`);
      await new Promise((r) => setTimeout(r, 3000 * attempt));
    }
  }
}

async function firstPageLines(buf) {
  try {
    const { extractText, getDocumentProxy } = await import(require('url').pathToFileURL(req.resolve('unpdf')).href);
    const pdf = await getDocumentProxy(new Uint8Array(buf));
    const { text } = await extractText(pdf, { mergePages: false });
    return String(text[0] || '').split(/\n+/).map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  } catch { return []; }
}

function chapterTitle(lines, no) {
  const skip = /^(chapter|अध्याय|unit|\d+|[ivx]+|reprint|ncert|not to be republished|©)/i;
  const line = lines.find((l) => l.length >= 3 && l.length <= 70 && !skip.test(l) && /[a-z\u0900-\u097F]/i.test(l));
  return line ? line.replace(/^\d+[.:]?\s*/, '').slice(0, 70) : `Chapter ${no}`;
}

(async () => {
  let uid = opt('uid');
  if (!uid) {
    const fams = await db.collection('families').get();
    const withKids = [];
    for (const f of fams.docs) if (!(await f.ref.collection('children').limit(1).get()).empty) withKids.push(f.id);
    if (withKids.length !== 1) { console.error(`Found ${withKids.length} families with children. Add --uid <id>: ${withKids.join(', ')}`); process.exit(1); }
    uid = withKids[0];
  }
  let title = opt('title');
  if (!title) {
    try { title = chapterTitle(await firstPageLines(await download(code + 'ps')), 0); } catch { /* no prelims */ }
    if (!title || /^Chapter/.test(title)) title = `NCERT ${subject} (${code})`;
  }
  const books = db.collection('families').doc(uid).collection('books');
  const same = await books.where('cls', '==', cls).where('title', '==', title.slice(0, 80)).limit(1).get();
  const book = same.empty ? await books.add({ title: title.slice(0, 80), subject, cls, source: 'ncert:' + code, createdAt: admin.firestore.FieldValue.serverTimestamp() }) : same.docs[0].ref;
  console.log(`Book: "${title}" · Class ${cls} · ${subject} · ${same.empty ? 'new' : 'already there'}`);

  for (let no = first; no <= last; no++) {
    const name = code + String(no).padStart(2, '0');
    const chapter = book.collection('chapters').doc('chapter-' + no);
    const prev = await chapter.get();
    if (prev.exists && (prev.get('files') || []).length) { console.log(`  Ch ${no}: already in the library, skipped`); continue; }
    const buf = await download(name);
    const chTitle = chapterTitle(await firstPageLines(buf), no);
    const filePath = `families/${uid}/books/${book.id}/chapter-${no}/${crypto.randomUUID()}.pdf`;
    await bucket.file(filePath).save(buf, { contentType: 'application/pdf', resumable: false });
    const digest = crypto.createHash('sha256').update(buf).digest('hex');
    await chapter.set({
      no, title: chTitle,
      files: [{ path: filePath, type: 'pdf', name: name + '.pdf', digest }],
      createdAt: admin.firestore.FieldValue.serverTimestamp(), updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    });
    console.log(`  Ch ${no}: ${chTitle} (${Math.round(buf.length / 1024)} KB) ✓`);
    await new Promise((r) => setTimeout(r, 5000)); // the teacher reads chapters a few at a time
  }
  console.log('Done. The teacher is now reading these chapters in the background (a few minutes each).');
  console.log('Check: node ~/BSA-CLASSES/scripts/chapter-status.cjs');
})().catch((e) => { console.error('Failed:', e.message); process.exit(1); });
