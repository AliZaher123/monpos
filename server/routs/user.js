"use strict";
module.exports = async function handle_user(req, res, url, ctx) {
  const {
    db,
    send,
    readBody,
    readLargeBody,
    getTenant,
    writeAppData,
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
  if (url.pathname.startsWith("/api/user/")) {
    const signedUser = validPosSession(req);
    const activeTenantId = getActiveTenantId(req);

    if (req.method === "POST" && url.pathname === "/api/user/bootstrap") {
      if (!activeTenantId)
        return send(res, 400, { error: "Sélectionnez d’abord une boutique." });
      if (storedUsers(activeTenantId).length)
        return send(res, 409, { error: "Le compte administrateur existe déjà." });
      if (rateLimited("bootstrap:" + req.socket.remoteAddress))
        return send(res, 429, { error: "Trop de tentatives. Réessayez dans dix minutes." });
      let data;
      try {
        data = await readBody(req);
      } catch {
        return send(res, 400, { error: "Requête invalide." });
      }
      const pin = String(data.pin || "");
      if (!/^\d{4,12}$/.test(pin))
        return send(res, 400, { error: "Le code PIN doit contenir de 4 à 12 chiffres." });
      const salt = crypto.randomBytes(16).toString("hex");
      const admin = {
        username: "admin",
        role: "Administrateur",
        isPrimaryAdmin: true,
        salt,
        pinHash: crypto.scryptSync(pin, salt, 64).toString("hex"),
      };
      try {
        await writeAppData(activeTenantId, "helpstoreUsers", JSON.stringify([admin]), {
          audit: { event: "admin_bootstrapped", actor: "admin", entityId: activeTenantId },
        });
      } catch (error) {
        return send(res, 500, { error: error.message || "Création du compte impossible." });
      }
      const exp = Date.now() + 8 * 60 * 60 * 1000;
      const token = sign({ tenantId: activeTenantId, username: "admin", exp });
      res.writeHead(200, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
        "Set-Cookie": cookie("hs_user", token, Math.floor((exp - Date.now()) / 1000)),
      });
      return res.end(JSON.stringify({ ok: true, user: { username: "admin", role: "Administrateur" } }));
    }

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
          error: "Action réservée à l’administrateur.",
        });
      const tenantId = signedUser.tenantId;
      let data;
      try {
        data = await readBody(req);
      } catch {
        return send(res, 400, { error: "Requête invalide." });
      }
      const users = storedUsers(tenantId).map((user) => ({ ...user }));
      if (data.action === "create") {
        const username = String(data.username || "").trim().slice(0, 50);
        const role = String(data.role || "");
        const pin = String(data.pin || "");
        if (username.length < 2)
          return send(res, 400, { error: "Le nom doit contenir au moins 2 caractères." });
        if (!USER_ROLES.has(role))
          return send(res, 400, { error: "Rôle invalide." });
        if (role === "Administrateur")
          return send(res, 403, { error: "Le rôle Administrateur ne peut pas être attribué depuis Configuration." });
        if (!/^\d{4,12}$/.test(pin))
          return send(res, 400, { error: "Le code PIN doit contenir de 4 à 12 chiffres." });
        if (username.toLowerCase() === "admin")
          return send(res, 409, { error: "Ce nom est réservé au compte administrateur principal." });
        if (users.some((user) => user.username.toLowerCase() === username.toLowerCase()))
          return send(res, 409, { error: "Ce nom d’utilisateur existe déjà." });
        for (const user of users) {
          if (!user.salt || !user.pinHash) continue;
          const probe = crypto.scryptSync(pin, user.salt, 64);
          const expected = Buffer.from(user.pinHash, "hex");
          if (probe.length === expected.length && crypto.timingSafeEqual(probe, expected))
            return send(res, 409, { error: "Ce code PIN est déjà utilisé." });
        }
        const salt = crypto.randomBytes(16).toString("hex");
        users.push({
          username,
          role,
          salt,
          pinHash: crypto.scryptSync(pin, salt, 64).toString("hex"),
        });
        try {
          await writeAppData(tenantId, "helpstoreUsers", JSON.stringify(users), {
            audit: { event: "user_created", actor: signedUser.username, entityId: username },
          });
        } catch (error) {
          return send(res, 400, { error: error.message || "Création du compte impossible." });
        }
        return send(res, 201, {
          ok: true,
          user: { username, role, isPrimaryAdmin: false },
          users: publicUsers(tenantId),
        });
      }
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
              "Le compte administrateur principal ne peut pas être supprimé.",
          });
        if (target.role === "Administrateur")
          return send(res, 403, {
            error: "Un compte administrateur ne peut pas être supprimé.",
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
              "Le nom et le rôle du compte administrateur principal sont verrouillés.",
          });
        if (username.length < 2)
          return send(res, 400, {
            error: "Le nom doit contenir au moins 2 caractères.",
          });
        if (!USER_ROLES.has(role))
          return send(res, 400, { error: "Rôle invalide." });
        if (target.role === "Administrateur" && role !== "Administrateur")
          return send(res, 403, {
            error: "Le rôle du compte administrateur est protégé.",
          });
        if (target.role !== "Administrateur" && role === "Administrateur")
          return send(res, 400, {
            error:
              "Le rôle Administrateur ne peut pas être attribué depuis Configuration.",
          });
        if (
          users.some(
            (user, i) =>
              i !== index &&
              user.username.toLowerCase() === username.toLowerCase(),
          )
        )
          return send(res, 409, {
            error: "Ce nom d’utilisateur existe déjà.",
          });
        const pin = data.pin === undefined ? "" : String(data.pin);
        if (pin && !/^\d{4,12}$/.test(pin))
          return send(res, 400, {
            error: "Le code PIN doit contenir de 4 à 12 chiffres.",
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
              error: "Retapez l’ancien code PIN administrateur.",
            });
          const actual = crypto.scryptSync(currentPin, target.salt, 64),
            expected = Buffer.from(target.pinHash, "hex");
          if (
            actual.length !== expected.length ||
            !crypto.timingSafeEqual(actual, expected)
          )
            return send(res, 403, {
              error: "L’ancien code PIN administrateur est incorrect.",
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
                error: "Ce code PIN est déjà utilisé.",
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
            "Aucune boutique sélectionnée. Connectez-vous via votre compte SaaS.",
        });
      const activeTenant = getTenant(activeTenantId);
      if (!activeTenant || activeTenant.status === "suspended")
        return send(res, 403, { error: "Ce compte boutique est suspendu." });
      if (isTenantExpired(activeTenant))
        return send(res, 403, {
          error:
            "L’abonnement de cette boutique a expiré. Contactez l’administrateur.",
        });
      if (rateLimited("pin:" + req.socket.remoteAddress))
        return send(res, 429, {
          error: "Trop de tentatives. Réessayez dans dix minutes.",
        });
      let data;
      try {
        data = await readBody(req);
      } catch {
        return send(res, 400, { error: "Requête invalide." });
      }
      const pin = String(data.pin || "");
      if (!/^\d{4,12}$/.test(pin))
        return send(res, 400, {
          error: "Le code PIN doit contenir de 4 à 12 chiffres.",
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
