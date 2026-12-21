import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import { startPreview } from '../tools/preview.mjs';

async function preview(t, clock) {
  const server = startPreview(0, clock);
  await once(server, 'listening');
  t.after(() => server.close());
  const { address, port } = server.address();
  assert.equal(address, '127.0.0.1');
  return (path, options) => fetch(`http://${address}:${port}${path}`, options);
}

test('预览仅返回页面和必要资源', async (t) => {
  const get = await preview(t);
  const home = await get('/');
  assert.equal(home.status, 200);
  const html = await home.text();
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
