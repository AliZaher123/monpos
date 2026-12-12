// Rôle du fichier : Met à jour l’affichage du panier et ses montants.
        function drawCart() {
          const entries = Object.entries(cart),
            count = entries.reduce((sum, [, qty]) => sum + qty, 0);
          const subtotal = entries.reduce(
            (sum, [key, qty]) =>
              sum + items.find((p) => p.key === key).price * qty,
            0,
          );
          const tax = entries.reduce((sum, [key, qty]) => {
              const item = items.find((p) => p.key === key);
              // Renvoie le résultat au code qui a appelé cette fonction.
              return sum + (item.price * qty * Number(item.vat ?? settings.defaultTaxRate ?? 16)) / 100;
            }, 0),
            total = subtotal + tax - discount;
          document.querySelector("#cartCount").textContent =
            count + " article" + (count > 1 ? "s" : "");
          document
            .querySelector("#emptyCart")
            .classList.toggle("d-none", count > 0);
          document.querySelectorAll(".cart-row").forEach((el) => el.remove());
          entries.forEach(([id, qty]) => {
            const p = items.find((x) => x.key === id),
              row = document.createElement("div");
            row.className =
              "cart-row d-flex align-items-center gap-2 py-2 border-bottom";
            row.innerHTML = `<div class="bg-body-secondary rounded-3 p-2 fs-4">${esc(p.emoji || "📦")}</div><div class="flex-grow-1 min-w-0"><div class="fw-semibold text-truncate">${esc(p.name)} <span class="badge ${p.type === "service" ? "text-bg-info" : "text-bg-light"}">${p.type === "service" ? "Service" : "Produit"}</span></div><div class="small text-secondary">${fmt(p.price)} / unité · TVA ${Number(p.vat ?? settings.defaultTaxRate ?? 16)} %</div></div><div class="btn-group btn-group-sm"><button class="btn btn-light" data-change="-1" data-id="${esc(id)}" aria-label="Retirer un ${esc(p.name)}">-</button><span class="btn btn-light disabled">${qty}</span><button class="btn btn-light" data-change="1" data-id="${esc(id)}" aria-label="Ajouter un ${esc(p.name)}">+</button></div><div class="fw-semibold text-nowrap ms-1">${fmt(p.price * qty)}</div>`;
            document.querySelector("#cart").appendChild(row);
            // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
            if (typeof animateCartRow === "function") animateCartRow(row);
          });
          document.querySelector("#subtotal").textContent = fmt(subtotal);
          document.querySelector("#tax").textContent = fmt(tax);
          document.querySelector("#total").textContent = fmt(total);
          document.querySelector("#payBtn").disabled = count === 0;
        }
        const toast = bootstrap.Toast.getOrCreateInstance(
          document.querySelector("#toast"),
          { delay: 1800 },
        );
        // Affiche un message temporaire en bas de l’écran.
        function showToast(message) {
          document.querySelector("#toastText").textContent = message;
          toast.show();
        }
