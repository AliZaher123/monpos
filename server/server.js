"use strict";
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const os = require("node:os");
const {
  PLANS,
  getPlan,
  slugify,
  hashPassword,
  verifyPassword,
} = require("../saas-core");
const createDb = require("./db/postgres");
const routeHandlers = [
  require("./routs/superadmin"),
  require("./routs/saas"),
  require("./routs/user"),
  require("./routs/sales"),
  require("./routs/backup"),
  require("./routs/data"),
];

const ROOT = path.resolve(__dirname, "..");
const PORT = Number(process.env.PORT) || 3001;
const HOST = process.env.HOST || "0.0.0.0";
const SECURE_COOKIE = process.env.RENDER === "true";
const DATA_DIR =
  process.env.HELPSTORE_DATA_DIR ||
  path.join(
    process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local"),
    "HelpStore",
  );
fs.mkdirSync(DATA_DIR, { recursive: true });
const SECRET_FILE =
  process.env.HELPSTORE_SECRET_FILE ||
  path.join(DATA_DIR, ".helpstore-session-secret");
const LEGACY_SECRET_FILE =
  process.env.HELPSTORE_LEGACY_SECRET_FILE ||
  path.join(ROOT, ".helpstore-session-secret");
const BACKUP_DIR = path.join(DATA_DIR, "backups");
const DATABASE_URL = process.env.DATABASE_URL;
const SAAS_ADMIN_KEY = process.env.SAAS_ADMIN_KEY || "1234";
if (process.env.RENDER === "true" && SAAS_ADMIN_KEY.length < 16) {
  throw new Error("SAAS_ADMIN_KEY est requis sur Render et doit contenir au moins 16 caractères.");
}

const DATA_KEYS = new Set([
  "helpstoreProducts",
  "helpstoreServices",
  "helpstoreInventory",
  "helpstoreSales",
  "helpstoreExpenses",
  "helpstoreConfig",
  "helpstoreCategories",
  "helpstoreUsers",
]);
const USER_ROLES = new Set(["Administrateur", "Responsable", "Caissier"]);
const MANAGER_PAGES = new Set([
  "helpstore-config.html",
  "helpstore-products.html",
  "helpstore-expenses.html",
  "helpstore-reports.html",
  "helpstore-services.html",
  "helpstore-stock.html",
  "helpstore-dashboard.html",
  "helpstore-invoices.html",
]);
const PUBLIC_PAGES = new Set([
  "first-login.html",
  "saas-superadmin.html",
  "saas-entreprises.html",
  "saas-animations.js",
  "manifest.webmanifest",
  "icons/helpstore-192.png",
  "icons/helpstore-512.png",
  "vendor/bootstrap/css/bootstrap.min.css",
  "vendor/bootstrap/js/bootstrap.bundle.min.js",
]);
const APP_PAGES = new Set([
  "pulse-login-touch.html",
  "pulse-login.html",
  "pulse-pos.html",
  "ticket-print.js",
  "storage-sync.js",
  "vendor/bootstrap/js/bootstrap.bundle.min.js",
  "helpstore-config.html",
  "helpstore-products.html",
  "helpstore-expenses.html",
  "helpstore-reports.html",
  "helpstore-services.html",
  "helpstore-stock.html",
  "helpstore-dashboard.html",
  "helpstore-invoices.html",
]);
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".png": "image/png",
};

function getSecret() {
  if (process.env.HELPSTORE_SESSION_SECRET) {
    const secret = Buffer.from(process.env.HELPSTORE_SESSION_SECRET, "utf8");
    if (secret.length < 32)
      throw new Error(
        "HELPSTORE_SESSION_SECRET doit contenir au moins 32 caractères.",
      );
    return secret;
  }
  if (process.env.RENDER === "true")
    throw new Error("HELPSTORE_SESSION_SECRET est requis sur Render.");
  try {
    return fs.readFileSync(SECRET_FILE);
  } catch {
    try {
      const old = fs.readFileSync(LEGACY_SECRET_FILE);
      fs.writeFileSync(SECRET_FILE, old, { flag: "wx", mode: 0o600 });
      return old;
    } catch {}
    const secret = crypto.randomBytes(48);
    fs.writeFileSync(SECRET_FILE, secret, { flag: "wx", mode: 0o600 });
    return secret;
  }
}

