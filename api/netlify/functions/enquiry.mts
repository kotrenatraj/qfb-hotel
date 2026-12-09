// QFB Hotel - server-side enquiry check and email sender (Netlify Function).
//
// The website (qfbhotel.com) posts each enquiry here instead of emailing it
// straight from the browser. This function, which nobody can edit from their
// browser, decides whether the email is sent:
//   1. Only requests from qfbhotel.com are accepted.
//   2. Cloudflare Turnstile (invisible) must confirm a real browser.
//   3. Every field is checked (name, mobile, email, dates, lengths).
//   4. Limits: the same enquiry is never sent twice; 2 enquiries per mobile
//      number and per email in 30 days; 2 minutes between sends and at most
//      4 a day from one connection; at most 40 emails a day overall.
//   5. Only then the email goes out through EmailJS with the PRIVATE key,
//      which lives in Netlify's settings and never reaches a browser.
//
// Settings (Netlify > Project configuration > Environment variables):
//   EMAILJS_PRIVATE_KEY   required (EmailJS > Account > API keys > Private key)
//   TURNSTILE_SECRET      required (Cloudflare > Turnstile > your widget > Secret key)
//   EMAILJS_SERVICE_ID / EMAILJS_TEMPLATE_ID / EMAILJS_PUBLIC_KEY  optional overrides
//   ALLOWED_ORIGINS       optional, comma separated (default: qfbhotel.com + www)
import { getStore } from '@netlify/blobs';
import type { Config, Context } from '@netlify/functions';

const env = (k: string, d = '') => (Netlify.env.get(k) || d).trim();

const ORIGINS = env('ALLOWED_ORIGINS', 'https://qfbhotel.com,https://www.qfbhotel.com')
  .split(',').map(s => s.trim()).filter(Boolean);
const HOSTS = ORIGINS.map(o => { try { return new URL(o).hostname; } catch { return ''; } }).filter(Boolean);

const LIMITS = {
  perPhone: 2, perEmail: 2, personWindowMs: 30 * 864e5,
  ipCoolMs: 2 * 60e3, ipPerDay: 4,
  dupWindowMs: 30 * 864e5,
  globalPerDay: 40
};

const MESSAGES: Record<string, string> = {
  origin: 'Please send your enquiry from qfbhotel.com.',
  bot: 'We could not confirm the enquiry came from a person. Please call +91 83105 16238, or WhatsApp that number from your own phone.',
  invalid: 'Some details look incomplete. Please check your name, mobile number and email.',
  dup: 'We have already received this same enquiry. Change your dates or details to send a new one.',
  limit: 'You have already sent us 2 enquiries. Please tap Send on WhatsApp, or call +91 83105 16238.',
  wait: 'Thanks, your last enquiry is with us. Please wait 2 minutes before sending another.',
  busy: 'Email is temporarily unavailable. Please call +91 83105 16238, or WhatsApp that number from your own phone.',
  error: 'Email is temporarily unavailable. Please call +91 83105 16238, or WhatsApp that number from your own phone.'
};

const cors = (origin: string | null): Record<string, string> =>
  origin && ORIGINS.includes(origin)
    ? { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400', Vary: 'Origin' }
    : { Vary: 'Origin' };

const reply = (origin: string | null, status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), {
    status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...cors(origin) }
  });
const refuse = (origin: string | null, code: string, status = 400) =>
  reply(origin, status, { ok: false, code, message: MESSAGES[code] || MESSAGES.error });

