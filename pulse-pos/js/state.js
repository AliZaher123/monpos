// Rôle du fichier : Charge les données initiales, prépare le catalogue et initialise l’état partagé de la caisse.
        // Articles de démonstration utilisés uniquement si le stockage ne contient pas encore de catalogue.
        let baseCurrency = "";
        try { baseCurrency = JSON.parse(localStorage.getItem("helpstoreConfig") || "{}").baseCurrency || ""; } catch {}
        function currencyDigits(code) {
          if (code === "FC") return 0;
          try { return new Intl.NumberFormat("en", { style: "currency", currency: code }).resolvedOptions().maximumFractionDigits; }
          catch { return 2; }
        }
        function roundMoney(value, code = baseCurrency) {
          const factor = 10 ** currencyDigits(code);
          return Math.round(((Number(value) || 0) + Number.EPSILON) * factor) / factor;
        }
        const defaultItems = baseCurrency === "FC" ? [
          {
            id: 1,
            name: "Café signature",
            desc: "Torréfaction maison · 250 g",
            price: 8500,
            category: "Épicerie",
            emoji: "â˜•",
            tone: "warning",
            vat: 16,
          },
          {
            id: 2,
            name: "Bougie Ambre",
            desc: "Cire de soja · 40 h",
            price: 12500,
            category: "Maison",
            emoji: "🕯️",
            tone: "danger",
            vat: 16,
          },
          {
            id: 3,
            name: "Carnet Studio",
            desc: "Papier recyclé · A5",
            price: 6200,
            category: "Papeterie",
            emoji: "📓",
            tone: "primary",
            vat: 16,
          },
          {
            id: 4,
            name: "Thé Jardin",
            desc: "Mélange floral · 20 sachets",
            price: 5700,
            category: "Épicerie",
            emoji: "🍵",
            tone: "success",
            vat: 16,
          },
          {
            id: 5,
            name: "Vase Sable",
            desc: "Céramique artisanale",
            price: 18900,
            category: "Maison",
            emoji: "🏺",
            tone: "info",
            vat: 16,
          },
          {
            id: 6,
            name: "Stylo Nimbus",
            desc: "Encre noire · rechargeable",
            price: 3500,
            category: "Papeterie",
            emoji: "🖊️",
            tone: "secondary",
            vat: 16,
          },
          {
            id: 7,
            name: "Chocolat Noir",
            desc: "72 % cacao · 100 g",
            price: 4200,
            category: "Épicerie",
            emoji: "🍫",
            tone: "dark",
            vat: 16,
          },
          {
            id: 8,
            name: "Diffuseur Calme",
            desc: "Lavande & cèdre · 100 ml",
            price: 15700,
            category: "Maison",
            emoji: "🪔",
            tone: "warning",
            vat: 16,
          },
        ] : [];
        // La synchronisation serveur remplit cette clé ; le POS lit ensuite sa copie locale.
        let products = JSON.parse(
          // Lit une valeur enregistrée dans le navigateur.
          localStorage.getItem("helpstoreProducts") || "null",
        );
        // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
        if (!Array.isArray(products)) {
          products = defaultItems.map((item) => ({ ...item, taxGroup: "B" }));
          // Enregistre la valeur dans le navigateur ; la synchronisation peut la transmettre au serveur.
          localStorage.setItem("helpstoreProducts", JSON.stringify(products));
        } else {
          let migrated = false;
          products = products.map((item) => {
            // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
            if (Number(item.vat) === 7.5) {
              migrated = true;
              // Renvoie le résultat au code qui a appelé cette fonction.
              return { ...item, vat: 16 };
            }
            // Renvoie le résultat au code qui a appelé cette fonction.
            return item;
          });
          // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
          if (migrated)
            // Enregistre la valeur dans le navigateur ; la synchronisation peut la transmettre au serveur.
            localStorage.setItem("helpstoreProducts", JSON.stringify(products));
        }
        let services = [];
        // Lance l’opération qui peut échouer afin de traiter proprement son erreur.
        try {
          const savedServices = JSON.parse(
            // Lit une valeur enregistrée dans le navigateur.
            localStorage.getItem("helpstoreServices") || "[]",
          );
          // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
          if (Array.isArray(savedServices)) services = savedServices;
        } catch {}
        let inventory = {};
        // Lance l’opération qui peut échouer afin de traiter proprement son erreur.
        try {
          const savedInventory = JSON.parse(
            // Lit une valeur enregistrée dans le navigateur.
            localStorage.getItem("helpstoreInventory") || "{}",
          );
          // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
          if (
            savedInventory &&
            typeof savedInventory === "object" &&
            !Array.isArray(savedInventory)
          )
            inventory = savedInventory;
        } catch {}
        // Le catalogue de l’écran réunit produits et services avec des identifiants internes distincts.
        let items = [];
        // Assemble produits et services dans le format utilisé par la caisse.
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
              emoji: service.emoji || "🛠️",
              tone: "info",
              key: "service:" + service.id,
            })),
          ];
        }
        rebuildCatalog();
        let savedSales = [];
        // Lance l’opération qui peut échouer afin de traiter proprement son erreur.
        try {
          const parsedSales = JSON.parse(
            // Lit une valeur enregistrée dans le navigateur.
            localStorage.getItem("helpstoreSales") || "[]",
          );
          // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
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
          // Lit une valeur enregistrée dans le navigateur.
          localStorage.getItem("helpstoreConfig") || "{}",
        );
        baseCurrency = settings.baseCurrency || "";
        let currencies =
          Array.isArray(settings.currencies) && settings.currencies.length
            ? settings.currencies
            : (baseCurrency ? [baseCurrency] : []);
        let exchangeRate =
          Number(settings.exchangeRate) > 0
            ? Number(settings.exchangeRate)
            : 2300;
        let activeCurrency = currencies.includes(settings.currency)
          ? settings.currency
          : (currencies[0] || baseCurrency);
        document.querySelectorAll('[data-base-currency]').forEach(node => node.textContent = baseCurrency);
        exchangeRate = Number(settings.currencyRates?.[activeCurrency]) > 0
          ? Number(settings.currencyRates[activeCurrency])
          : exchangeRate;
        let discountPercent = Number.isFinite(Number(settings.discountPercent))
          ? Math.min(100, Math.max(0, Number(settings.discountPercent)))
          : 10;
        const discountButton = document.querySelector("#discountBtn");
        // Actualise le texte du bouton de remise selon le réglage courant.
        function updateDiscountButton() {
          discountButton.textContent = discount
            ? "Retirer la remise"
            : discountPercent > 0
              ? `Ajouter ${discountPercent}%`
              : "Remise désactivée";
          discountButton.disabled = discountPercent === 0 && !discount;
        }
        updateDiscountButton();
        const currencySwitch = document.querySelector("#currencySwitch");
        currencySwitch.innerHTML = currencies
          .map(
            (code) =>
              `<option value="${code}">${code}</option>`,
          )
          .join("");
        currencySwitch.value = activeCurrency;
        const session = JSON.parse(
          // Lit une valeur enregistrée dans le navigateur.
          localStorage.getItem("helpstoreSession") || "null",
        );
        // Affiche le nom et le rôle de l’utilisateur connecté.
        function updateProfile(user) {
          // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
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
        // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
        if (session && session.username) {
          updateProfile(session);
          // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
          if (session.role === "Caissier")
            document
              .querySelectorAll('a[href^="helpstore-"]')
              .forEach((link) => link.classList.add("d-none"));
        }
        document
          .querySelector("#logoutBtn")
          // Relie le clic de l’utilisateur à l’action correspondante.
          .addEventListener("click", async () => {
            // Lance l’opération qui peut échouer afin de traiter proprement son erreur.
            try {
              // Envoie une requête au serveur et récupère sa réponse.
              await fetch("/api/user/logout", { method: "POST" });
            } catch {}
            // Supprime la valeur locale et déclenche sa synchronisation.
            localStorage.removeItem("helpstoreSession");
            window.location.href = "pulse-login-touch.html";
          });
        const fmt = (n) =>
          activeCurrency !== baseCurrency
            ? activeCurrency + " " +
              (n / (Number(settings.currencyRates?.[activeCurrency]) || exchangeRate)).toLocaleString(settings.numberLocale || "fr-FR", {
                minimumFractionDigits: 2,
                maximumFractionDigits: currencyDigits(activeCurrency),
              })
            : baseCurrency + " " + roundMoney(n).toLocaleString(settings.numberLocale || "fr-FR", { maximumFractionDigits: currencyDigits(baseCurrency) });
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
        // Les filtres combinent les catégories enregistrées et celles déjà utilisées dans le catalogue.
        let categories = [
          "Tout",
          ...new Set([
            // Lit une valeur enregistrée dans le navigateur.
            ...JSON.parse(localStorage.getItem("helpstoreCategories") || "[]"),
            ...items.map((p) => p.category),
          ]),
        ];
