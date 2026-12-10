// Rôle du fichier : API de session utilisateur, connexion PIN et gestion des comptes de la boutique.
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
  // Routes des comptes boutique : premier administrateur, état de session, PIN et déconnexion.
  if (url.pathname.startsWith("/api/user/")) {
    const signedUser = validPosSession(req);
    const activeTenantId = getActiveTenantId(req);

    // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
    if (req.method === "POST" && url.pathname === "/api/user/bootstrap") {
      // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
      if (!activeTenantId)
        // Construit et renvoie la réponse HTTP de cette route.
        return send(res, 400, { error: "Sélectionnez d’abord une boutique." });
      // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
      if (storedUsers(activeTenantId).length)
        // Construit et renvoie la réponse HTTP de cette route.
        return send(res, 409, { error: "Le compte administrateur existe déjà." });
      // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
      if (rateLimited("bootstrap:" + req.socket.remoteAddress))
        // Construit et renvoie la réponse HTTP de cette route.
        return send(res, 429, { error: "Trop de tentatives. Réessayez dans dix minutes." });
      let data;
      // Lance l’opération qui peut échouer afin de traiter proprement son erreur.
      try {
        data = await readBody(req);
      } catch {
        // Construit et renvoie la réponse HTTP de cette route.
        return send(res, 400, { error: "Requête invalide." });
      }
      const pin = String(data.pin || "");
      // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
      if (!/^\d{4,12}$/.test(pin))
        // Construit et renvoie la réponse HTTP de cette route.
        return send(res, 400, { error: "Le code PIN doit contenir de 4 à 12 chiffres." });
      const salt = crypto.randomBytes(16).toString("hex");
      const admin = {
        username: "admin",
        role: "Administrateur",
        isPrimaryAdmin: true,
        salt,
        pinHash: crypto.scryptSync(pin, salt, 64).toString("hex"),
      };
      // Lance l’opération qui peut échouer afin de traiter proprement son erreur.
      try {
        await writeAppData(activeTenantId, "helpstoreUsers", JSON.stringify([admin]), {
          audit: { event: "admin_bootstrapped", actor: "admin", entityId: activeTenantId },
        });
      } catch (error) {
        // Construit et renvoie la réponse HTTP de cette route.
        return send(res, 500, { error: error.message || "Création du compte impossible." });
      }
      const exp = Date.now() + 8 * 60 * 60 * 1000;
      const token = sign({ tenantId: activeTenantId, username: "admin", exp });
      res.writeHead(200, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
        "Set-Cookie": cookie("hs_user", token, Math.floor((exp - Date.now()) / 1000)),
      });
      // Renvoie le résultat au code qui a appelé cette fonction.
      return res.end(JSON.stringify({ ok: true, user: { username: "admin", role: "Administrateur" } }));
    }

    // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
    if (req.method === "GET" && url.pathname === "/api/user/status") {
      const tenant = activeTenantId ? getTenant(activeTenantId) : null;
      // Construit et renvoie la réponse HTTP de cette route.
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

    // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
    if (req.method === "POST" && url.pathname === "/api/user/account") {
      // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
      if (!signedUser)
        // Construit et renvoie la réponse HTTP de cette route.
        return send(res, 401, { error: "Connexion utilisateur requise." });
      // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
      if (signedUser.role !== "Administrateur")
        // Construit et renvoie la réponse HTTP de cette route.
        return send(res, 403, {
          error: "Action réservée à l’administrateur.",
        });
      const tenantId = signedUser.tenantId;
      let data;
      // Lance l’opération qui peut échouer afin de traiter proprement son erreur.
      try {
        data = await readBody(req);
      } catch {
        // Construit et renvoie la réponse HTTP de cette route.
        return send(res, 400, { error: "Requête invalide." });
      }
      const users = storedUsers(tenantId).map((user) => ({ ...user }));
      // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
      if (data.action === "create") {
        const username = String(data.username || "").trim().slice(0, 50);
        const role = String(data.role || "");
        const pin = String(data.pin || "");
        // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
        if (username.length < 2)
          // Construit et renvoie la réponse HTTP de cette route.
          return send(res, 400, { error: "Le nom doit contenir au moins 2 caractères." });
        // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
        if (!USER_ROLES.has(role))
          // Construit et renvoie la réponse HTTP de cette route.
          return send(res, 400, { error: "Rôle invalide." });
        // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
        if (role === "Administrateur")
          // Construit et renvoie la réponse HTTP de cette route.
          return send(res, 403, { error: "Le rôle Administrateur ne peut pas être attribué depuis Configuration." });
        // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
        if (!/^\d{4,12}$/.test(pin))
          // Construit et renvoie la réponse HTTP de cette route.
          return send(res, 400, { error: "Le code PIN doit contenir de 4 à 12 chiffres." });
        // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
        if (username.toLowerCase() === "admin")
          // Construit et renvoie la réponse HTTP de cette route.
          return send(res, 409, { error: "Ce nom est réservé au compte administrateur principal." });
        // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
        if (users.some((user) => user.username.toLowerCase() === username.toLowerCase()))
          // Construit et renvoie la réponse HTTP de cette route.
          return send(res, 409, { error: "Ce nom d’utilisateur existe déjà." });
        // Répète le traitement pour chaque élément parcouru.
        for (const user of users) {
          // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
          if (!user.salt || !user.pinHash) continue;
          const probe = crypto.scryptSync(pin, user.salt, 64);
          const expected = Buffer.from(user.pinHash, "hex");
          // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
          if (probe.length === expected.length && crypto.timingSafeEqual(probe, expected))
            // Construit et renvoie la réponse HTTP de cette route.
            return send(res, 409, { error: "Ce code PIN est déjà utilisé." });
        }
        const salt = crypto.randomBytes(16).toString("hex");
        users.push({
          username,
          role,
          salt,
          pinHash: crypto.scryptSync(pin, salt, 64).toString("hex"),
        });
        // Lance l’opération qui peut échouer afin de traiter proprement son erreur.
        try {
          await writeAppData(tenantId, "helpstoreUsers", JSON.stringify(users), {
            audit: { event: "user_created", actor: signedUser.username, entityId: username },
          });
        } catch (error) {
          // Construit et renvoie la réponse HTTP de cette route.
          return send(res, 400, { error: error.message || "Création du compte impossible." });
        }
        // Construit et renvoie la réponse HTTP de cette route.
        return send(res, 201, {
          ok: true,
          user: { username, role, isPrimaryAdmin: false },
          users: publicUsers(tenantId),
        });
      }
      const index = users.findIndex(
        (user) => user.username === String(data.username || ""),
      );
      // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
      if (index < 0) return send(res, 404, { error: "Compte introuvable." });
      const target = users[index],
        principal = primaryAdmin(users),
        isPrimary = target === principal;

      // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
      if (data.action === "delete") {
        // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
        if (isPrimary)
          // Construit et renvoie la réponse HTTP de cette route.
          return send(res, 403, {
            error:
              "Le compte administrateur principal ne peut pas être supprimé.",
          });
        // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
        if (target.role === "Administrateur")
          // Construit et renvoie la réponse HTTP de cette route.
          return send(res, 403, {
            error: "Un compte administrateur ne peut pas être supprimé.",
          });
        users.splice(index, 1);
      } else if (data.action === "update") {
        const username = String(data.newUsername || "")
            .trim()
            .slice(0, 50),
          role = String(data.role || "");
        // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
        if (
          isPrimary &&
          (username !== target.username || role !== "Administrateur")
        )
          // Construit et renvoie la réponse HTTP de cette route.
          return send(res, 403, {
            error:
              "Le nom et le rôle du compte administrateur principal sont verrouillés.",
          });
        // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
        if (username.length < 2)
          // Construit et renvoie la réponse HTTP de cette route.
          return send(res, 400, {
            error: "Le nom doit contenir au moins 2 caractères.",
          });
        // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
        if (!USER_ROLES.has(role))
          // Construit et renvoie la réponse HTTP de cette route.
          return send(res, 400, { error: "Rôle invalide." });
        // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
        if (target.role === "Administrateur" && role !== "Administrateur")
          // Construit et renvoie la réponse HTTP de cette route.
          return send(res, 403, {
            error: "Le rôle du compte administrateur est protégé.",
          });
        // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
        if (target.role !== "Administrateur" && role === "Administrateur")
          // Construit et renvoie la réponse HTTP de cette route.
          return send(res, 400, {
            error:
              "Le rôle Administrateur ne peut pas être attribué depuis Configuration.",
          });
        // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
        if (
          users.some(
            (user, i) =>
              i !== index &&
              user.username.toLowerCase() === username.toLowerCase(),
          )
        )
          // Construit et renvoie la réponse HTTP de cette route.
          return send(res, 409, {
            error: "Ce nom d’utilisateur existe déjà.",
          });
        const pin = data.pin === undefined ? "" : String(data.pin);
        // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
        if (pin && !/^\d{4,12}$/.test(pin))
          // Construit et renvoie la réponse HTTP de cette route.
          return send(res, 400, {
            error: "Le code PIN doit contenir de 4 à 12 chiffres.",
          });
        // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
        if (username.toLowerCase() !== target.username.toLowerCase() && !pin)
          // Construit et renvoie la réponse HTTP de cette route.
          return send(res, 400, {
            error: "Un nouveau code PIN est requis pour changer le nom.",
          });
        // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
        if (isPrimary) {
          // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
          if (!pin)
            // Construit et renvoie la réponse HTTP de cette route.
            return send(res, 400, {
              error: "Saisissez le nouveau PIN administrateur.",
            });
          const currentPin = String(data.currentPin || "");
          // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
          if (!/^\d{4,12}$/.test(currentPin))
            // Construit et renvoie la réponse HTTP de cette route.
            return send(res, 400, {
              error: "Retapez l’ancien code PIN administrateur.",
            });
          const actual = crypto.scryptSync(currentPin, target.salt, 64),
            expected = Buffer.from(target.pinHash, "hex");
          // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
          if (
            actual.length !== expected.length ||
            !crypto.timingSafeEqual(actual, expected)
          )
            // Construit et renvoie la réponse HTTP de cette route.
            return send(res, 403, {
              error: "L’ancien code PIN administrateur est incorrect.",
            });
        }
        // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
        if (pin) {
          // Répète le traitement pour chaque élément parcouru.
          for (let i = 0; i < users.length; i++) {
            // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
            if (i === index || !users[i].salt || !users[i].pinHash) continue;
            const probe = crypto.scryptSync(pin, users[i].salt, 64),
              expected = Buffer.from(users[i].pinHash, "hex");
            // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
            if (
              probe.length === expected.length &&
              crypto.timingSafeEqual(probe, expected)
            )
              // Construit et renvoie la réponse HTTP de cette route.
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
        // Construit et renvoie la réponse HTTP de cette route.
        return send(res, 400, { error: "Action de compte inconnue." });
      }
      // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
      if (!users.some((user) => user.role === "Administrateur"))
        // Construit et renvoie la réponse HTTP de cette route.
        return send(res, 400, {
          error: "Conservez au moins un compte administrateur.",
        });
      // Lance l’opération qui peut échouer afin de traiter proprement son erreur.
      try {
        await writeAppData(tenantId, "helpstoreUsers", JSON.stringify(users), {
          audit: {
            event: data.action === "delete" ? "user_deleted" : "user_updated",
            actor: signedUser.username,
            entityId: target.username,
          },
        });
      } catch (error) {
        // Construit et renvoie la réponse HTTP de cette route.
        return send(res, 400, {
          error: error.message || "Modification du compte impossible.",
        });
      }
      const updated = users.find(
        (user) => user.username === String(data.newUsername || ""),
      );
      // Construit et renvoie la réponse HTTP de cette route.
      return send(res, 200, {
        ok: true,
        user: updated
          ? { username: updated.username, role: updated.role }
          : null,
        users: publicUsers(tenantId),
      });
    }

    // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
    if (req.method === "POST" && url.pathname === "/api/user/login") {
      // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
      if (!activeTenantId)
        // Construit et renvoie la réponse HTTP de cette route.
        return send(res, 400, {
          error:
            "Aucune boutique sélectionnée. Connectez-vous via votre compte SaaS.",
        });
      const activeTenant = getTenant(activeTenantId);
      // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
      if (!activeTenant || activeTenant.status === "suspended")
        // Construit et renvoie la réponse HTTP de cette route.
        return send(res, 403, { error: "Ce compte boutique est suspendu." });
      // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
      if (isTenantExpired(activeTenant))
        // Construit et renvoie la réponse HTTP de cette route.
        return send(res, 403, {
          error:
            "L’abonnement de cette boutique a expiré. Contactez l’administrateur.",
        });
      // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
      if (rateLimited("pin:" + req.socket.remoteAddress))
        // Construit et renvoie la réponse HTTP de cette route.
        return send(res, 429, {
          error: "Trop de tentatives. Réessayez dans dix minutes.",
        });
      let data;
      // Lance l’opération qui peut échouer afin de traiter proprement son erreur.
      try {
        data = await readBody(req);
      } catch {
        // Construit et renvoie la réponse HTTP de cette route.
        return send(res, 400, { error: "Requête invalide." });
      }
      const pin = String(data.pin || "");
      // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
      if (!/^\d{4,12}$/.test(pin))
        // Construit et renvoie la réponse HTTP de cette route.
        return send(res, 400, {
          error: "Le code PIN doit contenir de 4 à 12 chiffres.",
        });
      const user = storedUsers(activeTenantId).find((row) => {
        // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
        if (!row.salt || !row.pinHash) return false;
        const actual = crypto.scryptSync(pin, row.salt, 64),
          expected = Buffer.from(row.pinHash, "hex");
        // Renvoie le résultat au code qui a appelé cette fonction.
        return (
          actual.length === expected.length &&
          crypto.timingSafeEqual(actual, expected)
        );
      });
      // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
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
      // Renvoie le résultat au code qui a appelé cette fonction.
      return res.end(
        JSON.stringify({
          ok: true,
          user: { username: user.username, role: user.role },
        }),
      );
    }

    // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
    if (req.method === "POST" && url.pathname === "/api/user/logout") {
      res.writeHead(200, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
        "Set-Cookie": cookie("hs_user", "", 0),
      });
      // Renvoie le résultat au code qui a appelé cette fonction.
      return res.end('{"ok":true}');
    }
    // Construit et renvoie la réponse HTTP de cette route.
    return send(res, 404, { error: "Route utilisateur inconnue." });
  }

  // --- SALES CHECKOUT (TENANT-SCOPED) ---
  return false;
};
