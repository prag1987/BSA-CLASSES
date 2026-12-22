// TET pilot: download the syllabus PDFs, question papers and answer keys listed in the
// "TET Sources" sheet (direct PDF links only), into ~/tet-sources, make one ZIP,
// and keep a private backup copy in Firebase Storage (tet-sources/…).
//
// Cloud Shell:
//   cd ~/BSA-CLASSES && git pull -q && node scripts/download-tet-sources.cjs
// Then: Cloud Shell menu (⋮) → Download → ~/tet-sources.zip
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execSync } = require('child_process');

const CDN = 'https://cdnbbsr.s3waas.gov.in/s3443dec3062d0286986e21dc0631734c9/uploads';
const FILES = [
  // 1 · Syllabus
  ['01-syllabus/CTET_Information_Bulletin_Dec2026_P1_P2.pdf', `${CDN}/2026/05/202605111250310617.pdf`],
  ['01-syllabus/UPTET_2026_Paper1_Syllabus.pdf', 'https://www.upessc.up.gov.in/syllabus/ede204de-908b-435f-9028-5fe87a4d460c.pdf'],
  ['01-syllabus/UPTET_2026_Paper2_Syllabus.pdf', 'https://www.upessc.up.gov.in/syllabus/6f31864c-e9ce-4e7c-aa44-77924ddc8213.pdf'],
  ['01-syllabus/SuperTET_2026_Primary_Syllabus_Advt05.pdf', 'https://www.upessc.up.gov.in/syllabus/837218cf-1d9a-4252-a08c-404719d1b9d9.pdf'],
  // 2 · CTET answer keys and main papers (official CBSE)
  ['02-ctet/2026-Feb_P1_AnswerKey_07Feb.pdf', `${CDN}/2026/04/20260401145739613.pdf`],
  ['02-ctet/2026-Feb_P1_AnswerKey_08Feb.pdf', `${CDN}/2026/04/20260401449979389.pdf`],
  ['02-ctet/2026-Feb_P1_AnswerKey_01Mar.pdf', `${CDN}/2026/04/202604011664019376.pdf`],
  ['02-ctet/2026-Feb_P2_AnswerKey_07Feb.pdf', `${CDN}/2026/04/202604011258134140.pdf`],
  ['02-ctet/2026-Feb_P2_AnswerKey_08Feb.pdf', `${CDN}/2026/04/20260401628564007.pdf`],
  ['02-ctet/2021-Dec_P2_AnswerKey_EnglishMedium.pdf', `${CDN}/2022/08/2022082335.pdf`],
  ['02-ctet/2021-Dec_P2_AnswerKey_HindiMedium.pdf', `${CDN}/2022/08/2022082359.pdf`],
  ['02-ctet/2021-Dec_P1_AnswerKey_HindiMedium.pdf', `${CDN}/2022/08/2022082386.pdf`],
  ['02-ctet/2021-Jan_P1_MainPaper.pdf', `${CDN}/2022/04/2022040421.pdf`],
  ['02-ctet/2021-Jan_P1_AnswerKey.pdf', `${CDN}/2022/03/2022033154.pdf`],
  ['02-ctet/2021-Jan_P2_AnswerKey.pdf', `${CDN}/2022/03/2022033116.pdf`],
  ['02-ctet/2019-Dec_P2_MainPaper.pdf', `${CDN}/2022/03/2022033063.pdf`],
  ['02-ctet/2019-Dec_P1_AnswerKey.pdf', `${CDN}/2022/03/2022033144.pdf`],
  ['02-ctet/2019-Dec_P2_AnswerKey.pdf', `${CDN}/2022/03/2022033186.pdf`],
  ['02-ctet/2019-Jul_P1_AnswerKey.pdf', `${CDN}/2022/03/2022033176.pdf`],
  ['02-ctet/2019-Jul_P2_AnswerKey.pdf', `${CDN}/2022/03/2022033190.pdf`],
  ['02-ctet/2018-Dec_P2_MainPaper.pdf', `${CDN}/2022/03/2022032932.pdf`],
  ['02-ctet/2018-Dec_P1_AnswerKey.pdf', `${CDN}/2022/03/2022033113.pdf`],
  ['02-ctet/2018-Dec_P2_AnswerKey.pdf', `${CDN}/2022/03/2022033172-1.pdf`],
  // 3 · Super TET (third-party copy)
  ['03-supertet/SuperTET_2018-10-28_QuestionPaper.pdf', 'https://www.adda247.com/jobs/wp-content/uploads/2026/07/08122724/UP-SUPER-TET-Question-Paper-28-Oct-2018.pdf'],
];
const UA = { 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36' };
const OUT = path.join(os.homedir(), 'tet-sources');

async function get(url) {
  let last;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(url, { headers: UA, redirect: 'follow', signal: AbortSignal.timeout(60000) });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.subarray(0, 4).toString() !== '%PDF') throw new Error('PDF nahi mila (site ne page bheja)');
      return buf;
    } catch (e) { last = e; await new Promise((r) => setTimeout(r, 2000 * attempt)); }
  }
  throw last;
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const report = [['file', 'status', 'kb', 'url']];
  let ok = 0;
  for (const [name, url] of FILES) {
    const dest = path.join(OUT, name);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    if (fs.existsSync(dest) && fs.statSync(dest).size > 1000) { console.log(`✓ (pehle se) ${name}`); report.push([name, 'ok', Math.round(fs.statSync(dest).size / 1024), url]); ok++; continue; }
    try {
      const buf = await get(url);
      fs.writeFileSync(dest, buf);
      console.log(`✓ ${name} (${Math.round(buf.length / 1024)} KB)`);
      report.push([name, 'ok', Math.round(buf.length / 1024), url]); ok++;
    } catch (e) {
      console.log(`✗ ${name}: ${e.message}`);
      report.push([name, 'failed: ' + e.message, '', url]);
    }
  }
  fs.writeFileSync(path.join(OUT, 'report.csv'), report.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n'));
  execSync(`cd ${os.homedir()} && rm -f tet-sources.zip && zip -qr tet-sources.zip tet-sources`);
  console.log(`\n${ok}/${FILES.length} files mile. ZIP: ~/tet-sources.zip`);

  // Private backup in Firebase Storage, so later scripts can read the papers without asking again.
  try {
    const req = require('module').createRequire(path.join(__dirname, '..', 'functions', 'package.json'));
    const admin = req('firebase-admin');
    admin.initializeApp({ projectId: 'bsa-classes', storageBucket: 'bsa-classes.firebasestorage.app' });
    const bucket = admin.storage().bucket();
    for (const [name] of FILES) {
      const p = path.join(OUT, name);
      if (fs.existsSync(p)) await bucket.upload(p, { destination: `tet-sources/${name}`, contentType: 'application/pdf', resumable: false });
    }
    console.log('Backup: Firebase Storage → tet-sources/ (private)');
  } catch (e) { console.log('Storage backup nahi hua:', e.message); }
  console.log('Download: Cloud Shell ⋮ menu → Download → tet-sources.zip');
})();
