        const amountPaidInput = document.querySelector("#amountPaidInput"),
          paymentDetails = document.querySelector("#paymentDetails");
        function paymentAmountFC() {
          if (pendingPaymentMethod && pendingPaymentMethod !== "Espèces")
            return getCartTotalFC();
          const entered = Number(amountPaidInput.value) || 0;
          return activeCurrency === "USD" ? entered * exchangeRate : entered;
        }
        function getCartTotalFC() {
          const entries = Object.entries(cart),
            subtotal = entries.reduce(
              (sum, [key, qty]) =>
                sum + items.find((item) => item.key === key).price * qty,
              0,
            ),
            tax = entries.reduce((sum, [key, qty]) => {
              const item = items.find((entry) => entry.key === key);
              return sum + (item.price * qty * Number(item.vat ?? 16)) / 100;
            }, 0);
          return Math.round(subtotal + tax - discount);
        }
        function updatePaymentChange() {
          const amount = paymentAmountFC(),
            total = getCartTotalFC(),
            change = Math.max(0, amount - total);
          document.querySelector("#changeDue").textContent = fmt(change);
          document.querySelector("#changeDueFC").textContent =
            "FC " + Math.round(change).toLocaleString("fr-FR");
          document
            .querySelector("#changeDueFCRow")
            .classList.toggle("d-none", activeCurrency !== "USD");
          document.querySelector("#paymentError").textContent =
            amount + 0.001 < total
              ? "Le montant payé est inférieur au total à payer."
              : "";
          document.querySelector("#confirmPayment").disabled =
            amount + 0.001 < total || !pendingPaymentMethod;
        }
        document.querySelector("#payBtn").addEventListener("click", () => {
          document.querySelector("#modalTotal").textContent =
            document.querySelector("#total").textContent;
          document.querySelector("#paymentCurrencyLabel").textContent =
            activeCurrency === "USD" ? "$" : "FC";
          paymentDetails.classList.add("d-none");
          pendingPaymentMethod = "";
          document
            .querySelectorAll(".pay-method")
            .forEach((button) => button.classList.remove("active"));
          modal.show();
        });
        document.querySelectorAll(".pay-method").forEach((button) =>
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
              activeCurrency === "USD"
                ? (total / exchangeRate).toFixed(2)
                : Math.round(total);
            updatePaymentChange();
            if (!amountPaidInput.disabled) {
              amountPaidInput.focus();
              amountPaidInput.select();
            }
          }),
        );
        amountPaidInput.addEventListener("input", updatePaymentChange);
        document
          .querySelector("#confirmPayment")
          .addEventListener("click", async () => {
            window.HelpStoreSound?.prepare();
            window.HelpStoreSound?.play("confirm");
            const paymentMethod = pendingPaymentMethod;
            if (!paymentMethod) return;
            const entries = Object.entries(cart);
            const insufficient = entries.find(([key, qty]) => {
              const item = items.find((entry) => entry.key === key),
                record =
                  item?.type === "product" ? inventory[String(item.id)] : null;
              return (
                record &&
                record.quantity !== null &&
                record.quantity !== undefined &&
                record.quantity !== "" &&
                Number(record.quantity) < qty
              );
            });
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
              return;
            }
            const subtotal = entries.reduce(
              (sum, [key, qty]) =>
                sum + items.find((p) => p.key === key).price * qty,
              0,
            );
            const tax = entries.reduce((sum, [key, qty]) => {
                const p = items.find((item) => item.key === key);
                return sum + (p.price * qty * Number(p.vat ?? 16)) / 100;
              }, 0),
              total = Math.round(subtotal + tax - discount);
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
                return record &&
                  record.quantity !== null &&
                  record.quantity !== undefined &&
                  record.quantity !== ""
                  ? [{ productId: item.id, quantity: qty }]
                  : [];
              }),
              items: entries.map(([key, qty]) => {
                const item = items.find((entry) => entry.key === key);
                return {
                  id: item.id,
                  type: item.type,
                  name: item.name,
                  category: item.category,
                  unitPrice: item.price,
                  quantity: qty,
                  vat: Number(item.vat ?? 16),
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
            try {
              if (!(await window.HelpStoreFlush?.()))
                throw new Error(
                  "Serveur non synchronisé. Vérifiez le réseau puis réessayez.",
                );
              const response = await fetch("/api/sales/checkout", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ sale }),
                  cache: "no-store",
                }),
                result = await response.json();
              if (!response.ok)
                throw new Error(
                  result.error || "La vente n’a pas été enregistrée.",
                );
              sale = result.sale;
              inventory = result.inventory;
              localStorage.setItem(
                "helpstoreInventory",
                JSON.stringify(inventory),
              );
              localStorage.setItem(
                "helpstoreSales",
                JSON.stringify(result.sales),
              );
            } catch (failure) {
              window.HelpStoreSound?.play("error");
              error.textContent =
                failure.message || "Impossible de joindre le serveur.";
              confirmButton.disabled = false;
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
            if (previewTicket)
              window.HelpStoreReceipt?.print(sale, settings, { preview: true });
            else if (printAfterSale)
              setTimeout(() => window.HelpStoreReceipt?.print(sale, settings), 650);
          });
        document.addEventListener("keydown", (e) => {
          if (e.key === "/" && document.activeElement.tagName !== "INPUT") {
            e.preventDefault();
            document.querySelector("#search").focus();
          }
          if (
            e.key === "Enter" &&
            !document.querySelector("#payBtn").disabled &&
            document.activeElement.tagName !== "BUTTON"
          )
            document.querySelector("#payBtn").click();
          if (e.key === "Escape") {
            document.querySelector("#search").blur();
            document.querySelector("#customer").blur();
          }
        });
        window.addEventListener("storage", (e) => {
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
          if (e.key === "helpstoreExpenses") {
            renderNotifications();
          }
          if (e.key === "helpstoreInventory") {
            try {
              const next = JSON.parse(e.newValue || "{}");
              if (next && typeof next === "object" && !Array.isArray(next))
                inventory = next;
            } catch {}
            renderNotifications();
          }
          if (e.key === NOTIFICATION_SEEN_KEY) {
            seenNotifications = readSeen();
            renderNotifications();
          }
          if (e.key === "helpstoreProducts") {
            products = JSON.parse(e.newValue || "[]");
            if (!Array.isArray(products)) products = [];
            rebuildCatalog();
            for (const key of Object.keys(cart))
              if (!items.some((item) => item.key === key)) delete cart[key];
            categories = [
              "Tout",
              ...new Set([
                ...JSON.parse(
                  localStorage.getItem("helpstoreCategories") || "[]",
                ),
                ...items.map((item) => item.category),
              ]),
            ];
            if (!categories.includes(category)) category = "Tout";
            drawCategories();
            drawProducts();
            drawCart();
          }
          if (e.key === "helpstoreServices") {
            services = JSON.parse(e.newValue || "[]");
            if (!Array.isArray(services)) services = [];
            rebuildCatalog();
            for (const key of Object.keys(cart))
              if (!items.some((item) => item.key === key)) delete cart[key];
            categories = [
              "Tout",
              ...new Set([
                ...JSON.parse(
                  localStorage.getItem("helpstoreCategories") || "[]",
                ),
                ...items.map((item) => item.category),
              ]),
            ];
            if (!categories.includes(category)) category = "Tout";
            drawCategories();
            drawProducts();
            drawCart();
          }
          if (e.key === "helpstoreCategories") {
            categories = [
              "Tout",
              ...new Set([
                ...JSON.parse(e.newValue || "[]"),
                ...items.map((p) => p.category),
              ]),
            ];
            if (!categories.includes(category)) category = "Tout";
            drawCategories();
          }
          if (e.key === "helpstoreConfig") {
            const next = JSON.parse(e.newValue || "{}");
            Object.assign(settings, next);
            discountPercent = Number.isFinite(Number(next.discountPercent))
              ? Math.min(100, Math.max(0, Number(next.discountPercent)))
              : 10;
            updateDiscountButton();
            exchangeRate =
              Number(next.exchangeRate) > 0 ? Number(next.exchangeRate) : 2300;
            currencies =
              Array.isArray(next.currencies) && next.currencies.length
                ? next.currencies
                : ["FC", "USD"];
            activeCurrency = currencies.includes(next.currency)
              ? next.currency
              : currencies[0];
            currencySwitch.innerHTML = currencies
              .map(
                (code) =>
                  `<option value="${code}">${code === "USD" ? "$ Dollar" : "FC"}</option>`,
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
          if (e.key === "helpstoreSession") {
            const current = JSON.parse(e.newValue || "null");
            if (current && current.username) updateProfile(current);
          }
        });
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