const sessionSecret = getSecret();
const db = createDb({ DATABASE_URL, BACKUP_DIR });
const {
  tenantCaches,
  tenantDocs,
  initializePostgres,
  writeAppDataBatch,
  createBackup,
  ping,
  close,
} = db;
const writeAppData = (tenantId, key, value, options) =>
  writeAppDataBatch(tenantId, { [key]: value }, options);
const deleteAppData = (tenantId, key, options = {}) =>
  writeAppDataBatch(tenantId, {}, {
    ...options,
    deleteKeys: [...(options.deleteKeys || []), key],
  });
const readData = (tenantId) => ({ ...(tenantCaches.get(tenantId) || {}) });
const getTenant = (tenantId) => tenantDocs.get(tenantId) || null;
function storedUsers(tenantId) {
  try {
    const users = JSON.parse(readData(tenantId).helpstoreUsers || "[]");
    return Array.isArray(users) ? users : [];
  } catch {
    return [];
  }
}

function primaryAdmin(users) {
  return (
    users.find(
      (user) => user.role === "Administrateur" && user.isPrimaryAdmin === true,
    ) ||
    users.find((user) => user.role === "Administrateur") ||
    null
  );
}

function publicUsers(tenantId) {
  const users = storedUsers(tenantId);
  const principal = primaryAdmin(users);
  return users.map(({ username, role }) => ({
    username,
    role,
    isPrimaryAdmin: username === principal?.username,
  }));
}

function scopedData(tenantId, data, user) {
  const result = { ...data };
  if (user.role === "Caissier") {
    const now = new Date();
    const today = [
      now.getFullYear(),
      String(now.getMonth() + 1).padStart(2, "0"),
      String(now.getDate()).padStart(2, "0"),
    ].join("-");
    try {
      result.helpstoreSales = JSON.stringify(
        JSON.parse(result.helpstoreSales || "[]").filter((sale) => {
          const date = new Date(sale.date);
          return (
            Number.isFinite(date.getTime()) &&
            [
              date.getFullYear(),
              String(date.getMonth() + 1).padStart(2, "0"),
              String(date.getDate()).padStart(2, "0"),
            ].join("-") === today
          );
        }),
      );
    } catch {
      result.helpstoreSales = "[]";
    }
    delete result.helpstoreExpenses;
    delete result.helpstoreUsers;
  } else if (result.helpstoreUsers) {
    result.helpstoreUsers = JSON.stringify(publicUsers(tenantId));
  }
  return result;
}

