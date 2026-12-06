"use strict";
module.exports = async function handle_saas(req, res, url, ctx) {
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
    findTenantByEmail,
    findTenantByIdentifier,
  } = db;
  if (url.pathname.startsWith("/api/saas/")) {
    if (req.method === "POST" && url.pathname === "/api/saas/signup") {
      return send(res, 403, {
        error: "La crÃ©ation de compte est gÃ©rÃ©e par lâ€™administrateur.",
      });
    }

    if (req.method === "POST" && url.pathname === "/api/saas/login") {
      if (rateLimited("saas_login:" + req.socket.remoteAddress))
        return send(res, 429, {
          error: "Trop de tentatives. RÃ©essayez plus tard.",
        });
      let data;
      try {
        data = await readBody(req);
      } catch {
        return send(res, 400, { error: "RequÃªte invalide." });
      }
      const email = String(data.email || "")
        .trim()
        .toLowerCase();
      const password = String(data.password || "");
      const tenant = await findTenantByEmail(email);
      if (
        !tenant ||
        !verifyPassword(password, tenant.passwordSalt, tenant.passwordHash)
      ) {
        return send(res, 403, { error: "E-mail ou mot de passe incorrect." });
      }
      if (tenant.status === "suspended")
        return send(res, 403, { error: "Ce compte boutique est suspendu." });
      if (isTenantExpired(tenant))
        return send(res, 403, {
          error:
            "Lâ€™abonnement de cette boutique a expirÃ©. Contactez lâ€™administrateur.",
        });

      const exp = Date.now() + 8 * 60 * 60 * 1000;
      const token = sign({ tenantId: tenant._id, username: "admin", exp });
      res.writeHead(200, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
        "Set-Cookie": [
          cookie("hs_user", token, Math.floor((exp - Date.now()) / 1000)),
          cookie("hs_tenant", tenant._id, 30 * 24 * 3600),
        ],
      });
      return res.end(
        JSON.stringify({
          ok: true,
          tenant: {
            id: tenant._id,
            name: tenant.name,
            slug: tenant.slug,
            plan: tenant.plan,
          },
        }),
      );
    }

    if (req.method === "POST" && url.pathname === "/api/saas/select-tenant") {
      let data;
      try {
        data = await readBody(req);
      } catch {
        return send(res, 400, { error: "RequÃªte invalide." });
      }
      const identifier = String(data.identifier || "")
        .trim()
        .toLowerCase();
      const tenant = await findTenantByIdentifier(identifier);
      if (!tenant) return send(res, 404, { error: "Boutique introuvable." });
      res.writeHead(200, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
        "Set-Cookie": cookie("hs_tenant", tenant._id, 30 * 24 * 3600),
      });
      return res.end(
        JSON.stringify({
          ok: true,
          tenant: { id: tenant._id, name: tenant.name, slug: tenant.slug },
        }),
      );
    }

    if (req.method === "GET" && url.pathname === "/api/saas/tenant") {
      const session = validPosSession(req);
      if (!session) return send(res, 401, { error: "Connexion requise." });
      const tenant = getTenant(session.tenantId);
      const plan = getPlan(tenant.plan);
      const data = readData(session.tenantId);
      let productsCount = 0;
      try {
        productsCount = JSON.parse(data.helpstoreProducts || "[]").length;
      } catch {}
      const usersCount = storedUsers(session.tenantId).length;
      return send(res, 200, {
        tenant: {
          id: tenant._id,
          name: tenant.name,
          slug: tenant.slug,
          ownerEmail: tenant.ownerEmail,
          plan: plan.id,
          planName: plan.name,
          status: tenant.status,
          limits: { maxUsers: plan.maxUsers, maxProducts: plan.maxProducts },
          usage: { users: usersCount, products: productsCount },
        },
        plans: Object.values(PLANS),
      });
    }

    return send(res, 404, { error: "Route SaaS inconnue." });
  }

  // --- USER ROUTES (TENANT-SCOPED) ---
  return false;
};
