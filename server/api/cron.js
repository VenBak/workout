import { runReminders } from '../lib/reminders.js';

/* Vercel calls this once an hour (24 daily schedules in vercel.json) */
export default async function handler(req, res) {
  const secret = process.env.CRON_SECRET;
  res.setHeader('Content-Type', 'application/json');
  if (!secret || req.headers.authorization !== `Bearer ${secret}`) {
    res.statusCode = 401;
    return res.end('{"error":"Not allowed"}');
  }
  try {
    const host = process.env.VERCEL_PROJECT_PRODUCTION_URL || req.headers.host;
    const proto = /^(localhost|127\.)/.test(host) ? 'http' : 'https';
    res.end(JSON.stringify(await runReminders(`${proto}://${host}/api`)));
  } catch (e) {
    console.error(e);
    res.statusCode = 500;
    res.end('{"error":"Reminder run failed"}');
  }
}
