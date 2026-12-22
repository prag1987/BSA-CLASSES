// TET pilot: download the syllabus PDFs, question papers and answer keys listed in the
// "TET Sources" sheet (direct PDF links only), into ~/tet-sources, make one ZIP,
// and keep a private backup copy in Firebase Storage (tet-sources/…).
//
// Cloud Shell:
//   cd ~/BSA-CLASSES && git pull -q && node scripts/download-tet-sources.cjs          (sab)
//   node scripts/download-tet-sources.cjs uptet                                     (sirf UPTET)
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
  // 4 · UPTET papers (third-party copies: Career Power, Adda247)
  ['04-uptet/2026-07-02_P2_MathsSST_S1_SetA.pdf', 'https://www.careerpower.in/blog/wp-content/uploads/2026/07/02143519/UPTET-Question-Paper-II-Maths-SST-Held-on-2-July-2026-S1-J2-U6-Set-1-exam.pdf'],
  ['04-uptet/2026-07-02_P2_MathsSST_S1_SetB.pdf', 'https://www.careerpower.in/blog/wp-content/uploads/2026/07/02143523/UPTET-Question-Paper-II-Maths-SST-Held-on-2-July-2026-S1-J2-U6-Set-2-exam.pdf'],
  ['04-uptet/2026-07-02_P2_MathsSST_S1_SetC.pdf', 'https://www.careerpower.in/blog/wp-content/uploads/2026/07/02143526/UPTET-Question-Paper-II-Maths-SST-Held-on-2-July-2026-S1-J2-U6-Set-3-exam.pdf'],
  ['04-uptet/2026-07-02_P2_MathsSST_S2_SetA.pdf', 'https://www.careerpower.in/blog/wp-content/uploads/2026/07/02180306/UPTET-Question-Paper-II-Maths-SST-Held-on-2-July-2026-S2-SET-1-exam.pdf'],
  ['04-uptet/2026-07-02_P2_MathsSST_S2_SetB.pdf', 'https://www.careerpower.in/blog/wp-content/uploads/2026/07/02183507/UPTET-Question-Paper-II-Maths-SST-Held-on-2-July-2026-S2-SET-2-exam.pdf'],
  ['04-uptet/2026-07-03_P2_MathsScience_S1_SetA.pdf', 'https://www.careerpower.in/blog/wp-content/uploads/2026/07/03131250/UPTET-Paper-II-Maths-Science-Held-on-3-July-2026-S1-Set-1.pdf'],
  ['04-uptet/2026-07-03_P2_MathsScience_S1_SetB.pdf', 'https://www.careerpower.in/blog/wp-content/uploads/2026/07/03131240/UPTET-Paper-II-Maths-Science-Held-on-3-July-2026-S1-Set-2-exam.pdf'],
  ['04-uptet/2026-07-03_P2_MathsScience_S1_SetC.pdf', 'https://www.careerpower.in/blog/wp-content/uploads/2026/07/03131246/UPTET-Paper-II-Maths-Science-Held-on-3-July-2026-S1-Set-3-exam.pdf'],
  ['04-uptet/2026-07-03_P1_S2_SetA.pdf', 'https://www.careerpower.in/blog/wp-content/uploads/2026/07/03205843/UPTET-Paper-I-Held-on-3-July-2026-S2-Set-1-exam.pdf'],
  ['04-uptet/2026-07-04_P1_S1_SetA.pdf', 'https://www.careerpower.in/blog/wp-content/uploads/2026/07/04125143/UPTET-Question-Paper-I-Held-on-4-July-2026-Set-1-exam.pdf'],
  ['04-uptet/2026-07-04_P1_S1_SetB.pdf', 'https://www.careerpower.in/blog/wp-content/uploads/2026/07/04180103/UPTET-Question-Paper-I-Held-on-4-July-2026-Set-2-exam.pdf'],
  ['04-uptet/2026-07-04_P1_AnswerKey.pdf', 'https://www.adda247.com/jobs/wp-content/uploads/sites/22/2026/07/09140234/4-JULY-primary-answer-key_compressed.pdf'],
  ['04-uptet/2026-07-02_P2_AnswerKey.pdf', 'https://www.adda247.com/jobs/wp-content/uploads/sites/22/2026/07/10115854/UP-TET-Upper-Primary-Answer-Key-2-July-2026.pdf'],
  ['04-uptet/2026-07-02_P2_MathsSST_S2_SetC.pdf', 'https://www.adda247.com/jobs/wp-content/uploads/sites/13/2026/07/02181817/UPTET-Question-paper-2-July-Shift-2-Set-3.pdf'],
  ['04-uptet/2022-01-23_P1.pdf', 'https://www.adda247.com/jobs/wp-content/uploads/2025/08/07121357/UP-TET-23-Jan-2022-Paper-I-English.pdf'],
  ['04-uptet/2022-01-23_P2_MathsScience.pdf', 'https://www.adda247.com/jobs/wp-content/uploads/sites/22/2025/09/24183422/UP-TET-Paper-2-Maths-Science-Exam-Held-on-23-Jan-2022.pdf'],
  ['04-uptet/2022-01-23_P2_SocialScience.pdf', 'https://www.adda247.com/jobs/wp-content/uploads/sites/22/2025/09/24181350/UP-TET-Paper-2-Social-Science-Exam-held-on-23-Jan-2022.pdf'],
  ['04-uptet/2019_P1.pdf', 'https://www.adda247.com/jobs/wp-content/uploads/2025/08/07121415/UP-TET-2019-Paper-I-English.pdf'],
  ['04-uptet/2019_P2_MathsScience.pdf', 'https://www.adda247.com/jobs/wp-content/uploads/2025/08/07121441/UPTET-2019-Paper-2-Maths-Science-Hindi-English_Sanskrit-English.pdf'],
  ['04-uptet/2019_P2_SocialScience.pdf', 'https://www.adda247.com/jobs/wp-content/uploads/2025/08/07121446/UPTET-2019-Paper-2-Social-Science-Hindi-English_Sanskrit.pdf'],
  ['04-uptet/2018-11_P1.pdf', 'https://www.adda247.com/jobs/wp-content/uploads/2025/08/07121447/UPTET-Nov-2018-Paper-1-Hindi-English_Sanskrit.pdf'],
  ['04-uptet/2018_P2_MathsScience.pdf', 'https://www.adda247.com/jobs/wp-content/uploads/2025/08/07121435/UPTET-2018-Paper-2-Maths-Science-Hindi-English_Sanskrit.pdf'],
  ['04-uptet/2017-10_P1.pdf', 'https://www.adda247.com/jobs/wp-content/uploads/2025/08/07121453/UPTET-Oct-2017-Paper-1-Hindi-English_Sanskrit.pdf'],
  ['04-uptet/2017-10_P2_SocialScience.pdf', 'https://www.adda247.com/jobs/wp-content/uploads/2025/08/07121452/UPTET-Oct-2017-Paper-2-Social-Science-Hindi-English_Sanskrit-English.pdf'],
  ['04-uptet/2017-10_P2_MathsScience.pdf', 'https://www.adda247.com/jobs/wp-content/uploads/2025/08/07121450/UPTET-Oct-2017-Paper-2-Maths-Science-Hindi-English_Sanskrit-English.pdf'],
  ['04-uptet/2016_P1.pdf', 'https://www.adda247.com/jobs/wp-content/uploads/2025/08/07121430/UPTET-2016-Paper-1-Hindi-English_Sanskrit.pdf'],
  ['04-uptet/2016_P2_MathsScience.pdf', 'https://www.adda247.com/jobs/wp-content/uploads/2025/08/07121426/UPTET-2016-Paper-2-Maths-Science-Hindi-English_Sanskrit.pdf'],
  ['04-uptet/2016_P2_SocialScience.pdf', 'https://www.adda247.com/jobs/wp-content/uploads/2025/08/07121500/UPTET-social-science-2016-Paper.pdf'],
  ['04-uptet/2013_P1.pdf', 'https://www.adda247.com/jobs/wp-content/uploads/2025/08/07121418/UPTET-2013-Paper-1-Hindi-English_Sanskrit.pdf'],
  ['04-uptet/2013_P2.pdf', 'https://www.adda247.com/jobs/wp-content/uploads/2025/08/07121422/UPTET-2013-Paper-II-English.pdf'],
];
const UA = { 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36' };
const OUT = path.join(os.homedir(), 'tet-sources');

async function get(url) {
  let last;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const host = new URL(url).origin;
      const res = await fetch(url, { headers: { ...UA, Referer: host + '/', Accept: 'application/pdf,*/*' }, redirect: 'follow', signal: AbortSignal.timeout(60000) });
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
  const only = process.argv[2];
  for (const [name, url] of FILES.filter(([n]) => !only || n.includes(only))) {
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
