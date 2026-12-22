import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { startPreview } from '../tools/preview.mjs';

const browserAgent = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36';

function solve(nonce, difficulty) {
  for (let solution = 0; solution < Number.MAX_SAFE_INTEGER; solution++) {
    const hash = createHash('sha256').update(nonce + ':' + solution).digest();
    let remaining = difficulty;
    for (const byte of hash) {
      if (remaining >= 8) {
        if (byte !== 0) break;
        remaining -= 8;
      } else if (remaining === 0 || byte >> (8 - remaining) === 0) {
        return solution;
      } else {
        break;
      }
      if (remaining === 0) return solution;
    }
  }
  throw new Error('无法计算挑战答案');
}

async function preview(t, clock, options = {}) {
  const server = startPreview(0, clock, { challengeDifficulty: 0, ...options });
  await once(server, 'listening');
  t.after(() => server.close());
  const { address, port } = server.address();
  assert.equal(address, '127.0.0.1');
  const origin = `http://${address}:${port}`;
  const raw = (path, options = {}) => {
    const headers = new Headers(options.headers);
    if (!headers.has('user-agent')) headers.set('user-agent', browserAgent);
    return fetch(origin + path, { ...options, headers });
  };
  let cookie = '';
  const get = (path, options = {}) => {
    const headers = new Headers(options.headers);
    if (cookie && !headers.has('cookie')) headers.set('cookie', cookie);
    return raw(path, { ...options, headers });
  };
  const challenge = await raw('/APAC_华语岗位招聘页面.html');
  assert.equal(challenge.status, 503);
  const html = await challenge.text();
  const nonce = html.match(/const nonce = "([^"]+)"/)?.[1];
  const difficulty = Number(html.match(/const difficulty = (\d+)/)?.[1]);
  assert.ok(nonce);
  const verified = await raw(`/_anti-bot/verify?nonce=${nonce}&solution=${solve(nonce, difficulty)}`);
  assert.equal(verified.status, 204);
  cookie = verified.headers.get('set-cookie').split(';')[0];
  get.raw = raw;
  return get;
}

test('预览仅返回页面和必要资源', async (t) => {
  const get = await preview(t);
  const home = await get('/');
  assert.equal(home.status, 200);
  const html = await home.text();
  assert.equal(html, await readFile(new URL('../index.html', import.meta.url), 'utf8'));
  const resources = new Set(
    [...html.matchAll(/(?:src|href)="\.(\/(?:assets|scripts|styles)\/[^"]+)"/g)].map((m) => m[1]),
  );
  assert.ok(resources.size > 10);
  for (const path of [...resources, '/APAC_华语岗位招聘页面.html']) {
    const head = await get(path, { method: 'HEAD' });
    assert.equal(head.status, 200, path);
    assert.ok(Number(head.headers.get('content-length')) > 0);
    assert.equal(await head.text(), '');
  }
  for (const path of [
    '/.git/config',
    '/assets/',
    '/tools/preview.mjs',
    '/assets/saved_resource.html',
    '/assets/r_0543d958bbd719c7.js',
  ]) {
    assert.equal((await get(path)).status, 404);
  }
  assert.equal((await get('/%ff')).status, 400);
  assert.equal((await get('/favicon.ico')).status, 204);
  assert.equal((await get('/', { method: 'POST' })).status, 405);
  const demo = await get('/APAC_华语岗位招聘页面.html');
  assert.equal(demo.status, 200);
  assert.equal(await demo.text(), await readFile(new URL('../APAC_华语岗位招聘页面.html', import.meta.url), 'utf8'));
});

test('同一文件共享限额，窗口过期可恢复，其他资源不受影响', async (t) => {
  let time = 0;
  const get = await preview(t, () => time);
  for (let i = 0; i < 8; i++) {
    const response = await get(i % 2 ? '/?v=' + i : '/index.html', { method: 'HEAD' });
    assert.equal(response.status, 200);
  }
  const limited = await get('/%69ndex.html');
  assert.equal(limited.status, 429);
  assert.equal(limited.headers.get('retry-after'), '10');
  assert.equal((await get('/styles/careers.css')).status, 200);
  time += 9999;
  assert.equal((await get('/')).headers.get('retry-after'), '1');
  time += 1;
  assert.equal((await get('/', { method: 'HEAD' })).status, 200);
});

test('并发访问与普通访问使用相同规则', async (t) => {
  const get = await preview(t, () => 0);
  const results = await Promise.all(Array.from({ length: 12 }, () => get('/scripts/job-data.js')));
  assert.equal(results.filter((r) => r.status === 200).length, 8);
  assert.equal(results.filter((r) => r.status === 429).length, 4);
  await Promise.all(results.map((r) => r.arrayBuffer()));
});

