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
