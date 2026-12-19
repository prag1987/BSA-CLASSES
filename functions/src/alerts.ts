// Missed-class alert: every evening, tell parents (phone notification + email) about any child
// who had a class day today but no class of at least 20 minutes.
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { defineSecret, defineString } from 'firebase-functions/params';
import { logger } from 'firebase-functions';

// Email goes through Resend (free for 3,000 emails a month). Without a verified domain, Resend only
// delivers onboarding@resend.dev mail to the Resend account's own email address.
const RESEND_API_KEY = defineSecret('RESEND_API_KEY');
const MAIL_FROM = defineString('MAIL_FROM', { default: 'BSA Home Tutor <onboarding@resend.dev>' });
const APP_URL = 'https://prag1987.github.io/BSA-CLASSES/';
const PRESENT_MINUTES = 20;

type Timing = { off?: number[] }; // 0=Mon … 6=Sun
type Child = { name?: string; addedOn?: string; timing?: Timing };

function todayInIndia() {
  const now = new Date(Date.now() + 5.5 * 3600 * 1000); // IST
  const iso = now.toISOString().slice(0, 10);
  const weekday = (now.getUTCDay() + 6) % 7; // Mon=0 … Sun=6
  return { iso, weekday };
}

export const missedClassCheck = onSchedule(
  { schedule: '0 21 * * *', timeZone: 'Asia/Kolkata', region: 'asia-south1', secrets: [RESEND_API_KEY], timeoutSeconds: 300 },
  async () => {
    const db = getFirestore();
    const { iso, weekday } = todayInIndia();
    const families = await db.collection('families').where('missedAlert', '==', true).get();

    for (const fam of families.docs) {
      try {
        const holidays = (fam.data().holidays as { date: string }[] | undefined) ?? [];
        if (holidays.some((h) => h.date === iso)) continue;
        const [children, sessions] = await Promise.all([
          fam.ref.collection('children').get(),
          fam.ref.collection('sessions').where('date', '==', iso).get(),
        ]);
        const present = new Set(
          sessions.docs.filter((s) => Number(s.data().minutes) >= PRESENT_MINUTES).map((s) => String(s.data().childId)),
        );
        const missed = children.docs
          .filter((c) => {
            const d = c.data() as Child;
            const off = d.timing?.off ?? [6];
            return !present.has(c.id) && !off.includes(weekday) && (!d.addedOn || d.addedOn <= iso);
          })
          .map((c) => String((c.data() as Child).name ?? 'Child'));
        if (!missed.length) continue;

        const names = missed.join(', ');
        const title = 'आज की class छूट गई';
        const body = `${names} की आज की class नहीं हुई। कल समय पर class ज़रूर करवाएँ।`;
        await Promise.all([sendPush(fam.ref.path, title, body), sendMail(fam.id, title, body)]);
      } catch (e) {
        logger.error('missed-class alert failed', { family: fam.id, e });
      }
    }
  },
);

async function sendPush(familyPath: string, title: string, body: string) {
  const db = getFirestore();
  const devices = await db.collection(`${familyPath}/devices`).get();
  const tokens = devices.docs.map((d) => String(d.data().token)).filter(Boolean);
  if (!tokens.length) return;
  const res = await getMessaging().sendEachForMulticast({ tokens, data: { title, body, url: APP_URL + '#/parent' } });
  // Remove phones that no longer accept notifications.
  await Promise.all(
    res.responses.map((r, i) =>
      !r.success && /registration-token-not-registered|invalid-registration-token|invalid-argument/.test(r.error?.code ?? '')
        ? devices.docs[i].ref.delete()
        : null,
    ),
  );
}

async function sendMail(uid: string, subject: string, text: string) {
  const key = RESEND_API_KEY.value();
  if (!key || key === 'none') return;
  const user = await getAuth().getUser(uid);
  if (!user.email) return;
  const html = `<div style="font-family:system-ui,sans-serif;font-size:16px;line-height:1.5"><p>${escapeHtml(text)}</p><p><a href="${APP_URL}">BSA Home Tutor खोलें</a></p></div>`;
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: MAIL_FROM.value(), to: [user.email], subject, text, html }),
  });
  if (!r.ok) logger.warn('Resend email failed', { status: r.status, body: await r.text() });
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
}
