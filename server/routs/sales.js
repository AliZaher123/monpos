"use strict";
module.exports = async function handle_sales(req, res, url, ctx) {
  const {
    db,
    send,
    readBody,
    readLargeBody,
    readData,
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
  if (req.method === "POST" && url.pathname === "/api/sales/checkout") {
    const user = validPosSession(req);
    if (!user)
      return send(res, 401, { error: "Connexion utilisateur requise." });
    const tenantId = user.tenantId;
    let request;
    try {
      request = await readLargeBody(req);
    } catch {
      return send(res, 400, {
        error: "Requête invalide ou trop volumineuse.",
      });
    }
    const incoming = request.sale;
    if (
      !incoming ||
      !/^V-[A-Za-z0-9-]{1,80}$/.test(String(incoming.id || "")) ||
      !Array.isArray(incoming.items) ||
      incoming.items.length < 1 ||
      incoming.items.length > 200
    ) {
      return send(res, 400, { error: "Vente invalide." });
    }
    try {
      const current = readData(tenantId),
        readKey = (key) => (current[key] ? JSON.parse(current[key]) : null);
      let sales = readKey("helpstoreSales") || [],
        inventory = readKey("helpstoreInventory") || {},
        products = readKey("helpstoreProducts") || [],
        services = readKey("helpstoreServices") || [],
        config = readKey("helpstoreConfig") || {};
      if (
        !Array.isArray(sales) ||
        !Array.isArray(products) ||
        !Array.isArray(services) ||
        !inventory ||
        typeof inventory !== "object"
      )
        throw new Error("Données POS invalides.");
      const prior = sales.find((sale) => sale.id === incoming.id);
      if (prior) {
        const visibleSales =
          user.role === "Caissier"
            ? JSON.parse(
                scopedData(
                  tenantId,
                  { helpstoreSales: JSON.stringify(sales) },
                  user,
                ).helpstoreSales,
              )
            : sales;
        return send(res, 200, {
          ok: true,
          sale: prior,
          sales: visibleSales,
          inventory,
          idempotent: true,
        });
      }
      if (
        !["Espèces", "Carte bancaire", "Virement / Mobile money"].includes(
          incoming.paymentMethod,
        )
      )
        throw new Error("Mode de paiement invalide.");
      if (incoming.seller !== user.username)
        throw new Error("Vendeur invalide.");
      if (
        !["PP", "PM", "PC", "PL", "AO"].includes(incoming.customerType || "PP")
      )
        throw new Error("Type de client invalide.");
      for (const field of [
        "customer",
        "customerNif",
        "customerAddress",
        "customerPhone",
        "customerEmail",
      ]) {
        if (String(incoming[field] || "").length > 300)
          throw new Error("Une information client est trop longue.");
      }
      const configRate =
        Number(config.exchangeRate) > 0 ? Number(config.exchangeRate) : 2300;
      const enabledCurrencies =
        Array.isArray(config.currencies) && config.currencies.length
          ? config.currencies
          : ["FC", "USD"];
      if (
        !["FC", "USD"].includes(incoming.paymentCurrency) ||
        !enabledCurrencies.includes(incoming.paymentCurrency) ||
        Number(incoming.exchangeRate) !== configRate
      ) {
        throw new Error(
          "La monnaie ou le taux a changé. Rechargez la caisse.",
        );
      }
      let subtotal = 0,
        tax = 0;
      const itemRows = [],
        stockMovements = [];
      for (const line of incoming.items) {
        const quantity = Number(line.quantity);
        if (!Number.isInteger(quantity) || quantity < 1)
          throw new Error("Quantité invalide.");
        const catalog =
          line.type === "product"
            ? products
            : line.type === "service"
              ? services
              : null;
        const item = catalog?.find((row) => String(row.id) === String(line.id));
        if (!item)
          throw new Error("Un article n’existe plus dans le catalogue.");
        const price = Number(item.price),
          vat = Number(item.vat ?? 16);
        if (
          !Number.isFinite(price) ||
          price <= 0 ||
          !Number.isFinite(vat) ||
          vat < 0 ||
          vat > 100
        )
          throw new Error("Prix ou TVA invalide dans le catalogue.");
        subtotal += price * quantity;
        tax += (price * quantity * vat) / 100;
        itemRows.push({
          id: item.id,
          type: line.type,
          name: String(item.name || "").slice(0, 160),
          category: String(item.category || "").slice(0, 100),
          unitPrice: price,
          quantity,
          vat,
          taxGroup: String(item.taxGroup || "À confirmer").slice(0, 40),
          durationMinutes: item.durationMinutes || null,
        });
        if (line.type === "product") {
          const id = String(item.id),
            record = inventory[id];
          if (
            record &&
            record.quantity !== null &&
            record.quantity !== undefined &&
            record.quantity !== ""
          ) {
            const available = Number(record.quantity);
            if (!Number.isFinite(available) || available < quantity)
              throw new Error("Stock insuffisant pour " + item.name + ".");
            inventory[id] = {
              ...record,
              quantity: available - quantity,
              updatedAt: new Date().toISOString(),
            };
            stockMovements.push({ productId: item.id, quantity });
          }
        }
      }
      const discount = Number(incoming.discount) || 0;
      if (discount < 0 || discount > subtotal + tax)
        throw new Error("Remise invalide.");
      const total = Math.round(subtotal + tax - discount),
        amountPaid = Number(incoming.amountPaid);
      if (
        !Number.isFinite(amountPaid) ||
        amountPaid + 0.001 < total ||
        (incoming.paymentMethod !== "Espèces" &&
          Math.abs(amountPaid - total) > 0.01)
      ) {
        throw new Error("Montant payé invalide.");
      }
      const sale = {
        ...incoming,
        id: String(incoming.id),
        status: "sold",
        date: new Date().toISOString(),
        seller: user.username,
        currency: incoming.paymentCurrency,
        paymentCurrency: incoming.paymentCurrency,
        exchangeRate: configRate,
        amountPaid,
        change: Math.max(0, amountPaid - total),
        subtotal,
        tax,
        discount,
        total,
        stockMovements,
        items: itemRows,
      };
      sales = [...sales, sale];
      await writeAppDataBatch(
        tenantId,
        {
          helpstoreSales: JSON.stringify(sales),
          helpstoreInventory: JSON.stringify(inventory),
        },
        {
          audit: {
            event: "sale_created",
            actor: user.username,
            entityId: sale.id,
          },
        },
      );
      const visibleSales =
        user.role === "Caissier"
          ? JSON.parse(
              scopedData(
                tenantId,
                { helpstoreSales: JSON.stringify(sales) },
                user,
              ).helpstoreSales,
            )
          : sales;
      return send(res, 200, { ok: true, sale, sales: visibleSales, inventory });
    } catch (error) {
      return send(res, 422, {
        error: error.message || "La vente a été refusée.",
      });
    }
  }

  // --- BACKUP & RESTORE (TENANT-SCOPED) ---
  return false;
};