function validateDataValue(key, value, tenant = null) {
  if (
    [
      "helpstoreProducts",
      "helpstoreServices",
      "helpstoreSales",
      "helpstoreExpenses",
      "helpstoreCategories",
      "helpstoreUsers",
    ].includes(key) &&
    !Array.isArray(value)
  ) {
    throw new Error("Le format de " + key + " est invalide.");
  }
  if (["helpstoreProducts", "helpstoreServices"].includes(key)) {
    if (value.length > 20000)
      throw new Error("Le catalogue est trop volumineux.");
    if (
      key === "helpstoreProducts" &&
      value.length > getPlan(tenant?.plan).maxProducts
    ) {
      throw new Error("La limite de produits de l’abonnement est atteinte.");
    }
    const ids = new Set();
    for (const row of value) {
      const id = String(row?.id ?? ""),
        price = Number(row?.price),
        vat = Number(row?.vat ?? 16);
      if (
        !id ||
        !String(row?.name || "").trim() ||
        String(row.name).length > 160 ||
        !Number.isFinite(price) ||
        price <= 0 ||
        !Number.isFinite(vat) ||
        vat < 0 ||
        vat > 100 ||
        ids.has(id)
      ) {
        throw new Error(
          "Un article du catalogue contient des données invalides.",
        );
      }
      ids.add(id);
    }
  }
  if (key === "helpstoreInventory") {
    if (
      !value ||
      typeof value !== "object" ||
      Array.isArray(value) ||
      Object.keys(value).length > 20000
    )
      throw new Error("Le format du stock est invalide.");
    for (const row of Object.values(value)) {
      const quantity = row?.quantity;
      if (
        quantity !== null &&
        quantity !== undefined &&
        quantity !== "" &&
        (!Number.isFinite(Number(quantity)) || Number(quantity) < 0)
      ) {
        throw new Error("Une quantité de stock est invalide.");
      }
    }
  }
  if (key === "helpstoreExpenses") {
    if (value.length > 100000)
      throw new Error("La liste des dépenses est trop volumineuse.");
    for (const row of value) {
      if (
        !row ||
        !Number.isFinite(Number(row.amount)) ||
        Number(row.amount) <= 0 ||
        !["FC", "USD"].includes(row.currency) ||
        !String(row.description || "").trim()
      ) {
        throw new Error("Une dépense contient des données invalides.");
      }
    }
  }
  if (
    key === "helpstoreCategories" &&
    value.some(
      (item) => typeof item !== "string" || !item.trim() || item.length > 80,
    )
  ) {
    throw new Error("Une catégorie est invalide.");
  }
  if (key === "helpstoreConfig") {
    if (!value || typeof value !== "object" || Array.isArray(value))
      throw new Error("La configuration est invalide.");
    if (
      value.exchangeRate !== undefined &&
      (!Number.isFinite(Number(value.exchangeRate)) ||
        Number(value.exchangeRate) <= 0 ||
        Number(value.exchangeRate) > 100000000)
    )
      throw new Error("Le taux de change est invalide.");
    if (value.currency !== undefined && !["FC", "USD"].includes(value.currency))
      throw new Error("La monnaie par défaut est invalide.");
    if (
      value.currencies !== undefined &&
      (!Array.isArray(value.currencies) ||
        !value.currencies.length ||
        value.currencies.some((currency) => !["FC", "USD"].includes(currency)))
    )
      throw new Error("Les monnaies autorisées sont invalides.");
  }
  if (key === "helpstoreSales" && value.length > 200000)
    throw new Error("L’historique des ventes est trop volumineux.");
  return value;
}

function normalizeUsers(tenantId, value) {
  if (!Array.isArray(value) || value.length > 100)
    throw new Error("invalid_users");
  if (value.length > getPlan(getTenant(tenantId)?.plan).maxUsers)
    throw new Error("La limite d’utilisateurs de l’abonnement est atteinte.");
  const names = new Set(),
    pins = new Set(),
    previousUsers = storedUsers(tenantId),
    previousPrimary = primaryAdmin(previousUsers);
  const normalized = value.map((user) => {
    const username = String(user?.username || "")
        .trim()
        .slice(0, 50),
      role = USER_ROLES.has(user?.role) ? user.role : "Caissier";
    if (username.length < 2 || names.has(username.toLowerCase()))
      throw new Error("invalid_users");
    names.add(username.toLowerCase());
    if (
      user.pinHash &&
      user.salt &&
      /^[a-f0-9]{128}$/i.test(user.pinHash) &&
      /^[a-f0-9]{32}$/i.test(user.salt)
    ) {
      if (username.toLowerCase() === "admin" && role !== "Administrateur")
        throw new Error("invalid_users");
      return {
        username,
        role,
        pinHash: user.pinHash.toLowerCase(),
        salt: user.salt.toLowerCase(),
      };
    }
    const previous = previousUsers.find(
      (row) => row.username.toLowerCase() === username.toLowerCase(),
    );
    if (user.pin === undefined && previous?.pinHash && previous.salt)
      return { username, role, pinHash: previous.pinHash, salt: previous.salt };
    if (username.toLowerCase() === "admin") throw new Error("invalid_users");
    if (
      !/^\d{4,12}$/.test(String(user.pin || "")) ||
      pins.has(String(user.pin))
    )
      throw new Error("invalid_users");
    const pin = String(user.pin);
    pins.add(pin);
    for (const row of previousUsers) {
      if (
        row.username.toLowerCase() === username.toLowerCase() ||
        !row.pinHash ||
        !row.salt
      )
        continue;
      const probe = crypto.scryptSync(pin, row.salt, 64);
      if (crypto.timingSafeEqual(probe, Buffer.from(row.pinHash, "hex")))
        throw new Error("duplicate_pin");
    }
    const salt = crypto.randomBytes(16).toString("hex");
    return {
      username,
      role,
      pinHash: crypto.scryptSync(pin, salt, 64).toString("hex"),
      salt,
    };
  });
  if (!normalized.some((user) => user.role === "Administrateur"))
    throw new Error("Au moins un compte administrateur doit être conservé.");
  for (const previous of previousUsers.filter(
    (user) => user.role === "Administrateur",
  )) {
    if (
      !normalized.some(
        (user) =>
          user.username.toLowerCase() === previous.username.toLowerCase() &&
          user.role === "Administrateur",
      )
    ) {
      throw new Error(
        "Un compte administrateur ne peut pas être supprimé ou rétrogradé.",
      );
    }
  }
  const principal = previousPrimary
    ? normalized.find(
        (user) =>
          user.username.toLowerCase() ===
          previousPrimary.username.toLowerCase(),
      )
    : normalized.find((user) => user.role === "Administrateur");
  if (!principal || principal.role !== "Administrateur")
    throw new Error(
      "Le compte administrateur principal ne peut pas être remplacé.",
    );
  if (
    previousPrimary &&
    (principal.pinHash !== previousPrimary.pinHash ||
      principal.salt !== previousPrimary.salt)
  )
    throw new Error(
      "Le PIN du compte administrateur principal ne peut pas être modifié.",
    );
  for (const user of normalized) user.isPrimaryAdmin = user === principal;
  return normalized;
}

