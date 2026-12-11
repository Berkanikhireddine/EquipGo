/**
 * EQUIPGO — API server (zero external dependencies, Node.js >= 18)
 *  - scrypt password hashing, HMAC-signed session tokens (HttpOnly-free bearer)
 *  - login rate-limiting + global API rate-limiting
 *  - strict security headers (CSP, frame-deny, nosniff, HSTS behind HTTPS)
 *  - role-based authorization enforced server-side (shared/core.js)
 *  - atomic JSON persistence with rolling backups (swap for PostgreSQL in production)
 */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const Core = require('../shared/core.js');

const ROOT = path.join(__dirname, '..');
const DATA_DIR = process.env.DATA_DIR || path.join(ROOT, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const PORT = Number(process.env.PORT || 3000);
const TOKEN_TTL = 1000 * 60 * 60 * 12; // 12h
fs.mkdirSync(DATA_DIR, { recursive: true });

// ---------- secrets ----------
const SECRET_FILE = path.join(DATA_DIR, '.secret');
const SECRET = process.env.JWT_SECRET || (fs.existsSync(SECRET_FILE) ? fs.readFileSync(SECRET_FILE, 'utf8') :
  (() => { const s = crypto.randomBytes(48).toString('hex'); fs.writeFileSync(SECRET_FILE, s, { mode: 0o600 }); return s; })());

// ---------- password hashing ----------
function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(pw, salt, 64, { N: 16384, r: 8, p: 1 }).toString('hex');
  return `scrypt$${salt}$${hash}`;
}
function verifyPassword(pw, stored) {
  if (!stored || !stored.startsWith('scrypt$')) return false;
  const [, salt, hash] = stored.split('$');
  const test = crypto.scryptSync(String(pw), salt, 64, { N: 16384, r: 8, p: 1 });
  const ref = Buffer.from(hash, 'hex');
  return ref.length === test.length && crypto.timingSafeEqual(ref, test);
}

// ---------- tokens ----------
const b64u = b => Buffer.from(b).toString('base64url');
function sign(payload) {
  const body = b64u(JSON.stringify(payload));
  const mac = crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
  return body + '.' + mac;
}
function verifyToken(tok) {
  if (!tok || typeof tok !== 'string' || !tok.includes('.')) return null;
  const [body, mac] = tok.split('.');
  const exp = crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
  if (exp.length !== mac.length || !crypto.timingSafeEqual(Buffer.from(exp), Buffer.from(mac))) return null;
  try { const p = JSON.parse(Buffer.from(body, 'base64url').toString()); return p.exp > Date.now() ? p : null; } catch { return null; }
}

// ---------- persistence ----------
let db;
if (fs.existsSync(DB_FILE)) db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
else { db = Core.seed(hashPassword); save(); console.log('🌱 Seeded demo database for Batna'); }
let saveTimer = null;
function save() {
  const tmp = DB_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db));
  fs.renameSync(tmp, DB_FILE);
}
function scheduleSave() { clearTimeout(saveTimer); saveTimer = setTimeout(save, 150); }
setInterval(() => { try { fs.copyFileSync(DB_FILE, path.join(DATA_DIR, `backup-${new Date().toISOString().slice(0, 13)}.json`)); } catch { } }, 60 * 60 * 1000);

// ---------- rate limiting ----------
const buckets = new Map();
function limited(key, max, windowMs) {
  const t = Date.now(); const b = buckets.get(key) || { n: 0, reset: t + windowMs };
  if (t > b.reset) { b.n = 0; b.reset = t + windowMs; }
  b.n++; buckets.set(key, b); return b.n > max;
}
setInterval(() => { const t = Date.now(); for (const [k, b] of buckets) if (t > b.reset) buckets.delete(k); }, 60000);

