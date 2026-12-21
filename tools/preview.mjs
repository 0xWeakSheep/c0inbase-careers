// 本地练习用预览器。所有标签页共享配额，不读取浏览器标识。
import { createServer } from 'node:http';
import { readdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = new URL('../', import.meta.url);
const host = '127.0.0.1';
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
};

// 仅开放两个页面及使用的静态资源，不提供目录列表或历史快照脚本。
const files = new Set([
  '/index.html',
  '/APAC_华语岗位招聘页面.html',
  '/scripts/job-data.js',
  '/scripts/jobs.js',
  '/scripts/assessment.js',
  '/scripts/navigation.js',
  '/styles/careers.css',
  '/styles/navigation.css',
  '/styles/snapshot.css',
]);
for (const file of readdirSync(new URL('assets/', root), { withFileTypes: true })) {
  if (file.isFile() && /^r_[0-9a-f]+\.(css|woff2|svg|png|jpg)$/.test(file.name)) {
    files.add('/assets/' + file.name);
  }
}

// 逐文件记录最近 10 秒的访问。路径经过白名单校验，记录数有界。
const windowMs = 10_000;
const limit = 8;
function retrySeconds(hits, now) {
  while (hits.length && hits[0] <= now - windowMs) hits.shift();
  if (hits.length >= limit) return Math.ceil((hits[0] + windowMs - now) / 1000);
  hits.push(now);
  return 0;
}

export function startPreview(port = 4173, now = () => performance.now()) {
  const history = new Map();
  const server = createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'none'; form-action 'none'; frame-ancestors 'none'; base-uri 'none'",
    );
    if (req.headers.host !== host + ':' + server.address().port) {
      return res.writeHead(403).end();
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      return res.writeHead(405, { Allow: 'GET, HEAD' }).end();
    }

    let path;
    try {
      path = decodeURIComponent(req.url.split('?')[0]);
    } catch {
      return res.writeHead(400).end();
    }
    if (path === '/favicon.ico') return res.writeHead(204).end();
    if (path === '/') path = '/index.html';
    if (!files.has(path)) return res.writeHead(404).end();

    if (!history.has(path)) history.set(path, []);
    const wait = retrySeconds(history.get(path), now());
    if (wait) {
      return res
        .writeHead(429, { 'Retry-After': wait, 'Content-Type': 'text/plain; charset=utf-8' })
        .end(`访问过于频繁，请在 ${wait} 秒后重试。`);
    }

    try {
      const data = await readFile(new URL(path.slice(1), root));
      res.writeHead(200, { 'Content-Type': types[extname(path)], 'Content-Length': data.length });
      res.end(req.method === 'HEAD' ? undefined : data);
    } catch {
      res.writeHead(404).end();
    }
  });
  return server.listen(port, host);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const server = startPreview();
  server.once('listening', () => console.log(`本地练习预览 http://${host}:${server.address().port}/`));
}
