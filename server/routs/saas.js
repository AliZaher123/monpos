// Rôle du fichier : API SaaS de création de compte, connexion et sélection d’une boutique.
"use strict";
module.exports = async function handle_saas(req, res, url, ctx) {
  const {
    db,
    send,
    readBody,
    readLargeBody,
    readData,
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
    findTenantByEmail,
    findTenantByIdentifier,
  } = db;
  // Routes de création de compte, connexion propriétaire et sélection du tenant.
  if (url.pathname.startsWith("/api/saas/")) {
    // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
    if (req.method === "POST" && url.pathname === "/api/saas/signup") {
      // Construit et renvoie la réponse HTTP de cette route.
      return send(res, 403, {
        error: "La création de compte est gérée par l’administrateur.",
      });
    }

    // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
    if (req.method === "POST" && url.pathname === "/api/saas/login") {
      // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
      if (rateLimited("saas_login:" + req.socket.remoteAddress))
        // Construit et renvoie la réponse HTTP de cette route.
        return send(res, 429, {
          error: "Trop de tentatives. Réessayez plus tard.",
        });
      let data;
      // Lance l’opération qui peut échouer afin de traiter proprement son erreur.
      try {
        data = await readBody(req);
      } catch {
        // Construit et renvoie la réponse HTTP de cette route.
        return send(res, 400, { error: "Requête invalide." });
      }
      const email = String(data.email || "")
        .trim()
        .toLowerCase();
      const password = String(data.password || "");
      const tenant = await findTenantByEmail(email);
      // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
      if (
        !tenant ||
        !verifyPassword(password, tenant.passwordSalt, tenant.passwordHash)
      ) {
        // Construit et renvoie la réponse HTTP de cette route.
        return send(res, 403, { error: "E-mail ou mot de passe incorrect." });
      }
      // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
      if (tenant.status === "suspended")
        // Construit et renvoie la réponse HTTP de cette route.
        return send(res, 403, { error: "Ce compte boutique est suspendu." });
      // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
      if (isTenantExpired(tenant))
        // Construit et renvoie la réponse HTTP de cette route.
        return send(res, 403, {
          error:
            "L’abonnement de cette boutique a expiré. Contactez l’administrateur.",
        });

      const adminUser = primaryAdmin(storedUsers(tenant._id));
      // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
      if (!adminUser)
        // Construit et renvoie la réponse HTTP de cette route.
        return send(res, 409, {
          error: "Le compte administrateur de cette boutique n’est pas initialisé.",
        });
      const exp = Date.now() + 8 * 60 * 60 * 1000;
      const token = sign({ tenantId: tenant._id, username: adminUser.username, exp });
      res.writeHead(200, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
        "Set-Cookie": [
          cookie("hs_user", token, Math.floor((exp - Date.now()) / 1000)),
          cookie("hs_tenant", tenant._id, 30 * 24 * 3600),
        ],
      });
      // Renvoie le résultat au code qui a appelé cette fonction.
      return res.end(
        JSON.stringify({
          ok: true,
          tenant: {
            id: tenant._id,
            name: tenant.name,
            slug: tenant.slug,
          },
          user: { username: adminUser.username, role: adminUser.role },
        }),
      );
    }

    // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
    if (req.method === "POST" && url.pathname === "/api/saas/select-tenant") {
      let data;
      // Lance l’opération qui peut échouer afin de traiter proprement son erreur.
      try {
        data = await readBody(req);
      } catch {
        // Construit et renvoie la réponse HTTP de cette route.
        return send(res, 400, { error: "Requête invalide." });
      }
      const identifier = String(data.identifier || "")
        .trim()
        .toLowerCase();
      const tenant = await findTenantByIdentifier(identifier);
      // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
      if (!tenant) return send(res, 404, { error: "Boutique introuvable." });
      res.writeHead(200, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
        "Set-Cookie": cookie("hs_tenant", tenant._id, 30 * 24 * 3600),
      });
      // Renvoie le résultat au code qui a appelé cette fonction.
      return res.end(
        JSON.stringify({
          ok: true,
          tenant: { id: tenant._id, name: tenant.name, slug: tenant.slug },
        }),
      );
    }

    // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
    if (req.method === "GET" && url.pathname === "/api/saas/tenant") {
      const session = validPosSession(req);
      // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
      if (!session) return send(res, 401, { error: "Connexion requise." });
      const tenant = getTenant(session.tenantId);
      const data = readData(session.tenantId);
      let productsCount = 0;
      // Lance l’opération qui peut échouer afin de traiter proprement son erreur.
      try {
        productsCount = JSON.parse(data.helpstoreProducts || "[]").length;
      } catch {}
      const usersCount = storedUsers(session.tenantId).length;
      // Construit et renvoie la réponse HTTP de cette route.
      return send(res, 200, {
        tenant: {
          id: tenant._id,
          name: tenant.name,
          slug: tenant.slug,
          ownerEmail: tenant.ownerEmail,
          status: tenant.status,
          usage: { users: usersCount, products: productsCount },
        },
      });
    }

    // Construit et renvoie la réponse HTTP de cette route.
    return send(res, 404, { error: "Route SaaS inconnue." });
  }

  // --- USER ROUTES (TENANT-SCOPED) ---
  return false;
};
