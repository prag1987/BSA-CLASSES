import { needsOrientation, readMemory, teacherNotes, commitLesson } from './memory';
// The teaching engine: the AI teacher that runs a class, reads a book page, and checks a copy.
// Uses the Claude API. The key lives in Secret Manager (ANTHROPIC_API_KEY), never in the app.
//
// Privacy: only the child's nickname, class and medium are sent — never the school, the parent's
// details, or face photos. Photos of book pages and copies are read and then dropped (not stored).
import Anthropic from '@anthropic-ai/sdk';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import { onCall, HttpsError, type CallableRequest } from 'firebase-functions/v2/https';
import { defineSecret } from 'firebase-functions/params';

const ANTHROPIC_API_KEY = defineSecret('ANTHROPIC_API_KEY');

// Haiku for the everyday back-and-forth (cheap, fast); Sonnet when there is a photo to read.
const MODEL_TALK = 'claude-haiku-5-5';
const MODEL_VISION = 'claude-sonnet-5-5';

// Sonnet doesn't accept a forced tool choice, so it is asked (in the prompt) to call the tool; Haiku is forced.
function pickTool(model: string, name: string): Anthropic.MessageCreateParams['tool_choice'] {
  return model === MODEL_TALK ? { type: 'tool', name } : { type: 'auto' };
}

function toolInput(res: Anthropic.Message): Record<string, unknown> {
  const tool = res.content.find((b) => b.type === 'tool_use');
  if (tool?.type !== 'tool_use') throw new HttpsError('unavailable', 'AI ने जवाब ठीक से नहीं दिया, एक बार फिर try करो');
  return tool.input as Record<string, unknown>;
}
const DAILY_TURNS = 300; // per family per day, a cost guard
const MAX_IMAGE_B64 = 2_800_000; // ~2 MB photo
const MAX_PAGES = 10; // copy-check pages per request

type Turn = { role: 'teacher' | 'child'; text: string };
type Board = { title: string; lines: string[] };
type TeacherTurn = { say: string; text?: string; board: Board; options: string[]; selfSolved?: boolean };

const SAFETY = `Child safety rules (always):
- You are an AI teacher, and you say so if asked. Never pretend to be a human.
- Talk only about learning, school, and friendly small talk that helps the child settle. Gently steer anything else back to the lesson.
- Never ask for or repeat personal details: no address, phone, school name, passwords, photos of faces, or family matters.
- If the child seems upset, scared, hurt, or says someone is hurting them, be kind, do not probe, and tell them to talk to their mummy/papa or a trusted grown-up right away. Set "flag" in your notes.
- No scary, violent, romantic or adult content. Keep everything age-appropriate for a primary-school child.`;

function styleFor(lang: string, medium = 'English') {
  if (lang === 'en') return 'Speak simple Indian English. Numbers in English.';
  const englishMedium = !/hindi/i.test(medium);
  return englishMedium
    ? `The child studies in an ENGLISH-medium school: English words and terms come more easily than Hindi ones.
Language = Hinglish, the way a friendly Indian tutor talks to an English-medium kid: short Hindi connecting words + lots of English.
- All school words, subject terms and instructions stay in English: fraction, numerator, add, subtract, noun, sentence, answer, page, question, colour, circle, "very good", "well done".
- ALL numbers, maths and sums in ENGLISH only: "three by four", "five plus two equals seven", "page forty two". Never Hindi number words (तीन, चार, पाँच, जोड़, घटाना, भाग — don't use these).
- Hindi only for simple everyday glue words: चलो, देखो, बताओ, अच्छा, बहुत बढ़िया, अब, क्या, कितने, बेटा.
- In spoken text, write Hindi words in Devanagari and every English word or number word in English (Latin) letters, so the voice pronounces English correctly.
- Only when the subject itself is Hindi (Hindi language class), teach fully in Hindi.`
    : 'Speak natural Hinglish: explain in simple Hindi, keep school words in English. Write Hindi words in Devanagari and English words in English.';
}