// ---------- field checks ----------
const clean = (v: unknown, max: number) =>
  String(v ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').replace(/[ \t]+/g, ' ').trim().slice(0, max);
const RE = {
  name: /^[\p{L}\p{M} .'-]{2,60}$/u,
  phone: /^\+\d{1,3} [\d ]{6,16}$/,
  email: /^[^\s@<>()"',;:]{1,64}@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/,
  date: /^\d{4}-\d{2}-\d{2}$/,
  occupancy: /^(Single|Double|Triple) occupancy$/i,
  estimate: /^[^<>{}\[\]]{0,300}$/,
  guestPhone: /^(\+\d{1,3} [\d ]{6,16})?$/
};

type Enquiry = Record<string, string>;

function validate(raw: Record<string, unknown>): Enquiry | null {
  const e: Enquiry = {
    name: clean(raw.name, 60), phone: clean(raw.phone, 24), email: clean(raw.email, 120).toLowerCase(),
    checkin: clean(raw.checkin, 10), checkout: clean(raw.checkout, 10), nights: clean(raw.nights, 2),
    occupancy: clean(raw.occupancy, 20), estimate: clean(raw.estimate, 300),
    message: String(raw.message ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, 250)
  };
  if (!RE.name.test(e.name) || !RE.phone.test(e.phone) || !RE.email.test(e.email)) return null;
  const digits = e.phone.replace(/\D/g, '');
  if (digits.length < 8 || digits.length > 15) return null;
  if (e.phone.startsWith('+91 ') && !/^91[6-9]\d{9}$/.test(digits)) return null;
  if (e.occupancy && !RE.occupancy.test(e.occupancy)) return null;
  if (e.estimate && !RE.estimate.test(e.estimate)) return null;
  if (e.checkin) {
    if (!RE.date.test(e.checkin) || (e.checkout && !RE.date.test(e.checkout))) return null;
    const ci = Date.parse(e.checkin + 'T00:00:00Z');
    if (!isFinite(ci) || ci < Date.now() - 2 * 864e5 || ci > Date.now() + 400 * 864e5) return null;
    const n = Number(e.nights || '1');
    if (!Number.isInteger(n) || n < 1 || n > 30) return null;
  } else { e.checkout = ''; e.nights = ''; }
  const guests: string[] = [];
  for (let i = 1; i <= 3; i++) {
    const gn = clean(raw[`guest${i}_name`], 60), gm = clean(raw[`guest${i}_mobile`], 24);
    if (gn && !RE.name.test(gn)) return null;
    if (!RE.guestPhone.test(gm)) return null;
    e[`guest${i}_name`] = gn; e[`guest${i}_mobile`] = gm;
    if (gn || gm) guests.push(`${gn || '-'} (${gm || '-'})`);
  }
  e.guests = guests.join(', ');
  // Links in the message are a classic spam sign; a real guest has no need for them here
  if (/(https?:\/\/|www\.|<a\s|\[url)/i.test(e.message)) return null;
  return e;
}

const enquiryText = (e: Enquiry) => [
  'Hello QFB Hotel, I would like to enquire about a room.',
  `Name: ${e.name}`, `Phone: ${e.phone}`, `Email: ${e.email}`,
  e.checkin && `Check-in: ${e.checkin}`, e.checkout && `Check-out: ${e.checkout}`,
  'Room: Standard Room', e.occupancy && `Occupancy: ${e.occupancy}`, e.estimate && `Estimate: ${e.estimate}`,
  ...[1, 2, 3].map(i => (e[`guest${i}_name`] || e[`guest${i}_mobile`]) &&
    `Guest ${i}: ${e[`guest${i}_name`] || '-'} (${e[`guest${i}_mobile`] || '-'})`),
  e.message && `Message: ${e.message}`
].filter(Boolean).join('\n');

async function sha(s: string) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 32);
}

// ---------- Turnstile ----------
async function humanCheck(token: string, ip: string) {
  const secret = env('TURNSTILE_SECRET');
  if (!secret || !token || token.length > 2048) return false;
  try {
    const body = new URLSearchParams({ secret, response: token });
    if (ip) body.set('remoteip', ip);
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body });
    const d = await r.json() as { success?: boolean; hostname?: string };
    return !!d.success && (!d.hostname || HOSTS.includes(d.hostname));
  } catch { return false; }
}

// ---------- EmailJS ----------
async function sendEmail(e: Enquiry, site: string) {
  const accessToken = env('EMAILJS_PRIVATE_KEY');
  if (!accessToken) return false;
  const r = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      service_id: env('EMAILJS_SERVICE_ID', 'service_un8g72h'),
      template_id: env('EMAILJS_TEMPLATE_ID', 'template_ujew50k'),
      user_id: env('EMAILJS_PUBLIC_KEY', 'PsjSd9nXZzN6UcGOT'),
      accessToken,
      template_params: { ...e, site, enquiry_text: enquiryText(e) }
    })
  });
  if (!r.ok) console.error('EmailJS refused', r.status, (await r.text()).slice(0, 200));
  return r.ok;
}

