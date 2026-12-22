import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const verificationPath = '/_anti-bot/verify';
const cookieName = 'careers_pow';
const crawlerUserAgent = /bot|crawl|spider|slurp|curl|wget|python(?:-requests|-httpx)?|scrapy|httpclient|go-http-client|sqlmap|nikto|nmap|masscan|zgrab|censysinspect|auditsentinel|scn-exposureaudit|coincreatorscanner|fresh-domain-watch|leakix|l9scan|infrawatch|xpanse/i;
const screenshotUserAgent = /headlesschrome|phantomjs|selenium|playwright|puppeteer|chrome-lighthouse|pagespeed/i;

function retrySeconds(hits, now, windowMs, limit) {
  while (hits.length && hits[0] <= now - windowMs) hits.shift();
  if (hits.length >= limit) return Math.max(1, Math.ceil((hits[0] + windowMs - now) / 1000));
  hits.push(now);
  return 0;
}

function prune(history, now, windowMs) {
  for (const [key, hits] of history) {
    if (!hits.length || hits[hits.length - 1] <= now - windowMs) history.delete(key);
  }
  while (history.size > 1024) history.delete(history.keys().next().value);
}

function pruneChallenges(challenges, now) {
  for (const [nonce, challenge] of challenges) {
    if (challenge.expires <= now) challenges.delete(nonce);
  }
  while (challenges.size > 1024) challenges.delete(challenges.keys().next().value);
}

function text(req, res, status, body, headers = {}) {
  res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8', ...headers });
  res.end(req.method === 'HEAD' ? undefined : body);
}

function hasDifficulty(hash, difficulty) {
  let remaining = difficulty;
  for (const byte of hash) {
    if (remaining >= 8) {
      if (byte !== 0) return false;
      remaining -= 8;
      continue;
    }
    return remaining === 0 || byte >> (8 - remaining) === 0;
  }
  return remaining <= 0;
}

