// Rôle du fichier : Relie les clics, le clavier et les actions de l’opérateur aux fonctions du POS.
        // Ajoute un article au panier puis rafraîchit les montants et le retour visuel.
        function addItem(key, source) {
          window.HelpStoreSound?.play("success");
          cart[key] = (cart[key] || 0) + 1;
          drawCart();
          const product = items.find((p) => p.key === key);
          const count = document.querySelector("#cartCount");
          animateAddToCart(source, count);
          showToast(product.name + " ajouté à la commande");
        }
        // Relie le clic de l’utilisateur à l’action correspondante.
        document.querySelector("#categories").addEventListener("click", (e) => {
          const b = e.target.closest("[data-category]");
          // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
          if (!b) return;
          window.HelpStoreSound?.play("category");
          category = b.dataset.category;
          drawCategories();
          drawProducts();
        });
        // Relie le clic de l’utilisateur à l’action correspondante.
        productGrid.addEventListener("click", (e) => {
          const b = e.target.closest("[data-product]");
          // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
          if (b) addItem(b.dataset.product, b);
        });
        // Relie le clic de l’utilisateur à l’action correspondante.
        document.querySelector("#cart").addEventListener("click", (e) => {
          const b = e.target.closest("[data-change]");
          // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
          if (!b) return;
          const id = b.dataset.id;
          cart[id] = (cart[id] || 0) + Number(b.dataset.change);
          // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
          if (cart[id] <= 0) delete cart[id];
          drawCart();
        });
        document
          .querySelector("#search")
          // Met à jour le résultat pendant la saisie.
          .addEventListener("input", drawProducts);
        document
          .querySelector("#search")
          // Traduit la touche pressée en action de l’interface.
          .addEventListener("keydown", (event) => {
            // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
            if (event.key !== "Enter") return;
            const code = event.currentTarget.value.trim().toLowerCase();
            // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
            if (!code) return;
            const match = items.find(
              (item) =>
                item.type === "product" &&
                item.barcode &&
                String(item.barcode).trim().toLowerCase() === code,
            );
            // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
            if (!match) return;
            event.preventDefault();
            addItem(match.key);
            event.currentTarget.value = "";
            drawProducts();
          });
        // Recalcule l’affichage quand la valeur du sélecteur change.
        currencySwitch.addEventListener("change", () => {
          activeCurrency = currencySwitch.value;
          settings.currency = activeCurrency;
          exchangeRate = Number(settings.currencyRates?.[activeCurrency]) || Number(settings.exchangeRate) || 2300;
          // Enregistre la valeur dans le navigateur ; la synchronisation peut la transmettre au serveur.
          localStorage.setItem(
            "helpstoreConfig",
            JSON.stringify({ ...settings, exchangeRate, currencies }),
          );
          drawProducts();
          drawCart();
          document.querySelector("#daySales").textContent = fmt(totalSales);
          document.querySelector("#averageBasket").textContent = fmt(
            transactionCount ? totalSales / transactionCount : 0,
          );
          document.querySelector("#averageTarget").textContent = fmt(9000);
        });
        // Relie le clic de l’utilisateur à l’action correspondante.
        document.querySelector("#clearCart").addEventListener("click", () => {
          Object.keys(cart).forEach((k) => delete cart[k]);
          discount = 0;
          updateDiscountButton();
          drawCart();
        });
        // Relie le clic de l’utilisateur à l’action correspondante.
        document.querySelector("#discountBtn").addEventListener("click", () => {
          const subtotal = Object.entries(cart).reduce(
            (sum, [key, qty]) =>
              sum + items.find((p) => p.key === key).price * qty,
            0,
          );
          // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
          if (!subtotal)
            // Renvoie le résultat au code qui a appelé cette fonction.
            return showToast("Ajoutez un article avant la remise.");
          discount = discount ? 0 : roundMoney(subtotal * discountPercent / 100, baseCurrency);
          updateDiscountButton();
          drawCart();
          showToast(discount ? `Remise de ${discountPercent}% appliquée.` : "Remise retirée.");
        });
        // Relie le clic de l’utilisateur à l’action correspondante.
        document.querySelector("#addCustomer").addEventListener("click", () => {
          const name = prompt("Nom du client :");
          // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
          if (name) document.querySelector("#customer").value = name;
        });
        const modal = bootstrap.Modal.getOrCreateInstance(
          document.querySelector("#paymentModal"),
        );
        let pendingPaymentMethod = "",
          pendingCheckoutId = "";
