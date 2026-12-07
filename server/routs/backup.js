"use strict";
module.exports = async function handle_backup(req, res, url, ctx) {
  const {
    db,
    send,
    readBody,
    readLargeBody,
    getTenant,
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
  } = ctx;
  const {
    tenantCaches,
    tenantDocs,
    writeAppDataBatch,
    createBackup,
    tenantsCollection,
    stateCollection,
    auditCollection,
  } = db;
  if (
    url.pathname === "/api/backup" ||
    url.pathname === "/api/backup/restore"
  ) {
    const user = validPosSession(req);
    if (!user)
      return send(res, 401, { error: "Connexion utilisateur requise." });
    if (user.role !== "Administrateur")
      return send(res, 403, {
        error: "Action réservée à l’administrateur.",
      });
    const tenantId = user.tenantId;
    const tenant = getTenant(tenantId);
    if (req.method === "GET" && url.pathname === "/api/backup") {
      try {
        const file = await createBackup(tenantId);
        res.writeHead(200, {
          "Content-Type": "application/json; charset=utf-8",
          "Content-Length": fs.statSync(file).size,
          "Content-Disposition":
            'attachment; filename="' + path.basename(file) + '"',
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff",
        });
        return fs.createReadStream(file).pipe(res);
      } catch {
        return send(res, 500, { error: "Impossible de créer la sauvegarde." });
      }
    }
    if (req.method === "POST" && url.pathname === "/api/backup/restore") {
      try {
        const snapshot = await readLargeBody(req, 128 * 1024 * 1024);
        if (
          !["helpstore-postgresql-backup", "helpstore-mongodb-backup"].includes(snapshot.format) ||
          snapshot.version !== 1 ||
          !snapshot.data ||
          typeof snapshot.data !== "object" ||
          Array.isArray(snapshot.data)
        ) {
          throw new Error(
            "Ce fichier ne contient pas une sauvegarde HelpStore JSON valide.",
          );
        }
        const restored = {};
        for (const [key, raw] of Object.entries(snapshot.data)) {
          if (key === "helpstoreLicenseActivations") continue;
          if (!DATA_KEYS.has(key))
            throw new Error("La sauvegarde contient une clé inconnue.");
          const value = typeof raw === "string" ? JSON.parse(raw) : raw;
          if (key === "helpstoreUsers")
            restored[key] = JSON.stringify(normalizeUsers(tenantId, value));
          else
            restored[key] = JSON.stringify(
              validateDataValue(key, value, tenant),
            );
        }
        await createBackup(tenantId);
        await writeAppDataBatch(tenantId, restored, {
          replace: true,
          audit: {
            event: "restore",
            actor: user.username,
            entityId: "json-backup",
          },
        });
        return send(res, 200, { ok: true, keys: Object.keys(restored).length });
      } catch (error) {
        return send(res, 400, {
          error: error.message || "Restauration impossible.",
        });
      }
    }
    res.setHeader("Allow", url.pathname.endsWith("/restore") ? "POST" : "GET");
    return send(res, 405, { error: "Méthode non autorisée." });
  }

  // --- DATA RESET (TENANT-SCOPED) ---
  return false;
};
