/* Accounts and per-user data, shared by every site that points at this API.
   Every call is /api?r=<name>. Sign-in returns a token that is sent back as "Authorization: Bearer". */
import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { ObjectId } from 'mongodb';
import { db } from '../lib/db.js';
import { mailReady, sendMail } from '../lib/mail.js';

const scrypt = promisify(crypto.scrypt);
const DAY = 86400000;
const SESSION_DAYS = 90;
const MAX_BODY = 4 * 1024 * 1024;

class Fail extends Error {
  constructor(status, message, extra) { super(message); this.status = status; this.extra = extra; }
}

const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const token = () => crypto.randomBytes(32).toString('base64url');
const str = (v) => (typeof v === 'string' ? v : '');
const isEmail = (s) => s.length <= 254 && /^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/.test(s);

async function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  return `${salt.toString('hex')}:${(await scrypt(pw, salt, 64)).toString('hex')}`;
}
async function checkPassword(pw, stored) {
  const [salt, hash] = (stored || `${'0'.repeat(32)}:${'0'.repeat(128)}`).split(':');
  const got = await scrypt(pw, Buffer.from(salt, 'hex'), 64);
  return crypto.timingSafeEqual(got, Buffer.from(hash, 'hex')) && !!stored;
}

function readUsername(v) {
  const u = str(v).trim().toLowerCase();
  if (!/^[a-z0-9_-]{3,30}$/.test(u)) throw new Fail(400, 'Use 3–30 letters, numbers, - or _ for the username.');
  return u;
}
function readPassword(v) {
  const p = str(v);
  if (p.length < 8 || p.length > 200) throw new Fail(400, 'Use a password of at least 8 characters.');
  return p;
}

/** Allow `max` tries per key in each window, then refuse */
async function limit(d, key, max, minutes) {
  const slot = Math.floor(Date.now() / (minutes * 60000));
  const r = await d.collection('limits').findOneAndUpdate(
    { _id: sha(`${key}:${minutes}:${slot}`) },
    { $inc: { n: 1 }, $set: { expires: new Date((slot + 2) * minutes * 60000) } },
    { upsert: true, returnDocument: 'after' });
  if (r && r.n > max) throw new Fail(429, 'Too many tries. Wait a while and try again.');
}

function isAdmin(u) {
  const a = str(process.env.ADMIN_EMAIL).trim().toLowerCase();
  return u.username === 'andre' && !!a && u.email === a;
}
const HOUR = (v, def) => (Number.isInteger(v) && v >= 0 && v <= 23 ? v : def);
function readReminders(b, old) {
  b = b && typeof b === 'object' ? b : {};
  const one = (k, def) => { const r = b[k] && typeof b[k] === 'object' ? b[k] : {}; return { on: r.on === true, hour: HOUR(r.hour, def) }; };
  const out = { weight: one('weight', 8), log: one('log', 20), gym: one('gym', 16) };
  const days = b.weight && Array.isArray(b.weight.days) ? b.weight.days.filter((x) => Number.isInteger(x) && x >= 0 && x <= 6) : [0, 1, 2, 3, 4, 5, 6];
  out.weight.days = [...new Set(days)].sort();
  let tz = str(b.tz);
  try { new Intl.DateTimeFormat('en', { timeZone: tz || undefined }); } catch { tz = ''; }
  out.tz = tz || 'UTC';
  out.any = out.weight.on || out.log.on || out.gym.on;
  out.last = (old && old.last) || {};
  return out;
}
function publicUser(u) {
  const { last, any, ...rem } = u.reminders || readReminders({});
  return { username: u.username, email: u.email || '', pendingEmail: u.pendingEmail || '', reminders: rem, admin: isAdmin(u), mailReady: mailReady() };
}

async function newSession(d, u) {
  const t = token();
  await d.collection('sessions').insertOne({ _id: sha(t), userId: u._id, expires: new Date(Date.now() + SESSION_DAYS * DAY) });
  return { token: t, user: publicUser(u) };
}
async function auth(d, req) {
  const m = /^Bearer (.+)$/.exec(str(req.headers.authorization));
  const s = m && await d.collection('sessions').findOne({ _id: sha(m[1]) });
  const u = s && s.expires > new Date() && await d.collection('users').findOne({ _id: s.userId });
  if (!u) throw new Fail(401, 'Please sign in again.');
  if (s.expires - Date.now() < (SESSION_DAYS - 7) * DAY) {
    await d.collection('sessions').updateOne({ _id: s._id }, { $set: { expires: new Date(Date.now() + SESSION_DAYS * DAY) } });
  }
  u.sessionId = s._id;
  return u;
}

