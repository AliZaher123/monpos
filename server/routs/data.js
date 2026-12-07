"use strict";
module.exports = async function handle_data(req, res, url, ctx) {
  const {
    db,
    send,
    readBody,
    readLargeBody,
    readData,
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
  if (url.pathname === "/api/data/reset") {
    const user = validPosSession(req);
    if (!user)
      return send(res, 401, { error: "Connexion utilisateur requise." });
    if (user.role !== "Administrateur")
      return send(res, 403, {
        error: "Action réservée à l’administrateur.",
      });
    if (req.method !== "POST") {
      res.setHeader("Allow", "POST");
      return send(res, 405, { error: "Méthode non autorisée." });
    }
    try {
      await createBackup(user.tenantId);
      const resetData = {
        helpstoreProducts: "[]",
        helpstoreServices: "[]",
        helpstoreInventory: "{}",
        helpstoreSales: "[]",
        helpstoreExpenses: "[]",
        helpstoreCategories: "[]",
      };
      await writeAppDataBatch(user.tenantId, resetData, {
        audit: {
          event: "test_data_reset",
          actor: user.username,
          entityId: "production-reset",
        },
      });
      return send(res, 200, { ok: true, keys: Object.keys(resetData).length });
    } catch (error) {
      return send(res, 500, {
        error: error.message || "Réinitialisation impossible.",
      });
    }
  }

  // --- GENERIC DATA API (TENANT-SCOPED) ---
  if (url.pathname === "/api/data") {
    const user = validPosSession(req);
    if (!user)
      return send(res, 401, { error: "Connexion utilisateur requise." });
    const tenantId = user.tenantId;
    if (req.method === "GET") {
      return send(res, 200, {
        data: scopedData(tenantId, readData(tenantId), user),
        hiddenKeys:
          user.role === "Caissier"
            ? ["helpstoreExpenses", "helpstoreUsers"]
            : [],
      });
    }
    if (req.method === "POST" || req.method === "DELETE") {
      let data;
      try {
        data = await readLargeBody(req);
      } catch {
        return send(res, 400, {
          error: "Données invalides ou trop volumineuses.",
        });
      }
      if (!DATA_KEYS.has(data.key))
        return send(res, 400, { error: "Clé de données non autorisée." });
      if (
        (data.key === "helpstoreUsers" && user.role !== "Administrateur") ||
        (data.key === "helpstoreConfig" &&
          !["Administrateur", "Responsable"].includes(user.role))
      ) {
        return send(res, 403, {
          error: "Votre rôle ne permet pas cette modification.",
        });
      }
      if (
        user.role === "Caissier" &&
        [
          "helpstoreProducts",
          "helpstoreServices",
          "helpstoreInventory",
          "helpstoreExpenses",
          "helpstoreCategories",
        ].includes(data.key)
      ) {
        return send(res, 403, {
          error: "Votre rôle ne permet pas cette modification.",
        });
      }
      if (req.method === "POST" && data.key === "helpstoreUsers")
        return send(res, 403, {
          error: "Gérez les comptes depuis la section Utilisateurs et accès.",
        });
      if (req.method === "DELETE") {
        if (data.key === "helpstoreUsers")
          return send(res, 403, {
            error:
              "Les comptes utilisateurs ne peuvent pas être supprimés en bloc.",
          });
        if (user.role === "Caissier")
          return send(res, 403, {
            error: "Votre rôle ne permet pas cette suppression.",
          });
        await deleteAppData(tenantId, data.key, {
          audit: {
            event: "data_deleted",
            actor: user.username,
            entityId: data.key,
          },
        });
        return send(res, 200, { ok: true });
      }
      if (typeof data.value !== "string")
        return send(res, 400, { error: "Valeur invalide." });
      try {
        const value = JSON.parse(data.value);
        validateDataValue(data.key, value);
        if (data.key === "helpstoreSales") {
          const snapshot = readData(tenantId),
            current = JSON.parse(snapshot.helpstoreSales || "[]");
          if (user.role === "Caissier") {
            const byId = new Map(current.map((sale) => [sale.id, sale]));
            for (const sale of value) {
              const saved = byId.get(sale.id);
              if (
                !saved ||
                JSON.stringify([
                  sale.id,
                  sale.date,
                  sale.total,
                  sale.items,
                  sale.amountPaid,
                  sale.paymentMethod,
                ]) !==
                  JSON.stringify([
                    saved.id,
                    saved.date,
                    saved.total,
                    saved.items,
                    saved.amountPaid,
                    saved.paymentMethod,
                  ])
              ) {
                return send(res, 403, {
                  error:
                    "Les ventes sont enregistrées par la validation sécurisée de la caisse.",
                });
              }
            }
            return send(res, 200, { ok: true });
          }
          if (!Array.isArray(current)) throw new Error("invalid_sales");
          const byId = new Map(current.map((sale) => [sale.id, sale]));
          let inventory = JSON.parse(snapshot.helpstoreInventory || "{}");
          const audits = [];
          for (const incoming of value) {
            const saved = byId.get(incoming.id);
            if (!saved)
              throw new Error(
                "Les ventes doivent être créées depuis la caisse.",
              );
            if (
              incoming.status === "cancelled" &&
              saved.status !== "cancelled"
            ) {
              const reason = String(incoming.cancelReason || "")
                .trim()
                .slice(0, 300);
              if (!reason)
                throw new Error("Un motif est requis pour annuler une vente.");
              const cancelledAt = new Date().toISOString();
              byId.set(saved.id, {
                ...saved,
                status: "cancelled",
                cancelReason: reason,
                cancelledAt,
              });
              for (const movement of saved.stockMovements || []) {
                const id = String(movement.productId),
                  record = inventory[id];
                if (
                  record &&
                  record.quantity !== null &&
                  record.quantity !== undefined &&
                  record.quantity !== ""
                ) {
                  inventory[id] = {
                    ...record,
                    quantity:
                      Number(record.quantity) +
                      (Number(movement.quantity) || 0),
                    updatedAt: cancelledAt,
                  };
                }
              }
              audits.push({
                event: "sale_cancelled",
                actor: user.username,
                entityId: String(saved.id),
                occurredAt: cancelledAt,
              });
            }
            if (
              incoming.notesUpdatedAt &&
              Date.parse(incoming.notesUpdatedAt) >
                Date.parse(saved.notesUpdatedAt || "1970-01-01T00:00:00.000Z")
            ) {
              byId.set(saved.id, {
                ...byId.get(saved.id),
                notes: String(incoming.notes || "").slice(0, 500),
                notesUpdatedAt: new Date().toISOString(),
              });
            }
          }
          const entries = {
            helpstoreSales: JSON.stringify([...byId.values()]),
          };
          if (snapshot.helpstoreInventory || Object.keys(inventory).length)
            entries.helpstoreInventory = JSON.stringify(inventory);
          await writeAppDataBatch(tenantId, entries);
          for (const audit of audits)
            await writeAppDataBatch(tenantId, {}, { audit });
          return send(res, 200, { ok: true });
        }
        if (user.role === "Caissier" && data.key === "helpstoreInventory") {
          const current = JSON.parse(readData(tenantId)[data.key] || "{}");
          if (JSON.stringify(value) !== JSON.stringify(current))
            return send(res, 403, {
              error:
                "Le stock est modifié par le serveur lors de chaque vente.",
            });
          return send(res, 200, { ok: true });
        }
        const stored =
          data.key === "helpstoreUsers"
            ? JSON.stringify(normalizeUsers(tenantId, value))
            : data.value;
        await writeAppData(tenantId, data.key, stored, {
          audit: {
            event: "data_updated",
            actor: user.username,
            entityId: data.key,
          },
        });
      } catch (error) {
        return send(res, 400, {
          error:
            error.message ||
            "La valeur doit être du JSON valide et respecter le schéma.",
        });
      }
      return send(res, 200, { ok: true });
    }
    res.setHeader("Allow", "GET, POST, DELETE");
    return send(res, 405, { error: "Méthode non autorisée." });
  }

  // --- STATIC & APP PAGES ---
  return false;
};
