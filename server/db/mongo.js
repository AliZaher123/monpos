'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { MongoClient } = require('mongodb');

module.exports = function createDb({ MONGODB_URI, MONGODB_DB, DATA_KEYS, BACKUP_DIR }) {
const mongoClient = new MongoClient(MONGODB_URI || 'mongodb://127.0.0.1:27017/helpstore', { serverSelectionTimeoutMS: 10000 });
let stateCollection;
let auditCollection;
let tenantsCollection;
const tenantCaches = new Map();
const tenantDocs = new Map();

async function initializeMongo() {
  if (!MONGODB_URI) throw new Error('MONGODB_URI est requis pour dÃ©marrer HelpStore.');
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
      throw new Error('Cette donnÃ©e est trop volumineuse pour un document MongoDB.');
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


  return {
    mongoClient,
    get stateCollection() { return stateCollection; },
    get auditCollection() { return auditCollection; },
    get tenantsCollection() { return tenantsCollection; },
    tenantCaches,
    tenantDocs,
    initializeMongo,
    writeAppDataBatch,
    createBackup
  };
};
