'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const os = require('node:os');
const { MongoClient } = require('mongodb');
const { PLANS, getPlan, slugify, hashPassword, verifyPassword } = require('./saas-core');

const ROOT = __dirname;
const PORT = Number(process.env.PORT) || 3001;
const HOST = process.env.HOST || '0.0.0.0';
const SECURE_COOKIE = process.env.RENDER === 'true';
const DATA_DIR = process.env.HELPSTORE_DATA_DIR || path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'HelpStore');
fs.mkdirSync(DATA_DIR, { recursive: true });
const SECRET_FILE = process.env.HELPSTORE_SECRET_FILE || path.join(DATA_DIR, '.helpstore-session-secret');
const LEGACY_SECRET_FILE = process.env.HELPSTORE_LEGACY_SECRET_FILE || path.join(ROOT, '.helpstore-session-secret');
const BACKUP_DIR = path.join(DATA_DIR, 'backups');
const MONGODB_URI = process.env.MONGODB_URI;
const MONGODB_DB = process.env.MONGODB_DB || 'HelpStore_POS-test';
const SAAS_ADMIN_KEY = process.env.SAAS_ADMIN_KEY || '1234';

const DATA_KEYS = new Set(['helpstoreProducts', 'helpstoreServices', 'helpstoreInventory', 'helpstoreSales', 'helpstoreExpenses', 'helpstoreConfig', 'helpstoreCategories', 'helpstoreUsers']);
const USER_ROLES = new Set(['Administrateur', 'Responsable', 'Caissier']);
const MANAGER_PAGES = new Set(['helpstore-config.html', 'helpstore-products.html', 'helpstore-expenses.html', 'helpstore-reports.html', 'helpstore-services.html', 'helpstore-stock.html', 'helpstore-dashboard.html', 'helpstore-invoices.html']);
const PUBLIC_PAGES = new Set(['first-login.html', 'saas-Tickets.html', 'saas-auth.html', 'saas-entreprises.html', 'saas-animations.js', 'manifest.webmanifest', 'icons/helpstore-192.png', 'icons/helpstore-512.png', 'vendor/bootstrap/css/bootstrap.min.css', 'vendor/bootstrap/js/bootstrap.bundle.min.js']);
const APP_PAGES = new Set(['pulse-login-touch.html', 'pulse-login.html', 'pulse-pos.html', 'ticket-print.js', 'storage-sync.js', 'vendor/bootstrap/js/bootstrap.bundle.min.js', 'helpstore-config.html', 'helpstore-products.html', 'helpstore-expenses.html', 'helpstore-reports.html', 'helpstore-services.html', 'helpstore-stock.html', 'helpstore-dashboard.html', 'helpstore-invoices.html']);
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json; charset=utf-8', '.png': 'image/png' };

function getSecret() {
  if (process.env.HELPSTORE_SESSION_SECRET) {
    const secret = Buffer.from(process.env.HELPSTORE_SESSION_SECRET, 'utf8');
    if (secret.length < 32) throw new Error('HELPSTORE_SESSION_SECRET doit contenir au moins 32 caractères.');
    return secret;
  }
  if (process.env.RENDER === 'true') throw new Error('HELPSTORE_SESSION_SECRET est requis sur Render.');
  try { return fs.readFileSync(SECRET_FILE); }
  catch {
    try { const old = fs.readFileSync(LEGACY_SECRET_FILE); fs.writeFileSync(SECRET_FILE, old, { flag: 'wx', mode: 0o600 }); return old; } catch {}
    const secret = crypto.randomBytes(48);
    fs.writeFileSync(SECRET_FILE, secret, { flag: 'wx', mode: 0o600 });
    return secret;
  }
}

const sessionSecret = getSecret();
const mongoClient = new MongoClient(MONGODB_URI || 'mongodb://127.0.0.1:27017/helpstore', { serverSelectionTimeoutMS: 10000 });
let stateCollection;
let auditCollection;
let tenantsCollection;
const tenantCaches = new Map();
const tenantDocs = new Map();

async function initializeMongo() {
  if (!MONGODB_URI) throw new Error('MONGODB_URI est requis pour démarrer HelpStore.');
  await mongoClient.connect();
  const database = mongoClient.db(MONGODB_DB);
  stateCollection = database.collection('app_data');
  auditCollection = database.collection('audit_events');
  tenantsCollection = database.collection('tenants');

  await tenantsCollection.createIndex({ ownerEmail: 1 }, { unique: true });
  await tenantsCollection.createIndex({ slug: 1 }, { unique: true });
  await stateCollection.createIndex({ tenantId: 1 });
  await auditCollection.createIndex({ tenantId: 1, occurredAt: -1 });

  const tenants = await tenantsCollection.find({}).toArray();
  for (const t of tenants) {
    tenantDocs.set(t._id, t);
    tenantCaches.set(t._id, {});
  }
  const rows = await stateCollection.find({}, { projection: { tenantId: 1, key: 1, value: 1 } }).toArray();
  for (const row of rows) {
    if (!row.tenantId || !row.key) continue;
    if (!tenantCaches.has(row.tenantId)) tenantCaches.set(row.tenantId, {});
    tenantCaches.get(row.tenantId)[row.key] = row.value;
  }
}

const readData = (tenantId) => ({ ...(tenantCaches.get(tenantId) || {}) });
const getTenant = (tenantId) => tenantDocs.get(tenantId) || null;

async function writeAppDataBatch(tenantId, entries, { deleteKeys = [], audit = null, replace = false } = {}) {
  if (!tenantId) throw new Error('Identifiant de boutique manquant.');
  for (const value of Object.values(entries)) {
    if (Buffer.byteLength(value, 'utf8') > 12 * 1024 * 1024) {
      throw new Error('Cette donnée est trop volumineuse pour un document MongoDB.');
    }
  }
  const session = mongoClient.startSession();
  try {
    await session.withTransaction(async () => {
      if (replace) await stateCollection.deleteMany({ tenantId }, { session });
      for (const [key, value] of Object.entries(entries)) {
        await stateCollection.updateOne(
          { _id: `${tenantId}:${key}` },
          { $set: { tenantId, key, value } },
          { upsert: true, session }
        );
      }
      for (const key of deleteKeys) {
        await stateCollection.deleteOne({ _id: `${tenantId}:${key}` }, { session });
      }
      if (audit) {
        await auditCollection.insertOne({ ...audit, tenantId, occurredAt: new Date().toISOString() }, { session });
      }
    });
  } finally {
    await session.endSession();
  }
  const cache = tenantCaches.get(tenantId) || {};
  if (replace) {
    tenantCaches.set(tenantId, { ...entries });
  } else {
    for (const [key, value] of Object.entries(entries)) cache[key] = value;
    for (const key of deleteKeys) delete cache[key];
    tenantCaches.set(tenantId, cache);
  }
}

const writeAppData = (tenantId, key, value, options = {}) => writeAppDataBatch(tenantId, { [key]: value }, options);
const deleteAppData = (tenantId, key, options = {}) => writeAppDataBatch(tenantId, {}, { ...options, deleteKeys: [key] });

function storedUsers(tenantId) {
  try {
    const users = JSON.parse(readData(tenantId).helpstoreUsers || '[]');
    return Array.isArray(users) ? users : [];
  } catch {
    return [];
  }
}

function primaryAdmin(users) {
  return users.find(user => user.role === 'Administrateur' && user.isPrimaryAdmin === true) || users.find(user => user.role === 'Administrateur') || null;
}

