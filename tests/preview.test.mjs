import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { readFile, unlink, writeFile } from 'node:fs/promises';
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
  assert.equal(home.headers.get('content-length'), '0');
  assert.equal(await home.text(), '');
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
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

test('预览运行期间新增的图片立即可用，删除后恢复 404', async (t) => {
  const get = await preview(t);
  const path = '/assets/r_' + randomBytes(8).toString('hex') + '.svg';
  const file = new URL('..' + path, import.meta.url);
  const image = '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"></svg>';
  assert.equal((await get(path)).status, 404);
  await writeFile(file, image, { flag: 'wx' });
  try {
    const response = await get(path);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('content-type'), 'image/svg+xml');
    assert.equal(await response.text(), image);
  } finally {
    await unlink(file);
  }
  assert.equal((await get(path)).status, 404);
});

function destinations(markup) {
  return [...markup.matchAll(/<a\b[^>]*href="([^"]+)"/gi)].map(match => match[1]);
}

test('根路径返回空白，/coinbase 使用首页且尾斜杠跳转保留查询参数', async (t) => {
  const get = await preview(t);
  const config = JSON.parse(await readFile(new URL('../vercel.json', import.meta.url), 'utf8'));
  assert.equal(config.trailingSlash, false);
  assert.deepEqual(config.rewrites, [
    { source: '/', destination: '/blank.html' },
    { source: '/coinbase', destination: '/index.html' },
  ]);
  assert.equal(await readFile(new URL('../blank.html', import.meta.url), 'utf8'), '');
  const emptyHome = await get.raw('/');
  assert.equal(emptyHome.status, 200);
  assert.equal(emptyHome.headers.get('content-length'), '0');
  assert.equal(await emptyHome.text(), '');
  const response = await get('/coinbase/?lang=zh&from=test', { redirect: 'manual' });
  assert.equal(response.status, 308);
  assert.equal(response.headers.get('location'), '/coinbase?lang=zh&from=test');
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const home = await get('/coinbase?lang=zh&from=test');
  assert.equal(home.status, 200);
  assert.equal(await home.text(), html);
  const automated = await get.raw('/coinbase', { headers: { 'user-agent': 'Mozilla/5.0 HeadlessChrome/131.0.0.0' } });
  assert.equal(await automated.text(), html);
  assert.equal((await get('/coinbase/missing')).status, 404);
});

test('中文演示页两栏导航顺序正确，官网与页内导航分开', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const header = html.match(/<header[\s\S]*?<\/header>/i)?.[0];
  assert.ok(header);
  const globalNav = header.match(/<nav class="global-links"[^>]*>([\s\S]*?)<\/nav>/)?.[1];
  const careersNav = header.match(/<nav class="careers-links"[^>]*>([\s\S]*?)<\/nav>/)?.[1];
  assert.ok(globalNav && careersNav);
  const topItems = globalNav.matchAll(/<summary>([^<]+)<\/summary>[\s\S]*?<\/details>|<a\b[^>]*>([^<]+)<\/a>/g);
  assert.deepEqual(Array.from(topItems, m => m[1] ?? m[2]), ['公司', '机构', '个人', '企业', '开发人员', '代理']);
  assert.deepEqual(Array.from(careersNav.matchAll(/<\/span>([^<]+)<\/a>/g), m => m[1]),
    ['概览', '产品组', '使命与文化', '实习', '非凡能力', '访谈']);
  const links = destinations(header);
  assert.deepEqual(links.slice(0, 3), ['#skip-nav-content', '#footer-site-index', '#top']);
  assert.deepEqual(links.slice(-9), [
    'https://www.coinbase.com/zh-cn/careers',
    '#jobs',
    '#top',
    '#top',
    'https://www.coinbase.com/zh-cn/product-groups',
    'https://www.coinbase.com/zh-cn/blog/culture-at-coinbase-2021',
    'https://www.coinbase.com/zh-cn/internships',
    'https://www.coinbase.com/zh-cn/careers/extraordinary-ability',
    'https://www.coinbase.com/zh-cn/blog/how-to-interview-at-coinbase',
  ]);
  for (const path of ['about', 'careers', 'affiliates', 'blog', 'security', 'business', 'prime', 'developer-platform', 'agents']) {
    assert.ok(links.includes('https://www.coinbase.com/zh-cn/' + path), path);
  }
  assert.ok(links.includes('https://help.coinbase.com/'));
  assert.doesNotMatch(header, /<form\b|<input\b|external_context=/);
});

