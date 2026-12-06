"use strict";

module.exports = async function handle_superadmin(req, res, url, ctx) {
  const {
    db,
    send,
    readBody,
    cookie,
    sign,
    rateLimited,
    validSuperAdmin,
    storedUsers,
    isTenantExpired,
    PLANS,
    slugify,
    hashPassword,
    SAAS_ADMIN_KEY,
    crypto,
  } = ctx;

  const {
    tenantCaches,
    tenantDocs,
    writeAppDataBatch,
    findTenantByEmail,
    findTenantBySlug,
    insertTenant,
    updateTenant,
    deleteTenant,
  } = db;

  const getTenant = (tenantId) => tenantDocs.get(tenantId);

  const readTenantData = (tenantId) => {
    const cache = tenantCaches.get(tenantId);
    if (cache && typeof cache === "object") return cache;
    const doc = tenantDocs.get(tenantId);
    return (doc && doc.data) || {};
  };

  if (!url.pathname.startsWith("/api/superadmin/")) {
    return false;
  }

  if (req.method === "POST" && url.pathname === "/api/superadmin/login") {
    if (rateLimited("superadmin:" + req.socket.remoteAddress)) {
      return send(res, 429, { error: "Trop de tentatives. Réessayez plus tard." });
    }
    let data;
    try {
      data = await readBody(req);
    } catch {
      return send(res, 400, { error: "Requête invalide." });
    }
    const key = String(data.key || "");
    const a = Buffer.from(key);
    const b = Buffer.from(SAAS_ADMIN_KEY);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return send(res, 403, { error: "Clé Super-Admin incorrecte." });
    }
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

  if (!validSuperAdmin(req)) {
    return send(res, 401, { error: "Accès Super-Admin requis." });
  }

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
      return send(res, 400, { error: "Requête invalide." });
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

    if (storeName.length < 2) {
      return send(res, 400, {
        error: "Le nom de l’entreprise doit contenir au moins 2 caractères.",
      });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return send(res, 400, { error: "Adresse e-mail invalide." });
    }
    if (password.length < 6) {
      return send(res, 400, {
        error: "Le mot de passe doit contenir au moins 6 caractères.",
      });
    }
    if (!/^\d{4,12}$/.test(adminPin)) {
      return send(res, 400, {
        error: "Le code PIN administrateur doit contenir de 4 à 12 chiffres.",
      });
    }

    const existing = await findTenantByEmail(email);
    if (existing) {
      return send(res, 409, {
        error: "Un compte entreprise existe déjà avec cet e-mail.",
      });
    }

    const tenantId = "t_" + crypto.randomBytes(6).toString("hex");
    let slug = slugify(storeName);
    if (await findTenantBySlug(slug)) {
      slug = slug + "-" + crypto.randomBytes(2).toString("hex");
    }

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
      return send(res, 400, { error: "Requête invalide." });
    }
    const tenantId = String(data.tenantId || "");
    const doc = getTenant(tenantId);
    if (!doc) return send(res, 404, { error: "Entreprise introuvable." });

    const updates = { updatedAt: new Date().toISOString() };
    if (data.storeName !== undefined) {
      const storeName = String(data.storeName || "")
        .trim()
        .slice(0, 80);
      if (storeName.length < 2) {
        return send(res, 400, {
          error: "Le nom de l’entreprise doit contenir au moins 2 caractères.",
        });
      }
      updates.name = storeName;
    }
    if (data.email !== undefined) {
      const email = String(data.email || "")
        .trim()
        .toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return send(res, 400, { error: "Adresse e-mail invalide." });
      }
      if (email !== doc.ownerEmail && (await findTenantByEmail(email))) {
        return send(res, 409, {
          error: "Cet e-mail est déjà utilisé par une autre entreprise.",
        });
      }
      updates.ownerEmail = email;
    }
    if (data.password) {
      const pw = String(data.password);
      if (pw.length < 6) {
        return send(res, 400, {
          error: "Le mot de passe doit contenir au moins 6 caractères.",
        });
      }
      const { salt: pwSalt, hash: pwHash } = hashPassword(pw);
      updates.passwordSalt = pwSalt;
      updates.passwordHash = pwHash;
    }
    if (data.plan && PLANS[data.plan]) updates.plan = data.plan;
    if (data.status && ["active", "suspended"].includes(data.status)) {
      updates.status = data.status;
    }
    if (data.subscriptionStart !== undefined) {
      updates.subscriptionStart = String(data.subscriptionStart).slice(0, 10);
    }
    if (data.subscriptionEnd !== undefined) {
      updates.subscriptionEnd = String(data.subscriptionEnd).slice(0, 10);
    }

    if (data.adminPin) {
      const adminPin = String(data.adminPin);
      if (!/^\d{4,12}$/.test(adminPin)) {
        return send(res, 400, {
          error: "Le code PIN administrateur doit contenir de 4 à 12 chiffres.",
        });
      }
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
        await writeAppDataBatch(tenantId, {
          helpstoreUsers: JSON.stringify(users),
        });
      }
    }

    await updateTenant(tenantId, updates);
    Object.assign(doc, updates);
    return send(res, 200, { ok: true });
  }

  if (req.method === "DELETE" && url.pathname === "/api/superadmin/tenants") {
    const tenantId = String(url.searchParams.get("tenantId") || "");
    if (!getTenant(tenantId)) {
      return send(res, 404, { error: "Entreprise introuvable." });
    }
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
    if (!getTenant(tenantId)) {
      return send(res, 404, { error: "Entreprise introuvable." });
    }
    let cfg = {};
    try {
      cfg = JSON.parse(readTenantData(tenantId).helpstoreConfig || "{}");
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
      return send(res, 400, { error: "Requête invalide." });
    }
    const tenantId = String(data.tenantId || "");
    const doc = getTenant(tenantId);
    if (!doc) return send(res, 404, { error: "Entreprise introuvable." });
    let cfg = {};
    try {
      cfg = JSON.parse(readTenantData(tenantId).helpstoreConfig || "{}");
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
    await writeAppDataBatch(
      tenantId,
      { helpstoreConfig: JSON.stringify(updated) },
      {
        audit: {
          event: "ticket_config_updated",
          actor: "superadmin",
          entityId: tenantId,
        },
      },
    );
    return send(res, 200, { ok: true, config: updated });
  }

  return send(res, 404, { error: "Route Super-Admin inconnue." });
};