function parseCookies(header = "") {
  const result = {};
  for (const part of header
    .split(";")
    .map((v) => v.trim())
    .filter(Boolean)) {
    const i = part.indexOf("=");
    if (i < 1) continue;
    try {
      result[part.slice(0, i)] = decodeURIComponent(part.slice(i + 1));
    } catch {}
  }
  return result;
}

function sign(payload) {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const mac = crypto
    .createHmac("sha256", sessionSecret)
    .update(body)
    .digest("base64url");
  return body + "." + mac;
}

function verifyToken(token) {
  if (!token) return null;
  const [body, signature] = token.split(".");
  if (!body || !signature) return null;
  const expected = crypto
    .createHmac("sha256", sessionSecret)
    .update(body)
    .digest();
  let actual;
  try {
    actual = Buffer.from(signature, "base64url");
  } catch {
    return null;
  }
  if (
    actual.length !== expected.length ||
    !crypto.timingSafeEqual(actual, expected)
  )
    return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    if (!payload.exp || Date.now() >= payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

function isTenantExpired(tenant) {
  if (!tenant || !tenant.subscriptionEnd) return false;
  const endMs = Date.parse(
    tenant.subscriptionEnd.length === 10
      ? tenant.subscriptionEnd + "T23:59:59.999Z"
      : tenant.subscriptionEnd,
  );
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
  if (!tenant || tenant.status === "suspended" || isTenantExpired(tenant))
    return null;
  const user = storedUsers(session.tenantId).find(
    (row) => row.username === session.username,
  );
  if (!user) return null;
  return {
    ...user,
    tenantId: session.tenantId,
    tenantName: tenant.name,
    tenantEmail: tenant.ownerEmail,
    tenantSlug: tenant.slug,
    plan: tenant.plan,
  };
}

function getActiveTenantId(req) {
  const session = validPosSession(req);
  if (session) return session.tenantId;
  const tenantCookie = parseCookies(req.headers.cookie).hs_tenant;
  if (tenantCookie && tenantDocs.has(tenantCookie)) return tenantCookie;
  return null;
}

function cookie(name, value, maxAge) {
  return (
    name +
    "=" +
    encodeURIComponent(value) +
    "; HttpOnly; SameSite=Strict; Path=/; Max-Age=" +
    maxAge +
    (SECURE_COOKIE ? "; Secure" : "")
  );
}

function send(res, status, body, headers = {}) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    ...headers,
  });
  res.end(JSON.stringify(body));
}

function safeHeaders(res, type) {
  res.setHeader("Content-Type", type);
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=()",
  );
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'",
  );
}

const attempts = new Map();
function rateLimited(ip) {
  const now = Date.now(),
    entry = attempts.get(ip) || { start: now, count: 0 };
  if (now - entry.start > 10 * 60 * 1000) {
    entry.start = now;
    entry.count = 0;
  }
  entry.count++;
  attempts.set(ip, entry);
  return entry.count > 12;
}

async function readBody(req) {
  let raw = "";
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 8192) throw new Error("too_large");
  }
  return JSON.parse(raw || "{}");
}

