// Rôle du fichier : Filtre et affiche les produits et services ainsi que les catégories de la caisse.
        const productGrid = document.querySelector("#products");
        // Reconstruit les boutons de filtre à partir des catégories courantes.
        function drawCategories() {
          document.querySelector("#categories").innerHTML = categories
            .map(
              (c) =>
                `<button class="btn ${c === category ? "btn-success" : "btn-outline-secondary"} rounded-pill px-4 flex-shrink-0" type="button" data-category="${esc(c)}">${esc(c)}</button>`,
            )
            .join("");
        }
        // Filtre les articles selon catégorie et recherche, puis crée leurs cartes cliquables.
        function drawProducts() {
          const q = document.querySelector("#search").value.toLowerCase();
          const found = items.filter(
            (p) =>
              (category === "Tout" || p.category === category) &&
              (p.name + " " + p.desc + " " + (p.barcode || ""))
                .toLowerCase()
                .includes(q),
          );
          productGrid.innerHTML =
            found
              .map(
                (p, i) =>
                  `<div class="col-6 col-md-4"><button class="card border-0 shadow-sm w-100 h-100 text-start product-card" type="button" data-product="${esc(p.key)}" aria-label="Ajouter ${esc(p.name)}, ${fmt(p.price)}"><div class="card-body p-3"><div class="d-flex justify-content-between align-items-start"><span class="bg-${p.tone || "success"}-subtle rounded-3 p-3 fs-3">${esc(p.emoji || "📦")}</span><span class="badge ${p.type === "service" ? "text-bg-info" : "text-bg-light"}">${p.type === "service" ? "Service" : "Produit"}</span></div><div class="fw-bold mt-3">${esc(p.name)}</div><div class="small text-secondary text-truncate">${esc(p.desc || (p.durationMinutes ? Number(p.durationMinutes) + " minutes" : ""))}</div><div class="small text-secondary">Groupe ${esc(p.taxGroup || "à confirmer")} · TVA estimée ${Number(p.vat ?? 16)} %</div><div class="d-flex justify-content-between align-items-center mt-3"><span class="fw-bold text-success">${fmt(p.price)}</span><span class="badge text-bg-success rounded-circle p-2">+</span></div></div></button></div>`,
              )
              .join("") ||
            '<div class="col-12"><div class="alert alert-light">Aucun article trouvé.</div></div>';
          productGrid.querySelectorAll(".product-card").forEach((el, i) => {
            // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
            if (typeof animateProductCard === "function") animateProductCard(el, i);
          });
        }