async function sendCode(d, u, purpose, to, subject, line) {
  if (!mailReady()) throw new Fail(503, 'Email is not set up on the server yet.');
  const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
  await d.collection('codes').replaceOne({ _id: `${purpose}:${u._id}` },
    { hash: sha(`${u._id}:${code}`), tries: 0, expires: new Date(Date.now() + 15 * 60000) }, { upsert: true });
  try {
    await sendMail({ to, subject, text: `Hi ${u.username},\n\n${line}\n\n${code}\n\nThe code works for 15 minutes. If you did not ask for it, ignore this email.` });
  } catch (e) {
    console.error('mail failed', e.message);
    throw new Fail(502, 'The email could not be sent. Try again later.');
  }
}
async function useCode(d, u, purpose, code) {
  const id = `${purpose}:${u._id}`;
  const c = await d.collection('codes').findOneAndUpdate({ _id: id }, { $inc: { tries: 1 } }, { returnDocument: 'after' });
  const ok = c && c.tries <= 5 && c.expires > new Date() && c.hash === sha(`${u._id}:${str(code).trim()}`);
  if (!ok) throw new Fail(400, 'That code is wrong or has expired.');
  await d.collection('codes').deleteOne({ _id: id });
}

function appId(u, q) {
  const app = q.get('app') || '';
  if (!/^[a-z0-9-]{1,40}$/.test(app)) throw new Fail(400, 'Unknown app.');
  return `${u._id}:${app}`;
}

const ROUTES = {
  'GET health': async (d) => { await d.command({ ping: 1 }); return { ok: true, database: true, email: mailReady() }; },

  'POST signup': async (d, { body, ip }) => {
    const username = readUsername(body.username);
    const password = readPassword(body.password);
    await limit(d, `signup:${ip}`, 10, 60);
    const u = { _id: new ObjectId(), username, password: await hashPassword(password), created: new Date(), unsubToken: token(), reminders: readReminders({ tz: body.tz }) };
    try { await d.collection('users').insertOne(u); } catch (e) {
      if (e.code === 11000) throw new Fail(409, 'That username is taken.');
      throw e;
    }
    return newSession(d, u);
  },

  'POST login': async (d, { body, ip }) => {
    const username = str(body.username).trim().toLowerCase().slice(0, 60);
    await limit(d, `login:${ip}:${username}`, 10, 15);
    await limit(d, `login:${username}`, 100, 60);
    const u = await d.collection('users').findOne({ username });
    if (!(await checkPassword(str(body.password).slice(0, 200), u && u.password))) throw new Fail(401, 'Wrong username or password.');
    return newSession(d, u);
  },

  'POST logout': async (d, { user }) => { await d.collection('sessions').deleteOne({ _id: user.sessionId }); return { ok: true }; },

  'GET me': async (d, { user }) => ({ user: publicUser(user) }),

  'POST email': async (d, { user, body }) => {
    const email = str(body.email).trim().toLowerCase();
    if (!email) {
      await d.collection('users').updateOne({ _id: user._id }, { $unset: { email: '', pendingEmail: '' } });
    } else {
      if (!isEmail(email)) throw new Fail(400, 'That does not look like an email address.');
      await limit(d, `mail:${user._id}`, 5, 60);
      await limit(d, `mail:${email}`, 5, 60);
      await sendCode(d, user, 'verify', email, 'Confirm your email for Recomp', 'Enter this code on the Account page to confirm your email address:');
      await d.collection('users').updateOne({ _id: user._id }, { $set: { pendingEmail: email } });
    }
    return { user: publicUser(await d.collection('users').findOne({ _id: user._id })) };
  },

  'POST verify': async (d, { user, body }) => {
    if (!user.pendingEmail) throw new Fail(400, 'Enter your email address first.');
    await useCode(d, user, 'verify', body.code);
    await d.collection('users').updateOne({ _id: user._id }, { $set: { email: user.pendingEmail }, $unset: { pendingEmail: '' } });
    return { user: publicUser(await d.collection('users').findOne({ _id: user._id })) };
  },

  'POST reminders': async (d, { user, body }) => {
    const reminders = readReminders(body, user.reminders);
    if (reminders.any && !user.email) throw new Fail(400, 'Confirm your email address first.');
    await d.collection('users').updateOne({ _id: user._id }, { $set: { reminders } });
    return { user: publicUser({ ...user, reminders }) };
  },

  'POST testmail': async (d, { user }) => {
    if (!user.email) throw new Fail(400, 'Confirm your email address first.');
    await limit(d, `mail:${user._id}`, 5, 60);
    try {
      await sendMail({ to: user.email, subject: 'Recomp test reminder', text: `Hi ${user.username},\n\nReminders will arrive at this address.` });
    } catch (e) { console.error(e.message); throw new Fail(502, 'The email could not be sent.'); }
    return { ok: true };
  },

  'POST forgot': async (d, { body, ip }) => {
    const username = str(body.username).trim().toLowerCase().slice(0, 60);
    await limit(d, `forgot:${ip}`, 5, 60);
    const u = await d.collection('users').findOne({ username });
    if (u && u.email) {
      await limit(d, `mail:${u._id}`, 5, 60);
      await sendCode(d, u, 'reset', u.email, 'Reset your Recomp password', 'Enter this code to choose a new password:');
    }
    return { ok: true };
  },

  'POST reset': async (d, { body, ip }) => {
    const username = str(body.username).trim().toLowerCase().slice(0, 60);
    const password = readPassword(body.password);
    await limit(d, `reset:${ip}`, 20, 60);
    const u = await d.collection('users').findOne({ username });
    if (!u) throw new Fail(400, 'That code is wrong or has expired.');
    await useCode(d, u, 'reset', body.code);
    await d.collection('users').updateOne({ _id: u._id }, { $set: { password: await hashPassword(password) } });
    await d.collection('sessions').deleteMany({ userId: u._id });
    return newSession(d, u);
  },

  'POST delete': async (d, { user, body }) => {
    await limit(d, `delete:${user._id}`, 10, 60);
    if (!(await checkPassword(str(body.password), user.password))) throw new Fail(403, 'Wrong password.');
    await d.collection('appdata').deleteMany({ userId: user._id });
    await d.collection('sessions').deleteMany({ userId: user._id });
    await d.collection('users').deleteOne({ _id: user._id });
    return { ok: true };
  },

  'GET data': async (d, { user, q }) => {
    const doc = await d.collection('appdata').findOne({ _id: appId(user, q) });
    if (!doc) return { rev: 0, data: null };
    return { rev: doc.rev, data: String(doc.rev) === q.get('rev') ? undefined : doc.data };
  },

  /* Saves only on top of the version the device last saw; otherwise the device merges and retries */
  'POST data': async (d, { user, q, body }) => {
    const _id = appId(user, q);
    const { rev, data } = body;
    if (!Number.isInteger(rev) || rev < 0 || !data || typeof data !== 'object' || Array.isArray(data)) throw new Fail(400, 'Bad data.');
    const c = d.collection('appdata');
    if (rev === 0) {
      try {
        await c.insertOne({ _id, userId: user._id, rev: 1, updated: new Date(), data });
        return { rev: 1 };
      } catch (e) { if (e.code !== 11000) throw e; }
    } else {
      const r = await c.updateOne({ _id, rev }, { $set: { data, rev: rev + 1, updated: new Date() } });
      if (r.matchedCount) return { rev: rev + 1 };
    }
    throw new Fail(409, 'Newer data on the server.');
  },
};
const OPEN = ['GET health', 'POST signup', 'POST login', 'POST forgot', 'POST reset'];

