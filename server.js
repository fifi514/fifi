/**
 * 像素甜心状态屋 - 零依赖 Node 服务
 * 提供：静态页面 + 状态读写 + 便条留言/回复 + 主人令牌鉴权
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
// 部署适配：数据目录可用环境变量指定（挂载持久化卷时指向卷内路径）
const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.join(__dirname, 'data');
const STORE_FILE = path.join(DATA_DIR, 'store.json');
const PUBLIC_DIR = path.join(__dirname, 'public');
// 部署适配：通过环境变量固定主人令牌；未设置时回退到数据文件里随机生成的令牌
const ENV_OWNER_TOKEN = (process.env.OWNER_TOKEN || '').trim() || null;
const START_TIME = Date.now();

const SCENES = ['home', 'gym', 'dance', 'restaurant', 'office'];
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
};

// ---------- 数据存储 ----------
function defaultStore() {
  return {
    ownerToken: crypto.randomBytes(5).toString('hex'),
    state: {
      mood: 75,
      energy: 60,
      work: 40,
      scene: 'home',
      updatedAt: new Date().toISOString(),
    },
    messages: [],
  };
}

function loadStore() {
  try {
    const raw = fs.readFileSync(STORE_FILE, 'utf-8');
    const store = JSON.parse(raw);
    if (!store.ownerToken) store.ownerToken = crypto.randomBytes(5).toString('hex');
    if (!store.state) store.state = defaultStore().state;
    if (!Array.isArray(store.messages)) store.messages = [];
    return store;
  } catch {
    const store = defaultStore();
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(STORE_FILE, JSON.stringify(store, null, 2));
    return store;
  }
}

let store = loadStore();

function saveStore() {
  const tmp = STORE_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(store, null, 2));
  fs.renameSync(tmp, STORE_FILE);
}

// ---------- 工具 ----------
function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function readBody(req, limit = 16 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf-8')));
      } catch {
        reject(new Error('INVALID_JSON'));
      }
    });
    req.on('error', reject);
  });
}

// 当前生效的主人令牌：优先环境变量，其次数据文件
function getOwnerToken() {
  return ENV_OWNER_TOKEN || store.ownerToken;
}

function isOwner(req) {
  const token = req.headers['x-owner-token'];
  if (typeof token !== 'string' || token.length === 0) return false;
  const a = Buffer.from(token);
  const b = Buffer.from(getOwnerToken());
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function clampInt(v, min, max) {
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  return Math.min(max, Math.max(min, Math.round(n)));
}

function cleanText(v, max) {
  if (typeof v !== 'string') return null;
  const t = v.trim().slice(0, max);
  return t.length > 0 ? t : null;
}

// ---------- HTTP 服务 ----------
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const route = `${req.method} ${url.pathname}`;

  try {
    // 原始 URL 防御：任何包含 .. 的路径直接拒绝
    if (decodeURIComponent(req.url.split('?')[0]).split('/').includes('..')) {
      res.writeHead(403);
      return res.end('Forbidden');
    }
    // ---- API ----
    if (url.pathname.startsWith('/api/')) {
      // 校验主人令牌
      if (req.method === 'PUT' || req.method === 'DELETE') {
        if (!isOwner(req)) return sendJson(res, 403, { error: '需要主人权限' });
      }

      if (route === 'GET /api/health') {
        return sendJson(res, 200, {
          ok: true,
          uptimeSec: Math.round((Date.now() - START_TIME) / 1000),
          time: new Date().toISOString(),
        });
      }

      if (route === 'GET /api/state') {
        return sendJson(res, 200, { ...store.state, serverTime: new Date().toISOString() });
      }

      if (route === 'PUT /api/state') {
        const body = await readBody(req);
        const next = { ...store.state };
        if (body.mood !== undefined) {
          const v = clampInt(body.mood, 0, 100);
          if (v === null) return sendJson(res, 400, { error: 'mood 非法' });
          next.mood = v;
        }
        if (body.energy !== undefined) {
          const v = clampInt(body.energy, 0, 100);
          if (v === null) return sendJson(res, 400, { error: 'energy 非法' });
          next.energy = v;
        }
        if (body.work !== undefined) {
          const v = clampInt(body.work, 0, 100);
          if (v === null) return sendJson(res, 400, { error: 'work 非法' });
          next.work = v;
        }
        if (body.scene !== undefined) {
          if (!SCENES.includes(body.scene)) return sendJson(res, 400, { error: 'scene 非法' });
          next.scene = body.scene;
        }
        next.updatedAt = new Date().toISOString();
        store.state = next;
        saveStore();
        return sendJson(res, 200, { ...store.state, serverTime: new Date().toISOString() });
      }

      if (route === 'GET /api/messages') {
        return sendJson(res, 200, store.messages);
      }

      if (route === 'POST /api/messages') {
        const body = await readBody(req);
        const name = cleanText(body.name, 20) || '匿名甜心';
        const text = cleanText(body.text, 300);
        if (!text) return sendJson(res, 400, { error: '留言内容不能为空' });
        const msg = {
          id: crypto.randomBytes(8).toString('hex'),
          name,
          text,
          createdAt: new Date().toISOString(),
          replies: [],
        };
        store.messages.push(msg);
        saveStore();
        return sendJson(res, 201, msg);
      }

      // /api/messages/:id/replies
      const replyMatch = url.pathname.match(/^\/api\/messages\/([a-f0-9]+)\/replies$/);
      if (req.method === 'POST' && replyMatch) {
        if (!isOwner(req)) return sendJson(res, 403, { error: '只有主人可以回复' });
        const body = await readBody(req);
        const text = cleanText(body.text, 300);
        if (!text) return sendJson(res, 400, { error: '回复内容不能为空' });
        const msg = store.messages.find((m) => m.id === replyMatch[1]);
        if (!msg) return sendJson(res, 404, { error: '便条不存在' });
        const reply = {
          id: crypto.randomBytes(8).toString('hex'),
          text,
          createdAt: new Date().toISOString(),
        };
        msg.replies.push(reply);
        saveStore();
        return sendJson(res, 201, reply);
      }

      if (req.method === 'DELETE') {
        const delMatch = url.pathname.match(/^\/api\/messages\/([a-f0-9]+)$/);
        if (!delMatch) return sendJson(res, 404, { error: '接口不存在' });
        const before = store.messages.length;
        store.messages = store.messages.filter((m) => m.id !== delMatch[1]);
        if (store.messages.length === before) return sendJson(res, 404, { error: '便条不存在' });
        saveStore();
        return sendJson(res, 200, { ok: true });
      }

      if (route === 'POST /api/auth') {
        const body = await readBody(req);
        const current = getOwnerToken();
        const ok = typeof body.token === 'string' &&
          body.token.length === current.length &&
          crypto.timingSafeEqual(Buffer.from(body.token), Buffer.from(current));
        return sendJson(res, ok ? 200 : 401, { ok });
      }

      return sendJson(res, 404, { error: '接口不存在' });
    }

    // ---- 静态文件 ----
    if (req.method !== 'GET') {
      res.writeHead(405);
      return res.end('Method Not Allowed');
    }
    let rel = decodeURIComponent(url.pathname);
    if (rel === '/') rel = '/index.html';
    const filePath = path.normalize(path.join(PUBLIC_DIR, rel));
    if (!filePath.startsWith(PUBLIC_DIR + path.sep) && filePath !== PUBLIC_DIR) {
      res.writeHead(403);
      return res.end('Forbidden');
    }
    const data = await fs.promises.readFile(filePath);
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      ...(ext === '.html' ? { 'Cache-Control': 'no-store' } : {}),
    });
    res.end(data);
  } catch (err) {
    if (err.code === 'ENOENT') {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('404 Not Found');
    }
    if (err.message === 'PAYLOAD_TOO_LARGE') return sendJson(res, 413, { error: '内容过长' });
    if (err.message === 'INVALID_JSON') return sendJson(res, 400, { error: 'JSON 格式错误' });
    console.error(err);
    sendJson(res, 500, { error: '服务器开小差了' });
  }
});

server.listen(PORT, '0.0.0.0', () => {
  const ips = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const item of list || []) {
      if (item.family === 'IPv4' && !item.internal) ips.push(item.address);
    }
  }
  console.log('\n  像素甜心状态屋已启动');
  console.log('  本机访问:   http://localhost:' + PORT);
  for (const ip of ips) console.log('  局域网分享: http://' + ip + ':' + PORT);
  console.log('\n  主人令牌 (解锁编辑权限，请勿外发): ' + getOwnerToken());
  console.log('  令牌来源:   ' + (ENV_OWNER_TOKEN ? '环境变量 OWNER_TOKEN' : '数据文件自动生成'));
  console.log('  数据文件:   ' + STORE_FILE + '\n');
});

// 容器/平台优雅退出：停止接收新连接，落盘后再退出
function shutdown(signal) {
  console.log(`\n收到 ${signal}，正在关闭服务...`);
  server.close(() => {
    try { saveStore(); } catch { /* 退出阶段忽略落盘错误 */ }
    console.log('已安全退出');
    process.exit(0);
  });
  // 兜底：5 秒后无论如何退出
  setTimeout(() => process.exit(1), 5000).unref();
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
