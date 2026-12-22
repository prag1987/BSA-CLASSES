// BSA Career internal research: list NCERT textbooks (classes 1-8, Hindi + English medium),
// download chapter PDFs into Cloud Shell (~/ncert, private, never hosted), and build a chapter index.
// NCERT's notice forbids republishing or hosting its books online: these files stay private.
//
// Cloud Shell:
//   cd ~/ncert && curl -sk -A Mozilla/5.0 -o tb.html https://ncert.nic.in/textbook.php
//   node ~/BSA-CLASSES/scripts/ncert-catalog.cjs list            -> ~/ncert/catalog.json
//   node ~/BSA-CLASSES/scripts/ncert-catalog.cjs download [k n]  -> ~/ncert/class-N/<subject>/<code>/*.pdf
//   node ~/BSA-CLASSES/scripts/ncert-catalog.cjs index           -> ~/ncert/ncert_chapters.json
//   node ~/BSA-CLASSES/scripts/ncert-catalog.cjs load bsa-career-dbda5 -> Firestore collection ncert_chapters
// (ncert.nic.in serves an incomplete certificate chain, so curl -k is used for these public PDFs only.)
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const req = require('module').createRequire(path.join(__dirname, '..', 'functions', 'package.json'));

const ROOT = path.join(process.env.HOME, 'ncert');
const cmd = process.argv[2];

function catalog() {
  const lines = fs.readFileSync(path.join(ROOT, 'tb.html'), 'utf8').split('\n');
  const books = []; let cls = null, subject = null; const titles = {};
  for (const raw of lines) {
    const l = raw.trim();
    if (l.startsWith('//')) continue;
    const blk = l.match(/tclass\.value==(\d+)\)\s*&&\s*\(document\.test\.tsubject\.options\[sind\]\.text=="([^"]+)"/);
    if (blk) { cls = Number(blk[1]); subject = blk[2]; for (const k in titles) delete titles[k]; continue; }
    const t = l.match(/tbook\.options\[(\d+)\]\.text="([^"]*)"/);
    if (t) { titles[t[1]] = t[2]; continue; }
    const v = l.match(/tbook\.options\[(\d+)\]\.value="textbook\.php\?([a-z0-9]+)=(\d+)-(\d+)"/i);
    if (v && cls) {
      const code = v[2].toLowerCase();
      const medium = { e: 'English', h: 'Hindi', u: 'Urdu' }[code[1]] || 'Other';
      books.push({ cls, subject, title: titles[v[1]] || code, code, first: Number(v[3]), last: Number(v[4]), medium });
    }
  }
  const seen = new Set();
  return books.filter((b) => b.cls >= 1 && b.cls <= 8 && (b.medium === 'English' || b.medium === 'Hindi') && !seen.has(b.code) && seen.add(b.code));
}

const safe = (s) => s.replace(/[^A-Za-z0-9\u0900-\u097F]+/g, '_').replace(/^_|_$/g, '') || 'Other';
const dirOf = (b) => path.join(ROOT, `class-${b.cls}`, safe(b.subject), b.code);

function fetchPdf(url, file) {
  for (let i = 1; i <= 3; i++) {
    try {
      execFileSync('curl', ['-sk', '-m', '120', '-A', 'Mozilla/5.0', '-e', 'https://ncert.nic.in/textbook.php', '-o', file + '.part', url]);
      const head = fs.readFileSync(file + '.part').subarray(0, 4).toString();
      if (head === '%PDF') { fs.renameSync(file + '.part', file); return true; }
    } catch { /* retry */ }
    fs.rmSync(file + '.part', { force: true });
    execFileSync('sleep', [String(3 * i)]);
  }
  return false;
}