async function readBody(req) {
  if (req.body !== undefined) return typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
  const parts = [];
  let size = 0;
  for await (const p of req) {
    size += p.length;
    if (size > MAX_BODY) throw new Fail(413, 'Too much data.');
    parts.push(p);
  }
  return parts.length ? JSON.parse(Buffer.concat(parts).toString()) : {};
}

function origins() {
  return [process.env.SITE_URL, ...str(process.env.EXTRA_ORIGINS).split(',')]
    .map((s) => { try { return new URL(str(s).trim()).origin; } catch { return null; } }).filter(Boolean);
}

/* Link in reminder emails. Opening it only shows a button, because mail scanners open links too. */
async function unsubscribe(d, req, res, q) {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  const page = (s) => res.end(`<!doctype html><meta name="viewport" content="width=device-width"><title>Reminders</title><body style="font:17px/1.5 system-ui;max-width:26em;margin:15vh auto;padding:0 20px">${s}`);
  if (req.method !== 'POST') return page('<h1>Turn off reminders?</h1><form method="post"><button style="font:inherit;padding:10px 18px">Turn all reminders off</button></form>');
  const id = q.get('u') || '';
  if (ObjectId.isValid(id)) {
    await d.collection('users').updateOne({ _id: new ObjectId(id), unsubToken: q.get('t') || '' },
      { $set: { 'reminders.any': false, 'reminders.weight.on': false, 'reminders.log.on': false, 'reminders.gym.on': false } });
  }
  return page('<h1>Reminders are off</h1><p>You can turn them on again on the Account page.</p>');
}

export default async function handler(req, res) {
  const q = new URL(req.url, 'http://x').searchParams;
  const origin = req.headers.origin;
  res.setHeader('Vary', 'Origin');
  res.setHeader('Cache-Control', 'no-store');
  if (origin && origins().includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST');
    res.setHeader('Access-Control-Max-Age', '86400');
  }
  if (req.method === 'OPTIONS') { res.statusCode = 204; return res.end(); }
  const send = (status, o) => { res.statusCode = status; res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(o)); };
  try {
    if (q.get('r') === 'unsubscribe') return await unsubscribe(await db(), req, res, q);
    const name = `${req.method} ${q.get('r')}`;
    if (!Object.hasOwn(ROUTES, name)) throw new Fail(404, 'Not found.');
    let body = {};
    if (req.method === 'POST') {
      try { body = await readBody(req); } catch (e) { throw e instanceof Fail ? e : new Fail(400, 'Bad request.'); }
      if (!body || typeof body !== 'object') throw new Fail(400, 'Bad request.');
    }
    const d = await db();
    const ip = str(req.headers['x-real-ip']) || str(req.headers['x-forwarded-for']).split(',')[0].trim() || 'local';
    const user = OPEN.includes(name) ? null : await auth(d, req);
    send(200, await ROUTES[name](d, { user, body, q, ip }));
  } catch (e) {
    if (e instanceof Fail) return send(e.status, { error: e.message });
    console.error(e);
    send(500, { error: 'The server had a problem. Try again in a moment.' });
  }
}
