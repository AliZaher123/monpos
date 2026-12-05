"use strict";
module.exports = async function handle_user(req, res, url, ctx) {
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
  if (url.pathname.startsWith("/api/user/")) {
    const signedUser = validPosSession(req);
    const activeTenantId = getActiveTenantId(req);

    if (req.method === "GET" && url.pathname === "/api/user/status") {
      const tenant = activeTenantId ? getTenant(activeTenantId) : null;
      return send(res, 200, {
        authenticated: !!signedUser,
        tenantSelected: !!tenant,
        tenantName: tenant?.name || null,
        setupRequired: tenant ? storedUsers(tenant._id).length === 0 : false,
        user: signedUser
          ? { username: signedUser.username, role: signedUser.role }
          : null,
      });
    }

    if (req.method === "POST" && url.pathname === "/api/user/account") {
      if (!signedUser)
        return send(res, 401, { error: "Connexion utilisateur requise." });
      if (signedUser.role !== "Administrateur")
        return send(res, 403, {
          error: "Action rÃ©servÃ©e Ã  lâ€™administrateur.",
        });
      const tenantId = signedUser.tenantId;
      let data;
      try {
        data = await readBody(req);
      } catch {
        return send(res, 400, { error: "RequÃªte invalide." });
      }
      const users = storedUsers(tenantId).map((user) => ({ ...user }));
      const index = users.findIndex(
        (user) => user.username === String(data.username || ""),
      );
      if (index < 0) return send(res, 404, { error: "Compte introuvable." });
      const target = users[index],
        principal = primaryAdmin(users),
        isPrimary = target === principal;

      if (data.action === "delete") {
        if (isPrimary)
          return send(res, 403, {
            error:
              "Le compte administrateur principal ne peut pas Ãªtre supprimÃ©.",
          });
        if (target.role === "Administrateur")
          return send(res, 403, {
            error: "Un compte administrateur ne peut pas Ãªtre supprimÃ©.",
          });
        users.splice(index, 1);
      } else if (data.action === "update") {
        const username = String(data.newUsername || "")
            .trim()
            .slice(0, 50),
          role = String(data.role || "");
        if (
          isPrimary &&
          (username !== target.username || role !== "Administrateur")
        )
          return send(res, 403, {
            error:
              "Le nom et le rÃ´le du compte administrateur principal sont verrouillÃ©s.",
          });
        if (username.length < 2)
          return send(res, 400, {
            error: "Le nom doit contenir au moins 2 caractÃ¨res.",
          });
        if (!USER_ROLES.has(role))
          return send(res, 400, { error: "RÃ´le invalide." });
        if (target.role === "Administrateur" && role !== "Administrateur")
          return send(res, 403, {
            error: "Le rÃ´le du compte administrateur est protÃ©gÃ©.",
          });
        if (target.role !== "Administrateur" && role === "Administrateur")
          return send(res, 400, {
            error:
              "Le rÃ´le Administrateur ne peut pas Ãªtre attribuÃ© depuis Configuration.",
          });
        if (
          users.some(
            (user, i) =>
              i !== index &&
              user.username.toLowerCase() === username.toLowerCase(),
          )
        )
          return send(res, 409, {
            error: "Ce nom dâ€™utilisateur existe dÃ©jÃ .",
          });
        const pin = data.pin === undefined ? "" : String(data.pin);
        if (pin && !/^\d{4,12}$/.test(pin))
          return send(res, 400, {
            error: "Le code PIN doit contenir de 4 Ã  12 chiffres.",
          });
        if (username.toLowerCase() !== target.username.toLowerCase() && !pin)
          return send(res, 400, {
            error: "Un nouveau code PIN est requis pour changer le nom.",
          });
        if (isPrimary) {
          if (!pin)
            return send(res, 400, {
              error: "Saisissez le nouveau PIN administrateur.",
            });
          const currentPin = String(data.currentPin || "");
          if (!/^\d{4,12}$/.test(currentPin))
            return send(res, 400, {
              error: "Retapez lâ€™ancien code PIN administrateur.",
            });
          const actual = crypto.scryptSync(currentPin, target.salt, 64),
            expected = Buffer.from(target.pinHash, "hex");
          if (
            actual.length !== expected.length ||
            !crypto.timingSafeEqual(actual, expected)
          )
            return send(res, 403, {
              error: "Lâ€™ancien code PIN administrateur est incorrect.",
            });
        }
        if (pin) {
          for (let i = 0; i < users.length; i++) {
            if (i === index || !users[i].salt || !users[i].pinHash) continue;
            const probe = crypto.scryptSync(pin, users[i].salt, 64),
              expected = Buffer.from(users[i].pinHash, "hex");
            if (
              probe.length === expected.length &&
              crypto.timingSafeEqual(probe, expected)
            )
              return send(res, 409, {
                error: "Ce code PIN est dÃ©jÃ  utilisÃ©.",
              });
          }
          const salt = crypto.randomBytes(16).toString("hex");
          target.pinHash = crypto.scryptSync(pin, salt, 64).toString("hex");
          target.salt = salt;
        }
        target.username = username;
        target.role = role;
      } else {
        return send(res, 400, { error: "Action de compte inconnue." });
      }
      if (!users.some((user) => user.role === "Administrateur"))
        return send(res, 400, {
          error: "Conservez au moins un compte administrateur.",
        });
      try {
        await writeAppData(tenantId, "helpstoreUsers", JSON.stringify(users), {
          audit: {
            event: data.action === "delete" ? "user_deleted" : "user_updated",
            actor: signedUser.username,
            entityId: target.username,
          },
        });
      } catch (error) {
        return send(res, 400, {
          error: error.message || "Modification du compte impossible.",
        });
      }
      const updated = users.find(
        (user) => user.username === String(data.newUsername || ""),
      );
      return send(res, 200, {
        ok: true,
        user: updated
          ? { username: updated.username, role: updated.role }
          : null,
        users: publicUsers(tenantId),
      });
    }

    if (req.method === "POST" && url.pathname === "/api/user/login") {
      if (!activeTenantId)
        return send(res, 400, {
          error:
            "Aucune boutique sÃ©lectionnÃ©e. Connectez-vous via votre compte SaaS.",
        });
      const activeTenant = getTenant(activeTenantId);
      if (!activeTenant || activeTenant.status === "suspended")
        return send(res, 403, { error: "Ce compte boutique est suspendu." });
      if (isTenantExpired(activeTenant))
        return send(res, 403, {
          error:
            "Lâ€™abonnement de cette boutique a expirÃ©. Contactez lâ€™administrateur.",
        });
      if (rateLimited("pin:" + req.socket.remoteAddress))
        return send(res, 429, {
          error: "Trop de tentatives. RÃ©essayez dans dix minutes.",
        });
      let data;
      try {
        data = await readBody(req);
      } catch {
        return send(res, 400, { error: "RequÃªte invalide." });
      }
      const pin = String(data.pin || "");
      if (!/^\d{4,12}$/.test(pin))
        return send(res, 400, {
          error: "Le code PIN doit contenir de 4 Ã  12 chiffres.",
        });
      const user = storedUsers(activeTenantId).find((row) => {
        if (!row.salt || !row.pinHash) return false;
        const actual = crypto.scryptSync(pin, row.salt, 64),
          expected = Buffer.from(row.pinHash, "hex");
        return (
          actual.length === expected.length &&
          crypto.timingSafeEqual(actual, expected)
        );
      });
      if (!user) return send(res, 403, { error: "Code incorrect." });
      const exp = Date.now() + 8 * 60 * 60 * 1000,
        token = sign({
          tenantId: activeTenantId,
          username: user.username,
          exp,
        });
      res.writeHead(200, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
        "Set-Cookie": cookie(
          "hs_user",
          token,
          Math.floor((exp - Date.now()) / 1000),
        ),
      });
      return res.end(
        JSON.stringify({
          ok: true,
          user: { username: user.username, role: user.role },
        }),
      );
    }

    if (req.method === "POST" && url.pathname === "/api/user/logout") {
      res.writeHead(200, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
        "Set-Cookie": cookie("hs_user", "", 0),
      });
      return res.end('{"ok":true}');
    }
    return send(res, 404, { error: "Route utilisateur inconnue." });
  }

  // --- SALES CHECKOUT (TENANT-SCOPED) ---
  return false;
};