test('未通过挑战不会返回原页面或资源正文', async (t) => {
  const get = await preview(t);
  const home = await get.raw('/');
  assert.equal(home.status, 503);
  assert.match(home.headers.get('x-robots-tag'), /noindex/);
  const challenge = await home.text();
  assert.match(challenge, /加载中…/);
  assert.doesNotMatch(challenge, /浏览器安全验证|次计算|Coinbase 职业机会/);
  assert.equal((await get.raw('/scripts/job-data.js')).status, 503);
  assert.equal((await get('/', { headers: { cookie: 'careers_pow=invalid' } })).status, 503);
  assert.equal((await get('/')).status, 200);
});

test('爬虫 UA 和空 UA 收到零字节空页面', async (t) => {
  const get = await preview(t);
  for (const agent of ['', 'python-httpx/0.28.1', 'Googlebot/2.1', 'fresh-domain-watch/1.0']) {
    const response = await get.raw('/', { headers: { 'user-agent': agent } });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('content-type'), 'text/html; charset=utf-8');
    assert.equal(response.headers.get('content-length'), '0');
    assert.equal(await response.text(), '');
  }
});

test('无头截图浏览器收到 Testlabs 通用页面及所需资源', async (t) => {
  const get = await preview(t);
  const headers = { 'user-agent': 'Mozilla/5.0 HeadlessChrome/131.0.0.0' };
  const crawlerPage = await readFile(new URL('../crawler.html', import.meta.url), 'utf8');
  for (const path of ['/', '/APAC_华语岗位招聘页面.html']) {
    const response = await get.raw(path, { headers });
    assert.equal(response.status, 200);
    const html = await response.text();
    assert.equal(html, crawlerPage);
    assert.match(html, /Testlabs/);
    assert.match(html, /<svg class="brand-mark"/);
    assert.doesNotMatch(html, /Coinbase|招聘|职业机会/);
  }
  const stylesheet = await get.raw('/styles/crawler.css', { headers });
  assert.equal(stylesheet.status, 200);
  assert.match(await stylesheet.text(), /\.brand-mark/);
  const normal = await get('/');
  assert.doesNotMatch(await normal.text(), /Testlabs|crawler\.css/);
});

test('挑战答案只能使用一次，Cookie 与浏览器标识绑定', async (t) => {
  const get = await preview(t);
  const challenge = await get.raw('/');
  const html = await challenge.text();
  const nonce = html.match(/const nonce = "([^"]+)"/)[1];
  const difficulty = Number(html.match(/const difficulty = (\d+)/)[1]);
  const answer = solve(nonce, difficulty);
  const path = `/_anti-bot/verify?nonce=${nonce}&solution=${answer}`;
  const verified = await get.raw(path);
  assert.equal(verified.status, 204);
  const setCookie = verified.headers.get('set-cookie');
  assert.match(setCookie, /HttpOnly/);
  const cookie = setCookie.split(';')[0];
  assert.equal((await get.raw(path)).status, 403);
  assert.equal((await get('/', { headers: { cookie } })).status, 200);
  const otherBrowser = browserAgent.replace('Chrome/131.0.0.0', 'Chrome/130.0.0.0');
  assert.equal((await get('/', { headers: { cookie, 'user-agent': otherBrowser } })).status, 503);
});

test('错误答案不能通过有实际难度的挑战', async (t) => {
  const get = await preview(t, undefined, { challengeDifficulty: 8 });
  const challenge = await get.raw('/');
  const html = await challenge.text();
  const nonce = html.match(/const nonce = "([^"]+)"/)[1];
  let invalid = 0;
  while (createHash('sha256').update(`${nonce}:${invalid}`).digest()[0] === 0) invalid++;
  const rejected = await get.raw(`/_anti-bot/verify?nonce=${nonce}&solution=${invalid}`);
  assert.equal(rejected.status, 403);
  assert.equal((await get('/')).status, 200);
});

test('同一 IP 即使更换浏览器标识也受总请求频率限制', async (t) => {
  const get = await preview(t, undefined, { ipLimit: 3 });
  const otherBrowser = browserAgent.replace('Chrome/131.0.0.0', 'Chrome/130.0.0.0');
  assert.equal((await get.raw('/missing', { headers: { 'user-agent': otherBrowser } })).status, 404);
  const limited = await get('/styles/navigation.css');
  assert.equal(limited.status, 429);
  assert.ok(Number(limited.headers.get('retry-after')) >= 1);
});