test('导航、首屏和页脚使用官网深色，正文和 APAC 保持浅色', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const dark = html.match(/<div class="cdxv2-dark dark" style="([^"]+)">\s*<header\b/);
  assert.ok(dark);
  assert.match(dark[1], /--activeColorScheme:dark;/);
  assert.match(dark[1], /--color-bg:rgb\(10,11,13\);/);
  assert.match(dark[1], /--color-bgSecondary:rgb\(40,43,49\);/);
  const main = html.match(/<main\b([\s\S]*?)<\/main>/)?.[1];
  assert.ok(main);
  const light = main.match(/<div class="light" style="(--activeColorScheme:light;[^"]+)">/);
  assert.ok(light);
  assert.match(light[1], /--color-bg:rgb\(255,255,255\);/);
  const hero = main.slice(0, light.index);
  assert.match(hero, /class="career-moon"[\s\S]*?<img [^>]*src="\.\/assets\/r_c0317ae72e083176\.png"/);
  assert.doesNotMatch(hero, /r_f6fc3857d22ed73e\.jpg/);
  assert.match(main.slice(light.index), /class="career-section career-intro"[\s\S]*class="apac-careers"[\s\S]*<\/section><\/div>\s*$/);
});

test('移除标签页图标，保留页头和页脚标志及尺寸', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  assert.doesNotMatch(html, /<link\b[^>]*\brel=["'][^"']*\bicon\b[^"']*["']/i);
  const logo = html.match(/<img [^>]*src="\.\/assets\/r_f7353cd5f1ce2f67\.svg"[^>]*>/)?.[0];
  assert.ok(logo);
  assert.match(logo, /\bwidth="44"/);
  assert.match(logo, /\bheight="44"/);
  const footer = html.match(/<footer\b[\s\S]*?<\/footer>/)?.[0];
  assert.ok(footer);
  assert.match(footer, /data-icon-name="coinbase"/);
  const socialIcons = footer.match(/<img [^>]*alt="[^"]+ logo"[^>]*>/g);
  assert.equal(socialIcons?.length, 4);
  for (const icon of socialIcons) {
    assert.match(icon, /\bwidth="16"/);
    assert.match(icon, /\bheight="16"/);
  }
});

test('所有查看职位入口都在当前页定位至唯一的只读 APAC 岗位模块', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const main = html.match(/<main\b[\s\S]*?<\/main>/)?.[0];
  const footer = html.match(/<footer\b[\s\S]*?<\/footer>/)?.[0];
  assert.ok(main && footer);
  const links = destinations(main);
  const entries = [...html.matchAll(/<a\b([^>]*)>查看(?:空缺)?职位<\/a>/g)];
  assert.equal(entries.length, 5);
  for (const [, attrs] of entries) {
    assert.match(attrs, /\bhref="#jobs"/);
    assert.doesNotMatch(attrs, /\btarget=/);
  }
  assert.match(html, /<a data-testid="header-get-started-button" href="#jobs">查看空缺职位/);
  assert.match(main, /class="career-hero-copy"[\s\S]*?href="#jobs"[^>]*>查看空缺职位/);
  assert.equal(html.match(/\bid="jobs"/g)?.length, 1);
  assert.match(main, /id="jobs" tabindex="-1"[\s\S]*?id="jobList"[\s\S]*?id="jobDetail"[\s\S]*?class="jd-block"/);
  assert.doesNotMatch(html, /非官方演示|demo-label/);
  assert.doesNotMatch(html, /careers\/positions|scripts\/assessment\.js|id="continueBtn"/);
  assert.ok(links.includes('https://www.coinbase.com/zh-cn/legal/applicant_privacy_notice'));
  assert.ok(destinations(footer).includes('https://www.coinbase.com/zh-cn/careers'));
  assert.ok(destinations(footer).includes('https://www.coinbase.com/zh-cn/learn/agentic'));
  assert.ok(destinations(html).every(link => !/[?&](?:country|currency|external_context)=/.test(link)));
});

