# BSA Home Tutor (BSA Classes)

AI home tutor for school kids (Class 3–6 first, CBSE, English medium). This repo is **step 1: a clickable prototype** to check the flow on phone and tablet before building the working app.

## Try it

- Test link: https://prag1987.github.io/BSA-CLASSES/ (Settings → Pages → Source must be **GitHub Actions**)
- Local: `npm install && npm run dev`

## What works in the prototype

| Area | Screens |
| --- | --- |
| Start | Welcome (dedication), Login (Google is simulated), Parent setup (family, 4-digit PIN, teaching language, permissions), Add child |
| Student zone (green board) | Who’s learning, Student home, Classroom (fractions demo with free phone voice), My books (Class 3 book list 2026–27), Copy check, Weekly tests, Exam prep |
| Parent zone (PIN) | Attendance calendar (real, from finished classes), Report card (score formula: tests 50%, homework 25%, self-solved 15%, attendance 10%), Study time (time, length, weekly off, holidays), Book library (shared per school + class + session) |

**Prototype limits:** data is saved only in this browser (localStorage). Google sign-in, AI teacher, uploads and photo checking are simulated. Sample numbers are marked “sample”. Any finished class counts as present (the real rule is 20 minutes).

## Next: working app

- Firebase project `bsa-classes`: Auth (Google), Firestore (per-family, per-child records), Storage (book PDFs, copy photos), Hosting with preview channels for testing before going live.
- AI teacher on the server only (Cloud Functions + Claude API key, never in the browser). Phone/browser free voice for speaking and listening.
- Budget target: up to ₹1,000 per child per month.
- Before real children’s data goes to an AI provider, check the provider’s age, consent and data-retention terms. Until then, test with sample data.

## Working app (Firebase) — status

The same code runs in two modes:

- **Prototype mode** (no Firebase config): data in this browser only. This is what GitHub Pages shows.
- **Cloud mode** (Firebase config present): real Google sign-in, data saved per family in Firestore, PIN stored only as a hash, attendance needs a class of at least 20 minutes, a second class the same day shows as “+1 extra”.

Files: `src/firebase-config.ts`, `src/store.tsx`, `firestore.rules`, `firebase.json`, `.firebaserc`, `.github/workflows/firebase-preview.yml`.

### One-time setup in Firebase console (project `bsa-classes`)

1. **Build → Authentication → Get started → Sign-in method → Google → Enable** (choose a support email).
2. **Build → Firestore Database → Create database** → location `asia-south1` (Mumbai) → start in **production mode**.
3. **Project settings → General → Your apps → Web (</>)** → register app “BSA Home Tutor” → copy the `firebaseConfig` values.
4. **Authentication → Settings → Authorized domains** → add the test link domain after the first preview deploy (`bsa-classes--test-….web.app` is added automatically for Firebase Hosting).

### Deploy a test link (not live)

From a computer with Firebase CLI signed in:

```
npm ci
VITE_FIREBASE_API_KEY=… VITE_FIREBASE_AUTH_DOMAIN=bsa-classes.firebaseapp.com VITE_FIREBASE_PROJECT_ID=bsa-classes \
VITE_FIREBASE_STORAGE_BUCKET=… VITE_FIREBASE_MESSAGING_SENDER_ID=… VITE_FIREBASE_APP_ID=… npm run build
firebase deploy --only firestore:rules
firebase hosting:channel:deploy test --expires 30d
```

Go live only after approval: `firebase deploy --only hosting`.

## Teacher voice (Google Cloud Text-to-Speech)

`functions/` has one server function, `speak` (region asia-south1). It turns the teacher's lines into speech with
Google Cloud Text-to-Speech using the Chirp 3 HD voice `hi-IN-Chirp3-HD-Callirrhoe` (1M characters free per month,
then $30 per 1M). Each line's audio is saved in Storage (`tts-cache/`) so repeated lines cost nothing, and each family
is capped at 40,000 new characters per day. To switch voices, set `VOICE_TIER` in `functions/src/index.ts` to
`'gemini'` (Gemini 2.5 Flash TTS with a tutor style prompt, no free tier) or `'wavenet'` (4M free per month).
Until the function is deployed, the app uses the phone's own voice.

One-time setup (Firebase console): upgrade to the Blaze plan and set a budget alert, open Storage → Get started,
and enable the Cloud Text-to-Speech API for project bsa-classes.

Deploy (from Google Cloud Shell or any machine with Node 20):

```
git clone https://github.com/prag1987/BSA-CLASSES && cd BSA-CLASSES
npx firebase-tools@13.29.1 deploy --only functions,firestore,storage --project bsa-classes
```

## Teaching engine, copy check and missed-class alerts

- `teach` (server): runs each class turn by turn with the Claude API (Haiku for talk, Sonnet when a book page photo is shown).
  A child's first class is an orientation class. Class summaries go to `families/{uid}/lessons` for reports and the next class.
- `checkCopy` (server): reads a notebook photo and marks each question with a hint (no grades). Photos are not stored.
- `missedClassCheck` (server, 9 PM IST daily): phone notification + email to the parent if a child missed a class day.
- Privacy: only the child's nickname, class and medium go to the AI. The app says the teacher is an AI.

During deploy the CLI asks for two secrets:
- `ANTHROPIC_API_KEY`: the Claude API key (platform.claude.com → Settings → API keys).
- `RESEND_API_KEY`: a Resend key for missed-class emails, or type `none` to skip email for now.

## Automatic server deploy (GitHub Actions)

`.github/workflows/deploy-functions.yml` deploys the server on every push to `main` that changes `functions/`,
`firestore.rules`, `firestore.indexes.json` or `firebase.json` (or by hand from the Actions tab).

One-time setup:
1. In Google Cloud Shell: `cd ~/BSA-CLASSES && git pull && bash scripts/setup-github-deploy.sh`, then `cat ~/github-deploy-key.json`, copy it, and `rm ~/github-deploy-key.json`.
2. GitHub repo → Settings → Secrets and variables → Actions → New repository secret:
   - `FIREBASE_SERVICE_ACCOUNT_BSA_CLASSES` = the JSON from step 1
   - `ANTHROPIC_API_KEY` = the Claude API key
   - `RESEND_API_KEY` = Resend key (optional)
3. Actions → "Deploy server" → Run workflow.

Never put keys in the code: the repository is public.
