        const NOTIFICATION_SEEN_KEY = "helpstoreNotificationSeen";
        const readSeen = () => {
          try {
            const value = JSON.parse(
              localStorage.getItem(NOTIFICATION_SEEN_KEY) || "[]",
            );
            return new Set(Array.isArray(value) ? value : []);
          } catch {
            return new Set();
          }
        };
        const readStoredArray = (key) => {
          try {
            const value = JSON.parse(localStorage.getItem(key) || "[]");
            return Array.isArray(value) ? value : [];
          } catch {
            return [];
          }
        };
        function getNotifications() {
          const sales = readStoredArray("helpstoreSales").map((sale) => ({
            id:
              (sale.status === "cancelled" ? "annulation-" : "vente-") +
              sale.id,
            kind: "sale",
            date: sale.cancelledAt || sale.date,
            title:
              sale.status === "cancelled"
                ? "Facture annulÃ©e"
                : "Vente enregistrÃ©e",
            detail: (sale.id || "Ticket") + " Â· " + fmt(sale.total),
          }));
          const expenses = readStoredArray("helpstoreExpenses").map(
            (expense) => ({
              id: "depense-" + expense.id,
              kind: "expense",
              date: expense.createdAt || expense.date + "T12:00:00",
              title: "DÃ©pense enregistrÃ©e",
              detail:
                (expense.description || "DÃ©pense") +
                " Â· " +
                (expense.currency === "USD" ? "$ " : "FC ") +
                Number(expense.amount || 0).toLocaleString("fr-FR", {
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
              if (
                !product ||
                record.quantity === null ||
                record.quantity === undefined ||
                record.quantity === ""
              )
                return [];
              const quantity = Number(record.quantity),
                minimum = Number(record.lowStockAt) || 0;
              if (quantity > minimum) return [];
              return [
                {
                  id: "stock-" + id + "-" + (record.updatedAt || quantity),
                  kind: "stock",
                  date: record.updatedAt || new Date().toISOString(),
                  title: quantity <= 0 ? "Rupture de stock" : "Stock faible",
                  detail:
                    product.name +
                    " Â· " +
                    quantity +
                    " restant" +
                    (quantity === 1 ? "" : "s"),
                },
              ];
            },
          );
          return [...sales, ...expenses, ...stockAlerts]
            .filter((item) => Number.isFinite(new Date(item.date).getTime()))
            .sort((a, b) => new Date(b.date) - new Date(a.date))
            .slice(0, 20);
        }
        let seenNotifications = readSeen(),
          notificationItems = getNotifications();
        if (localStorage.getItem(NOTIFICATION_SEEN_KEY) === null) {
          seenNotifications = new Set(notificationItems.map((item) => item.id));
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
            " activitÃ©" +
            (notificationItems.length === 1 ? "" : "s");
          document.querySelector("#notificationList").innerHTML =
            notificationItems.length
              ? notificationItems
                  .map(
                    (item) =>
                      `<a class="dropdown-item text-wrap py-3 border-bottom ${seenNotifications.has(item.id) ? "" : "bg-success-subtle"}" href="${item.kind === "sale" ? (item.title === "Facture annulÃ©e" ? "helpstore-invoices.html" : "helpstore-reports.html") : item.kind === "stock" ? "helpstore-stock.html" : "helpstore-expenses.html"}"><span class="d-flex gap-2"><span aria-hidden="true">${item.kind === "sale" ? "ðŸ§¾" : item.kind === "stock" ? "ðŸ“¦" : "ðŸ’¸"}</span><span class="flex-grow-1"><span class="d-block fw-semibold">${escapeNotification(item.title)}${seenNotifications.has(item.id) ? "" : ' <span class="badge text-bg-success ms-1">Nouveau</span>'}</span><span class="d-block small text-secondary">${escapeNotification(item.detail)}</span><span class="d-block small text-secondary">${new Date(item.date).toLocaleString("fr-FR")}</span></span></span></a>`,
                  )
                  .join("")
              : '<div class="text-center text-secondary small py-4">Aucune activitÃ© pour le moment.</div>';
        }
        renderNotifications();
        document
          .querySelector("#notificationToggle")
          .addEventListener("shown.bs.dropdown", () => {
            seenNotifications = new Set(
              notificationItems.map((item) => item.id),
            );
            localStorage.setItem(
              NOTIFICATION_SEEN_KEY,
              JSON.stringify([...seenNotifications]),
            );
            renderNotifications();
          });