function publicUsers(tenantId) {
  const users = storedUsers(tenantId);
  const principal = primaryAdmin(users);
  return users.map(({ username, role }) => ({ username, role, isPrimaryAdmin: username === principal?.username }));
}

function scopedData(tenantId, data, user) {
  const result = { ...data };
  if (user.role === 'Caissier') {
    const now = new Date();
    const today = [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-');
    try {
      result.helpstoreSales = JSON.stringify(JSON.parse(result.helpstoreSales || '[]').filter(sale => {
        const date = new Date(sale.date);
        return Number.isFinite(date.getTime()) && [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-') === today;
      }));
    } catch {
      result.helpstoreSales = '[]';
    }
    delete result.helpstoreExpenses;
    delete result.helpstoreUsers;
  } else if (result.helpstoreUsers) {
    result.helpstoreUsers = JSON.stringify(publicUsers(tenantId));
  }
  return result;
}

function validateDataValue(key, value) {
  if (['helpstoreProducts', 'helpstoreServices', 'helpstoreSales', 'helpstoreExpenses', 'helpstoreCategories', 'helpstoreUsers'].includes(key) && !Array.isArray(value)) {
    throw new Error('Le format de ' + key + ' est invalide.');
  }
  if (['helpstoreProducts', 'helpstoreServices'].includes(key)) {
    if (value.length > 20000) throw new Error('Le catalogue est trop volumineux.');
    const ids = new Set();
    for (const row of value) {
      const id = String(row?.id ?? ''), price = Number(row?.price), vat = Number(row?.vat ?? 16);
      if (!id || !String(row?.name || '').trim() || String(row.name).length > 160 || !Number.isFinite(price) || price <= 0 || !Number.isFinite(vat) || vat < 0 || vat > 100 || ids.has(id)) {
        throw new Error('Un article du catalogue contient des données invalides.');
      }
      ids.add(id);
    }
  }
  if (key === 'helpstoreInventory') {
    if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length > 20000) throw new Error('Le format du stock est invalide.');
    for (const row of Object.values(value)) {
      const quantity = row?.quantity;
      if (quantity !== null && quantity !== undefined && quantity !== '' && (!Number.isFinite(Number(quantity)) || Number(quantity) < 0)) {
        throw new Error('Une quantité de stock est invalide.');
      }
    }
  }
  if (key === 'helpstoreExpenses') {
    if (value.length > 100000) throw new Error('La liste des dépenses est trop volumineuse.');
    for (const row of value) {
      if (!row || !Number.isFinite(Number(row.amount)) || Number(row.amount) <= 0 || !['FC', 'USD'].includes(row.currency) || !String(row.description || '').trim()) {
        throw new Error('Une dépense contient des données invalides.');
      }
    }
  }
  if (key === 'helpstoreCategories' && value.some(item => typeof item !== 'string' || !item.trim() || item.length > 80)) {
    throw new Error('Une catégorie est invalide.');
  }
  if (key === 'helpstoreConfig') {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('La configuration est invalide.');
    if (value.exchangeRate !== undefined && (!Number.isFinite(Number(value.exchangeRate)) || Number(value.exchangeRate) <= 0 || Number(value.exchangeRate) > 100000000)) throw new Error('Le taux de change est invalide.');
    if (value.currency !== undefined && !['FC', 'USD'].includes(value.currency)) throw new Error('La monnaie par défaut est invalide.');
    if (value.currencies !== undefined && (!Array.isArray(value.currencies) || !value.currencies.length || value.currencies.some(currency => !['FC', 'USD'].includes(currency)))) throw new Error('Les monnaies autorisées sont invalides.');
  }
  if (key === 'helpstoreSales' && value.length > 200000) throw new Error('L’historique des ventes est trop volumineux.');
  return value;
}

function normalizeUsers(tenantId, value) {
  if (!Array.isArray(value) || value.length > 100) throw new Error('invalid_users');
  const names = new Set(), pins = new Set(), previousUsers = storedUsers(tenantId), previousPrimary = primaryAdmin(previousUsers);
  const normalized = value.map(user => {
    const username = String(user?.username || '').trim().slice(0, 50), role = USER_ROLES.has(user?.role) ? user.role : 'Caissier';
    if (username.length < 2 || names.has(username.toLowerCase())) throw new Error('invalid_users');
    names.add(username.toLowerCase());
    if (user.pinHash && user.salt && /^[a-f0-9]{128}$/i.test(user.pinHash) && /^[a-f0-9]{32}$/i.test(user.salt)) {
      if (username.toLowerCase() === 'admin' && role !== 'Administrateur') throw new Error('invalid_users');
      return { username, role, pinHash: user.pinHash.toLowerCase(), salt: user.salt.toLowerCase() };
    }
    const previous = previousUsers.find(row => row.username.toLowerCase() === username.toLowerCase());
    if (user.pin === undefined && previous?.pinHash && previous.salt) return { username, role, pinHash: previous.pinHash, salt: previous.salt };
    if (username.toLowerCase() === 'admin') throw new Error('invalid_users');
    if (!/^\d{4,12}$/.test(String(user.pin || '')) || pins.has(String(user.pin))) throw new Error('invalid_users');
    const pin = String(user.pin);
    pins.add(pin);
    for (const row of previousUsers) {
      if (row.username.toLowerCase() === username.toLowerCase() || !row.pinHash || !row.salt) continue;
      const probe = crypto.scryptSync(pin, row.salt, 64);
      if (crypto.timingSafeEqual(probe, Buffer.from(row.pinHash, 'hex'))) throw new Error('duplicate_pin');
    }
    const salt = crypto.randomBytes(16).toString('hex');
    return { username, role, pinHash: crypto.scryptSync(pin, salt, 64).toString('hex'), salt };
  });
  if (!normalized.some(user => user.role === 'Administrateur')) throw new Error('Au moins un compte administrateur doit être conservé.');
  for (const previous of previousUsers.filter(user => user.role === 'Administrateur')) {
    if (!normalized.some(user => user.username.toLowerCase() === previous.username.toLowerCase() && user.role === 'Administrateur')) {
      throw new Error('Un compte administrateur ne peut pas être supprimé ou rétrogradé.');
    }
  }
  const principal = previousPrimary ? normalized.find(user => user.username.toLowerCase() === previousPrimary.username.toLowerCase()) : normalized.find(user => user.role === 'Administrateur');
  if (!principal || principal.role !== 'Administrateur') throw new Error('Le compte administrateur principal ne peut pas être remplacé.');
  if (previousPrimary && (principal.pinHash !== previousPrimary.pinHash || principal.salt !== previousPrimary.salt)) throw new Error('Le PIN du compte administrateur principal ne peut pas être modifié.');
  for (const user of normalized) user.isPrimaryAdmin = user === principal;
  return normalized;
}

function parseCookies(header = '') {
  const result = {};
  for (const part of header.split(';').map(v => v.trim()).filter(Boolean)) {
    const i = part.indexOf('=');
    if (i < 1) continue;
    try { result[part.slice(0, i)] = decodeURIComponent(part.slice(i + 1)); } catch {}
  }
  return result;
}

function sign(payload) {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const mac = crypto.createHmac('sha256', sessionSecret).update(body).digest('base64url');
  return body + '.' + mac;
}

function verifyToken(token) {
  if (!token) return null;
  const [body, signature] = token.split('.');
  if (!body || !signature) return null;
  const expected = crypto.createHmac('sha256', sessionSecret).update(body).digest();
  let actual;
  try { actual = Buffer.from(signature, 'base64url'); } catch { return null; }
  if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!payload.exp || Date.now() >= payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

function isTenantExpired(tenant) {
  if (!tenant || !tenant.subscriptionEnd) return false;
  const endMs = Date.parse(tenant.subscriptionEnd.length === 10 ? tenant.subscriptionEnd + 'T23:59:59.999Z' : tenant.subscriptionEnd);
  return Number.isFinite(endMs) && Date.now() > endMs;
}

function validSuperAdmin(req) {
  const session = verifyToken(parseCookies(req.headers.cookie).hs_superadmin);
  return !!(session && session.superadmin === true);
}

function validPosSession(req) {
  const session = verifyToken(parseCookies(req.headers.cookie).hs_user);
  if (!session || !session.tenantId || !session.username) return null;
  const tenant = getTenant(session.tenantId);
  if (!tenant || tenant.status === 'suspended' || isTenantExpired(tenant)) return null;
  const user = storedUsers(session.tenantId).find(row => row.username === session.username);
  if (!user) return null;
  return { ...user, tenantId: session.tenantId, tenantName: tenant.name, tenantEmail: tenant.ownerEmail, tenantSlug: tenant.slug, plan: tenant.plan };
}

function getActiveTenantId(req) {
  const session = validPosSession(req);
  if (session) return session.tenantId;
  const tenantCookie = parseCookies(req.headers.cookie).hs_tenant;
  if (tenantCookie && tenantDocs.has(tenantCookie)) return tenantCookie;
  return null;
}

function cookie(name, value, maxAge) {
  return name + '=' + encodeURIComponent(value) + '; HttpOnly; SameSite=Strict; Path=/; Max-Age=' + maxAge + (SECURE_COOKIE ? '; Secure' : '');
}

function send(res, status, body, headers = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', ...headers });
  res.end(JSON.stringify(body));
}

function safeHeaders(res, type) {
  res.setHeader('Content-Type', type);
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'");
}

const attempts = new Map();
function rateLimited(ip) {
  const now = Date.now(), entry = attempts.get(ip) || { start: now, count: 0 };
  if (now - entry.start > 10 * 60 * 1000) { entry.start = now; entry.count = 0; }
  entry.count++;
  attempts.set(ip, entry);
  return entry.count > 12;
}

async function readBody(req) {
  let raw = '';
  for await (const chunk of req) { raw += chunk; if (raw.length > 8192) throw new Error('too_large'); }
  return JSON.parse(raw || '{}');
}

async function readLargeBody(req, limit = 2 * 1024 * 1024) {
  let raw = '';
  for await (const chunk of req) { raw += chunk; if (raw.length > limit) throw new Error('too_large'); }
  return JSON.parse(raw || '{}');
}

async function createBackup(tenantId) {
  const dir = path.join(BACKUP_DIR, tenantId);
  fs.mkdirSync(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const file = path.join(dir, 'helpstore-' + stamp + '.json');
  fs.writeFileSync(file, JSON.stringify({ format: 'helpstore-mongodb-backup', version: 1, tenantId, createdAt: new Date().toISOString(), data: readData(tenantId) }, null, 2), { flag: 'wx', mode: 0o600 });
  const backups = fs.readdirSync(dir).filter(name => /^helpstore-.*\.json$/.test(name)).sort().reverse();
  for (const stale of backups.slice(14)) fs.rmSync(path.join(dir, stale), { force: true });
  return file;
}

const handler = async (req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1:' + PORT);
  if (req.url.startsWith('/api/') && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) && req.headers.origin) {
    try { if (new URL(req.headers.origin).host !== req.headers.host) return send(res, 403, { error: 'Origine de requête refusée.' }); }
    catch { return send(res, 403, { error: 'Origine de requête invalide.' }); }
  }

  if (req.method === 'GET' && url.pathname === '/healthz') {
    try {
      await mongoClient.db(MONGODB_DB).command({ ping: 1 });
      return send(res, 200, { status: 'ok', mongodb: true, saas: true, tenants: tenantDocs.size, version: require('./package.json').version });
    } catch {
      return send(res, 503, { status: 'error', mongodb: false });
    }
  }

  if (req.method === 'GET' && url.pathname === '/') {
    const session = validPosSession(req);
    if (session) {
      res.writeHead(302, { Location: '/pulse-pos.html', 'Cache-Control': 'no-store' });
      return res.end();
    }
    const activeTenant = getActiveTenantId(req);
    if (activeTenant) {
      res.writeHead(302, { Location: '/pulse-login-touch.html', 'Cache-Control': 'no-store' });
      return res.end();
    }
    res.writeHead(302, { Location: '/first-login.html', 'Cache-Control': 'no-store' });
    return res.end();
  }

  // --- SUPERADMIN ROUTES ---
  if (url.pathname.startsWith('/api/superadmin/')) {
    if (req.method === 'POST' && url.pathname === '/api/superadmin/login') {
      if (rateLimited('superadmin:' + req.socket.remoteAddress)) return send(res, 429, { error: 'Trop de tentatives. Réessayez plus tard.' });
      let data;
      try { data = await readBody(req); } catch { return send(res, 400, { error: 'Requête invalide.' }); }
      const key = String(data.key || '');
      const a = Buffer.from(key), b = Buffer.from(SAAS_ADMIN_KEY);
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return send(res, 403, { error: 'Clé Super-Admin incorrecte.' });
      const exp = Date.now() + 8 * 60 * 60 * 1000;
      const token = sign({ superadmin: true, exp });
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Set-Cookie': cookie('hs_superadmin', token, Math.floor((exp - Date.now()) / 1000)) });
      return res.end(JSON.stringify({ ok: true }));
    }
    if (req.method === 'POST' && url.pathname === '/api/superadmin/logout') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Set-Cookie': cookie('hs_superadmin', '', 0) });
      return res.end('{"ok":true}');
    }
    if (!validSuperAdmin(req)) return send(res, 401, { error: 'Accès Super-Admin requis.' });

    if (req.method === 'GET' && url.pathname === '/api/superadmin/tenants') {
      const list = [...tenantDocs.values()].map(t => ({
        id: t._id,
        name: t.name,
        slug: t.slug,
        ownerEmail: t.ownerEmail,
        plan: t.plan,
        status: t.status,
        subscriptionStart: t.subscriptionStart || t.createdAt?.slice(0, 10) || '',
        subscriptionEnd: t.subscriptionEnd || '',
        expired: isTenantExpired(t),
        createdAt: t.createdAt
      }));
      return send(res, 200, { tenants: list, plans: Object.values(PLANS) });
    }

    if (req.method === 'POST' && url.pathname === '/api/superadmin/tenants') {
      let data;
      try { data = await readBody(req); } catch { return send(res, 400, { error: 'Requête invalide.' }); }
      const storeName = String(data.storeName || '').trim().slice(0, 80);
      const email = String(data.email || '').trim().toLowerCase();
      const password = String(data.password || '');
      const adminPin = String(data.adminPin || '1234');
      const planId = PLANS[data.plan] ? data.plan : 'starter';
      const subscriptionStart = String(data.subscriptionStart || new Date().toISOString().slice(0, 10)).slice(0, 10);
      const subscriptionEnd = String(data.subscriptionEnd || '').slice(0, 10);

      if (storeName.length < 2) return send(res, 400, { error: 'Le nom de l’entreprise doit contenir au moins 2 caractères.' });
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return send(res, 400, { error: 'Adresse e-mail invalide.' });
      if (password.length < 6) return send(res, 400, { error: 'Le mot de passe doit contenir au moins 6 caractères.' });
      if (!/^\d{4,12}$/.test(adminPin)) return send(res, 400, { error: 'Le code PIN administrateur doit contenir de 4 à 12 chiffres.' });

      const existing = await tenantsCollection.findOne({ ownerEmail: email });
      if (existing) return send(res, 409, { error: 'Un compte entreprise existe déjà avec cet e-mail.' });

      const tenantId = 't_' + crypto.randomBytes(6).toString('hex');
      let slug = slugify(storeName);
      if (await tenantsCollection.findOne({ slug })) slug = slug + '-' + crypto.randomBytes(2).toString('hex');

      const { salt: pwSalt, hash: pwHash } = hashPassword(password);
      const now = new Date().toISOString();
      const tenantDoc = {
        _id: tenantId,
        name: storeName,
        slug,
        ownerEmail: email,
        passwordHash: pwHash,
        passwordSalt: pwSalt,
        plan: planId,
        status: 'active',
        subscriptionStart,
        subscriptionEnd,
        createdAt: now,
        updatedAt: now
      };

      await tenantsCollection.insertOne(tenantDoc);
      tenantDocs.set(tenantId, tenantDoc);
      tenantCaches.set(tenantId, {});

      const pinSalt = crypto.randomBytes(16).toString('hex');
      const adminUser = {
        username: 'admin',
        role: 'Administrateur',
        isPrimaryAdmin: true,
        salt: pinSalt,
        pinHash: crypto.scryptSync(adminPin, pinSalt, 64).toString('hex')
      };
      const defaultConfig = { storeName, currency: 'FC', currencies: ['FC', 'USD'], exchangeRate: 2800 };

      await writeAppDataBatch(tenantId, {
        helpstoreUsers: JSON.stringify([adminUser]),
        helpstoreConfig: JSON.stringify(defaultConfig),
        helpstoreProducts: '[]',
        helpstoreServices: '[]',
        helpstoreInventory: '{}',
        helpstoreSales: '[]',
        helpstoreExpenses: '[]',
        helpstoreCategories: '[]'
      }, { audit: { event: 'tenant_created_by_superadmin', actor: 'superadmin', entityId: tenantId } });

      return send(res, 201, { ok: true, tenant: { id: tenantId, name: storeName, slug, plan: planId, subscriptionStart, subscriptionEnd } });
    }

    if (req.method === 'PATCH' && url.pathname === '/api/superadmin/tenants') {
      let data;
      try { data = await readBody(req); } catch { return send(res, 400, { error: 'Requête invalide.' }); }
      const tenantId = String(data.tenantId || '');
      const doc = getTenant(tenantId);
      if (!doc) return send(res, 404, { error: 'Entreprise introuvable.' });

      const updates = { updatedAt: new Date().toISOString() };
      if (data.storeName !== undefined) {
        const storeName = String(data.storeName || '').trim().slice(0, 80);
        if (storeName.length < 2) return send(res, 400, { error: 'Le nom de l’entreprise doit contenir au moins 2 caractères.' });
        updates.name = storeName;
      }
      if (data.email !== undefined) {
        const email = String(data.email || '').trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return send(res, 400, { error: 'Adresse e-mail invalide.' });
        if (email !== doc.ownerEmail && await tenantsCollection.findOne({ ownerEmail: email })) {
          return send(res, 409, { error: 'Cet e-mail est déjà utilisé par une autre entreprise.' });
        }
        updates.ownerEmail = email;
      }
      if (data.password) {
        const pw = String(data.password);
        if (pw.length < 6) return send(res, 400, { error: 'Le mot de passe doit contenir au moins 6 caractères.' });
        const { salt: pwSalt, hash: pwHash } = hashPassword(pw);
        updates.passwordSalt = pwSalt;
        updates.passwordHash = pwHash;
      }
      if (data.plan && PLANS[data.plan]) updates.plan = data.plan;
      if (data.status && ['active', 'suspended'].includes(data.status)) updates.status = data.status;
      if (data.subscriptionStart !== undefined) updates.subscriptionStart = String(data.subscriptionStart).slice(0, 10);
      if (data.subscriptionEnd !== undefined) updates.subscriptionEnd = String(data.subscriptionEnd).slice(0, 10);

      if (data.adminPin) {
        const adminPin = String(data.adminPin);
        if (!/^\d{4,12}$/.test(adminPin)) return send(res, 400, { error: 'Le code PIN administrateur doit contenir de 4 à 12 chiffres.' });
        const users = storedUsers(tenantId).map(u => ({ ...u }));
        const adminIdx = users.findIndex(u => u.role === 'Administrateur' && u.isPrimaryAdmin) !== -1
          ? users.findIndex(u => u.role === 'Administrateur' && u.isPrimaryAdmin)
          : users.findIndex(u => u.role === 'Administrateur');
        if (adminIdx >= 0) {
          const pinSalt = crypto.randomBytes(16).toString('hex');
          users[adminIdx].salt = pinSalt;
          users[adminIdx].pinHash = crypto.scryptSync(adminPin, pinSalt, 64).toString('hex');
          await writeAppData(tenantId, 'helpstoreUsers', JSON.stringify(users));
        }
      }

      await tenantsCollection.updateOne({ _id: tenantId }, { $set: updates });
      Object.assign(doc, updates);
      return send(res, 200, { ok: true });
    }

    if (req.method === 'DELETE' && url.pathname === '/api/superadmin/tenants') {
      const tenantId = String(url.searchParams.get('tenantId') || '');
      if (!getTenant(tenantId)) return send(res, 404, { error: 'Entreprise introuvable.' });
      await tenantsCollection.deleteOne({ _id: tenantId });
      await stateCollection.deleteMany({ tenantId });
      await auditCollection.deleteMany({ tenantId });
      tenantDocs.delete(tenantId);
      tenantCaches.delete(tenantId);
      return send(res, 200, { ok: true });
    }

    if (req.method === 'GET' && url.pathname === '/api/superadmin/ticket-config') {
      const tenantId = String(url.searchParams.get('tenantId') || '');
      if (!getTenant(tenantId)) return send(res, 404, { error: 'Entreprise introuvable.' });
      let cfg = {};
      try { cfg = JSON.parse(readData(tenantId).helpstoreConfig || '{}'); } catch {}
      return send(res, 200, { config: cfg });
    }

    if (req.method === 'POST' && url.pathname === '/api/superadmin/ticket-config') {
      let data;
      try { data = await readBody(req); } catch { return send(res, 400, { error: 'Requête invalide.' }); }
      const tenantId = String(data.tenantId || '');
      const doc = getTenant(tenantId);
      if (!doc) return send(res, 404, { error: 'Entreprise introuvable.' });
      let cfg = {};
      try { cfg = JSON.parse(readData(tenantId).helpstoreConfig || '{}'); } catch {}
      const storeName = String(data.storeName || doc.name).trim().slice(0, 80);
      const storePhone = String(data.storePhone || '').trim().slice(0, 40);
      const storeAddress = String(data.storeAddress || '').trim().slice(0, 160);
      const storeNif = String(data.storeNif || '').trim().slice(0, 60);
      const receiptHeader = String(data.receiptHeader || '').trim().slice(0, 200);
      const receiptFooter = String(data.receiptFooter || '').trim().slice(0, 200);
      const paperWidth = ['58mm', '80mm'].includes(data.paperWidth) ? data.paperWidth : '80mm';
      const updated = {
        ...cfg,
        storeName,
        storePhone,
        storeAddress,
        storeNif,
        receiptHeader,
        receiptFooter,
        paperWidth,
        seller: {
          ...(cfg.seller || {}),
          name: storeName,
          phone: storePhone,
          address: storeAddress,
          nif: storeNif
        },
        ticket: {
          ...(cfg.ticket || {}),
          companyName: storeName,
          paperWidth: paperWidth === '58mm' ? '58' : '80',
          footer: receiptFooter
        }
      };
      await writeAppData(tenantId, 'helpstoreConfig', JSON.stringify(updated), { audit: { event: 'ticket_config_updated', actor: 'superadmin', entityId: tenantId } });
      return send(res, 200, { ok: true, config: updated });
    }

    return send(res, 404, { error: 'Route Super-Admin inconnue.' });
  }

  // --- SAAS ROUTES ---
  if (url.pathname.startsWith('/api/saas/')) {
    if (req.method === 'POST' && url.pathname === '/api/saas/signup') {
      return send(res, 403, { error: 'La création de compte est gérée par l’administrateur.' });
    }

    if (req.method === 'POST' && url.pathname === '/api/saas/login') {
      if (rateLimited('saas_login:' + req.socket.remoteAddress)) return send(res, 429, { error: 'Trop de tentatives. Réessayez plus tard.' });
      let data;
      try { data = await readBody(req); } catch { return send(res, 400, { error: 'Requête invalide.' }); }
      const email = String(data.email || '').trim().toLowerCase();
      const password = String(data.password || '');
      const tenant = await tenantsCollection.findOne({ ownerEmail: email });
      if (!tenant || !verifyPassword(password, tenant.passwordSalt, tenant.passwordHash)) {
        return send(res, 403, { error: 'E-mail ou mot de passe incorrect.' });
      }
      if (tenant.status === 'suspended') return send(res, 403, { error: 'Ce compte boutique est suspendu.' });
      if (isTenantExpired(tenant)) return send(res, 403, { error: 'L’abonnement de cette boutique a expiré. Contactez l’administrateur.' });

      const exp = Date.now() + 8 * 60 * 60 * 1000;
      const token = sign({ tenantId: tenant._id, username: 'admin', exp });
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'Set-Cookie': [
          cookie('hs_user', token, Math.floor((exp - Date.now()) / 1000)),
          cookie('hs_tenant', tenant._id, 30 * 24 * 3600)
        ]
      });
      return res.end(JSON.stringify({ ok: true, tenant: { id: tenant._id, name: tenant.name, slug: tenant.slug, plan: tenant.plan } }));
    }

    if (req.method === 'POST' && url.pathname === '/api/saas/select-tenant') {
      let data;
      try { data = await readBody(req); } catch { return send(res, 400, { error: 'Requête invalide.' }); }
      const identifier = String(data.identifier || '').trim().toLowerCase();
      const tenant = await tenantsCollection.findOne({ $or: [{ ownerEmail: identifier }, { slug: identifier }] });
      if (!tenant) return send(res, 404, { error: 'Boutique introuvable.' });
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'Set-Cookie': cookie('hs_tenant', tenant._id, 30 * 24 * 3600)
      });
      return res.end(JSON.stringify({ ok: true, tenant: { id: tenant._id, name: tenant.name, slug: tenant.slug } }));
    }

    if (req.method === 'GET' && url.pathname === '/api/saas/tenant') {
      const session = validPosSession(req);
      if (!session) return send(res, 401, { error: 'Connexion requise.' });
      const tenant = getTenant(session.tenantId);
      const plan = getPlan(tenant.plan);
      const data = readData(session.tenantId);
      let productsCount = 0;
      try { productsCount = JSON.parse(data.helpstoreProducts || '[]').length; } catch {}
      const usersCount = storedUsers(session.tenantId).length;
      return send(res, 200, {
        tenant: {
          id: tenant._id,
          name: tenant.name,
          slug: tenant.slug,
          ownerEmail: tenant.ownerEmail,
          plan: plan.id,
          planName: plan.name,
          status: tenant.status,
          limits: { maxUsers: plan.maxUsers, maxProducts: plan.maxProducts },
          usage: { users: usersCount, products: productsCount }
        },
        plans: Object.values(PLANS)
      });
    }

    return send(res, 404, { error: 'Route SaaS inconnue.' });
  }

  // --- USER ROUTES (TENANT-SCOPED) ---
  if (url.pathname.startsWith('/api/user/')) {
    const signedUser = validPosSession(req);
    const activeTenantId = getActiveTenantId(req);

    if (req.method === 'GET' && url.pathname === '/api/user/status') {
      const tenant = activeTenantId ? getTenant(activeTenantId) : null;
      return send(res, 200, {
        authenticated: !!signedUser,
        tenantSelected: !!tenant,
        tenantName: tenant?.name || null,
        setupRequired: tenant ? storedUsers(tenant._id).length === 0 : false,
        user: signedUser ? { username: signedUser.username, role: signedUser.role } : null
      });
    }

    if (req.method === 'POST' && url.pathname === '/api/user/account') {
      if (!signedUser) return send(res, 401, { error: 'Connexion utilisateur requise.' });
      if (signedUser.role !== 'Administrateur') return send(res, 403, { error: 'Action réservée à l’administrateur.' });
      const tenantId = signedUser.tenantId;
      let data;
      try { data = await readBody(req); } catch { return send(res, 400, { error: 'Requête invalide.' }); }
      const users = storedUsers(tenantId).map(user => ({ ...user }));
      const index = users.findIndex(user => user.username === String(data.username || ''));
      if (index < 0) return send(res, 404, { error: 'Compte introuvable.' });
      const target = users[index], principal = primaryAdmin(users), isPrimary = target === principal;

      if (data.action === 'delete') {
        if (isPrimary) return send(res, 403, { error: 'Le compte administrateur principal ne peut pas être supprimé.' });
        if (target.role === 'Administrateur') return send(res, 403, { error: 'Un compte administrateur ne peut pas être supprimé.' });
        users.splice(index, 1);
      } else if (data.action === 'update') {
        const username = String(data.newUsername || '').trim().slice(0, 50), role = String(data.role || '');
        if (isPrimary && (username !== target.username || role !== 'Administrateur')) return send(res, 403, { error: 'Le nom et le rôle du compte administrateur principal sont verrouillés.' });
        if (username.length < 2) return send(res, 400, { error: 'Le nom doit contenir au moins 2 caractères.' });
        if (!USER_ROLES.has(role)) return send(res, 400, { error: 'Rôle invalide.' });
        if (target.role === 'Administrateur' && role !== 'Administrateur') return send(res, 403, { error: 'Le rôle du compte administrateur est protégé.' });
        if (target.role !== 'Administrateur' && role === 'Administrateur') return send(res, 400, { error: 'Le rôle Administrateur ne peut pas être attribué depuis Configuration.' });
        if (users.some((user, i) => i !== index && user.username.toLowerCase() === username.toLowerCase())) return send(res, 409, { error: 'Ce nom d’utilisateur existe déjà.' });
        const pin = data.pin === undefined ? '' : String(data.pin);
        if (pin && !/^\d{4,12}$/.test(pin)) return send(res, 400, { error: 'Le code PIN doit contenir de 4 à 12 chiffres.' });
        if (username.toLowerCase() !== target.username.toLowerCase() && !pin) return send(res, 400, { error: 'Un nouveau code PIN est requis pour changer le nom.' });
        if (isPrimary) {
          if (!pin) return send(res, 400, { error: 'Saisissez le nouveau PIN administrateur.' });
          const currentPin = String(data.currentPin || '');
          if (!/^\d{4,12}$/.test(currentPin)) return send(res, 400, { error: 'Retapez l’ancien code PIN administrateur.' });
          const actual = crypto.scryptSync(currentPin, target.salt, 64), expected = Buffer.from(target.pinHash, 'hex');
          if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) return send(res, 403, { error: 'L’ancien code PIN administrateur est incorrect.' });
        }
        if (pin) {
          for (let i = 0; i < users.length; i++) {
            if (i === index || !users[i].salt || !users[i].pinHash) continue;
            const probe = crypto.scryptSync(pin, users[i].salt, 64), expected = Buffer.from(users[i].pinHash, 'hex');
            if (probe.length === expected.length && crypto.timingSafeEqual(probe, expected)) return send(res, 409, { error: 'Ce code PIN est déjà utilisé.' });
          }
          const salt = crypto.randomBytes(16).toString('hex');
          target.pinHash = crypto.scryptSync(pin, salt, 64).toString('hex');
          target.salt = salt;
        }
        target.username = username;
        target.role = role;
      } else {
        return send(res, 400, { error: 'Action de compte inconnue.' });
      }
      if (!users.some(user => user.role === 'Administrateur')) return send(res, 400, { error: 'Conservez au moins un compte administrateur.' });
      try {
        await writeAppData(tenantId, 'helpstoreUsers', JSON.stringify(users), { audit: { event: data.action === 'delete' ? 'user_deleted' : 'user_updated', actor: signedUser.username, entityId: target.username } });
      } catch (error) {
        return send(res, 400, { error: error.message || 'Modification du compte impossible.' });
      }
      const updated = users.find(user => user.username === String(data.newUsername || ''));
      return send(res, 200, { ok: true, user: updated ? { username: updated.username, role: updated.role } : null, users: publicUsers(tenantId) });
    }

    if (req.method === 'POST' && url.pathname === '/api/user/login') {
      if (!activeTenantId) return send(res, 400, { error: 'Aucune boutique sélectionnée. Connectez-vous via votre compte SaaS.' });
      const activeTenant = getTenant(activeTenantId);
      if (!activeTenant || activeTenant.status === 'suspended') return send(res, 403, { error: 'Ce compte boutique est suspendu.' });
      if (isTenantExpired(activeTenant)) return send(res, 403, { error: 'L’abonnement de cette boutique a expiré. Contactez l’administrateur.' });
      if (rateLimited('pin:' + req.socket.remoteAddress)) return send(res, 429, { error: 'Trop de tentatives. Réessayez dans dix minutes.' });
      let data;
      try { data = await readBody(req); } catch { return send(res, 400, { error: 'Requête invalide.' }); }
      const pin = String(data.pin || '');
      if (!/^\d{4,12}$/.test(pin)) return send(res, 400, { error: 'Le code PIN doit contenir de 4 à 12 chiffres.' });
      const user = storedUsers(activeTenantId).find(row => {
        if (!row.salt || !row.pinHash) return false;
        const actual = crypto.scryptSync(pin, row.salt, 64), expected = Buffer.from(row.pinHash, 'hex');
        return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
      });
      if (!user) return send(res, 403, { error: 'Code incorrect.' });
      const exp = Date.now() + 8 * 60 * 60 * 1000, token = sign({ tenantId: activeTenantId, username: user.username, exp });
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Set-Cookie': cookie('hs_user', token, Math.floor((exp - Date.now()) / 1000)) });
      return res.end(JSON.stringify({ ok: true, user: { username: user.username, role: user.role } }));
    }

    if (req.method === 'POST' && url.pathname === '/api/user/logout') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Set-Cookie': cookie('hs_user', '', 0) });
      return res.end('{"ok":true}');
    }
    return send(res, 404, { error: 'Route utilisateur inconnue.' });
  }

  // --- SALES CHECKOUT (TENANT-SCOPED) ---
  if (req.method === 'POST' && url.pathname === '/api/sales/checkout') {
    const user = validPosSession(req);
    if (!user) return send(res, 401, { error: 'Connexion utilisateur requise.' });
    const tenantId = user.tenantId;
    let request;
    try { request = await readLargeBody(req); } catch { return send(res, 400, { error: 'Requête invalide ou trop volumineuse.' }); }
    const incoming = request.sale;
    if (!incoming || !/^V-[A-Za-z0-9-]{1,80}$/.test(String(incoming.id || '')) || !Array.isArray(incoming.items) || incoming.items.length < 1 || incoming.items.length > 200) {
      return send(res, 400, { error: 'Vente invalide.' });
    }
    try {
      const current = readData(tenantId), readKey = key => current[key] ? JSON.parse(current[key]) : null;
      let sales = readKey('helpstoreSales') || [], inventory = readKey('helpstoreInventory') || {}, products = readKey('helpstoreProducts') || [], services = readKey('helpstoreServices') || [], config = readKey('helpstoreConfig') || {};
      if (!Array.isArray(sales) || !Array.isArray(products) || !Array.isArray(services) || !inventory || typeof inventory !== 'object') throw new Error('Données POS invalides.');
      const prior = sales.find(sale => sale.id === incoming.id);
      if (prior) {
        const visibleSales = user.role === 'Caissier' ? JSON.parse(scopedData(tenantId, { helpstoreSales: JSON.stringify(sales) }, user).helpstoreSales) : sales;
        return send(res, 200, { ok: true, sale: prior, sales: visibleSales, inventory, idempotent: true });
      }
      if (!['Espèces', 'Carte bancaire', 'Virement / Mobile money'].includes(incoming.paymentMethod)) throw new Error('Mode de paiement invalide.');
      if (incoming.seller !== user.username) throw new Error('Vendeur invalide.');
      if (!['PP', 'PM', 'PC', 'PL', 'AO'].includes(incoming.customerType || 'PP')) throw new Error('Type de client invalide.');
      for (const field of ['customer', 'customerNif', 'customerAddress', 'customerPhone', 'customerEmail']) {
        if (String(incoming[field] || '').length > 300) throw new Error('Une information client est trop longue.');
      }
      const configRate = Number(config.exchangeRate) > 0 ? Number(config.exchangeRate) : 2300;
      const enabledCurrencies = Array.isArray(config.currencies) && config.currencies.length ? config.currencies : ['FC', 'USD'];
      if (!['FC', 'USD'].includes(incoming.paymentCurrency) || !enabledCurrencies.includes(incoming.paymentCurrency) || Number(incoming.exchangeRate) !== configRate) {
        throw new Error('La monnaie ou le taux a changé. Rechargez la caisse.');
      }
      let subtotal = 0, tax = 0;
      const itemRows = [], stockMovements = [];
      for (const line of incoming.items) {
        const quantity = Number(line.quantity);
        if (!Number.isInteger(quantity) || quantity < 1) throw new Error('Quantité invalide.');
        const catalog = line.type === 'product' ? products : line.type === 'service' ? services : null;
        const item = catalog?.find(row => String(row.id) === String(line.id));
        if (!item) throw new Error('Un article n’existe plus dans le catalogue.');
        const price = Number(item.price), vat = Number(item.vat ?? 16);
        if (!Number.isFinite(price) || price <= 0 || !Number.isFinite(vat) || vat < 0 || vat > 100) throw new Error('Prix ou TVA invalide dans le catalogue.');
        subtotal += price * quantity;
        tax += price * quantity * vat / 100;
        itemRows.push({ id: item.id, type: line.type, name: String(item.name || '').slice(0, 160), category: String(item.category || '').slice(0, 100), unitPrice: price, quantity, vat, taxGroup: String(item.taxGroup || 'À confirmer').slice(0, 40), durationMinutes: item.durationMinutes || null });
        if (line.type === 'product') {
          const id = String(item.id), record = inventory[id];
          if (record && record.quantity !== null && record.quantity !== undefined && record.quantity !== '') {
            const available = Number(record.quantity);
            if (!Number.isFinite(available) || available < quantity) throw new Error('Stock insuffisant pour ' + item.name + '.');
            inventory[id] = { ...record, quantity: available - quantity, updatedAt: new Date().toISOString() };
            stockMovements.push({ productId: item.id, quantity });
          }
        }
      }
      const discount = Number(incoming.discount) || 0;
      if (discount < 0 || discount > subtotal + tax) throw new Error('Remise invalide.');
      const total = Math.round(subtotal + tax - discount), amountPaid = Number(incoming.amountPaid);
      if (!Number.isFinite(amountPaid) || amountPaid + 0.001 < total || (incoming.paymentMethod !== 'Espèces' && Math.abs(amountPaid - total) > 0.01)) {
        throw new Error('Montant payé invalide.');
      }
      const sale = { ...incoming, id: String(incoming.id), status: 'sold', date: new Date().toISOString(), seller: user.username, currency: incoming.paymentCurrency, paymentCurrency: incoming.paymentCurrency, exchangeRate: configRate, amountPaid, change: Math.max(0, amountPaid - total), subtotal, tax, discount, total, stockMovements, items: itemRows };
      sales = [...sales, sale];
      await writeAppDataBatch(tenantId, { helpstoreSales: JSON.stringify(sales), helpstoreInventory: JSON.stringify(inventory) }, { audit: { event: 'sale_created', actor: user.username, entityId: sale.id } });
      const visibleSales = user.role === 'Caissier' ? JSON.parse(scopedData(tenantId, { helpstoreSales: JSON.stringify(sales) }, user).helpstoreSales) : sales;
      return send(res, 200, { ok: true, sale, sales: visibleSales, inventory });
    } catch (error) {
      return send(res, 422, { error: error.message || 'La vente a été refusée.' });
    }
  }

  // --- BACKUP & RESTORE (TENANT-SCOPED) ---
  if (url.pathname === '/api/backup' || url.pathname === '/api/backup/restore') {
    const user = validPosSession(req);
    if (!user) return send(res, 401, { error: 'Connexion utilisateur requise.' });
    if (user.role !== 'Administrateur') return send(res, 403, { error: 'Action réservée à l’administrateur.' });
    const tenantId = user.tenantId;
    const tenant = getTenant(tenantId);
    if (req.method === 'GET' && url.pathname === '/api/backup') {
      try {
        const file = await createBackup(tenantId);
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': fs.statSync(file).size, 'Content-Disposition': 'attachment; filename="' + path.basename(file) + '"', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
        return fs.createReadStream(file).pipe(res);
      } catch {
        return send(res, 500, { error: 'Impossible de créer la sauvegarde.' });
      }
    }
    if (req.method === 'POST' && url.pathname === '/api/backup/restore') {
      try {
        const snapshot = await readLargeBody(req, 128 * 1024 * 1024);
        if (snapshot.format !== 'helpstore-mongodb-backup' || snapshot.version !== 1 || !snapshot.data || typeof snapshot.data !== 'object' || Array.isArray(snapshot.data)) {
          throw new Error('Ce fichier ne contient pas une sauvegarde HelpStore JSON valide.');
        }
        const restored = {};
        for (const [key, raw] of Object.entries(snapshot.data)) {
          if (key === 'helpstoreLicenseActivations') continue;
          if (!DATA_KEYS.has(key)) throw new Error('La sauvegarde contient une clé inconnue.');
          const value = typeof raw === 'string' ? JSON.parse(raw) : raw;
          if (key === 'helpstoreUsers') restored[key] = JSON.stringify(normalizeUsers(tenantId, value));
          else restored[key] = JSON.stringify(validateDataValue(key, value, tenant));
        }
        await createBackup(tenantId);
        await writeAppDataBatch(tenantId, restored, { replace: true, audit: { event: 'restore', actor: user.username, entityId: 'json-backup' } });
        return send(res, 200, { ok: true, keys: Object.keys(restored).length });
      } catch (error) {
        return send(res, 400, { error: error.message || 'Restauration impossible.' });
      }
    }
    res.setHeader('Allow', url.pathname.endsWith('/restore') ? 'POST' : 'GET');
    return send(res, 405, { error: 'Méthode non autorisée.' });
  }

  // --- DATA RESET (TENANT-SCOPED) ---
  if (url.pathname === '/api/data/reset') {
    const user = validPosSession(req);
    if (!user) return send(res, 401, { error: 'Connexion utilisateur requise.' });
    if (user.role !== 'Administrateur') return send(res, 403, { error: 'Action réservée à l’administrateur.' });
    if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return send(res, 405, { error: 'Méthode non autorisée.' }); }
    try {
      await createBackup(user.tenantId);
      const resetData = { helpstoreProducts: '[]', helpstoreServices: '[]', helpstoreInventory: '{}', helpstoreSales: '[]', helpstoreExpenses: '[]', helpstoreCategories: '[]' };
      await writeAppDataBatch(user.tenantId, resetData, { audit: { event: 'test_data_reset', actor: user.username, entityId: 'production-reset' } });
      return send(res, 200, { ok: true, keys: Object.keys(resetData).length });
    } catch (error) {
      return send(res, 500, { error: error.message || 'Réinitialisation impossible.' });
    }
  }

  // --- GENERIC DATA API (TENANT-SCOPED) ---
  if (url.pathname === '/api/data') {
    const user = validPosSession(req);
    if (!user) return send(res, 401, { error: 'Connexion utilisateur requise.' });
    const tenantId = user.tenantId;
    const tenant = getTenant(tenantId);
    if (req.method === 'GET') {
      return send(res, 200, { data: scopedData(tenantId, readData(tenantId), user), hiddenKeys: user.role === 'Caissier' ? ['helpstoreExpenses', 'helpstoreUsers'] : [] });
    }
    if (req.method === 'POST' || req.method === 'DELETE') {
      let data;
      try { data = await readLargeBody(req); } catch { return send(res, 400, { error: 'Données invalides ou trop volumineuses.' }); }
      if (!DATA_KEYS.has(data.key)) return send(res, 400, { error: 'Clé de données non autorisée.' });
      if ((data.key === 'helpstoreUsers' && user.role !== 'Administrateur') || (data.key === 'helpstoreConfig' && !['Administrateur', 'Responsable'].includes(user.role))) {
        return send(res, 403, { error: 'Votre rôle ne permet pas cette modification.' });
      }
      if (user.role === 'Caissier' && ['helpstoreProducts', 'helpstoreServices', 'helpstoreInventory', 'helpstoreExpenses', 'helpstoreCategories'].includes(data.key)) {
        return send(res, 403, { error: 'Votre rôle ne permet pas cette modification.' });
      }
      if (req.method === 'DELETE') {
        if (data.key === 'helpstoreUsers') return send(res, 403, { error: 'Les comptes utilisateurs ne peuvent pas être supprimés en bloc.' });
        if (user.role === 'Caissier') return send(res, 403, { error: 'Votre rôle ne permet pas cette suppression.' });
        await deleteAppData(tenantId, data.key, { audit: { event: 'data_deleted', actor: user.username, entityId: data.key } });
        return send(res, 200, { ok: true });
      }
      if (typeof data.value !== 'string') return send(res, 400, { error: 'Valeur invalide.' });
      try {
        const value = JSON.parse(data.value);
        validateDataValue(data.key, value, tenant);
        if (data.key === 'helpstoreSales') {
          const snapshot = readData(tenantId), current = JSON.parse(snapshot.helpstoreSales || '[]');
          if (user.role === 'Caissier') {
            const byId = new Map(current.map(sale => [sale.id, sale]));
            for (const sale of value) {
              const saved = byId.get(sale.id);
              if (!saved || JSON.stringify([sale.id, sale.date, sale.total, sale.items, sale.amountPaid, sale.paymentMethod]) !== JSON.stringify([saved.id, saved.date, saved.total, saved.items, saved.amountPaid, saved.paymentMethod])) {
                return send(res, 403, { error: 'Les ventes sont enregistrées par la validation sécurisée de la caisse.' });
              }
            }
            return send(res, 200, { ok: true });
          }
          if (!Array.isArray(current)) throw new Error('invalid_sales');
          const byId = new Map(current.map(sale => [sale.id, sale]));
          let inventory = JSON.parse(snapshot.helpstoreInventory || '{}');
          const audits = [];
          for (const incoming of value) {
            const saved = byId.get(incoming.id);
            if (!saved) throw new Error('Les ventes doivent être créées depuis la caisse.');
            if (incoming.status === 'cancelled' && saved.status !== 'cancelled') {
              const reason = String(incoming.cancelReason || '').trim().slice(0, 300);
              if (!reason) throw new Error('Un motif est requis pour annuler une vente.');
              const cancelledAt = new Date().toISOString();
              byId.set(saved.id, { ...saved, status: 'cancelled', cancelReason: reason, cancelledAt });
              for (const movement of saved.stockMovements || []) {
                const id = String(movement.productId), record = inventory[id];
                if (record && record.quantity !== null && record.quantity !== undefined && record.quantity !== '') {
                  inventory[id] = { ...record, quantity: Number(record.quantity) + (Number(movement.quantity) || 0), updatedAt: cancelledAt };
                }
              }
              audits.push({ event: 'sale_cancelled', actor: user.username, entityId: String(saved.id), occurredAt: cancelledAt });
            }
            if (incoming.notesUpdatedAt && Date.parse(incoming.notesUpdatedAt) > Date.parse(saved.notesUpdatedAt || '1970-01-01T00:00:00.000Z')) {
              byId.set(saved.id, { ...byId.get(saved.id), notes: String(incoming.notes || '').slice(0, 500), notesUpdatedAt: new Date().toISOString() });
            }
          }
          const entries = { helpstoreSales: JSON.stringify([...byId.values()]) };
          if (snapshot.helpstoreInventory || Object.keys(inventory).length) entries.helpstoreInventory = JSON.stringify(inventory);
          await writeAppDataBatch(tenantId, entries);
          for (const audit of audits) await writeAppDataBatch(tenantId, {}, { audit });
          return send(res, 200, { ok: true });
        }
        if (user.role === 'Caissier' && data.key === 'helpstoreInventory') {
          const current = JSON.parse(readData(tenantId)[data.key] || '{}');
          if (JSON.stringify(value) !== JSON.stringify(current)) return send(res, 403, { error: 'Le stock est modifié par le serveur lors de chaque vente.' });
          return send(res, 200, { ok: true });
        }
        const stored = data.key === 'helpstoreUsers' ? JSON.stringify(normalizeUsers(tenantId, value)) : data.value;
        await writeAppData(tenantId, data.key, stored, { audit: { event: 'data_updated', actor: user.username, entityId: data.key } });
      } catch (error) {
        return send(res, 400, { error: error.message || 'La valeur doit être du JSON valide et respecter le schéma.' });
      }
      return send(res, 200, { ok: true });
    }
    res.setHeader('Allow', 'GET, POST, DELETE');
    return send(res, 405, { error: 'Méthode non autorisée.' });
  }

  // --- STATIC & APP PAGES ---
  const name = decodeURIComponent(url.pathname.slice(1));
  if (!PUBLIC_PAGES.has(name) && !APP_PAGES.has(name)) {
    res.writeHead(404);
    return res.end('Not found');
  }
  if (APP_PAGES.has(name) && name !== 'pulse-login-touch.html' && !validPosSession(req)) {
    res.writeHead(302, { Location: getActiveTenantId(req) ? '/pulse-login-touch.html' : '/saas-auth.html', 'Cache-Control': 'no-store' });
    return res.end();
  }
  if (MANAGER_PAGES.has(name) && validPosSession(req)?.role === 'Caissier') {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
    return res.end('Accès réservé au responsable de la boutique.');
  }
  if (name === 'pulse-login-touch.html' && validPosSession(req)) {
    res.writeHead(302, { Location: '/pulse-pos.html', 'Cache-Control': 'no-store' });
    return res.end();
  }

  let content;
  try { content = fs.readFileSync(path.join(ROOT, name)); }
  catch { res.writeHead(404); return res.end('Not found'); }

  if (name.endsWith('.html') && APP_PAGES.has(name)) {
    let bridge = '';
    if (name === 'pulse-login-touch.html') {
      bridge = `<script>window.HelpStoreStorageReady=(async()=>{try{const response=await fetch('/api/user/status',{cache:'no-store'});return response.ok?await response.json():null;}catch{return null;}})();</script>`;
    } else {
      const currentUser = validPosSession(req);
      const seedData = scopedData(currentUser.tenantId, readData(currentUser.tenantId), currentUser);
      const seed = JSON.stringify(seedData).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
      const hidden = currentUser.role === 'Caissier' ? ['helpstoreExpenses', 'helpstoreUsers'] : [];
      bridge = `<script>window.HelpStoreSeed=${seed};window.HelpStoreHiddenKeys=${JSON.stringify(hidden)};window.HelpStoreTenant=${JSON.stringify({ id: currentUser.tenantId, name: currentUser.tenantName, email: currentUser.tenantEmail, plan: currentUser.plan })};</script><script src="/storage-sync.js"></script>`;
    }
    content = Buffer.from(content.toString('utf8').replace(/<head\b[^>]*>/i, match => match + bridge));
  }

  const type = MIME[path.extname(name)] || 'application/octet-stream';
  safeHeaders(res, type);
  if (name.endsWith('.html')) content = Buffer.from(content.toString('utf8').replace(/<body\b([^>]*)\bhidden(?:="")?([^>]*)>/i, '<body$1$2>'));
  res.writeHead(200);
  res.end(content);
};

