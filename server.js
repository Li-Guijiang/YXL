/**
 * YXL 专属站点 —— 零依赖后端服务
 *
 * 功能：
 *   1. 静态站点托管（public/）
 *   2. 留言接口：GET /api/comments、POST /api/comments、DELETE /api/comments/:id
 *   3. 频率限制、蜜罐识别、长度与内容校验
 *   4. JSON 文件持久化（原子写入，无需数据库与任何 npm 依赖）
 *
 * 运行：node server.js
 * 环境变量见文件末尾「启动」段与 README.md
 */

'use strict';

const http = require('http');
const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');

/* ==========================================================================
   1. 配置
   ========================================================================== */
const PORT = Number(process.env.PORT) || 8080;
const HOST = process.env.HOST || '0.0.0.0';

// 子路径部署：直接由 Node 承载在 /yxl 下时设为 /yxl；
// 若由 Nginx 反向代理并剥离前缀，则设为空字符串（默认）。
const BASE_PATH = (process.env.BASE_PATH || '').replace(/\/+$/, '');

const ROOT = path.join(__dirname, 'public');
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'comments.json');

// 管理令牌：用于删除留言。生产环境必须显式设置，否则删除接口关闭。
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || '';

// 是否信任反向代理传来的 X-Forwarded-For
const TRUST_PROXY = process.env.TRUST_PROXY !== '0';

const LIMITS = {
  nameMax: 16,       // 昵称字数上限（按码点计）
  contentMin: 1,     // 留言最少字数
  contentMax: 200,   // 留言最多字数
  bodyBytes: 8 * 1024,
  listDefault: 100,
  listMax: 200,
  storeMax: 2000     // 存储上限，超出后淘汰最旧的 10%
};

const RATE = {
  shortWindow: 10 * 60 * 1000, // 10 分钟
  shortMax: 5,                 // 单 IP 10 分钟内最多 5 条
  dayWindow: 24 * 60 * 60 * 1000,
  dayMax: 30,                  // 单 IP 每天最多 30 条
  globalWindow: 60 * 60 * 1000,
  globalMax: 200               // 全站每小时最多 200 条（防分布式灌水）
};

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2'
};

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'geolocation=(), microphone=(), camera=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Content-Security-Policy': [
    "default-src 'self'",
    "img-src 'self' data: blob:",
    "style-src 'self' 'unsafe-inline'",
    "script-src 'self' 'unsafe-inline'",
    "connect-src 'self'",
    "font-src 'self' data:",
    "form-action 'self'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'self'"
  ].join('; ')
};

/* ==========================================================================
   2. 留言存储（内存 + JSON 文件）
   ========================================================================== */
let store = { version: 1, items: [] };
let writeTimer = null;
let writing = false;
let dirty = false;

function loadStore() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.items)) {
        store = { version: 1, items: parsed.items.filter(isValidRecord) };
      }
    } else {
      fs.writeFileSync(DB_FILE, JSON.stringify(store, null, 2), 'utf8');
    }
    console.log('[store] 已加载留言 %d 条 → %s', store.items.length, DB_FILE);
  } catch (err) {
    console.error('[store] 读取失败，将以空列表启动：', err.message);
  }
}

function isValidRecord(r) {
  return r && typeof r.id === 'string' &&
    typeof r.content === 'string' &&
    typeof r.createdAt === 'number';
}

// 原子写入：先写临时文件再重命名，避免断电或并发导致文件截断
async function persist() {
  if (writing) { dirty = true; return; }
  writing = true;
  dirty = false;
  try {
    const tmp = DB_FILE + '.tmp';
    await fsp.writeFile(tmp, JSON.stringify(store, null, 2), 'utf8');
    await fsp.rename(tmp, DB_FILE);
  } catch (err) {
    console.error('[store] 写入失败：', err.message);
  } finally {
    writing = false;
    if (dirty) persist();
  }
}

function schedulePersist() {
  if (writeTimer) return;
  writeTimer = setTimeout(() => {
    writeTimer = null;
    persist();
  }, 120);
}

/* ==========================================================================
   3. 频率限制
   ========================================================================== */
const ipHits = new Map(); // ip → [timestamps]
const globalHits = [];    // 全站时间戳

