// Rôle du fichier : Connexion PostgreSQL, création du schéma et opérations de lecture/écriture des données.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { Pool } = require('pg');

module.exports = function createDb({ DATABASE_URL, BACKUP_DIR }) {
  const pool = new Pool({
    connectionString: DATABASE_URL,
    ssl: DATABASE_URL && DATABASE_URL.includes('sslmode=require') ? { rejectUnauthorized: false } : undefined,
    connectionTimeoutMillis: 10000
  });

  const tenantCaches = new Map();
  const tenantDocs = new Map();

  // Crée le schéma au démarrage, puis charge les boutiques et leurs données en mémoire.
  async function initializePostgres() {
    // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
    if (!DATABASE_URL) {
      throw new Error('DATABASE_URL est requis pour démarrer HelpStore.');
    }

    await pool.query(`
      CREATE TABLE IF NOT EXISTS tenants (
        _id TEXT PRIMARY KEY,
        owner_email TEXT UNIQUE NOT NULL,
        slug TEXT UNIQUE NOT NULL,
        doc JSONB NOT NULL
      );
      CREATE TABLE IF NOT EXISTS app_data (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL,
        key TEXT NOT NULL,
        value TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_app_data_tenant ON app_data (tenant_id);
      CREATE TABLE IF NOT EXISTS audit_events (
        id SERIAL PRIMARY KEY,
        tenant_id TEXT NOT NULL,
        occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        payload JSONB NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_audit_events_tenant_time ON audit_events (tenant_id, occurred_at DESC);
    `);

    const tenantsRes = await pool.query('SELECT _id, doc FROM tenants');
    // Répète le traitement pour chaque élément parcouru.
    for (const row of tenantsRes.rows) {
      const doc = { ...row.doc, _id: row._id };
      tenantDocs.set(row._id, doc);
      tenantCaches.set(row._id, {});
    }

    const dataRes = await pool.query('SELECT tenant_id, key, value FROM app_data');
    // Répète le traitement pour chaque élément parcouru.
    for (const row of dataRes.rows) {
      // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
      if (!row.tenant_id || !row.key) continue;
      // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
      if (!tenantCaches.has(row.tenant_id)) tenantCaches.set(row.tenant_id, {});
      tenantCaches.get(row.tenant_id)[row.key] = row.value;
    }
  }

  // Les routes lisent cette copie pour éviter une requête SQL à chaque accès applicatif.
  const readData = (tenantId) => ({ ...(tenantCaches.get(tenantId) || {}) });

  // Écrit plusieurs clés dans une transaction : une erreur annule tout le lot.
  async function writeAppDataBatch(tenantId, entries, { deleteKeys = [], audit = null, replace = false } = {}) {
    // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
    if (!tenantId) throw new Error('Identifiant de boutique manquant.');
    // Répète le traitement pour chaque élément parcouru.
    for (const value of Object.values(entries)) {
      // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
      if (Buffer.byteLength(value, 'utf8') > 12 * 1024 * 1024) {
        throw new Error('Cette donnée est trop volumineuse.');
      }
    }

    const client = await pool.connect();
    // Lance l’opération qui peut échouer afin de traiter proprement son erreur.
    try {
      await client.query('BEGIN');
      // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
      if (replace) {
        await client.query('DELETE FROM app_data WHERE tenant_id = $1', [tenantId]);
      }
      // Répète le traitement pour chaque élément parcouru.
      for (const [key, value] of Object.entries(entries)) {
        await client.query(
          `INSERT INTO app_data (id, tenant_id, key, value)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (id) DO UPDATE SET value = EXCLUDED.value`,
          [`${tenantId}:${key}`, tenantId, key, value]
        );
      }
      // Répète le traitement pour chaque élément parcouru.
      for (const key of deleteKeys) {
        await client.query('DELETE FROM app_data WHERE id = $1', [`${tenantId}:${key}`]);
      }
      // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
      if (audit) {
        await client.query(
          'INSERT INTO audit_events (tenant_id, occurred_at, payload) VALUES ($1, $2, $3)',
          [tenantId, new Date().toISOString(), JSON.stringify(audit)]
        );
      }
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }

    // La transaction SQL est validée : le cache mémoire peut maintenant être actualisé.
    const cache = tenantCaches.get(tenantId) || {};
    // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
    if (replace) {
      tenantCaches.set(tenantId, { ...entries });
    } else {
      // Répète le traitement pour chaque élément parcouru.
      for (const [key, value] of Object.entries(entries)) cache[key] = value;
      // Répète le traitement pour chaque élément parcouru.
      for (const key of deleteKeys) delete cache[key];
      tenantCaches.set(tenantId, cache);
    }
  }

  // Ces méthodes isolent les requêtes SQL de lecture et de gestion des boutiques.
  async function findTenantByEmail(email) {
    const res = await pool.query('SELECT _id, doc FROM tenants WHERE owner_email = $1 LIMIT 1', [email]);
    // Renvoie le résultat au code qui a appelé cette fonction.
    return res.rows[0] ? { ...res.rows[0].doc, _id: res.rows[0]._id } : null;
  }

  // Recherche une boutique par son identifiant URL.
  async function findTenantBySlug(slug) {
    const res = await pool.query('SELECT _id, doc FROM tenants WHERE slug = $1 LIMIT 1', [slug]);
    // Renvoie le résultat au code qui a appelé cette fonction.
    return res.rows[0] ? { ...res.rows[0].doc, _id: res.rows[0]._id } : null;
  }

  // Recherche une boutique par e-mail ou identifiant.
  async function findTenantByIdentifier(identifier) {
    const res = await pool.query(
      'SELECT _id, doc FROM tenants WHERE owner_email = $1 OR slug = $1 LIMIT 1',
      [identifier]
    );
    // Renvoie le résultat au code qui a appelé cette fonction.
    return res.rows[0] ? { ...res.rows[0].doc, _id: res.rows[0]._id } : null;
  }

  // Ajoute une nouvelle boutique dans la table PostgreSQL.
  async function insertTenant(tenantDoc) {
    await pool.query(
      'INSERT INTO tenants (_id, owner_email, slug, doc) VALUES ($1, $2, $3, $4)',
      [tenantDoc._id, tenantDoc.ownerEmail, tenantDoc.slug, JSON.stringify(tenantDoc)]
    );
  }

  // Met à jour les informations persistées d’une boutique.
  async function updateTenant(tenantId, updates) {
    const current = tenantDocs.get(tenantId) || (await pool.query('SELECT doc FROM tenants WHERE _id = $1', [tenantId])).rows[0]?.doc;
    // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
    if (!current) return;
    const merged = { ...current, ...updates, _id: tenantId };
    await pool.query(
      'UPDATE tenants SET owner_email = $1, slug = $2, doc = $3 WHERE _id = $4',
      [merged.ownerEmail, merged.slug, JSON.stringify(merged), tenantId]
    );
  }

  // Supprime le tenant, ses données et son journal d’audit dans une seule transaction.
  async function deleteTenant(tenantId) {
    const client = await pool.connect();
    // Lance l’opération qui peut échouer afin de traiter proprement son erreur.
    try {
      await client.query('BEGIN');
      await client.query('DELETE FROM tenants WHERE _id = $1', [tenantId]);
      await client.query('DELETE FROM app_data WHERE tenant_id = $1', [tenantId]);
      await client.query('DELETE FROM audit_events WHERE tenant_id = $1', [tenantId]);
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  // Exporte un instantané JSON et limite le dossier aux quinze sauvegardes les plus récentes.
  async function createBackup(tenantId) {
    const dir = path.join(BACKUP_DIR, tenantId);
    fs.mkdirSync(dir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const file = path.join(dir, 'helpstore-' + stamp + '.json');
    fs.writeFileSync(
      file,
      JSON.stringify(
        { format: 'helpstore-postgresql-backup', version: 1, tenantId, createdAt: new Date().toISOString(), data: readData(tenantId) },
        null,
        2
      ),
      { flag: 'wx', mode: 0o600 }
    );
    const backups = fs.readdirSync(dir).filter(name => /^helpstore-.*\.json$/.test(name)).sort().reverse();
    // Répète le traitement pour chaque élément parcouru.
    for (const stale of backups.slice(14)) fs.rmSync(path.join(dir, stale), { force: true });
    // Renvoie le résultat au code qui a appelé cette fonction.
    return file;
  }

  // Renvoie le résultat au code qui a appelé cette fonction.
  return {
    pool,
    tenantCaches,
    tenantDocs,
    initializePostgres,
    writeAppDataBatch,
    findTenantByEmail,
    findTenantBySlug,
    findTenantByIdentifier,
    insertTenant,
    updateTenant,
    deleteTenant,
    createBackup,
    ping: () => pool.query('SELECT 1'),
    close: () => pool.end()
  };
};
