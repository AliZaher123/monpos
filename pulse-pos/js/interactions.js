        function addItem(key, source) {
          window.HelpStoreSound?.play("success");
          cart[key] = (cart[key] || 0) + 1;
          drawCart();
          const product = items.find((p) => p.key === key);
          const count = document.querySelector("#cartCount");
          animateAddToCart(source, count);
          showToast(product.name + " ajouté à la commande");
        }
        document.querySelector("#categories").addEventListener("click", (e) => {
          const b = e.target.closest("[data-category]");
          if (!b) return;
          window.HelpStoreSound?.play("category");
          category = b.dataset.category;
          drawCategories();
          drawProducts();
        });
        productGrid.addEventListener("click", (e) => {
          const b = e.target.closest("[data-product]");
          if (b) addItem(b.dataset.product, b);
        });
        document.querySelector("#cart").addEventListener("click", (e) => {
          const b = e.target.closest("[data-change]");
          if (!b) return;
          const id = b.dataset.id;
          cart[id] = (cart[id] || 0) + Number(b.dataset.change);
          if (cart[id] <= 0) delete cart[id];
          drawCart();
        });
        document
          .querySelector("#search")
          .addEventListener("input", drawProducts);
        document
          .querySelector("#search")
          .addEventListener("keydown", (event) => {
            if (event.key !== "Enter") return;
            const code = event.currentTarget.value.trim().toLowerCase();
            if (!code) return;
            const match = items.find(
              (item) =>
                item.type === "product" &&
                item.barcode &&
                String(item.barcode).trim().toLowerCase() === code,
            );
            if (!match) return;
            event.preventDefault();
            addItem(match.key);
            event.currentTarget.value = "";
            drawProducts();
          });
        currencySwitch.addEventListener("change", () => {
          activeCurrency = currencySwitch.value;
          settings.currency = activeCurrency;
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
        document.querySelector("#clearCart").addEventListener("click", () => {
          Object.keys(cart).forEach((k) => delete cart[k]);
          discount = 0;
          updateDiscountButton();
          drawCart();
        });
        document.querySelector("#discountBtn").addEventListener("click", () => {
          const subtotal = Object.entries(cart).reduce(
            (sum, [key, qty]) =>
              sum + items.find((p) => p.key === key).price * qty,
            0,
          );
          if (!subtotal)
            return showToast("Ajoutez un article avant la remise.");
          discount = discount ? 0 : Math.round(subtotal * discountPercent / 100);
          updateDiscountButton();
          drawCart();
          showToast(discount ? `Remise de ${discountPercent}% appliquée.` : "Remise retirée.");
        });
        document.querySelector("#addCustomer").addEventListener("click", () => {
          const name = prompt("Nom du client :");
          if (name) document.querySelector("#customer").value = name;
        });
        const modal = bootstrap.Modal.getOrCreateInstance(
          document.querySelector("#paymentModal"),
        );
        let pendingPaymentMethod = "",
          pendingCheckoutId = "";
