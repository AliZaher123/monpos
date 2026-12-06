"use strict";
module.exports = async function handle_superadmin(req, res, url, ctx) {
<<<<<<< Updated upstream
  const { db, send, readBody, readLargeBody, validSuperAdmin, validPosSession, getActiveTenantId, cookie, sign, verifyToken, rateLimited, storedUsers, primaryAdmin, publicUsers, scopedData, validateDataValue, normalizeUsers, isTenantExpired, PLANS, getPlan, slugify, hashPassword, verifyPassword, SAAS_ADMIN_KEY, DATA_KEYS, USER_ROLES, crypto } = ctx;
  const { tenantCaches, tenantDocs, writeAppDataBatch, createBackup, findTenantByEmail, findTenantBySlug, insertTenant, updateTenant, deleteTenant } = db;
  if (url.pathname.startsWith('/api/superadmin/')) {
    if (req.method === 'POST' && url.pathname === '/api/superadmin/login') {
      if (rateLimited('superadmin:' + req.socket.remoteAddress)) return send(res, 429, { error: 'Trop de tentatives. RÃ©essayez plus tard.' });
=======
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
    findTenantBySlug,
    insertTenant,
    updateTenant,
    deleteTenant,
  } = db;
  if (url.pathname.startsWith("/api/superadmin/")) {
    if (req.method === "POST" && url.pathname === "/api/superadmin/login") {
      if (rateLimited("superadmin:" + req.socket.remoteAddress))
        return send(res, 429, {
          error: "Trop de tentatives. RÃ©essayez plus tard.",
        });
>>>>>>> Stashed changes
      let data;
      try {
        data = await readBody(req);
      } catch {
        return send(res, 400, { error: "RequÃªte invalide." });
      }
      const key = String(data.key || "");
      const a = Buffer.from(key),
        b = Buffer.from(SAAS_ADMIN_KEY);
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b))
        return send(res, 403, { error: "ClÃ© Super-Admin incorrecte." });
      const exp = Date.now() + 8 * 60 * 60 * 1000;
      const token = sign({ superadmin: true, exp });
      res.writeHead(200, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
        "Set-Cookie": cookie(
          "hs_superadmin",
          token,
          Math.floor((exp - Date.now()) / 1000),
        ),
      });
      return res.end(JSON.stringify({ ok: true }));
    }
    if (req.method === "POST" && url.pathname === "/api/superadmin/logout") {
      res.writeHead(200, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
        "Set-Cookie": cookie("hs_superadmin", "", 0),
      });
      return res.end('{"ok":true}');
    }
    if (!validSuperAdmin(req))
      return send(res, 401, { error: "AccÃ¨s Super-Admin requis." });

    if (req.method === "GET" && url.pathname === "/api/superadmin/tenants") {
      const list = [...tenantDocs.values()].map((t) => ({
        id: t._id,
        name: t.name,
        slug: t.slug,
        ownerEmail: t.ownerEmail,
        plan: t.plan,
        status: t.status,
        subscriptionStart:
          t.subscriptionStart || t.createdAt?.slice(0, 10) || "",
        subscriptionEnd: t.subscriptionEnd || "",
        expired: isTenantExpired(t),
        createdAt: t.createdAt,
      }));
      return send(res, 200, { tenants: list, plans: Object.values(PLANS) });
    }

    if (req.method === "POST" && url.pathname === "/api/superadmin/tenants") {
      let data;
      try {
        data = await readBody(req);
      } catch {
        return send(res, 400, { error: "RequÃªte invalide." });
      }
      const storeName = String(data.storeName || "")
        .trim()
        .slice(0, 80);
      const email = String(data.email || "")
        .trim()
        .toLowerCase();
      const password = String(data.password || "");
      const adminPin = String(data.adminPin || "1234");
      const planId = PLANS[data.plan] ? data.plan : "starter";
      const subscriptionStart = String(
        data.subscriptionStart || new Date().toISOString().slice(0, 10),
      ).slice(0, 10);
      const subscriptionEnd = String(data.subscriptionEnd || "").slice(0, 10);

      if (storeName.length < 2)
        return send(res, 400, {
          error:
            "Le nom de lâ€™entreprise doit contenir au moins 2 caractÃ¨res.",
        });
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
        return send(res, 400, { error: "Adresse e-mail invalide." });
      if (password.length < 6)
        return send(res, 400, {
          error: "Le mot de passe doit contenir au moins 6 caractÃ¨res.",
        });
      if (!/^\d{4,12}$/.test(adminPin))
        return send(res, 400, {
          error:
            "Le code PIN administrateur doit contenir de 4 Ã  12 chiffres.",
        });

      const existing = await findTenantByEmail(email);
      if (existing)
        return send(res, 409, {
          error: "Un compte entreprise existe dÃ©jÃ  avec cet e-mail.",
        });

      const tenantId = "t_" + crypto.randomBytes(6).toString("hex");
      let slug = slugify(storeName);
      if (await findTenantBySlug(slug))
        slug = slug + "-" + crypto.randomBytes(2).toString("hex");

      const { salt: pwSalt, hash: pwHash } = hashPassword(password);
      const now = new Date().toISOString();
      const tenantDoc = {
        _id: tenantId,
        name: storeName,
        slug,
        ownerEmail: email,
        passwordHash: pwHash,
        passwordSalt: pwSalt,
        plan: planId,
        status: "active",
        subscriptionStart,
        subscriptionEnd,
        createdAt: now,
        updatedAt: now,
      };

      await insertTenant(tenantDoc);
      tenantDocs.set(tenantId, tenantDoc);
      tenantCaches.set(tenantId, {});

      const pinSalt = crypto.randomBytes(16).toString("hex");
      const adminUser = {
        username: "admin",
        role: "Administrateur",
        isPrimaryAdmin: true,
        salt: pinSalt,
        pinHash: crypto.scryptSync(adminPin, pinSalt, 64).toString("hex"),
      };
      const defaultConfig = {
        storeName,
        currency: "FC",
        currencies: ["FC", "USD"],
        exchangeRate: 2800,
      };

      await writeAppDataBatch(
        tenantId,
        {
          helpstoreUsers: JSON.stringify([adminUser]),
          helpstoreConfig: JSON.stringify(defaultConfig),
          helpstoreProducts: "[]",
          helpstoreServices: "[]",
          helpstoreInventory: "{}",
          helpstoreSales: "[]",
          helpstoreExpenses: "[]",
          helpstoreCategories: "[]",
        },
        {
          audit: {
            event: "tenant_created_by_superadmin",
            actor: "superadmin",
            entityId: tenantId,
          },
        },
      );

      return send(res, 201, {
        ok: true,
        tenant: {
          id: tenantId,
          name: storeName,
          slug,
          plan: planId,
          subscriptionStart,
          subscriptionEnd,
        },
      });
    }

    if (req.method === "PATCH" && url.pathname === "/api/superadmin/tenants") {
      let data;
      try {
        data = await readBody(req);
      } catch {
        return send(res, 400, { error: "RequÃªte invalide." });
      }
      const tenantId = String(data.tenantId || "");
      const doc = getTenant(tenantId);
      if (!doc) return send(res, 404, { error: "Entreprise introuvable." });

      const updates = { updatedAt: new Date().toISOString() };
      if (data.storeName !== undefined) {
        const storeName = String(data.storeName || "")
          .trim()
          .slice(0, 80);
        if (storeName.length < 2)
          return send(res, 400, {
            error:
              "Le nom de lâ€™entreprise doit contenir au moins 2 caractÃ¨res.",
          });
        updates.name = storeName;
      }
      if (data.email !== undefined) {
        const email = String(data.email || "")
          .trim()
          .toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
          return send(res, 400, { error: "Adresse e-mail invalide." });
        if (email !== doc.ownerEmail && (await findTenantByEmail(email))) {
          return send(res, 409, {
            error: "Cet e-mail est dÃ©jÃ  utilisÃ© par une autre entreprise.",
          });
        }
        updates.ownerEmail = email;
      }
      if (data.password) {
        const pw = String(data.password);
        if (pw.length < 6)
          return send(res, 400, {
            error: "Le mot de passe doit contenir au moins 6 caractÃ¨res.",
          });
        const { salt: pwSalt, hash: pwHash } = hashPassword(pw);
        updates.passwordSalt = pwSalt;
        updates.passwordHash = pwHash;
      }
      if (data.plan && PLANS[data.plan]) updates.plan = data.plan;
      if (data.status && ["active", "suspended"].includes(data.status))
        updates.status = data.status;
      if (data.subscriptionStart !== undefined)
        updates.subscriptionStart = String(data.subscriptionStart).slice(0, 10);
      if (data.subscriptionEnd !== undefined)
        updates.subscriptionEnd = String(data.subscriptionEnd).slice(0, 10);

      if (data.adminPin) {
        const adminPin = String(data.adminPin);
        if (!/^\d{4,12}$/.test(adminPin))
          return send(res, 400, {
            error:
              "Le code PIN administrateur doit contenir de 4 Ã  12 chiffres.",
          });
        const users = storedUsers(tenantId).map((u) => ({ ...u }));
        const adminIdx =
          users.findIndex(
            (u) => u.role === "Administrateur" && u.isPrimaryAdmin,
          ) !== -1
            ? users.findIndex(
                (u) => u.role === "Administrateur" && u.isPrimaryAdmin,
              )
            : users.findIndex((u) => u.role === "Administrateur");
        if (adminIdx >= 0) {
          const pinSalt = crypto.randomBytes(16).toString("hex");
          users[adminIdx].salt = pinSalt;
          users[adminIdx].pinHash = crypto
            .scryptSync(adminPin, pinSalt, 64)
            .toString("hex");
          await writeAppData(tenantId, "helpstoreUsers", JSON.stringify(users));
        }
      }

      await updateTenant(tenantId, updates);
      Object.assign(doc, updates);
      return send(res, 200, { ok: true });
    }

    if (req.method === "DELETE" && url.pathname === "/api/superadmin/tenants") {
      const tenantId = String(url.searchParams.get("tenantId") || "");
      if (!getTenant(tenantId))
        return send(res, 404, { error: "Entreprise introuvable." });
      await deleteTenant(tenantId);
      tenantDocs.delete(tenantId);
      tenantCaches.delete(tenantId);
      return send(res, 200, { ok: true });
    }

    if (
      req.method === "GET" &&
      url.pathname === "/api/superadmin/ticket-config"
    ) {
      const tenantId = String(url.searchParams.get("tenantId") || "");
      if (!getTenant(tenantId))
        return send(res, 404, { error: "Entreprise introuvable." });
      let cfg = {};
      try {
        cfg = JSON.parse(readData(tenantId).helpstoreConfig || "{}");
      } catch {}
      return send(res, 200, { config: cfg });
    }

    if (
      req.method === "POST" &&
      url.pathname === "/api/superadmin/ticket-config"
    ) {
      let data;
      try {
        data = await readBody(req);
      } catch {
        return send(res, 400, { error: "RequÃªte invalide." });
      }
      const tenantId = String(data.tenantId || "");
      const doc = getTenant(tenantId);
      if (!doc) return send(res, 404, { error: "Entreprise introuvable." });
      let cfg = {};
      try {
        cfg = JSON.parse(readData(tenantId).helpstoreConfig || "{}");
      } catch {}
      const storeName = String(data.storeName || doc.name)
        .trim()
        .slice(0, 80);
      const storePhone = String(data.storePhone || "")
        .trim()
        .slice(0, 40);
      const storeAddress = String(data.storeAddress || "")
        .trim()
        .slice(0, 160);
      const storeNif = String(data.storeNif || "")
        .trim()
        .slice(0, 60);
      const receiptHeader = String(data.receiptHeader || "")
        .trim()
        .slice(0, 200);
      const receiptFooter = String(data.receiptFooter || "")
        .trim()
        .slice(0, 200);
      const paperWidth = ["58mm", "80mm"].includes(data.paperWidth)
        ? data.paperWidth
        : "80mm";
      const updated = {
        ...cfg,
        storeName,
        storePhone,
        storeAddress,
        storeNif,
        receiptHeader,
        receiptFooter,
        paperWidth,
        seller: {
          ...(cfg.seller || {}),
          name: storeName,
          phone: storePhone,
          address: storeAddress,
          nif: storeNif,
        },
        ticket: {
          ...(cfg.ticket || {}),
          companyName: storeName,
          paperWidth: paperWidth === "58mm" ? "58" : "80",
          footer: receiptFooter,
        },
      };
      await writeAppData(tenantId, "helpstoreConfig", JSON.stringify(updated), {
        audit: {
          event: "ticket_config_updated",
          actor: "superadmin",
          entityId: tenantId,
        },
      });
      return send(res, 200, { ok: true, config: updated });
    }

    return send(res, 404, { error: "Route Super-Admin inconnue." });
  }

  // --- SAAS ROUTES ---
  return false;
};
