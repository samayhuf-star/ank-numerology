// Repro of the original bug against an exported OLD build: DIST=/tmp/orig/.../dist node scripts/repro-old.mjs
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { chromium } from 'playwright-core';
const dist = process.env.DIST;
const srv = http.createServer((q, r) => { let f = path.join(dist, new URL(q.url, 'http://x').pathname); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(dist, 'index.html'); r.setHeader('content-type', f.endsWith('.js') ? 'text/javascript' : f.endsWith('.html') ? 'text/html' : 'application/octet-stream'); fs.createReadStream(f).pipe(r); });
await new Promise((r) => srv.listen(0, r));
const b = await chromium.launch({ args: ['--no-sandbox'] });
const p = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
await p.goto(`http://localhost:${srv.address().port}/`);
const btn = (n) => p.getByRole('button', { name: n, exact: true });
await btn('Next').click(); await btn('Next').click();
await p.getByLabel('Full name').fill('Asha Verma');
await btn('Continue').click(); await p.waitForTimeout(500);
await btn('Back').click(); await p.waitForTimeout(500);
const v = await p.getByLabel('Full name').inputValue();
console.log(`name after Continue then Back: "${v}" ->`, v ? 'state kept' : 'STATE LOST (bug reproduced)');
await b.close(); srv.close();