test('同一文件共享限额，窗口过期可恢复，其他资源不受影响', async (t) => {
  let time = 0;
  const get = await preview(t, () => time);
  for (let i = 0; i < 8; i++) {
    const response = await get(i % 2 ? '/coinbase?v=' + i : '/index.html', { method: 'HEAD' });
    assert.equal(response.status, 200);
  }
  const limited = await get('/%69ndex.html');
  assert.equal(limited.status, 429);
  assert.equal(limited.headers.get('retry-after'), '10');
  assert.equal((await get('/styles/careers.css')).status, 200);
  time += 9999;
  assert.equal((await get('/coinbase')).headers.get('retry-after'), '1');
  time += 1;
  assert.equal((await get('/coinbase', { method: 'HEAD' })).status, 200);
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
  const home = await get.raw('/coinbase');
  assert.equal(home.status, 503);
  assert.match(home.headers.get('x-robots-tag'), /noindex/);
  const challenge = await home.text();
  assert.match(challenge, /加载中…/);
  assert.doesNotMatch(challenge, /浏览器安全验证|次计算|Coinbase 职业机会/);
  assert.equal((await get.raw('/scripts/job-data.js')).status, 503);
  assert.equal((await get('/coinbase', { headers: { cookie: 'careers_pow=invalid' } })).status, 503);
  assert.equal((await get('/coinbase')).status, 200);
});

test('爬虫 UA 和空 UA 收到零字节空页面', async (t) => {
  const get = await preview(t);
  for (const agent of ['', 'python-httpx/0.28.1', 'Googlebot/2.1', 'fresh-domain-watch/1.0']) {
    const response = await get.raw('/coinbase', { headers: { 'user-agent': agent } });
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
  const response = await get.raw('/APAC_华语岗位招聘页面.html', { headers });
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.equal(html, crawlerPage);
  assert.match(html, /Testlabs/);
  assert.match(html, /<svg class="brand-mark"/);
  assert.doesNotMatch(html, /Coinbase|招聘|职业机会/);
  const emptyHome = await get.raw('/', { headers });
  assert.equal(emptyHome.status, 200);
  assert.equal(await emptyHome.text(), '');
  const stylesheet = await get.raw('/styles/crawler.css', { headers });
  assert.equal(stylesheet.status, 200);
  assert.match(await stylesheet.text(), /\.brand-mark/);
  const normal = await get('/coinbase');
  assert.doesNotMatch(await normal.text(), /Testlabs|crawler\.css/);
});

test('挑战答案只能使用一次，Cookie 与浏览器标识绑定', async (t) => {
  const get = await preview(t);
  const challenge = await get.raw('/coinbase');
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
  assert.equal((await get('/coinbase', { headers: { cookie } })).status, 200);
  const otherBrowser = browserAgent.replace('Chrome/131.0.0.0', 'Chrome/130.0.0.0');
  assert.equal((await get('/coinbase', { headers: { cookie, 'user-agent': otherBrowser } })).status, 503);
});

test('错误答案不能通过有实际难度的挑战', async (t) => {
  const get = await preview(t, undefined, { challengeDifficulty: 8 });
  const challenge = await get.raw('/coinbase');
  const html = await challenge.text();
  const nonce = html.match(/const nonce = "([^"]+)"/)[1];
  let invalid = 0;
  while (createHash('sha256').update(`${nonce}:${invalid}`).digest()[0] === 0) invalid++;
  const rejected = await get.raw(`/_anti-bot/verify?nonce=${nonce}&solution=${invalid}`);
  assert.equal(rejected.status, 403);
  assert.equal((await get('/coinbase')).status, 200);
});

test('同一 IP 即使更换浏览器标识也受总请求频率限制', async (t) => {
  const get = await preview(t, undefined, { ipLimit: 3 });
  const otherBrowser = browserAgent.replace('Chrome/131.0.0.0', 'Chrome/130.0.0.0');
  assert.equal((await get.raw('/missing', { headers: { 'user-agent': otherBrowser } })).status, 404);
  const limited = await get('/styles/navigation.css');
  assert.equal(limited.status, 429);
  assert.ok(Number(limited.headers.get('retry-after')) >= 1);
});