async function firstLines(file) {
  try {
    const { extractText, getDocumentProxy } = await import(require('url').pathToFileURL(req.resolve('unpdf')).href);
    const pdf = await getDocumentProxy(new Uint8Array(fs.readFileSync(file)));
    const { totalPages, text } = await extractText(pdf, { mergePages: false });
    const lines = (p) => String(text[p] || '').split(/\n+/).map((x) => x.replace(/\s+/g, ' ').trim()).filter(Boolean);
    return { pages: totalPages, lines: [...lines(0), ...lines(1)].slice(0, 40) };
  } catch { return { pages: 0, lines: [] }; }
}

function chapterTitle(lines, no) {
  const skip = /^(chapter|अध्याय|पाठ|unit|इकाई|lesson|\d+|[ivx]+|reprint|ncert|not to be republished|©|rationalised)/i;
  const line = lines.find((l) => l.length >= 3 && l.length <= 70 && !skip.test(l) && /[a-z\u0900-\u097F]{2}/i.test(l));
  return line ? line.replace(/^\d+[.:]?\s*/, '').slice(0, 70) : `Chapter ${no}`;
}

(async () => {
  if (cmd === 'list') {
    const books = catalog();
    fs.writeFileSync(path.join(ROOT, 'catalog.json'), JSON.stringify(books, null, 1));
    const per = {}; for (const b of books) per[b.cls] = (per[b.cls] || 0) + 1;
    console.log('books', books.length, JSON.stringify(per));
  } else if (cmd === 'download') {
    const k = Number(process.argv[3] || 0), n = Number(process.argv[4] || 1); // worker k of n
    const books = JSON.parse(fs.readFileSync(path.join(ROOT, 'catalog.json'), 'utf8')).filter((_, i) => i % n === k);
    let ok = 0, bad = 0;
    for (const b of books) {
      fs.mkdirSync(dirOf(b), { recursive: true });
      for (let no = Math.max(1, b.first); no <= b.last; no++) {
        const name = b.code + String(no).padStart(2, '0') + '.pdf';
        const file = path.join(dirOf(b), name);
        if (fs.existsSync(file)) { ok++; continue; }
        if (fetchPdf('https://ncert.nic.in/textbook/pdf/' + name, file)) ok++; else { bad++; console.log('FAIL', name); }
      }
      console.log(`class ${b.cls} ${b.medium} ${b.subject} "${b.title}" done · ok ${ok} fail ${bad}`);
    }
    console.log('DOWNLOAD DONE ok', ok, 'fail', bad);
  } else if (cmd === 'index') {
    const books = JSON.parse(fs.readFileSync(path.join(ROOT, 'catalog.json'), 'utf8'));
    const out = [];
    for (const b of books) {
      for (let no = Math.max(1, b.first); no <= b.last; no++) {
        const name = b.code + String(no).padStart(2, '0') + '.pdf';
        const file = path.join(dirOf(b), name);
        if (!fs.existsSync(file)) continue;
        const { pages, lines } = await firstLines(file);
        out.push({ id: `${b.code}-${no}`, cls: b.cls, subject: b.subject, medium: b.medium, book: b.title, code: b.code, chapter: no, title: chapterTitle(lines, no), pages });
      }
    }
    fs.writeFileSync(path.join(ROOT, 'ncert_chapters.json'), JSON.stringify(out, null, 0));
    console.log('INDEX DONE chapters', out.length);
  } else if (cmd === 'load') {
    const project = process.argv[3] || 'bsa-career-dbda5';
    const admin = req('firebase-admin');
    admin.initializeApp({ projectId: project });
    const db = admin.firestore();
    const rows = JSON.parse(fs.readFileSync(path.join(ROOT, 'ncert_chapters.json'), 'utf8'));
    for (let i = 0; i < rows.length; i += 400) {
      const batch = db.batch();
      for (const r of rows.slice(i, i + 400)) batch.set(db.collection('ncert_chapters').doc(r.id), r);
      await batch.commit();
    }
    console.log('LOADED', rows.length, 'into', project, 'ncert_chapters');
  } else {
    console.log('usage: list | download | index | load <project>');
  }
})().catch((e) => { console.error('Failed:', e.message); process.exit(1); });