async function readLargeBody(req, limit = 2 * 1024 * 1024) {
  let raw = "";
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > limit) throw new Error("too_large");
  }
  return JSON.parse(raw || "{}");
}

const handler = async (req, res) => {
  const url = new URL(req.url, "http://127.0.0.1:" + PORT);
  if (
    req.url.startsWith("/api/") &&
    ["POST", "PUT", "PATCH", "DELETE"].includes(req.method) &&
    req.headers.origin
  ) {
    try {
      if (new URL(req.headers.origin).host !== req.headers.host)
        return send(res, 403, { error: "Origine de requête refusée." });
    } catch {
      return send(res, 403, { error: "Origine de requête invalide." });
    }
  }
  if (req.method === "GET" && url.pathname === "/healthz") {
    try {
      await ping();
      return send(res, 200, {
        status: "ok",
        postgres: true,
        saas: true,
        tenants: tenantDocs.size,
        version: require("./package.json").version,
      });
    } catch {
      return send(res, 503, { status: "error", postgres: false });
    }
  }

  if (req.method === "GET" && url.pathname === "/") {
    const session = validPosSession(req);
    if (session) {
      res.writeHead(302, {
        Location: "/pulse-pos.html",
        "Cache-Control": "no-store",
      });
      return res.end();
    }
    const activeTenant = getActiveTenantId(req);
    if (activeTenant) {
      res.writeHead(302, {
        Location: "/pulse-login-touch.html",
        "Cache-Control": "no-store",
      });
      return res.end();
    }
    res.writeHead(302, {
      Location: "/first-login.html",
      "Cache-Control": "no-store",
    });
    return res.end();
  }

  // --- SUPERADMIN ROUTES ---
  const routeCtx = {
    db,
    send,
    readBody,
    readLargeBody,
    readData,
    getTenant,
    writeAppData,
    deleteAppData,
    validSuperAdmin,
    validPosSession,
    getActiveTenantId,
    cookie,
    sign,
    verifyToken,
    rateLimited,
    storedUsers,
    primaryAdmin,
    publicUsers,
    scopedData,
    validateDataValue,
    normalizeUsers,
    isTenantExpired,
    PLANS,
    getPlan,
    slugify,
    hashPassword,
    verifyPassword,
    SAAS_ADMIN_KEY,
    DATA_KEYS,
    USER_ROLES,
    crypto,
  };
  for (const handle of routeHandlers) {
    if ((await handle(req, res, url, routeCtx)) !== false) return;
  }
  const name = decodeURIComponent(url.pathname.slice(1));
  if (!name.includes("..") && /\.(css|js|png|jpe?g|svg|ico|woff2?|ttf|json|webmanifest)$/i.test(name) && !PUBLIC_PAGES.has(name) && !APP_PAGES.has(name)) {
    const assetFolders = [
      "",
      "saas-superadmin",
      "saas-entreprises",
      "first-login",
      "pulse-login-touch",
      "pulse-pos",
      "helpstore-config",
      "helpstore-dashboard",
      "helpstore-expenses",
      "helpstore-invoices",
      "helpstore-products",
      "helpstore-reports",
      "helpstore-services",
      "helpstore-stock",
      "vendor",
      "icons",
    ];
    for (const folder of assetFolders) {
      const candidate = folder ? path.join(ROOT, folder, name) : path.join(ROOT, name);
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        const ext = path.extname(candidate).toLowerCase();
        const mime = {
          ".css": "text/css; charset=utf-8",
          ".js": "application/javascript; charset=utf-8",
          ".json": "application/json; charset=utf-8",
          ".webmanifest": "application/manifest+json; charset=utf-8",
          ".png": "image/png",
          ".jpg": "image/jpeg",
          ".jpeg": "image/jpeg",
          ".svg": "image/svg+xml",
          ".ico": "image/x-icon",
          ".woff": "font/woff",
          ".woff2": "font/woff2",
          ".ttf": "font/ttf",
        }[ext] || "application/octet-stream";
        res.writeHead(200, { "Content-Type": mime, "Cache-Control": "no-store" });
        return res.end(fs.readFileSync(candidate));
      }
    }
  }
  if (!PUBLIC_PAGES.has(name) && !APP_PAGES.has(name)) {
    res.writeHead(404);
    return res.end("Not found");
  }
  if (
    APP_PAGES.has(name) &&
    name !== "pulse-login-touch.html" &&
    !validPosSession(req)
  ) {
    res.writeHead(302, {
      Location: getActiveTenantId(req)
        ? "/pulse-login-touch.html"
        : "/saas-superadmin.html",
      "Cache-Control": "no-store",
    });
    return res.end();
  }
  if (MANAGER_PAGES.has(name) && validPosSession(req)?.role === "Caissier") {
    res.writeHead(403, {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
    });
    return res.end("Accès réservé au responsable de la boutique.");
  }
  if (name === "pulse-login-touch.html" && validPosSession(req)) {
    res.writeHead(302, {
      Location: "/pulse-pos.html",
      "Cache-Control": "no-store",
    });
    return res.end();
  }

  let content;
  try {
    content = fs.readFileSync(path.join(ROOT, name));
  } catch {
    try {
      const folder = name.replace(/\.html$/, "");
      content = fs.readFileSync(path.join(ROOT, folder, name));
    } catch {
      res.writeHead(404);
      return res.end("Not found");
    }
  }

  if (name.endsWith(".html") && APP_PAGES.has(name)) {
    let bridge = "";
    if (name === "pulse-login-touch.html") {
      bridge = `<script>window.HelpStoreStorageReady=(async()=>{try{const response=await fetch('/api/user/status',{cache:'no-store'});return response.ok?await response.json():null;}catch{return null;}})();</script>`;
    } else {
      const currentUser = validPosSession(req);
      const seedData = scopedData(
        currentUser.tenantId,
        readData(currentUser.tenantId),
        currentUser,
      );
      const seed = JSON.stringify(seedData)
        .replace(/</g, "\\u003c")
        .replace(/\u2028/g, "\\u2028")
        .replace(/\u2029/g, "\\u2029");
      const hidden =
        currentUser.role === "Caissier"
          ? ["helpstoreExpenses", "helpstoreUsers"]
          : [];
      bridge = `<script>window.HelpStoreSeed=${seed};window.HelpStoreHiddenKeys=${JSON.stringify(hidden)};window.HelpStoreTenant=${JSON.stringify({ id: currentUser.tenantId, name: currentUser.tenantName, email: currentUser.tenantEmail, plan: currentUser.plan })};</script><script src="/storage-sync.js"></script>`;
    }
    content = Buffer.from(
      content
        .toString("utf8")
        .replace(/<head\b[^>]*>/i, (match) => match + bridge),
    );
  }

  const type = MIME[path.extname(name)] || "application/octet-stream";
  safeHeaders(res, type);
  if (name.endsWith(".html"))
    content = Buffer.from(
      content
        .toString("utf8")
        .replace(/<body\b([^>]*)\bhidden(?:="")?([^>]*)>/i, "<body$1$2>"),
    );
  res.writeHead(200);
  res.end(content);
};