function checkRate(ip) {
  const now = Date.now();

  // 清理过期的全站记录
  while (globalHits.length && now - globalHits[0] > RATE.globalWindow) globalHits.shift();
  if (globalHits.length >= RATE.globalMax) {
    return { ok: false, message: '当前留言的人有点多，请稍后再试。' };
  }

  let arr = ipHits.get(ip);
  if (!arr) { arr = []; ipHits.set(ip, arr); }

  // 清理该 IP 的过期记录
  for (let i = arr.length - 1; i >= 0; i--) {
    if (now - arr[i] > RATE.dayWindow) arr.splice(i, 1);
  }
  const inShort = arr.filter((t) => now - t <= RATE.shortWindow).length;
  if (inShort >= RATE.shortMax) {
    return { ok: false, message: '留言太频繁了，休息 10 分钟再来吧。' };
  }
  if (arr.length >= RATE.dayMax) {
    return { ok: false, message: '今天留言已达上限，明天再来吧。' };
  }

  arr.push(now);
  globalHits.push(now);
  return { ok: true };
}

// 定期清扫，防止内存长期累积
setInterval(() => {
  const now = Date.now();
  for (const [ip, arr] of ipHits) {
    const kept = arr.filter((t) => now - t <= RATE.dayWindow);
    if (kept.length) ipHits.set(ip, kept); else ipHits.delete(ip);
  }
}, 30 * 60 * 1000).unref();

/* ==========================================================================
   4. 工具函数
   ========================================================================== */
function clientIp(req) {
  if (TRUST_PROXY) {
    const xff = req.headers['x-forwarded-for'];
    if (xff) {
      const first = String(xff).split(',')[0].trim();
      if (first) return normalizeIp(first);
    }
    const real = req.headers['x-real-ip'];
    if (real) return normalizeIp(String(real).trim());
  }
  return normalizeIp(req.socket.remoteAddress || '');
}

function normalizeIp(ip) {
  if (ip.startsWith('::ffff:')) return ip.slice(7);
  return ip;
}

function hashIp(ip) {
  return crypto.createHash('sha256').update('yxl:' + ip).digest('hex').slice(0, 16);
}

function countChars(str) {
  return Array.from(str).length;
}

