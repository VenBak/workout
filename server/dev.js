/* Local server for development: npm run dev */
import http from 'node:http';
import api from './api/index.js';
import cron from './api/cron.js';

const port = Number(process.env.PORT || 3000);
http.createServer((req, res) => {
  const path = req.url.split('?')[0];
  if (path === '/api') return api(req, res);
  if (path === '/api/cron') return cron(req, res);
  res.statusCode = 404;
  res.end();
}).listen(port, () => console.log(`API on http://localhost:${port}/api`));
