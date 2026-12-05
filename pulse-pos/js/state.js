      (() => {
        const defaultItems = [
          {
            id: 1,
            name: "CafÃ© signature",
            desc: "TorrÃ©faction maison Â· 250 g",
            price: 8500,
            category: "Ã‰picerie",
            emoji: "â˜•",
            tone: "warning",
            vat: 16,
          },
          {
            id: 2,
            name: "Bougie Ambre",
            desc: "Cire de soja Â· 40 h",
            price: 12500,
            category: "Maison",
            emoji: "ðŸ•¯ï¸",
            tone: "danger",
            vat: 16,
          },
          {
            id: 3,
            name: "Carnet Studio",
            desc: "Papier recyclÃ© Â· A5",
            price: 6200,
            category: "Papeterie",
            emoji: "ðŸ““",
            tone: "primary",
            vat: 16,
          },
          {
            id: 4,
            name: "ThÃ© Jardin",
            desc: "MÃ©lange floral Â· 20 sachets",
            price: 5700,
            category: "Ã‰picerie",
            emoji: "ðŸµ",
            tone: "success",
            vat: 16,
          },
          {
            id: 5,
            name: "Vase Sable",
            desc: "CÃ©ramique artisanale",
            price: 18900,
            category: "Maison",
            emoji: "ðŸº",
            tone: "info",
            vat: 16,
          },
          {
            id: 6,
            name: "Stylo Nimbus",
            desc: "Encre noire Â· rechargeable",
            price: 3500,
            category: "Papeterie",
            emoji: "ðŸ–Šï¸",
            tone: "secondary",
            vat: 16,
          },
          {
            id: 7,
            name: "Chocolat Noir",
            desc: "72 % cacao Â· 100 g",
            price: 4200,
            category: "Ã‰picerie",
            emoji: "ðŸ«",
            tone: "dark",
            vat: 16,
          },
          {
            id: 8,
            name: "Diffuseur Calme",
            desc: "Lavande & cÃ¨dre Â· 100 ml",
            price: 15700,
            category: "Maison",
            emoji: "ðŸª”",
            tone: "warning",
            vat: 16,
          },
        ];
        let products = JSON.parse(
          localStorage.getItem("helpstoreProducts") || "null",
        );
        if (!Array.isArray(products)) {
          products = defaultItems.map((item) => ({ ...item, taxGroup: "B" }));
          localStorage.setItem("helpstoreProducts", JSON.stringify(products));
        } else {
          let migrated = false;
          products = products.map((item) => {
            if (Number(item.vat) === 7.5) {
              migrated = true;
              return { ...item, vat: 16 };
            }
            return item;
          });
          if (migrated)
            localStorage.setItem("helpstoreProducts", JSON.stringify(products));
        }
        let services = [];
        try {
          const savedServices = JSON.parse(
            localStorage.getItem("helpstoreServices") || "[]",
          );
          if (Array.isArray(savedServices)) services = savedServices;
        } catch {}
        let inventory = {};
        try {
          const savedInventory = JSON.parse(
            localStorage.getItem("helpstoreInventory") || "{}",
          );
          if (
            savedInventory &&
            typeof savedInventory === "object" &&
            !Array.isArray(savedInventory)
          )
            inventory = savedInventory;
        } catch {}
        let items = [];
        function rebuildCatalog() {
          items = [
            ...products.map((item) => ({
              ...item,
              type: "product",
              key: "product:" + item.id,
            })),
            ...services.map((service) => ({
              ...service,
              type: "service",
              category: service.category || "Services",
              emoji: service.emoji || "ðŸ› ï¸",
              tone: "info",
              key: "service:" + service.id,
            })),
          ];
        }
        rebuildCatalog();
        let savedSales = [];
        try {
          const parsedSales = JSON.parse(
            localStorage.getItem("helpstoreSales") || "[]",
          );
          if (Array.isArray(parsedSales)) savedSales = parsedSales;
        } catch {}
        const localDayKey = (date) =>
          [
            date.getFullYear(),
            String(date.getMonth() + 1).padStart(2, "0"),
            String(date.getDate()).padStart(2, "0"),
          ].join("-");
        const todayKey = localDayKey(new Date());
        const todaysSales = savedSales.filter(
          (sale) =>
            sale.status !== "cancelled" &&
            localDayKey(new Date(sale.date)) === todayKey,
        );
        const cart = {};
        let category = "Tout",
          discount = 0,
          totalSales = todaysSales.reduce(
            (sum, sale) => sum + (Number(sale.total) || 0),
            0,
          ),
          transactionCount = todaysSales.length;
        const settings = JSON.parse(
          localStorage.getItem("helpstoreConfig") || "{}",
        );
        let currencies =
          Array.isArray(settings.currencies) && settings.currencies.length
            ? settings.currencies
            : ["FC", "USD"];
        let exchangeRate =
          Number(settings.exchangeRate) > 0
            ? Number(settings.exchangeRate)
            : 2300;
        let activeCurrency = currencies.includes(settings.currency)
          ? settings.currency
          : currencies[0];
        let discountPercent = Number.isFinite(Number(settings.discountPercent))
          ? Math.min(100, Math.max(0, Number(settings.discountPercent)))
          : 10;
        const discountButton = document.querySelector("#discountBtn");
        function updateDiscountButton() {
          discountButton.textContent = discount
            ? "Retirer la remise"
            : discountPercent > 0
              ? `Ajouter ${discountPercent}%`
              : "Remise dÃ©sactivÃ©e";
          discountButton.disabled = discountPercent === 0 && !discount;
        }
        updateDiscountButton();
        const currencySwitch = document.querySelector("#currencySwitch");
        currencySwitch.innerHTML = currencies
          .map(
            (code) =>
              `<option value="${code}">${code === "USD" ? "$ Dollar" : "FC"}</option>`,
          )
          .join("");
        currencySwitch.value = activeCurrency;
        const session = JSON.parse(
          localStorage.getItem("helpstoreSession") || "null",
        );
        function updateProfile(user) {
          if (!user?.username) return;
          document.querySelector("#userName").textContent = user.username;
          document.querySelector("#profileName").textContent = user.username;
          document.querySelector("#profileRole").textContent =
            user.role || "Compte HelpStore";
          document.querySelector("#userAvatar").textContent = user.username
            .slice(0, 2)
            .toUpperCase();
          document
            .querySelector("#userAvatar")
            .setAttribute("aria-label", "Ouvrir le profil de " + user.username);
        }
        if (session && session.username) {
          updateProfile(session);
          if (session.role === "Caissier")
            document
              .querySelectorAll('a[href^="helpstore-"]')
              .forEach((link) => link.classList.add("d-none"));
        }
        document
          .querySelector("#logoutBtn")
          .addEventListener("click", async () => {
            try {
              await fetch("/api/user/logout", { method: "POST" });
            } catch {}
            localStorage.removeItem("helpstoreSession");
            window.location.href = "pulse-login-touch.html";
          });
        const fmt = (n) =>
          activeCurrency === "USD"
            ? "$ " +
              (n / exchangeRate).toLocaleString("fr-FR", {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })
            : "FC " + Math.round(n).toLocaleString("fr-FR");
        const esc = (value) =>
          String(value ?? "").replace(
            /[&<>"']/g,
            (ch) =>
              ({
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#39;",
              })[ch],
          );
        document.querySelector("#daySales").textContent = fmt(totalSales);
        document.querySelector("#averageBasket").textContent = fmt(
          transactionCount ? totalSales / transactionCount : 0,
        );
        document.querySelector("#averageTarget").textContent = fmt(9000);
        let categories = [
          "Tout",
          ...new Set([
            ...JSON.parse(localStorage.getItem("helpstoreCategories") || "[]"),
            ...items.map((p) => p.category),
          ]),
        ];
