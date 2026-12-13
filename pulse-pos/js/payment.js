// Rôle du fichier : Valide le paiement, envoie la vente au serveur et lance le reçu.
        const amountPaidInput = document.querySelector("#amountPaidInput"),
          paymentDetails = document.querySelector("#paymentDetails");
        // Convertit le montant payé en valeur FC pour les calculs.
        function paymentAmountFC() {
          // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
          if (pendingPaymentMethod && pendingPaymentMethod !== "Espèces")
            // Renvoie le résultat au code qui a appelé cette fonction.
            return getCartTotalFC();
          const entered = Number(amountPaidInput.value) || 0;
          // Renvoie le résultat au code qui a appelé cette fonction.
          return activeCurrency !== baseCurrency ? entered * exchangeRate : entered;
        }
        // Calcule le total du panier avec taxes et remise en FC.
        function getCartTotalFC() {
          const entries = Object.entries(cart),
            subtotal = entries.reduce(
              (sum, [key, qty]) =>
                sum + items.find((item) => item.key === key).price * qty,
              0,
            ),
            tax = entries.reduce((sum, [key, qty]) => {
              const item = items.find((entry) => entry.key === key);
              // Renvoie le résultat au code qui a appelé cette fonction.
              return sum + (item.price * qty * Number(item.vat ?? settings.defaultTaxRate ?? 16)) / 100;
            }, 0);
          // Renvoie le résultat au code qui a appelé cette fonction.
          return roundMoney(subtotal + tax - discount, baseCurrency);
        }
        // Met à jour la monnaie à rendre et l’état du bouton de paiement.
        function updatePaymentChange() {
          const amount = paymentAmountFC(),
            total = getCartTotalFC(),
            change = Math.max(0, amount - total);
          document.querySelector("#changeDue").textContent = fmt(change);
          document.querySelector("#changeDueFC").textContent =
            baseCurrency + " " + roundMoney(change).toLocaleString(settings.numberLocale || "fr-FR", { maximumFractionDigits: currencyDigits(baseCurrency) });
          document.querySelector("#changeDueFCRow").querySelector("span").textContent = "Équivalent en " + baseCurrency;
          document
            .querySelector("#changeDueFCRow")
            .classList.toggle("d-none", activeCurrency === baseCurrency);
          const baseTolerance = 0.5 * 10 ** (-currencyDigits(baseCurrency));
          document.querySelector("#paymentError").textContent =
            amount + baseTolerance < total
              ? "Le montant payé est inférieur au total à payer."
              : "";
          document.querySelector("#confirmPayment").disabled =
            amount + baseTolerance < total || !pendingPaymentMethod;
        }
        // Relie le clic de l’utilisateur à l’action correspondante.
        document.querySelector("#payBtn").addEventListener("click", () => {
          if (!baseCurrency) return showToast("Choisissez d’abord la monnaie principale dans Configuration.");
          document.querySelector("#modalTotal").textContent =
            document.querySelector("#total").textContent;
          document.querySelector("#paymentCurrencyLabel").textContent =
            activeCurrency;
          paymentDetails.classList.add("d-none");
          pendingPaymentMethod = "";
          document
            .querySelectorAll(".pay-method")
            .forEach((button) => button.classList.remove("active"));
          modal.show();
        });
        document.querySelectorAll(".pay-method").forEach((button) =>
          // Relie le clic de l’utilisateur à l’action correspondante.
          button.addEventListener("click", () => {
            pendingPaymentMethod = button.dataset.method;
            document
              .querySelectorAll(".pay-method")
              .forEach((item) =>
                item.classList.toggle("active", item === button),
              );
            document.querySelector("#selectedPaymentMethod").textContent =
              pendingPaymentMethod;
            paymentDetails.classList.remove("d-none");
            const total = getCartTotalFC();
            amountPaidInput.disabled = pendingPaymentMethod !== "Espèces";
            amountPaidInput.value =
              activeCurrency !== baseCurrency
                ? (Math.ceil((total / exchangeRate) * 10 ** currencyDigits(activeCurrency)) / 10 ** currencyDigits(activeCurrency)).toFixed(currencyDigits(activeCurrency))
                : Math.round(total);
            updatePaymentChange();
            // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
            if (!amountPaidInput.disabled) {
              amountPaidInput.focus();
              amountPaidInput.select();
            }
          }),
        );
        // Met à jour le résultat pendant la saisie.
        amountPaidInput.addEventListener("input", updatePaymentChange);
        // Contrôle le stock, prépare la vente et envoie au serveur la demande d’encaissement.
        document
          .querySelector("#confirmPayment")
          // Relie le clic de l’utilisateur à l’action correspondante.
          .addEventListener("click", async () => {
            window.HelpStoreSound?.prepare();
            window.HelpStoreSound?.play("confirm");
            const paymentMethod = pendingPaymentMethod;
            // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
            if (!paymentMethod) return;
            const entries = Object.entries(cart);
            const insufficient = entries.find(([key, qty]) => {
              const item = items.find((entry) => entry.key === key),
                record =
                  item?.type === "product" ? inventory[String(item.id)] : null;
              // Renvoie le résultat au code qui a appelé cette fonction.
              return (
                record &&
                record.quantity !== null &&
                record.quantity !== undefined &&
                record.quantity !== "" &&
                Number(record.quantity) < qty
              );
            });
            // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
            if (insufficient) {
              window.HelpStoreSound?.play("error");
              const item = items.find((entry) => entry.key === insufficient[0]),
                available = Number(inventory[String(item.id)].quantity) || 0;
              showToast(
                "Stock insuffisant pour " +
                  item.name +
                  " · disponible : " +
                  available,
              );
              // Renvoie le résultat au code qui a appelé cette fonction.
              return;
            }
            const subtotal = entries.reduce(
              (sum, [key, qty]) =>
                sum + items.find((p) => p.key === key).price * qty,
              0,
            );
            const tax = entries.reduce((sum, [key, qty]) => {
                const p = items.find((item) => item.key === key);
                // Renvoie le résultat au code qui a appelé cette fonction.
                return sum + (p.price * qty * Number(p.vat ?? settings.defaultTaxRate ?? 16)) / 100;
              }, 0),
              total = roundMoney(subtotal + tax - discount, baseCurrency);
            const amountPaid = paymentAmountFC(),
              change = Math.max(0, amountPaid - total);
            let sale = {
              id: pendingCheckoutId || "V-" + Date.now(),
              status: "sold",
              date: new Date().toISOString(),
              customer:
                document.querySelector("#customer").value.trim() ||
                "Client de passage",
              customerType: document.querySelector("#customerType").value,
              customerNif: document.querySelector("#customerNif").value.trim(),
              customerAddress: document
                .querySelector("#customerAddress")
                .value.trim(),
              customerPhone: document
                .querySelector("#customerPhone")
                .value.trim(),
              customerEmail: document
                .querySelector("#customerEmail")
                .value.trim(),
              seller: session?.username || "admin",
              paymentMethod,
              currency: activeCurrency,
              paymentCurrency: activeCurrency,
              amountPaid,
              change,
              exchangeRate,
              subtotal,
              tax,
              discount,
              total,
              stockMovements: entries.flatMap(([key, qty]) => {
                const item = items.find((entry) => entry.key === key),
                  record =
                    item?.type === "product"
                      ? inventory[String(item.id)]
                      : null;
                // Renvoie le résultat au code qui a appelé cette fonction.
                return record &&
                  record.quantity !== null &&
                  record.quantity !== undefined &&
                  record.quantity !== ""
                  ? [{ productId: item.id, quantity: qty }]
                  : [];
              }),
              items: entries.map(([key, qty]) => {
                const item = items.find((entry) => entry.key === key);
                // Renvoie le résultat au code qui a appelé cette fonction.
                return {
                  id: item.id,
                  type: item.type,
                  name: item.name,
                  category: item.category,
                  unitPrice: item.price,
                  quantity: qty,
                  vat: Number(item.vat ?? settings.defaultTaxRate ?? 16),
                  taxGroup: item.taxGroup || "À confirmer",
                  durationMinutes: item.durationMinutes || null,
                };
              }),
            };
            const confirmButton = document.querySelector("#confirmPayment"),
              error = document.querySelector("#paymentError");
            pendingCheckoutId = sale.id;
            confirmButton.disabled = true;
            error.textContent = "Enregistrement sécurisé de la vente…";
            // Lance l’opération qui peut échouer afin de traiter proprement son erreur.
            try {
              // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
              if (!(await window.HelpStoreFlush?.()))
                throw new Error(
                  "Serveur non synchronisé. Vérifiez le réseau puis réessayez.",
                );
              // Envoie une requête au serveur et récupère sa réponse.
              const response = await fetch("/api/sales/checkout", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ sale }),
                  cache: "no-store",
                }),
                result = await response.json();
              // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
              if (!response.ok)
                throw new Error(
                  result.error || "La vente n’a pas été enregistrée.",
                );
              sale = result.sale;
              inventory = result.inventory;
              // Enregistre la valeur dans le navigateur ; la synchronisation peut la transmettre au serveur.
              localStorage.setItem(
                "helpstoreInventory",
                JSON.stringify(inventory),
              );
              // Enregistre la valeur dans le navigateur ; la synchronisation peut la transmettre au serveur.
              localStorage.setItem(
                "helpstoreSales",
                JSON.stringify(result.sales),
              );
            } catch (failure) {
              window.HelpStoreSound?.play("error");
              error.textContent =
                failure.message || "Impossible de joindre le serveur.";
              confirmButton.disabled = false;
              // Renvoie le résultat au code qui a appelé cette fonction.
              return;
            }
            error.textContent = "";
            pendingCheckoutId = "";
            renderNotifications();
            modal.hide();
            totalSales += total;
            transactionCount++;
            document.querySelector("#daySales").textContent = fmt(totalSales);
            document.querySelector("#transactions").textContent =
              transactionCount;
            Object.keys(cart).forEach((k) => delete cart[k]);
            discount = 0;
            updateDiscountButton();
            // Répète le traitement pour chaque élément parcouru.
            for (const id of [
              "customer",
              "customerNif",
              "customerAddress",
              "customerPhone",
              "customerEmail",
            ])
              document.getElementById(id).value = "";
            document.querySelector("#customerType").value = "PP";
            drawCart();
            const previewTicket = settings.ticket?.previewBeforePrint === true,
              printAfterSale =
                settings.ticket?.autoPrint !== false && !previewTicket;
            showToast(
              previewTicket
                ? "Vente enregistrée · Ouverture de l’aperçu du ticket…"
                : printAfterSale
                  ? "Vente enregistrée · Préparation du ticket…"
                  : "Vente enregistrée · Reçu disponible dans Facturation.",
            );
            animateSaleSuccess();
            window.HelpStoreSound?.play("sale");
            // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
            if (previewTicket)
              window.HelpStoreReceipt?.print(sale, settings, { preview: true });
            // Gère le cas qui ne correspond pas à la condition précédente.
            else if (printAfterSale)
              setTimeout(() => window.HelpStoreReceipt?.print(sale, settings), 650);
          });
        // Traduit la touche pressée en action de l’interface.
        document.addEventListener("keydown", (e) => {
          // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
          if (e.key === "/" && document.activeElement.tagName !== "INPUT") {
            e.preventDefault();
            document.querySelector("#search").focus();
          }
          // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
          if (
            e.key === "Enter" &&
            !document.querySelector("#payBtn").disabled &&
            document.activeElement.tagName !== "BUTTON"
          )
            document.querySelector("#payBtn").click();
          // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
          if (e.key === "Escape") {
            document.querySelector("#search").blur();
            document.querySelector("#customer").blur();
          }
        });
        // Réagit aux données changées par une autre page ou un autre onglet.
        window.addEventListener("storage", (e) => {
          // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
          if (e.key === "helpstoreSales") {
            savedSales = readStoredArray("helpstoreSales");
            const todaySales = savedSales.filter(
              (sale) =>
                sale.status !== "cancelled" &&
                localDayKey(new Date(sale.date)) === todayKey,
            );
            totalSales = todaySales.reduce(
              (sum, sale) => sum + (Number(sale.total) || 0),
              0,
            );
            transactionCount = todaySales.length;
            document.querySelector("#daySales").textContent = fmt(totalSales);
            document.querySelector("#transactions").textContent =
              transactionCount;
            document.querySelector("#averageBasket").textContent = fmt(
              transactionCount ? totalSales / transactionCount : 0,
            );
            renderNotifications();
          }
          // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
          if (e.key === "helpstoreExpenses") {
            renderNotifications();
          }
          // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
          if (e.key === "helpstoreInventory") {
            // Lance l’opération qui peut échouer afin de traiter proprement son erreur.
            try {
              const next = JSON.parse(e.newValue || "{}");
              // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
              if (next && typeof next === "object" && !Array.isArray(next))
                inventory = next;
            } catch {}
            renderNotifications();
          }
          // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
          if (e.key === NOTIFICATION_SEEN_KEY) {
            seenNotifications = readSeen();
            renderNotifications();
          }
          // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
          if (e.key === "helpstoreProducts") {
            products = JSON.parse(e.newValue || "[]");
            // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
            if (!Array.isArray(products)) products = [];
            rebuildCatalog();
            // Répète le traitement pour chaque élément parcouru.
            for (const key of Object.keys(cart))
              // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
              if (!items.some((item) => item.key === key)) delete cart[key];
            categories = [
              "Tout",
              ...new Set([
                ...JSON.parse(
                  // Lit une valeur enregistrée dans le navigateur.
                  localStorage.getItem("helpstoreCategories") || "[]",
                ),
                ...items.map((item) => item.category),
              ]),
            ];
            // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
            if (!categories.includes(category)) category = "Tout";
            drawCategories();
            drawProducts();
            drawCart();
          }
          // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
          if (e.key === "helpstoreServices") {
            services = JSON.parse(e.newValue || "[]");
            // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
            if (!Array.isArray(services)) services = [];
            rebuildCatalog();
            // Répète le traitement pour chaque élément parcouru.
            for (const key of Object.keys(cart))
              // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
              if (!items.some((item) => item.key === key)) delete cart[key];
            categories = [
              "Tout",
              ...new Set([
                ...JSON.parse(
                  // Lit une valeur enregistrée dans le navigateur.
                  localStorage.getItem("helpstoreCategories") || "[]",
                ),
                ...items.map((item) => item.category),
              ]),
            ];
            // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
            if (!categories.includes(category)) category = "Tout";
            drawCategories();
            drawProducts();
            drawCart();
          }
          // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
          if (e.key === "helpstoreCategories") {
            categories = [
              "Tout",
              ...new Set([
                ...JSON.parse(e.newValue || "[]"),
                ...items.map((p) => p.category),
              ]),
            ];
            // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
            if (!categories.includes(category)) category = "Tout";
            drawCategories();
          }
          // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
          if (e.key === "helpstoreConfig") {
            const next = JSON.parse(e.newValue || "{}");
            Object.assign(settings, next);
            baseCurrency = next.baseCurrency || "";
            document.querySelectorAll('[data-base-currency]').forEach(node => node.textContent = baseCurrency);
            discountPercent = Number.isFinite(Number(next.discountPercent))
              ? Math.min(100, Math.max(0, Number(next.discountPercent)))
              : 10;
            updateDiscountButton();
            exchangeRate =
              Number(next.exchangeRate) > 0 ? Number(next.exchangeRate) : 2300;
            currencies =
              Array.isArray(next.currencies) && next.currencies.length
                ? next.currencies
                : [baseCurrency, "USD"];
            activeCurrency = currencies.includes(next.currency)
              ? next.currency
              : currencies[0];
            exchangeRate = Number(next.currencyRates?.[activeCurrency]) || Number(next.exchangeRate) || 2300;
            currencySwitch.innerHTML = currencies
              .map(
                (code) =>
                  `<option value="${code}">${code}</option>`,
              )
              .join("");
            currencySwitch.value = activeCurrency;
            drawProducts();
            drawCart();
            document.querySelector("#daySales").textContent = fmt(totalSales);
            document.querySelector("#averageBasket").textContent = fmt(
              transactionCount ? totalSales / transactionCount : 0,
            );
            document.querySelector("#averageTarget").textContent = fmt(9000);
          }
          // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
          if (e.key === "helpstoreSession") {
            const current = JSON.parse(e.newValue || "null");
            // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
            if (current && current.username) updateProfile(current);
          }
        });
        // Fait avancer une étape de l’animation de caisse.
        function tick() {
          const now = new Date();
          document.querySelector("#clock").textContent =
            new Intl.DateTimeFormat("fr-FR", {
              hour: "2-digit",
              minute: "2-digit",
            }).format(now);
          document.querySelector("#today").textContent =
            new Intl.DateTimeFormat("fr-FR", {
              weekday: "long",
              day: "numeric",
              month: "long",
              year: "numeric",
            })
              .format(now)
              .toUpperCase();
        }
        tick();
        setInterval(tick, 15000);
        drawCategories();
        drawProducts();
        drawCart();