function challengePage(nonce, difficulty) {
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="robots" content="noindex,nofollow,noarchive">
  <title>加载中…</title>
  <style>
    body{margin:0;min-height:100vh;display:grid;place-items:center;font-family:system-ui,sans-serif}
    main{display:flex;align-items:center;gap:10px}
    p{margin:0}
    .loading{width:18px;height:18px;border:2px solid #ddd;border-top-color:#666;border-radius:50%;animation:spin .8s linear infinite}
    @keyframes spin{to{transform:rotate(360deg)}}
  </style>
</head>
<body>
  <main><span class="loading" aria-hidden="true"></span><p id="status" role="status">加载中…</p></main>
  <script>
    (async () => {
      const nonce = ${JSON.stringify(nonce)};
      const difficulty = ${difficulty};
      const label = document.getElementById('status');
      const encoder = new TextEncoder();
      const matches = (buffer) => {
        let remaining = difficulty;
        for (const byte of new Uint8Array(buffer)) {
          if (remaining >= 8) {
            if (byte !== 0) return false;
            remaining -= 8;
            continue;
          }
          return remaining === 0 || byte >> (8 - remaining) === 0;
        }
        return remaining <= 0;
      };
      try {
        for (let solution = 0; solution < Number.MAX_SAFE_INTEGER; solution++) {
          const hash = await crypto.subtle.digest('SHA-256', encoder.encode(nonce + ':' + solution));
          if (matches(hash)) {
            const response = await fetch('${verificationPath}?nonce=' + nonce + '&solution=' + solution, { credentials: 'same-origin' });
            if (response.status === 204) {
              location.reload();
              return;
            }
            throw new Error('verification rejected');
          }
          if (solution % 2000 === 0) {
            await new Promise(resolve => setTimeout(resolve, 0));
          }
        }
      } catch {
        label.textContent = '加载失败，请刷新页面重试。';
      }
    })();
  </script>
</body>
</html>`;
}

export function createAntiBot({
  now = () => performance.now(),
  challengeDifficulty = 18,
  challengeTtlMs = 5 * 60 * 1000,
  cookieTtlMs = 30 * 60 * 1000,
  ipLimit = 120,
  ipWindowMs = 10 * 1000,
  verificationLimit = 8,
  verificationWindowMs = 60 * 1000,
} = {}) {
  if (!Number.isInteger(challengeDifficulty) || challengeDifficulty < 0 || challengeDifficulty > 32) {
    throw new RangeError('challengeDifficulty 必须是 0 到 32 之间的整数');
  }
  const secret = randomBytes(32);
  const challenges = new Map();
  const requestHistory = new Map();
  const verificationHistory = new Map();

  const ipKey = (req) => req.socket.remoteAddress || 'unknown';
  const clientKey = (req) => createHash('sha256')
    .update(ipKey(req))
    .update('\0')
    .update(String(req.headers['user-agent'] || ''))
    .digest('hex');
  const sign = (payload) => createHmac('sha256', secret).update(payload).digest('base64url');

  function validCookie(req) {
    const cookies = String(req.headers.cookie || '').split(';');
    const entry = cookies.find((part) => part.trim().startsWith(cookieName + '='));
    if (!entry) return false;
    const token = entry.trim().slice(cookieName.length + 1);
    const parts = token.split('.');
    if (parts.length !== 2) return false;
    const [payload, signature] = parts;
    const expected = Buffer.from(sign(payload));
    const actual = Buffer.from(signature);
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return false;
    try {
      const [expires, key] = Buffer.from(payload, 'base64url').toString('utf8').split('.');
      return Number(expires) > now() && key === clientKey(req);
    } catch {
      return false;
    }
  }

  function isScreenshotRequest(req) {
    return screenshotUserAgent.test(String(req.headers['user-agent'] || ''));
  }

  function guard(req, res) {
    const agent = String(req.headers['user-agent'] || '');
    if (!agent || crawlerUserAgent.test(agent)) {
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Length': '0',
        'Cache-Control': 'no-store',
      });
      res.end();
      return true;
    }
    const key = ipKey(req);
    if (!requestHistory.has(key)) requestHistory.set(key, []);
    const wait = retrySeconds(requestHistory.get(key), now(), ipWindowMs, ipLimit);
    prune(requestHistory, now(), ipWindowMs);
    if (wait) {
      text(req, res, 429, '请求过于频繁，请稍后重试。', { 'Retry-After': String(wait) });
      return true;
    }
    return false;
  }

  function verify(req, res, query) {
    if (req.method !== 'GET') {
      text(req, res, 405, '仅支持 GET 验证。', { Allow: 'GET' });
      return;
    }
    const key = clientKey(req);
    if (!verificationHistory.has(key)) verificationHistory.set(key, []);
    const wait = retrySeconds(verificationHistory.get(key), now(), verificationWindowMs, verificationLimit);
    prune(verificationHistory, now(), verificationWindowMs);
    if (wait) {
      text(req, res, 429, '验证过于频繁，请稍后重试。', { 'Retry-After': String(wait) });
      return;
    }
    const nonce = query.get('nonce') || '';
    const solution = query.get('solution') || '';
    const challenge = challenges.get(nonce);
    if (challenge) challenges.delete(nonce);
    const valid = challenge
      && challenge.expires >= now()
      && challenge.key === key
      && /^\d{1,16}$/.test(solution)
      && hasDifficulty(createHash('sha256').update(nonce + ':' + solution).digest(), challenge.difficulty);
    if (!valid) {
      text(req, res, 403, '验证无效或已过期，请刷新页面重试。');
      return;
    }
    const payload = String(Math.ceil(now() + cookieTtlMs)) + '.' + key;
    const encoded = Buffer.from(payload).toString('base64url');
    const token = encoded + '.' + sign(encoded);
    res.writeHead(204, {
      'Set-Cookie': cookieName + '=' + token + '; Path=/; Max-Age=' + Math.floor(cookieTtlMs / 1000) + '; HttpOnly; SameSite=Strict',
      'Cache-Control': 'no-store',
    });
    res.end();
  }

  function authenticate(req, res) {
    if (validCookie(req)) return false;
    const nonce = randomBytes(18).toString('base64url');
    challenges.set(nonce, { key: clientKey(req), expires: now() + challengeTtlMs, difficulty: challengeDifficulty });
    pruneChallenges(challenges, now());
    const body = challengePage(nonce, challengeDifficulty);
    res.writeHead(503, {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Length': Buffer.byteLength(body),
      'Cache-Control': 'no-store',
      'Content-Security-Policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; form-action 'none'; frame-ancestors 'none'; base-uri 'none'",
    });
    res.end(req.method === 'HEAD' ? undefined : body);
    return true;
  }

  return { guard, verify, authenticate, isScreenshotRequest, verificationPath };
}
