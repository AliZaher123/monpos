// Rôle du fichier : API de création et de restauration des sauvegardes.
"use strict";
const fs = require("node:fs");
const path = require("node:path");
module.exports = async function handle_backup(req, res, url, ctx) {
  const {
    db,
    send,
    readBody,
    readLargeBody,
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
  // Les sauvegardes et restaurations sont accessibles uniquement à un utilisateur authentifié.
  if (
    url.pathname === "/api/backup" ||
    url.pathname === "/api/backup/restore"
  ) {
    const user = validPosSession(req);
    // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
    if (!user)
      // Construit et renvoie la réponse HTTP de cette route.
      return send(res, 401, { error: "Connexion utilisateur requise." });
    // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
    if (user.role !== "Administrateur")
      // Construit et renvoie la réponse HTTP de cette route.
      return send(res, 403, {
        error: "Action réservée à l’administrateur.",
      });
    const tenantId = user.tenantId;
    // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
    if (req.method === "GET" && url.pathname === "/api/backup") {
      // Lance l’opération qui peut échouer afin de traiter proprement son erreur.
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
        // Renvoie le résultat au code qui a appelé cette fonction.
        return fs.createReadStream(file).pipe(res);
      } catch {
        // Construit et renvoie la réponse HTTP de cette route.
        return send(res, 500, { error: "Impossible de créer la sauvegarde." });
      }
    }
    // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
    if (req.method === "POST" && url.pathname === "/api/backup/restore") {
      // Lance l’opération qui peut échouer afin de traiter proprement son erreur.
      try {
        const snapshot = await readLargeBody(req, 128 * 1024 * 1024);
        // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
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
        // Répète le traitement pour chaque élément parcouru.
        for (const [key, raw] of Object.entries(snapshot.data)) {
          // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
          if (key === "helpstoreLicenseActivations") continue;
          // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
          if (!DATA_KEYS.has(key))
            throw new Error("La sauvegarde contient une clé inconnue.");
          const value = typeof raw === "string" ? JSON.parse(raw) : raw;
          // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
          if (key === "helpstoreUsers")
            restored[key] = JSON.stringify(normalizeUsers(tenantId, value));
          // Gère le cas qui ne correspond pas à la condition précédente.
          else
            restored[key] = JSON.stringify(
              validateDataValue(key, value),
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
        // Construit et renvoie la réponse HTTP de cette route.
        return send(res, 200, { ok: true, keys: Object.keys(restored).length });
      } catch (error) {
        // Construit et renvoie la réponse HTTP de cette route.
        return send(res, 400, {
          error: error.message || "Restauration impossible.",
        });
      }
    }
    res.setHeader("Allow", url.pathname.endsWith("/restore") ? "POST" : "GET");
    // Construit et renvoie la réponse HTTP de cette route.
    return send(res, 405, { error: "Méthode non autorisée." });
  }

  // --- DATA RESET (TENANT-SCOPED) ---
  return false;
};
