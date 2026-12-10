// Rôle du fichier : Migration des données de l’ancienne base SQLite vers PostgreSQL.
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const { Pool } = require('pg');
const { hashPassword, slugify } = require('../saas-core');

const DATABASE_URL = process.env.DATABASE_URL;
const sqlitePath = path.resolve(process.argv[2] || 'helpstore.sqlite');
const allowed = new Set([
  'helpstoreProducts',
  'helpstoreServices',
  'helpstoreInventory',
  'helpstoreSales',
  'helpstoreExpenses',
  'helpstoreConfig',
  'helpstoreCategories',
  'helpstoreUsers',
]);

// Lit les données dans l’ancienne base SQLite avant leur migration.
function readLegacyData() {
  // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
  if (!fs.existsSync(sqlitePath)) throw new Error('Base SQLite introuvable : ' + sqlitePath);
  const sqlite = new DatabaseSync(sqlitePath, { readOnly: true });
  // Lance l’opération qui peut échouer afin de traiter proprement son erreur.
  try {
    const table = sqlite.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='app_data'").get();
    // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
    if (!table) throw new Error('Cette base ne contient pas la table HelpStore app_data.');
    const entries = {};
    // Répète le traitement pour chaque élément parcouru.
    for (const row of sqlite.prepare('SELECT key, value FROM app_data').all()) {
      // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
      if (!allowed.has(row.key)) continue;
      // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
      if (Buffer.byteLength(row.value, 'utf8') > 12 * 1024 * 1024)
        throw new Error('La donnée ' + row.key + ' dépasse la taille maximale acceptée.');
      JSON.parse(row.value);
      entries[row.key] = row.value;
    }
    // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
    if (!Object.keys(entries).length) throw new Error('Aucune donnée HelpStore reconnue dans cette base.');
    // Renvoie le résultat au code qui a appelé cette fonction.
    return entries;
  } finally {
    sqlite.close();
  }
}

// Nettoie et prépare les comptes utilisateurs pour la nouvelle base.
function prepareUsers(entries) {
  let users = JSON.parse(entries.helpstoreUsers || '[]');
  // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
  if (!Array.isArray(users) || users.length > 100) throw new Error('Les comptes de la base SQLite sont invalides.');
  const names = new Set();
  users = users.map((user) => {
    const username = String(user?.username || '').trim().slice(0, 50);
    const role = ['Administrateur', 'Responsable', 'Caissier'].includes(user?.role) ? user.role : 'Caissier';
    // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
    if (username.length < 2 || names.has(username.toLowerCase())) throw new Error('Les noms de comptes SQLite sont invalides ou dupliqués.');
    names.add(username.toLowerCase());
    // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
    if (user.pinHash && user.salt && /^[a-f0-9]{128}$/i.test(user.pinHash) && /^[a-f0-9]{32}$/i.test(user.salt)) {
      // Renvoie le résultat au code qui a appelé cette fonction.
      return { username, role, pinHash: user.pinHash.toLowerCase(), salt: user.salt.toLowerCase() };
    }
    // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
    if (!/^\d{4,12}$/.test(String(user.pin || ''))) throw new Error('Un PIN SQLite est manquant ou invalide pour le compte ' + username + '.');
    const salt = crypto.randomBytes(16).toString('hex');
    // Renvoie le résultat au code qui a appelé cette fonction.
    return { username, role, salt, pinHash: crypto.scryptSync(String(user.pin), salt, 64).toString('hex') };
  });
  // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
  if (!users.some((user) => user.role === 'Administrateur')) {
    const pin = String(process.env.HELPSTORE_MIGRATION_ADMIN_PIN || '');
    // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
    if (!/^\d{4,12}$/.test(pin)) throw new Error('Aucun administrateur trouvé. Définissez HELPSTORE_MIGRATION_ADMIN_PIN (4 à 12 chiffres) pour en créer un.');
    const salt = crypto.randomBytes(16).toString('hex');
    users.unshift({ username: 'admin', role: 'Administrateur', salt, pinHash: crypto.scryptSync(pin, salt, 64).toString('hex') });
  }
  const principal = users.find((user) => user.role === 'Administrateur');
  // Répète le traitement pour chaque élément parcouru.
  for (const user of users) user.isPrimaryAdmin = user === principal;
  entries.helpstoreUsers = JSON.stringify(users);
}

