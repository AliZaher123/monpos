// Rôle du fichier : API de caisse : validation, enregistrement et annulation des ventes.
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
  // Le serveur recalcule les prix et le stock depuis le catalogue avant l’enregistrement.
  if (req.method === "POST" && url.pathname === "/api/sales/checkout") {
    const user = validPosSession(req);
    // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
    if (!user)
      // Construit et renvoie la réponse HTTP de cette route.
      return send(res, 401, { error: "Connexion utilisateur requise." });
    const tenantId = user.tenantId;
    let request;
    // Lance l’opération qui peut échouer afin de traiter proprement son erreur.
    try {
      request = await readLargeBody(req);
    } catch {
      // Construit et renvoie la réponse HTTP de cette route.
      return send(res, 400, {
        error: "Requête invalide ou trop volumineuse.",
      });
    }
    const incoming = request.sale;
    // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
    if (
      !incoming ||
      !/^V-[A-Za-z0-9-]{1,80}$/.test(String(incoming.id || "")) ||
      !Array.isArray(incoming.items) ||
      incoming.items.length < 1 ||
      incoming.items.length > 200
    ) {
      // Construit et renvoie la réponse HTTP de cette route.
      return send(res, 400, { error: "Vente invalide." });
    }
    // Lance l’opération qui peut échouer afin de traiter proprement son erreur.
    try {
      const current = readData(tenantId),
        readKey = (key) => (current[key] ? JSON.parse(current[key]) : null);
      let sales = readKey("helpstoreSales") || [],
        inventory = readKey("helpstoreInventory") || {},
        products = readKey("helpstoreProducts") || [],
        services = readKey("helpstoreServices") || [],
        config = readKey("helpstoreConfig") || {};
      // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
      if (
        !Array.isArray(sales) ||
        !Array.isArray(products) ||
        !Array.isArray(services) ||
        !inventory ||
        typeof inventory !== "object"
      )
        throw new Error("Données POS invalides.");
      const prior = sales.find((sale) => sale.id === incoming.id);
      // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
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
        // Construit et renvoie la réponse HTTP de cette route.
        return send(res, 200, {
          ok: true,
          sale: prior,
          sales: visibleSales,
          inventory,
          idempotent: true,
        });
      }
      // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
      if (
        !["Espèces", "Carte bancaire", "Virement / Mobile money"].includes(
          incoming.paymentMethod,
        )
      )
        throw new Error("Mode de paiement invalide.");
      // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
      if (incoming.seller !== user.username)
        throw new Error("Vendeur invalide.");
      // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
      if (
        !["PP", "PM", "PC", "PL", "AO"].includes(incoming.customerType || "PP")
      )
        throw new Error("Type de client invalide.");
      // Répète le traitement pour chaque élément parcouru.
      for (const field of [
        "customer",
        "customerNif",
        "customerAddress",
        "customerPhone",
        "customerEmail",
      ]) {
        // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
        if (String(incoming[field] || "").length > 300)
          throw new Error("Une information client est trop longue.");
      }
      const configRate =
        Number(config.currencyRates?.[incoming.paymentCurrency]) > 0
          ? Number(config.currencyRates[incoming.paymentCurrency])
          : Number(config.exchangeRate) > 0 ? Number(config.exchangeRate) : 2300;
      const enabledCurrencies =
        Array.isArray(config.currencies) && config.currencies.length
          ? config.currencies
          : [config.baseCurrency || "FC", "USD"];
      // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
      if (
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
      // Répète le traitement pour chaque élément parcouru.
      for (const line of incoming.items) {
        const quantity = Number(line.quantity);
        // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
        if (!Number.isInteger(quantity) || quantity < 1)
          throw new Error("Quantité invalide.");
        const catalog =
          line.type === "product"
            ? products
            : line.type === "service"
              ? services
              : null;
        const item = catalog?.find((row) => String(row.id) === String(line.id));
        // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
        if (!item)
          throw new Error("Un article n’existe plus dans le catalogue.");
        const price = Number(item.price),
          vat = Number(item.vat ?? config.defaultTaxRate ?? 16);
        // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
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
        // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
        if (line.type === "product") {
          const id = String(item.id),
            record = inventory[id];
          // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
          if (
            record &&
            record.quantity !== null &&
            record.quantity !== undefined &&
            record.quantity !== ""
          ) {
            const available = Number(record.quantity);
            // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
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
      // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
      if (discount < 0 || discount > subtotal + tax)
        throw new Error("Remise invalide.");
      const fractionDigits = (() => { if ((config.baseCurrency || "FC") === "FC") return 0; try { return new Intl.NumberFormat("en", { style: "currency", currency: config.baseCurrency }).resolvedOptions().maximumFractionDigits; } catch { return 2; } })();
      const totalFactor = 10 ** fractionDigits;
      const total = Math.round((subtotal + tax - discount + Number.EPSILON) * totalFactor) / totalFactor,
        amountPaid = Number(incoming.amountPaid);
      const amountTolerance = 0.5 / totalFactor;
      // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
      if (
        !Number.isFinite(amountPaid) ||
        amountPaid + amountTolerance < total ||
        (incoming.paymentMethod !== "Espèces" &&
          Math.abs(amountPaid - total) > amountTolerance)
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
      // Construit et renvoie la réponse HTTP de cette route.
      return send(res, 200, { ok: true, sale, sales: visibleSales, inventory });
    } catch (error) {
      // Construit et renvoie la réponse HTTP de cette route.
      return send(res, 422, {
        error: error.message || "La vente a été refusée.",
      });
    }
  }

  // --- BACKUP & RESTORE (TENANT-SCOPED) ---
  return false;
};