const TEACHER_TOOL: Anthropic.Tool = {
  name: 'teacher_turn',
  description: 'What the teacher says and shows next.',
  input_schema: {
    type: 'object',
    properties: {
      say: { type: 'string', description: 'What the teacher SAYS aloud (for the voice): Hinglish, Hindi glue words in Devanagari, every English word and every number as English words in Latin letters ("three by four"). 1–3 short sentences, under 260 characters. End with one question or instruction.' },
      text: { type: 'string', description: 'The same message as the child READS it on screen: for an English-medium child, Roman-script Hinglish or simple English (no Devanagari), digits allowed, e.g. "Chalo beta, 3/4 ka matlab hai 4 mein se 3 parts. Kitne parts coloured hain?". For a Hindi-medium child or a Hindi-language lesson, Devanagari is fine.' },
      board: {
        type: 'object',
        properties: {
          title: { type: 'string', description: 'Short heading on the whiteboard in English (under 40 characters), e.g. "Fractions".' },
          lines: { type: 'array', items: { type: 'string' }, description: '0–4 short lines on the board: key words, an example, a sum. In English (digits and symbols for maths, e.g. "3/4 = three out of four"), except in a Hindi-language lesson.' },
        },
        required: ['title', 'lines'],
      },
      options: { type: 'array', items: { type: 'string' }, description: '0–4 short tap-answers for the child in English or Roman script, digits allowed (empty when the child should speak or write freely).' },
      selfSolved: { type: 'boolean', description: 'True only when the child just answered correctly without hints.' },
    },
    required: ['say', 'text', 'board', 'options'],
  },
};

const ORIENTATION_PLAN = `This is the child's FIRST class: an orientation class (about 15 minutes). Do it in this order, one small step per turn:
1. Warm hello. Introduce yourself as their AI teacher ("आपकी AI teacher"). Ask what they like to be called.
2. Get to know them: favourite thing to do, favourite subject, which subject feels hard. One question at a time, react warmly.
3. Show how class works, one feature per turn, and let them try each:
   - the big orange mic button to talk to you;
   - "मैम, रुको" to stop you, "फिर से हिंदी में" to hear it again in Hindi;
   - the camera card: "किताब खोलो, page दिखाओ" — ask them to show any book page now;
   - the Hint button when stuck, End when class is over.
4. One tiny fun warm-up question at their class level from their favourite subject, and praise the effort.
5. Tell them what next class will be about (their hard subject or favourite one), say bye warmly, and ask them to press End.
Never rush; if they don't answer, rephrase more simply.`;

const LESSON_PLAN = `Run a normal class. Follow this loop: explain ONE small idea with a familiar example (food, games, home) → ask one question → check the answer → praise or give an easier example → next idea.
If the child shows a book page, teach from that page. Use the board for key words and worked examples.
Ask the child to try first; give hints before answers. Keep the child doing something every turn.`;

async function loadContext(uid: string, childId: string) {
  const db = getFirestore();
  const fam = db.doc(`families/${uid}`);
  const [famSnap, childSnap, memory] = await Promise.all([
    fam.get(),
    fam.collection('children').doc(childId).get(),
    readMemory(fam, childId),
  ]);
  if (!childSnap.exists) throw new HttpsError('not-found', 'Child not found.');
  const c = childSnap.data() as { name?: string; spoken?: string; cls?: number; medium?: string };
  return {
    lang: (famSnap.data()?.lang as string) ?? 'hi-en',
    child: { name: String(c.name ?? 'बेटा').slice(0, 30), spoken: String(c.spoken ?? '').slice(0, 40), cls: Number(c.cls ?? 3), medium: String(c.medium ?? 'English') },
    memory,
  };
}

async function countTurn(uid: string) {
  const db = getFirestore();
  const day = new Date().toISOString().slice(0, 10);
  const ref = db.doc(`usage/${uid}_${day}`);
  await db.runTransaction(async (t) => {
    const n = ((await t.get(ref)).data()?.turns as number | undefined) ?? 0;
    if (n >= DAILY_TURNS) throw new HttpsError('resource-exhausted', 'Daily class limit reached.');
    t.set(ref, { uid, day, turns: FieldValue.increment(1) }, { merge: true });
  });
}

function cleanHistory(raw: unknown): Turn[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(-30)
    .filter((t): t is Turn => !!t && (t.role === 'teacher' || t.role === 'child') && typeof t.text === 'string')
    .map((t) => ({ role: t.role, text: t.text.slice(0, 600) }));
}

function readImage(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw) return null;
  const b64 = raw.replace(/^data:image\/\w+;base64,/, '');
  if (b64.length > MAX_IMAGE_B64) throw new HttpsError('invalid-argument', 'Photo too large.');
  return b64;
}