// Orchestre la migration SQLite vers PostgreSQL et ferme les connexions à la fin.
async function main() {
  // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
  if (!DATABASE_URL) throw new Error('Définissez DATABASE_URL avec l’URL PostgreSQL cible.');
  // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
  if (!process.argv[2]) throw new Error('Usage : node scripts/import-sqlite.cjs <fichier.sqlite>');
  const email = String(process.env.HELPSTORE_MIGRATION_EMAIL || '').trim().toLowerCase();
  const password = String(process.env.HELPSTORE_MIGRATION_PASSWORD || '');
  // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Définissez HELPSTORE_MIGRATION_EMAIL avec une adresse valide.');
  // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
  if (password.length < 8) throw new Error('Définissez HELPSTORE_MIGRATION_PASSWORD (au moins 8 caractères).');

  const entries = readLegacyData();
  const config = JSON.parse(entries.helpstoreConfig || '{}');
  const name = String(process.env.HELPSTORE_MIGRATION_NAME || config.storeName || '').trim().slice(0, 80);
  // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
  if (name.length < 2) throw new Error('Définissez HELPSTORE_MIGRATION_NAME ou le nom de boutique dans la configuration SQLite.');
  prepareUsers(entries);
  entries.helpstoreConfig = JSON.stringify({ ...config, storeName: name });
  // Répète le traitement pour chaque élément parcouru.
  for (const [key, fallback] of Object.entries({
    helpstoreProducts: '[]', helpstoreServices: '[]', helpstoreInventory: '{}',
    helpstoreSales: '[]', helpstoreExpenses: '[]', helpstoreCategories: '[]',
  })) if (entries[key] === undefined) entries[key] = fallback;

  const pool = new Pool({
    connectionString: DATABASE_URL,
    ssl: DATABASE_URL.includes('sslmode=require') ? { rejectUnauthorized: false } : undefined,
    connectionTimeoutMillis: 10000,
  });
  const tenantId = 't_' + crypto.randomBytes(6).toString('hex');
  const { salt, hash } = hashPassword(password);
  const now = new Date().toISOString();
  let slug = slugify(name);
  const client = await pool.connect();
  // Lance l’opération qui peut échouer afin de traiter proprement son erreur.
  try {
    await client.query('BEGIN');
    await client.query(`CREATE TABLE IF NOT EXISTS tenants (_id TEXT PRIMARY KEY, owner_email TEXT UNIQUE NOT NULL, slug TEXT UNIQUE NOT NULL, doc JSONB NOT NULL)`);
    await client.query(`CREATE TABLE IF NOT EXISTS app_data (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, key TEXT NOT NULL, value TEXT NOT NULL)`);
    await client.query(`CREATE TABLE IF NOT EXISTS audit_events (id SERIAL PRIMARY KEY, tenant_id TEXT NOT NULL, occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), payload JSONB NOT NULL)`);
    await client.query('CREATE INDEX IF NOT EXISTS idx_app_data_tenant ON app_data (tenant_id)');
    await client.query('CREATE INDEX IF NOT EXISTS idx_audit_events_tenant_time ON audit_events (tenant_id, occurred_at DESC)');
    const existingEmail = await client.query('SELECT 1 FROM tenants WHERE owner_email = $1 LIMIT 1', [email]);
    // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
    if (existingEmail.rowCount) throw new Error('Une boutique utilise déjà cet e-mail propriétaire. Aucune donnée n’a été importée.');
    const existingSlug = await client.query('SELECT 1 FROM tenants WHERE slug = $1 LIMIT 1', [slug]);
    // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
    if (existingSlug.rowCount) slug = slug + '-' + crypto.randomBytes(2).toString('hex');
    const tenant = {
      _id: tenantId,
      name,
      slug,
      ownerEmail: email,
      passwordHash: hash,
      passwordSalt: salt,
      status: 'active',
      subscriptionStart: now.slice(0, 10),
      subscriptionEnd: '',
      createdAt: now,
      updatedAt: now,
    };
    await client.query('INSERT INTO tenants (_id, owner_email, slug, doc) VALUES ($1, $2, $3, $4)', [tenantId, email, slug, JSON.stringify(tenant)]);
    // Répète le traitement pour chaque élément parcouru.
    for (const [key, value] of Object.entries(entries)) {
      await client.query('INSERT INTO app_data (id, tenant_id, key, value) VALUES ($1, $2, $3, $4)', [`${tenantId}:${key}`, tenantId, key, value]);
    }
    await client.query('COMMIT');
    console.log(`Import terminé : ${Object.keys(entries).length} clés pour « ${name} » (${slug}).`);
    console.log(`Connectez-vous avec ${email}, puis utilisez le PIN administrateur SQLite dans le POS.`);
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((error) => {
  console.error('Migration interrompue : ' + error.message);
  process.exitCode = 1;
});