// ---------- limits (Netlify Blobs) ----------
type Times = { t: number[] };
const recent = (x: Times | null, windowMs: number, now: number) => (x?.t || []).filter(t => now - t < windowMs);

export default async (req: Request, context: Context) => {
  const origin = req.headers.get('origin');
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(origin) });
  if (req.method !== 'POST') return refuse(origin, 'origin', 405);
  if (!origin || !ORIGINS.includes(origin)) return refuse(origin, 'origin', 403);

  const text = await req.text();
  if (text.length > 8000) return refuse(origin, 'invalid', 413);
  let body: { token?: string; data?: Record<string, unknown> };
  try { body = JSON.parse(text); } catch { return refuse(origin, 'invalid'); }
  if (!body || typeof body !== 'object' || !body.data || typeof body.data !== 'object') return refuse(origin, 'invalid');

  // Honeypot: pretend all is well, send nothing
  if (body.data.botcheck) return reply(origin, 200, { ok: true });

  const ip = context.ip || '';
  if (!(await humanCheck(String(body.token || ''), ip))) return refuse(origin, 'bot', 403);

  const e = validate(body.data);
  if (!e) return refuse(origin, 'invalid');

  const store = getStore({ name: 'enquiry-guard', consistency: 'strong' });
  const now = Date.now();
  const day = new Date(now + 330 * 60e3).toISOString().slice(0, 10); // India date
  const ipKey = 'ip/' + await sha('ip|' + ip);
  const phKey = 'ph/' + e.phone.replace(/\D/g, '');
  const emKey = 'em/' + await sha('em|' + e.email);
  const sig = await sha(JSON.stringify([e.name.toLowerCase(), e.phone, e.email, e.checkin, e.nights, e.occupancy,
    e.guests.toLowerCase(), e.message.toLowerCase().replace(/\s+/g, ' ')]));
  const dupKey = 'dup/' + sig, dayKey = 'day/' + day;

  const [ipRec, phRec, emRec, dupRec, dayRec] = await Promise.all([
    store.get(ipKey, { type: 'json' }), store.get(phKey, { type: 'json' }), store.get(emKey, { type: 'json' }),
    store.get(dupKey, { type: 'json' }), store.get(dayKey, { type: 'json' })
  ]) as [Times | null, Times | null, Times | null, { t: number } | null, { n: number } | null];

  if (dupRec && now - dupRec.t < LIMITS.dupWindowMs) return refuse(origin, 'dup', 409);
  const ph = recent(phRec, LIMITS.personWindowMs, now), em = recent(emRec, LIMITS.personWindowMs, now);
  if (ph.length >= LIMITS.perPhone || em.length >= LIMITS.perEmail) return refuse(origin, 'limit', 429);
  const ipDay = recent(ipRec, 864e5, now);
  if (ipDay.some(t => now - t < LIMITS.ipCoolMs)) return refuse(origin, 'wait', 429);
  if (ipDay.length >= LIMITS.ipPerDay) return refuse(origin, 'limit', 429);
  if ((dayRec?.n || 0) >= LIMITS.globalPerDay) return refuse(origin, 'busy', 429);

  let sent = false;
  try { sent = await sendEmail(e, new URL(origin).host); } catch (err) { console.error('EmailJS failed', err); }
  if (!sent) return refuse(origin, 'error', 502);

  await Promise.all([
    store.setJSON(ipKey, { t: [...ipDay, now] }),
    store.setJSON(phKey, { t: [...ph, now] }),
    store.setJSON(emKey, { t: [...em, now] }),
    store.setJSON(dupKey, { t: now }),
    store.setJSON(dayKey, { n: (dayRec?.n || 0) + 1 })
  ]);
  return reply(origin, 200, { ok: true });
};

export const config: Config = { path: '/api/enquiry' };