let apiQueue = Promise.resolve();
const requestHandler = (req, res) => {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive, nosnippet');
  const execute = () => handler(req, res).catch(error => {
    console.error('Erreur serveur:', error.message);
    if (!res.headersSent) send(res, 500, { error: 'Erreur interne du serveur.' });
    else res.destroy();
  });
  if (new URL(req.url, 'http://127.0.0.1').pathname.startsWith('/api/') || req.url.startsWith('/healthz')) {
    const pending = apiQueue.then(execute, execute);
    apiQueue = pending.catch(() => {});
    return pending;
  }
  return execute();
};

const loopbackServer = http.createServer(requestHandler);
loopbackServer.on('error', error => { console.error('Erreur écoute locale:', error.message); process.exitCode = 1; });
initializeMongo()
  .then(() => loopbackServer.listen(PORT, HOST, () => console.log('HelpStore SaaS écoute sur http://' + HOST + ':' + PORT + '/')))
  .catch(async error => { console.error('Connexion MongoDB impossible:', error.message); await mongoClient.close().catch(() => {}); process.exitCode = 1; });

module.exports = {
  close: () => new Promise(resolve => {
    const done = async () => { await mongoClient.close().catch(() => {}); resolve(); };
    if (!loopbackServer.listening) return done();
    loopbackServer.close(done);
  })
};