// 控制字符剔除 + 连续空行压缩
function cleanText(input, maxChars) {
  let s = String(input || '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  const chars = Array.from(s);
  if (chars.length > maxChars) s = chars.slice(0, maxChars).join('');
  return s.trim();
}

function cleanName(input) {
  let s = String(input || '')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const chars = Array.from(s);
  if (chars.length > LIMITS.nameMax) s = chars.slice(0, LIMITS.nameMax).join('');
  return s;
}

function json(res, status, payload, extraHeaders) {
  const body = Buffer.from(JSON.stringify(payload), 'utf8');
  const headers = Object.assign({
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': body.length,
    'Cache-Control': 'no-store'
  }, SECURITY_HEADERS, extraHeaders || {});
  res.writeHead(status, headers);
  if (res.req.method === 'HEAD') res.end(); else res.end(body);
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(Object.assign(new Error('BODY_TOO_LARGE'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

/* ==========================================================================
   5. 接口实现
   ========================================================================== */
function publicItem(it) {
  return { id: it.id, name: it.name, content: it.content, createdAt: it.createdAt };
}

function listComments(req, res, query) {
  let limit = parseInt(query.get('limit') || '', 10);
  if (!Number.isFinite(limit) || limit <= 0) limit = LIMITS.listDefault;
  limit = Math.min(limit, LIMITS.listMax);

  let offset = parseInt(query.get('offset') || '', 10);
  if (!Number.isFinite(offset) || offset < 0) offset = 0;

  // 倒序：最新的在前
  const all = store.items.slice().reverse();
  const items = all.slice(offset, offset + limit).map(publicItem);
  json(res, 200, { ok: true, total: store.items.length, limit, offset, items });
}

async function createComment(req, res) {
  const ip = clientIp(req);
  const ctype = String(req.headers['content-type'] || '');
  if (!ctype.includes('application/json')) {
    return json(res, 415, { ok: false, message: '请求格式应为 application/json。' });
  }

  let payload;
  try {
    const raw = await readBody(req, LIMITS.bodyBytes);
    payload = JSON.parse(raw || '{}');
  } catch (err) {
    if (err.status === 413) {
      return json(res, 413, { ok: false, message: '内容过长。' });
    }
    return json(res, 400, { ok: false, message: '请求内容不是合法的 JSON。' });
  }
  if (!payload || typeof payload !== 'object') {
    return json(res, 400, { ok: false, message: '请求参数有误。' });
  }

  // 蜜罐：机器人通常会填满所有字段
  if (payload.website && String(payload.website).trim() !== '') {
    return json(res, 201, { ok: true, item: { id: '', name: '', content: '', createdAt: Date.now() }, total: store.items.length });
  }

  const content = cleanText(payload.content, LIMITS.contentMax);
  const name = cleanName(payload.name) || '访客';

  if (countChars(content) < LIMITS.contentMin) {
    return json(res, 400, { ok: false, message: '留言内容不能为空。' });
  }
  // 简单反垃圾：单条留言最多允许 1 个链接
  const links = (content.match(/https?:\/\//gi) || []).length;
  if (links > 1) {
    return json(res, 400, { ok: false, message: '请不要在留言里放多个链接。' });
  }

  const rate = checkRate(ip);
  if (!rate.ok) {
    return json(res, 429, { ok: false, message: rate.message });
  }

  const item = {
    id: crypto.randomBytes(8).toString('hex'),
    name,
    content,
    createdAt: Date.now(),
    ipHash: hashIp(ip)
  };

  store.items.push(item);

  // 超出容量时淘汰最旧的 10%，保证文件不会无限增大
  if (store.items.length > LIMITS.storeMax) {
    store.items = store.items.slice(Math.ceil(LIMITS.storeMax * 0.1));
  }
  schedulePersist();

  console.log('[comment] +1 %s「%s」(%s)', item.name, item.content.slice(0, 24), ip);
  json(res, 201, { ok: true, item: publicItem(item), total: store.items.length });
}

async function deleteComment(req, res, id) {
  if (!ADMIN_TOKEN) {
    return json(res, 403, { ok: false, message: '服务端未配置管理令牌，删除接口已关闭。' });
  }
  const token = req.headers['x-admin-token'] || '';
  const a = Buffer.from(String(token));
  const b = Buffer.from(ADMIN_TOKEN);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return json(res, 401, { ok: false, message: '管理令牌不正确。' });
  }
  const idx = store.items.findIndex((it) => it.id === id);
  if (idx === -1) {
    return json(res, 404, { ok: false, message: '留言不存在。' });
  }
  const [removed] = store.items.splice(idx, 1);
  schedulePersist();
  console.log('[comment] -1 %s「%s」', removed.name, String(removed.content).slice(0, 24));
  json(res, 200, { ok: true, total: store.items.length });
}

/* ==========================================================================
   6. 静态文件
   ========================================================================== */
function safeJoin(root, requestPath) {
  // 只允许访问 root 之内的文件，阻断 ../ 穿越
  const decoded = decodeURIComponent(requestPath.split('?')[0]);
  const normalized = path.normalize(decoded).replace(/^(\.\.[/\\])+/, '');
  const full = path.join(root, normalized);
  if (!full.startsWith(root)) return null;
  return full;
}

async function serveStatic(req, res, urlPath) {
  let target = urlPath;

  if (target === '/' || target === '') target = '/index.html';
  if (target === '/admin') target = '/admin.html';

  const filePath = safeJoin(ROOT, target);
  if (!filePath) return notFound(req, res);

  let stat;
  try {
    stat = await fsp.stat(filePath);
    if (stat.isDirectory()) {
      target = path.join(target, 'index.html');
      return serveStatic(req, res, target);
    }
  } catch (e) {
    return notFound(req, res);
  }

  const ext = path.extname(filePath).toLowerCase();
  const type = MIME[ext] || 'application/octet-stream';
  const etag = 'W/"' + stat.size.toString(16) + '-' + Math.floor(stat.mtimeMs).toString(16) + '"';

  // 条件请求
  if (req.headers['if-none-match'] === etag) {
    res.writeHead(304, Object.assign({ ETag: etag }, SECURITY_HEADERS));
    return res.end();
  }

  const isHtml = ext === '.html';
  const headers = Object.assign({
    'Content-Type': type,
    'ETag': etag,
    'Last-Modified': stat.mtime.toUTCString(),
    'Cache-Control': isHtml ? 'no-cache' : 'public, max-age=604800'
  }, SECURITY_HEADERS);

  // 文本资源做 gzip，移动端首屏更快
  const compressible = /^(text\/|application\/(javascript|json))/.test(type) && stat.size > 1024;
  const acceptGzip = /\bgzip\b/.test(String(req.headers['accept-encoding'] || ''));
  const useGzip = compressible && acceptGzip;

  let data;
  try {
    data = await fsp.readFile(filePath);
  } catch (e) {
    return notFound(req, res);
  }

  if (useGzip) {
    try {
      data = zlib.gzipSync(data, { level: 6 });
      headers['Content-Encoding'] = 'gzip';
      headers['Vary'] = 'Accept-Encoding';
    } catch (e) { /* 压缩失败则直接返回原文 */ }
  }

  headers['Content-Length'] = data.length;
  res.writeHead(200, headers);
  if (req.method === 'HEAD') res.end(); else res.end(data);
}

function notFound(req, res) {
  const body = Buffer.from('404 · 这条路由不存在', 'utf8');
  res.writeHead(404, Object.assign({
    'Content-Type': 'text/plain; charset=utf-8',
    'Content-Length': body.length
  }, SECURITY_HEADERS));
  res.end(req.method === 'HEAD' ? undefined : body);
}

/* ==========================================================================
   7. 请求分发
   ========================================================================== */
function stripBase(rawPath) {
  if (!BASE_PATH) return rawPath;
  if (rawPath === BASE_PATH) return '/';
  if (rawPath.startsWith(BASE_PATH + '/')) return rawPath.slice(BASE_PATH.length);
  return rawPath;
}

const server = http.createServer(async (req, res) => {
  const started = Date.now();
  res.req = req;

  const rawUrl = req.url || '/';
  const qIndex = rawUrl.indexOf('?');
  const rawPath = qIndex === -1 ? rawUrl : rawUrl.slice(0, qIndex);
  const query = new URLSearchParams(qIndex === -1 ? '' : rawUrl.slice(qIndex + 1));
  const urlPath = stripBase(rawPath);

  // 子目录部署时，/yxl 与 /yxl/ 必须区分：补上结尾斜杠，相对路径才不会解析错位
  if (BASE_PATH && rawPath === BASE_PATH) {
    res.writeHead(301, Object.assign({
      Location: BASE_PATH + '/' + (qIndex === -1 ? '' : rawUrl.slice(qIndex))
    }, SECURITY_HEADERS));
    return res.end();
  }

  try {
    // ---- 接口路由 ----
    if (urlPath === '/api/health') {
      return json(res, 200, {
        ok: true,
        service: 'yxl-site',
        comments: store.items.length,
        uptime: Math.round(process.uptime())
      });
    }

    if (urlPath === '/api/comments') {
      if (req.method === 'GET' || req.method === 'HEAD') return listComments(req, res, query);
      if (req.method === 'POST') return await createComment(req, res);
      return json(res, 405, { ok: false, message: '不支持的请求方法。' }, { Allow: 'GET, POST' });
    }

    const delMatch = urlPath.match(/^\/api\/comments\/([a-f0-9]{1,32})$/i);
    if (delMatch) {
      if (req.method === 'DELETE') return await deleteComment(req, res, delMatch[1]);
      return json(res, 405, { ok: false, message: '不支持的请求方法。' }, { Allow: 'DELETE' });
    }

    if (urlPath.startsWith('/api/')) {
      return json(res, 404, { ok: false, message: '接口不存在。' });
    }

    // ---- 静态资源 ----
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      return json(res, 405, { ok: false, message: '不支持的请求方法。' }, { Allow: 'GET, HEAD' });
    }
    return await serveStatic(req, res, urlPath);

  } catch (err) {
    console.error('[error]', req.method, rawUrl, err && err.message);
    if (!res.headersSent) json(res, 500, { ok: false, message: '服务端异常。' });
  } finally {
    const ms = Date.now() - started;
    if (process.env.QUIET !== '1') {
      console.log('%s %s → %d (%dms)', req.method, rawUrl, res.statusCode, ms);
    }
  }
});

/* ==========================================================================
   8. 启动与退出
   ========================================================================== */
loadStore();

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error('[error] 端口 %d 已被占用。请换端口启动，例如：PORT=8099 node server.js', PORT);
    process.exit(1);
  }
  console.error('[error]', err.message);
  process.exit(1);
});

server.listen(PORT, HOST, () => {
  console.log('────────────────────────────────────────');
  console.log('  YXL 专属站点已启动');
  console.log('  监听：http://%s:%d%s/', HOST, PORT, BASE_PATH);
  console.log('  静态：%s', ROOT);
  console.log('  数据：%s', DB_FILE);
  console.log('  管理：%s', ADMIN_TOKEN ? '已启用（/admin）' : '未配置 ADMIN_TOKEN，删除接口关闭');
  console.log('────────────────────────────────────────');
});

let closing = false;
function shutdown(signal) {
  if (closing) return;
  closing = true;
  console.log('\n[exit] 收到 %s，正在保存数据并退出…', signal);
  Promise.resolve(persist()).then(() => {
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 1500).unref();
  });
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
