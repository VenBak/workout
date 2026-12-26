import { db } from './db.js';
import { sendMail } from './mail.js';

export const KINDS = ['weight', 'log', 'gym'];
const CATCH_UP_HOURS = 3; // a missed run is made up for within this many hours

/** Local date, hour and weekday (Monday = 0) in a time zone */
export function localNow(tz, now = new Date()) {
  const p = {};
  new Intl.DateTimeFormat('en-GB', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23', weekday: 'short' })
    .formatToParts(now).forEach((x) => { p[x.type] = x.value; });
  return { day: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour), wd: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(p.weekday) };
}

/** Which reminders this person should get now, given what is already logged today */
export function dueKinds(rem, today, data, t) {
  const last = rem.last || {};
  const plan = (data && data.plan) || {};
  const trainingDays = Array.isArray(plan.weekdays) ? plan.weekdays : [0, 1, 3, 4];
  return KINDS.filter((k) => {
    const r = rem[k];
    if (!r || !r.on || last[k] === t.day) return false;
    if (t.hour < r.hour || t.hour >= r.hour + CATCH_UP_HOURS) return false;
    if (k === 'weight') return r.days.includes(t.wd) && !(today && today.weight != null);
    if (k === 'log') return !(today && today.foods && today.foods.length);
    return trainingDays.includes(t.wd) && !(today && today.workout && today.workout.done);
  });
}

const LINES = {
  weight: { subject: 'Time to weigh in', text: 'You have not logged your weight today.', hash: '#weight', cta: 'Log your weight' },
  log: { subject: 'Log your day', text: 'You have not logged any food today.', hash: '#log', cta: 'Open the log' },
  gym: { subject: 'Gym day', text: 'Today is a training day in your plan and no session is logged yet.', hash: '#plan', cta: 'See the session' },
};

export function buildMail(kinds, user, apiUrl) {
  const site = (process.env.SITE_URL || '').replace(/#.*$/, '');
  const stop = `${apiUrl}?r=unsubscribe&u=${user._id}&t=${user.unsubToken}`;
  const parts = kinds.map((k) => LINES[k]);
  const subject = parts.length === 1 ? parts[0].subject : 'Your reminders for today';
  const hello = `Hi ${user.username},`;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  return {
    subject,
    text: `${hello}\n\n${parts.map((p) => `${p.text}\n${p.cta}: ${site}${p.hash}`).join('\n\n')}\n\nChange your reminders: ${site}#account\nTurn all reminders off: ${stop}`,
    html: `<div style="font-family:Arial,sans-serif;font-size:16px;line-height:1.5;color:#16202C;max-width:480px">
<p>${esc(hello)}</p>${parts.map((p) => `<p>${p.text}</p><p><a href="${esc(site + p.hash)}" style="display:inline-block;background:#1B5FC1;color:#fff;text-decoration:none;font-weight:bold;padding:10px 18px;border-radius:7px">${p.cta}</a></p>`).join('')}
<p style="font-size:13px;color:#647083"><a href="${esc(site)}#account">Change your reminders</a> or <a href="${esc(stop)}">turn them all off</a>.</p></div>`,
    headers: { 'List-Unsubscribe': `<${stop}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
  };
}

export async function runReminders(apiUrl, now = new Date()) {
  const d = await db();
  const users = d.collection('users');
  const out = { checked: 0, sent: 0, failed: 0 };
  const list = await users.find({ 'reminders.any': true, email: { $type: 'string' } }).toArray();
  for (const u of list) {
    out.checked++;
    let kinds = [];
    let t;
    try {
      t = localNow(u.reminders.tz, now);
      const doc = await d.collection('appdata').findOne({ _id: `${u._id}:recomp` }, { projection: { [`data.logs.${t.day}`]: 1, 'data.plan': 1 } });
      const data = doc && doc.data;
      const today = data && data.logs && data.logs[t.day];
      // Claim each one first, so two overlapping runs never send it twice
      for (const k of dueKinds(u.reminders, today, data, t)) {
        const r = await users.updateOne({ _id: u._id, [`reminders.last.${k}`]: { $ne: t.day } }, { $set: { [`reminders.last.${k}`]: t.day } });
        if (r.modifiedCount) kinds.push(k);
      }
      if (!kinds.length) continue;
      await sendMail({ to: u.email, ...buildMail(kinds, u, apiUrl) });
      out.sent++;
    } catch (e) {
      out.failed++;
      console.error('reminder failed for', String(u._id), e.message);
      // Release the claim so the next hourly run tries again
      for (const k of kinds) await users.updateOne({ _id: u._id }, { $set: { [`reminders.last.${k}`]: null } }).catch(() => {});
    }
  }
  return out;
}
