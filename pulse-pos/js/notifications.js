// Rôle du fichier : Prépare et affiche les alertes liées aux ventes, dépenses et stocks.
        const NOTIFICATION_SEEN_KEY = "helpstoreNotificationSeen";
        const readSeen = () => {
          // Lance l’opération qui peut échouer afin de traiter proprement son erreur.
          try {
            const value = JSON.parse(
              // Lit une valeur enregistrée dans le navigateur.
              localStorage.getItem(NOTIFICATION_SEEN_KEY) || "[]",
            );
            // Renvoie le résultat au code qui a appelé cette fonction.
            return new Set(Array.isArray(value) ? value : []);
          } catch {
            // Renvoie le résultat au code qui a appelé cette fonction.
            return new Set();
          }
        };
        const readStoredArray = (key) => {
          // Lance l’opération qui peut échouer afin de traiter proprement son erreur.
          try {
            // Lit une valeur enregistrée dans le navigateur.
            const value = JSON.parse(localStorage.getItem(key) || "[]");
            // Renvoie le résultat au code qui a appelé cette fonction.
            return Array.isArray(value) ? value : [];
          } catch {
            // Renvoie le résultat au code qui a appelé cette fonction.
            return [];
          }
        };
        // Construit les notifications à partir des ventes, stocks et dépenses.
        function getNotifications() {
          const sales = readStoredArray("helpstoreSales").map((sale) => ({
            id:
              (sale.status === "cancelled" ? "annulation-" : "vente-") +
              sale.id,
            kind: "sale",
            date: sale.cancelledAt || sale.date,
            title:
              sale.status === "cancelled"
                ? "Facture annulée"
                : "Vente enregistrée",
            detail: (sale.id || "Ticket") + " · " + fmt(sale.total),
          }));
          const expenses = readStoredArray("helpstoreExpenses").map(
            (expense) => ({
              id: "depense-" + expense.id,
              kind: "expense",
              date: expense.createdAt || expense.date + "T12:00:00",
              title: "Dépense enregistrée",
              detail:
                (expense.description || "Dépense") +
                " · " +
                (expense.currency || baseCurrency) + " " +
                Number(expense.amount || 0).toLocaleString(settings.numberLocale || "fr-FR", {
                  maximumFractionDigits: 2,
                }),
            }),
          );
          const stockProducts = readStoredArray("helpstoreProducts");
          const stockAlerts = Object.entries(inventory).flatMap(
            ([id, record]) => {
              const product = stockProducts.find(
                (item) => String(item.id) === id,
              );
              // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
              if (
                !product ||
                record.quantity === null ||
                record.quantity === undefined ||
                record.quantity === ""
              )
                // Renvoie le résultat au code qui a appelé cette fonction.
                return [];
              const quantity = Number(record.quantity),
                minimum = Number(record.lowStockAt) || 0;
              // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
              if (quantity > minimum) return [];
              // Renvoie le résultat au code qui a appelé cette fonction.
              return [
                {
                  id: "stock-" + id + "-" + (record.updatedAt || quantity),
                  kind: "stock",
                  date: record.updatedAt || new Date().toISOString(),
                  title: quantity <= 0 ? "Rupture de stock" : "Stock faible",
                  detail:
                    product.name +
                    " · " +
                    quantity +
                    " restant" +
                    (quantity === 1 ? "" : "s"),
                },
              ];
            },
          );
          // Renvoie le résultat au code qui a appelé cette fonction.
          return [...sales, ...expenses, ...stockAlerts]
            .filter((item) => Number.isFinite(new Date(item.date).getTime()))
            .sort((a, b) => new Date(b.date) - new Date(a.date))
            .slice(0, 20);
        }
        let seenNotifications = readSeen(),
          notificationItems = getNotifications();
        // Lit une valeur enregistrée dans le navigateur.
        if (localStorage.getItem(NOTIFICATION_SEEN_KEY) === null) {
          seenNotifications = new Set(notificationItems.map((item) => item.id));
          // Enregistre la valeur dans le navigateur ; la synchronisation peut la transmettre au serveur.
          localStorage.setItem(
            NOTIFICATION_SEEN_KEY,
            JSON.stringify([...seenNotifications]),
          );
        }
        const escapeNotification = (value) =>
          String(value ?? "").replace(
            /[&<>"']/g,
            (char) =>
              ({
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#39;",
              })[char],
          );
        // Affiche les notifications non lues dans la page POS.
        function renderNotifications() {
          notificationItems = getNotifications();
          const unread = notificationItems.filter(
              (item) => !seenNotifications.has(item.id),
            ).length,
            badge = document.querySelector("#notificationBadge");
          badge.textContent = unread > 99 ? "99+" : String(unread);
          badge.classList.toggle("d-none", unread === 0);
          document.querySelector("#notificationCount").textContent =
            notificationItems.length +
            " activité" +
            (notificationItems.length === 1 ? "" : "s");
          document.querySelector("#notificationList").innerHTML =
            notificationItems.length
              ? notificationItems
                  .map(
                    (item) =>
                      `<a class="dropdown-item text-wrap py-3 border-bottom ${seenNotifications.has(item.id) ? "" : "bg-success-subtle"}" href="${item.kind === "sale" ? (item.title === "Facture annulée" ? "helpstore-invoices.html" : "helpstore-reports.html") : item.kind === "stock" ? "helpstore-stock.html" : "helpstore-expenses.html"}"><span class="d-flex gap-2"><span aria-hidden="true">${item.kind === "sale" ? "🧾" : item.kind === "stock" ? "📦" : "💸"}</span><span class="flex-grow-1"><span class="d-block fw-semibold">${escapeNotification(item.title)}${seenNotifications.has(item.id) ? "" : ' <span class="badge text-bg-success ms-1">Nouveau</span>'}</span><span class="d-block small text-secondary">${escapeNotification(item.detail)}</span><span class="d-block small text-secondary">${new Date(item.date).toLocaleString("fr-FR")}</span></span></span></a>`,
                  )
                  .join("")
              : '<div class="text-center text-secondary small py-4">Aucune activité pour le moment.</div>';
        }
        renderNotifications();
        document
          .querySelector("#notificationToggle")
          // Connecte un événement du navigateur au traitement de la page.
          .addEventListener("shown.bs.dropdown", () => {
            seenNotifications = new Set(
              notificationItems.map((item) => item.id),
            );
            // Enregistre la valeur dans le navigateur ; la synchronisation peut la transmettre au serveur.
            localStorage.setItem(
              NOTIFICATION_SEEN_KEY,
              JSON.stringify([...seenNotifications]),
            );
            renderNotifications();
          });