let apiQueue = Promise.resolve();
const requestHandler = (req, res) => {
  res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive, nosnippet");
  const execute = () =>
    handler(req, res).catch((error) => {
      console.error("Erreur serveur:", error.message);
      if (!res.headersSent)
        send(res, 500, { error: "Erreur interne du serveur." });
      else res.destroy();
    });
  if (
    new URL(req.url, "http://127.0.0.1").pathname.startsWith("/api/") ||
    req.url.startsWith("/healthz")
  ) {
    const pending = apiQueue.then(execute, execute);
    apiQueue = pending.catch(() => {});
    return pending;
  }
  return execute();
};

const loopbackServer = http.createServer(requestHandler);
loopbackServer.on("error", (error) => {
  console.error("Erreur écoute locale:", error.message);
  process.exitCode = 1;
});
initializePostgres()
  .then(() =>
    loopbackServer.listen(PORT, HOST, () =>
      console.log(
        "HelpStore SaaS écoute sur http://" + HOST + ":" + PORT + "/",
      ),
    ),
  )
  .catch(async (error) => {
    console.error("Connexion PostgreSQL impossible:", error.message);
    await close().catch(() => {});
    process.exitCode = 1;
  });

module.exports = {
  close: () =>
    new Promise((resolve) => {
      const done = async () => {
        await close().catch(() => {});
        resolve();
      };
      if (!loopbackServer.listening) return done();
      loopbackServer.close(done);
    }),
};