// ---------- http helpers ----------
const SEC_HEADERS = {
  'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'geolocation=(self), camera=(self), microphone=()', 'Cross-Origin-Opener-Policy': 'same-origin',
  'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"
};
function send(res, code, obj, req) {
  const h = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...SEC_HEADERS };
  if (req && req.headers['x-forwarded-proto'] === 'https') h['Strict-Transport-Security'] = 'max-age=31536000; includeSubDomains';
  res.writeHead(code, h); res.end(JSON.stringify(obj));
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > 1e6) { reject(new Error('too_large')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : {}); } catch { reject(new Error('bad_json')); } });
  });
}
const ip = req => (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
function currentUser(req) {
  const p = verifyToken((req.headers.authorization || '').replace(/^Bearer\s+/i, ''));
  if (!p) return null;
  const u = db.users.find(x => x.id === p.uid);
  return u && !(u.blacklisted && u.role !== 'client') ? u : null;
}

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
function serveStatic(req, res) {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p === '/') p = '/index.html';
  const base = p.startsWith('/shared/') ? ROOT : path.join(ROOT, 'public');
  const file = path.normalize(path.join(base, p));
  if (!file.startsWith(base) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    const idx = path.join(ROOT, 'public', 'index.html');
    res.writeHead(200, { 'Content-Type': MIME['.html'], ...SEC_HEADERS }); return fs.createReadStream(idx).pipe(res);
  }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'public, max-age=300', ...SEC_HEADERS });
  fs.createReadStream(file).pipe(res);
}

// ---------- routes ----------
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  if (!url.pathname.startsWith('/api/')) return serveStatic(req, res);
  const who = ip(req);
  if (limited('api:' + who, 600, 60000)) return send(res, 429, { error: 'طلبات كثيرة، حاول بعد دقيقة' }, req);
  try {
    if (url.pathname === '/api/health') return send(res, 200, { ok: true, app: 'equipgo', version: '1.0.0' }, req);
    if (req.method === 'GET' && url.pathname === '/api/view') return send(res, 200, { view: Core.view(db, currentUser(req)) }, req);
    if (req.method !== 'POST') return send(res, 405, { error: 'Method not allowed' }, req);
    const body = await readBody(req);

    if (url.pathname === '/api/auth/login') {
      if (limited('login:' + who, 10, 15 * 60000)) return send(res, 429, { error: 'محاولات كثيرة. انتظر 15 دقيقة.' }, req);
      const u = db.users.find(x => x.email === String(body.email || '').toLowerCase().trim());
      if (!u || !verifyPassword(body.password || '', u.passHash)) return send(res, 401, { error: 'البريد أو كلمة المرور غير صحيحة' }, req);
      u.lastLogin = new Date().toISOString(); scheduleSave();
      return send(res, 200, { token: sign({ uid: u.id, role: u.role, exp: Date.now() + TOKEN_TTL }), view: Core.view(db, u) }, req);
    }
    if (url.pathname === '/api/auth/register') {
      if (limited('reg:' + who, 5, 60 * 60000)) return send(res, 429, { error: 'محاولات تسجيل كثيرة' }, req);
      const u = Core.createUser(db, body, hashPassword); scheduleSave();
      return send(res, 200, { token: sign({ uid: u.id, role: u.role, exp: Date.now() + TOKEN_TTL }), view: Core.view(db, u) }, req);
    }
    if (url.pathname === '/api/rpc') {
      const me = currentUser(req);
      const action = String(body.action || '');
      const args = body.args && typeof body.args === 'object' ? { ...body.args, _ip: who } : { _ip: who };
      const result = Core.run(db, me, action, args);
      if (action !== 'quote') scheduleSave();
      return send(res, 200, { result, view: action === 'quote' ? undefined : Core.view(db, me) }, req);
    }
    return send(res, 404, { error: 'Not found' }, req);
  } catch (e) {
    if (!e.userFacing) console.error(e);
    return send(res, e.userFacing ? 400 : 500, { error: e.userFacing ? e.message : 'خطأ داخلي في الخادم' }, req);
  }
});

server.listen(PORT, () => console.log(`🚀 EQUIPGO running on http://localhost:${PORT}`));
process.on('SIGINT', () => { save(); process.exit(0); });
process.on('SIGTERM', () => { save(); process.exit(0); });