export const teach = onCall({ region: 'asia-south1', secrets: [ANTHROPIC_API_KEY], timeoutSeconds: 300, memory: '1GiB', maxInstances: 5 }, (req) => explain(teachTurn(req)));

async function teachTurn(req: CallableRequest) {
  const uid = req.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Sign in first.');
  const action = req.data?.action === 'end' ? 'end' : req.data?.action === 'start' ? 'start' : 'reply';
  const childId = typeof req.data?.childId === 'string' ? req.data.childId : '';
  if (!childId || childId.includes('/')) throw new HttpsError('invalid-argument', 'No child.');
  const sessionId = req.data?.sessionId;
  if (sessionId !== undefined && (typeof sessionId !== 'string' || !/^[a-zA-Z0-9_-]{12,80}$/.test(sessionId))) {
    throw new HttpsError('invalid-argument', 'Invalid session');
  }
  if (action === 'end' && sessionId) {
    const previous = await getFirestore().collection(`families/${uid}/lessons`).doc(sessionId).get();
    if (previous.exists) {
      const prior = previous.data()!;
      if (prior.childId !== childId) throw new HttpsError('failed-precondition', 'Session mismatch');
      return { summary: prior.summary, topic: prior.topic, summaryStatus: prior.summaryStatus };
    }
  }
  if (action !== 'end') await countTurn(uid);

  const ctx = await loadContext(uid, childId);
  const orientation = needsOrientation(ctx.memory);
  const subject = typeof req.data?.subject === 'string' ? req.data.subject.slice(0, 40) : '';
  const history = cleanHistory(req.data?.history);
  const message = typeof req.data?.message === 'string' ? req.data.message.slice(0, 600) : '';
  const image = readImage(req.data?.image);
  const minutes = Math.max(0, Math.min(240, Number(req.data?.minutes) || 0));

  const client = new Anthropic({ apiKey: ANTHROPIC_API_KEY.value().trim() });
  const bookId = typeof req.data?.bookId === 'string' ? req.data.bookId : '';
  const chapterId = typeof req.data?.chapterId === 'string' ? req.data.chapterId : '';
  const lesson = !orientation && bookId && chapterId ? await chapterBrief(client, uid, bookId, chapterId) : null;

  const past = teacherNotes(ctx.memory);
  const system = `You are the warm, calm, patient home tutor in the "BSA Home Tutor" app.
Student: ${ctx.child.name}${ctx.child.spoken ? ` (say and write the name exactly as "${ctx.child.spoken}")` : ''}, Class ${ctx.child.cls}, ${ctx.child.medium} medium.
The child's words reach you through phone speech-to-text, which often misspells Indian names and words (e.g. मनविक or माणविक for मानविक). Never copy a misheard spelling of the child's name: always use ${ctx.child.spoken ? `"${ctx.child.spoken}"` : 'the saved name above'}. If a word looks garbled, guess the meaning from context instead of asking again and again. Short turns only: a small child is listening on a phone.
${styleFor(ctx.lang, ctx.child.medium)}
${orientation ? ORIENTATION_PLAN : LESSON_PLAN}${lesson ? `\nToday's lesson (chosen by the parent): ${lesson.subject} · ${lesson.book} · Chapter ${lesson.no}: ${lesson.title}.
Teach THIS chapter, in order, from the chapter content below. Start with a 1-line warm-up linking it to the child's life, then go idea by idea, ask questions from the chapter's own exercises.
Chapter content (from the book pages):
${lesson.brief}` : subject && !orientation ? `\nToday's subject: ${subject}.` : ''}
${past ? `What you know from earlier classes:\n${past}` : ''}
${SAFETY}`;

  const convo: Anthropic.MessageParam[] = history.map((t) => ({ role: t.role === 'teacher' ? 'assistant' : 'user', content: t.text }));

  if (action === 'end') {
    // Keep provider calls outside Firestore transactions, including retries.
    const summarise = async () => {
      await countTurn(uid);
      const res = await ask(() => client.messages.create({
        model: MODEL_TALK,
        max_tokens: 700,
        system,
        tools: [
          {
            name: 'class_summary',
            description: 'Summary of this class for the parent and for the next class.',
            input_schema: {
              type: 'object',
              properties: {
                topic: { type: 'string', description: 'What was covered, a few words.' },
                summary: { type: 'string', description: '2–3 plain sentences for the parent, in Hinglish.' },
                nextStep: { type: 'string', description: 'One specific idea to revisit next time. Do not invent homework.' },
                stuckOn: { type: 'string', description: 'Where the child found it hard, or empty.' },
                questionsAsked: { type: 'integer' },
                selfSolved: { type: 'integer', description: 'Questions the child solved without hints.' },
                profile: {
                  type: 'object',
                  description: 'Orientation only: what the teacher learned about the child.',
                  properties: {
                    callMe: { type: 'string' }, likes: { type: 'string' }, favouriteSubject: { type: 'string' },
                    hardSubject: { type: 'string' }, languageComfort: { type: 'string' },
                  },
                },
                flag: { type: 'string', description: 'Only if the child said something a parent must know about their safety or wellbeing; else empty.' },
              },
              required: ['topic', 'summary', 'nextStep', 'stuckOn', 'questionsAsked', 'selfSolved'],
            },
          },
        ],
        tool_choice: { type: 'tool', name: 'class_summary' },
        messages: endMessages(convo),
      }));
      const result = toolInput(res);
      if (typeof result.summary !== 'string' || !result.summary.trim()) throw new Error('Missing summary');
      return result;
    };
    const s: Record<string, unknown> = await summarise().catch(() => {
      console.warn('Class summary unavailable; saving attendance and topic only.');
      return {};
    });
    const doc = {
      childId,
      kind: orientation ? 'orientation' : 'class',
      subject: lesson?.subject ?? (subject || null),
      bookId: lesson ? bookId : null,
      chapterId: lesson ? chapterId : null,
      chapter: lesson ? `${lesson.book} · Ch ${lesson.no}: ${lesson.title}` : null,
      topic: String(s.topic ?? lesson?.title ?? subject),
      summaryStatus: s.summary ? 'ready' : 'unavailable',
      nextStep: String(s.nextStep ?? '').slice(0, 180),
      summary: String(s.summary ?? ''),
      stuckOn: String(s.stuckOn ?? ''),
      questionsAsked: Number(s.questionsAsked ?? 0),
      selfSolved: Number(s.selfSolved ?? 0),
      profile: orientation && s.profile ? s.profile : null,
      flag: String(s.flag ?? ''),
      minutes,
      endedAt: FieldValue.serverTimestamp(),
    };
    const saved = await commitLesson(getFirestore().doc(`families/${uid}`), ctx.memory, doc, sessionId);
    return { summary: saved.summary, topic: saved.topic, summaryStatus: saved.summaryStatus };
  }

  // A teacher turn.
  const userContent: Anthropic.ContentBlockParam[] = [];
  if (image) userContent.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: image } });
  userContent.push({ type: 'text', text: (action === 'start' ? '(The child has joined the class. Begin.)' : message || (image ? '(The child shows you this book page.)' : '(The child is quiet.)')) + (image ? '\n(Reply only by calling the teacher_turn tool.)' : '') });
  const messages = [...convo, { role: 'user' as const, content: userContent }].reduce<Anthropic.MessageParam[]>(mergeSameRole, []);

  const model = image ? MODEL_VISION : MODEL_TALK;
  const res = await ask(() => client.messages.create({
    model,
    max_tokens: image ? 3000 : 600,
    system,
    tools: [TEACHER_TOOL],
    tool_choice: pickTool(model, 'teacher_turn'),
    messages,
  }));
  const t = toolInput(res) as Partial<TeacherTurn>;
  return {
    say: String(t.say ?? '').slice(0, 400),
    text: String(t.text ?? t.say ?? '').slice(0, 400),
    board: { title: String(t.board?.title ?? '').slice(0, 60), lines: (t.board?.lines ?? []).slice(0, 4).map((l) => String(l).slice(0, 80)) },
    options: (t.options ?? []).slice(0, 4).map((o) => String(o).slice(0, 40)),
    selfSolved: !!t.selfSolved,
    orientation,
  };
}

// Reads a chapter's uploaded pages once (Sonnet), and saves a text brief on the chapter, so every class turn
// after that can use the cheap text-only model. Re-made automatically if pages are added later.
async function chapterBrief(client: Anthropic, uid: string, bookId: string, chapterId: string) {
  const db = getFirestore();
  const bookRef = db.doc(`families/${uid}/books/${bookId}`);
  const chRef = bookRef.collection('chapters').doc(chapterId);
  const [bookSnap, chSnap] = await Promise.all([bookRef.get(), chRef.get()]);
  if (!bookSnap.exists || !chSnap.exists) throw new HttpsError('not-found', 'Chapter नहीं मिला');
  const book = bookSnap.data() as { title: string; subject: string };
  const ch = chSnap.data() as { no: number; title: string; files?: { path: string; type: string }[]; brief?: string; briefFiles?: number };
  const files = (ch.files ?? []).filter((f) => f.path.startsWith(`families/${uid}/`));
  const base = { subject: book.subject, book: book.title, no: ch.no, title: ch.title };
  if (ch.brief && ch.briefFiles === files.length) return { ...base, brief: ch.brief };
  if (!files.length) return { ...base, brief: '(No pages uploaded for this chapter yet: teach the topic from the chapter title at the child\'s class level.)' };

  const bucket = getStorage().bucket();
  const content: Anthropic.ContentBlockParam[] = [];
  let bytes = 0;
  for (const [i, f] of files.slice(0, 20).entries()) {
    const [buf] = await bucket.file(f.path).download();
    bytes += buf.length;
    if (bytes > 24 * 1024 * 1024) break; // keep the request under the API size limit
    content.push({ type: 'text', text: `Page/file ${i + 1}:` });
    content.push(
      f.type === 'pdf'
        ? { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: buf.toString('base64') } }
        : { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: buf.toString('base64') } },
    );
  }
  content.push({
    type: 'text',
    text: `These are the pages of "${book.title}" (${book.subject}), Chapter ${ch.no}: ${ch.title}.
Write a teaching brief for a home tutor, max ~700 words, plain text:
1) Main ideas in the order the book teaches them (with the book's own examples, numbers and key words).
2) Every exercise/question on these pages, short, numbered as in the book.
3) Tricky points where a child may get stuck.
Do not invent content that is not on the pages.`,
  });
  const res = await ask(() => client.messages.create({ model: MODEL_VISION, max_tokens: 6000, messages: [{ role: 'user', content }] }));
  const brief = res.content.filter((b): b is Anthropic.TextBlock => b.type === 'text').map((b) => b.text).join('\n').trim().slice(0, 8000);
  await chRef.set({ brief, briefFiles: files.length, briefAt: FieldValue.serverTimestamp() }, { merge: true });
  return { ...base, brief };
}

// Any unexpected error goes back to the app with its message (instead of a bare "INTERNAL").
async function explain<T>(p: Promise<T>): Promise<T> {
  try {
    return await p;
  } catch (e) {
    if (e instanceof HttpsError) throw e;
    const err = e as { code?: unknown; message?: string };
    console.error('teach/checkCopy failed', e);
    throw new HttpsError('internal', `Server error: ${String(err.message ?? e).slice(0, 220)}`);
  }
}

// Turn Claude API errors into clear messages the app can show (e.g. no credits, bad key).
async function ask<T>(call: () => Promise<T>): Promise<T> {
  try {
    return await call();
  } catch (e) {
    const err = e as { status?: number; message?: string };
    console.error('Claude API error', err.status, err.message);
    const msg = String(err.message ?? 'unknown').slice(0, 200);
    if (err.status === 401) throw new HttpsError('failed-precondition', 'AI key गलत है (401)');
    if (err.status === 400 && /credit/i.test(msg)) throw new HttpsError('failed-precondition', 'Claude API में credits नहीं हैं');
    if (err.status === 429) throw new HttpsError('resource-exhausted', 'AI busy (429), थोड़ी देर बाद');
    throw new HttpsError('unavailable', `AI error ${err.status ?? ''}: ${msg}`);
  }
}

function endMessages(convo: Anthropic.MessageParam[]): Anthropic.MessageParam[] {
  const all: Anthropic.MessageParam[] = convo.length ? [...convo] : [{ role: 'user', content: '(no conversation)' }];
  all.push({ role: 'user', content: '(Class ended. Write the summary.)' });
  return all.reduce<Anthropic.MessageParam[]>(mergeSameRole, []);
}

// The API wants user/assistant turns to alternate and to start with the user.
function mergeSameRole(acc: Anthropic.MessageParam[], m: Anthropic.MessageParam) {
  if (!acc.length && m.role === 'assistant') acc.push({ role: 'user', content: '(The child has joined the class. Begin.)' });
  const last = acc[acc.length - 1];
  if (last && last.role === m.role) {
    const toBlocks = (c: Anthropic.MessageParam['content']): Anthropic.ContentBlockParam[] => (typeof c === 'string' ? [{ type: 'text', text: c }] : c);
    last.content = [...toBlocks(last.content), ...toBlocks(m.content)];
  } else acc.push({ ...m });
  return acc;
}

// Copy check: read a photo of the child's notebook and give kind, specific feedback.
export const checkCopy = onCall({ region: 'asia-south1', secrets: [ANTHROPIC_API_KEY], timeoutSeconds: 300, memory: '1GiB', maxInstances: 3 }, (req) => explain(copyCheck(req)));

async function copyCheck(req: CallableRequest) {
  const uid = req.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Sign in first.');
  const childId = typeof req.data?.childId === 'string' ? req.data.childId : '';
  // One or more pages (a chapter's homework can run to 10 pages).
  const raw: unknown[] = Array.isArray(req.data?.images) ? req.data.images : [req.data?.image];
  const images = raw.map(readImage).filter((x): x is string => !!x);
  if (!childId || !images.length) throw new HttpsError('invalid-argument', 'Child and photo needed.');
  if (images.length > MAX_PAGES) throw new HttpsError('invalid-argument', `एक बार में ज़्यादा से ज़्यादा ${MAX_PAGES} pages`);
  if (images.reduce((n, b) => n + b.length, 0) > 9_000_000) throw new HttpsError('invalid-argument', 'Photos बहुत बड़ी हैं, कम pages भेजो');
  await countTurn(uid);
  const ctx = await loadContext(uid, childId);

  const client = new Anthropic({ apiKey: ANTHROPIC_API_KEY.value().trim() });
  const res = await ask(() => client.messages.create({
    model: MODEL_VISION,
    max_tokens: Math.min(16000, 3000 + images.length * 1500),
    system: `You check a primary-school child's notebook (Class ${ctx.child.cls}) for the "BSA Home Tutor" app. ${styleFor(ctx.lang, ctx.child.medium)}
Be kind and specific. Mark each question you can read. If the photo is unclear, say so instead of guessing. Never grade with marks or letters.
${SAFETY}`,
    tools: [
      {
        name: 'copy_check',
        description: 'Result of checking the notebook page.',
        input_schema: {
          type: 'object',
          properties: {
            subject: { type: 'string' },
            readable: { type: 'boolean' },
            praise: { type: 'string', description: 'One warm, specific line of praise.' },
            items: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  page: { type: 'integer', description: 'Which photo (1 = first page) the question is on.' },
                  question: { type: 'string' },
                  childAnswer: { type: 'string' },
                  correct: { type: 'boolean' },
                  fix: { type: 'string', description: 'If wrong: the right answer and a one-line hint why. Empty if correct.' },
                },
                required: ['question', 'childAnswer', 'correct', 'fix'],
              },
            },
            neatness: { type: 'string', description: 'One short, kind tip on handwriting or neatness, or empty.' },
          },
          required: ['subject', 'readable', 'praise', 'items', 'neatness'],
        },
      },
    ],
    tool_choice: pickTool(MODEL_VISION, 'copy_check'),
    messages: [{
      role: 'user',
      content: [
        ...images.flatMap((data, i): Anthropic.ContentBlockParam[] => [
          { type: 'text', text: `Page ${i + 1}:` },
          { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data } },
        ]),
        { type: 'text', text: `Please check ${images.length > 1 ? `all ${images.length} pages, in order` : 'this page'}. Reply only by calling the copy_check tool.` },
      ],
    }],
  }));
  const r = toolInput(res) as {
    subject?: string; readable?: boolean; praise?: string; neatness?: string;
    items?: { page?: number; question: string; childAnswer: string; correct: boolean; fix: string }[];
  };
  const items = (r.items ?? []).slice(0, 120);
  const result = {
    pages: images.length,
    subject: String(r.subject ?? ''),
    readable: r.readable !== false,
    praise: String(r.praise ?? ''),
    neatness: String(r.neatness ?? ''),
    items,
    correct: items.filter((i) => i.correct).length,
    total: items.length,
  };
  // Save only the result (not the photo) for the report card.
  await getFirestore().collection(`families/${uid}/copyChecks`).add({ childId, ...result, checkedAt: FieldValue.serverTimestamp() });
  return result;
}
