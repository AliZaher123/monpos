// Rôle du fichier : Regroupe les animations visuelles de la page concernée.
const prefersReducedMotion = () =>
  matchMedia("(prefers-reduced-motion: reduce)").matches;

// Anime l’ajout d’une ligne dans le panier.
function animateCartRow(row) {
  // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
  if (prefersReducedMotion() || !row) return;
  row.animate(
    [
      { opacity: 0, transform: "translateX(12px)" },
      { opacity: 1, transform: "translateX(0)" },
    ],
    { duration: 220, easing: "ease-out" },
  );
}

// Fait apparaître une carte produit.
function animateProductCard(el, index) {
  // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
  if (prefersReducedMotion() || !el) return;
  el.animate(
    [
      { opacity: 0, transform: "translateY(10px)" },
      { opacity: 1, transform: "translateY(0)" },
    ],
    { duration: 260, delay: index * 25, easing: "ease-out" },
  );
}

// Anime le déplacement visuel d’un article vers le panier.
function animateAddToCart(source, countEl) {
  // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
  if (prefersReducedMotion()) return;
  // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
  if (source) {
    source.animate(
      [
        { transform: "scale(1)" },
        { transform: "scale(.96)" },
        { transform: "scale(1)" },
      ],
      { duration: 260, easing: "ease-out" },
    );
  }
  // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
  if (countEl) {
    countEl.animate(
      [
        { transform: "scale(1)" },
        { transform: "scale(1.2)" },
        { transform: "scale(1)" },
      ],
      { duration: 280, easing: "ease-out" },
    );
  }
}

// Affiche l’animation de réussite après la connexion.
function celebrate() {
  const canvas = document.querySelector("#celebration");
  // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
  if (!canvas) return;
  const ctx = canvas.getContext("2d"),
    dpr = Math.min(devicePixelRatio || 1, 2),
    w = innerWidth,
    h = innerHeight;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const bits = Array.from({ length: 100 }, () => ({
    x: w * 0.5,
    y: h * 0.35,
    vx: (Math.random() - 0.5) * 10,
    vy: -Math.random() * 9 - 2,
    life: 65 + Math.random() * 30,
    size: 4 + Math.random() * 6,
    color: ["#198754", "#ffc107", "#0dcaf0", "#6f42c1", "#fd7e14"][
      Math.floor(Math.random() * 5)
    ],
  }));
  // Dessine une image de l’animation sur le canvas.
  function frame() {
    ctx.clearRect(0, 0, w, h);
    let alive = false;
    // Répète le traitement pour chaque élément parcouru.
    for (const b of bits) {
      // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
      if (b.life <= 0) continue;
      alive = true;
      b.x += b.vx;
      b.y += b.vy;
      b.vy += 0.17;
      b.life--;
      ctx.globalAlpha = Math.min(1, b.life / 30);
      ctx.fillStyle = b.color;
      ctx.fillRect(b.x, b.y, b.size, b.size * 1.4);
    }
    ctx.globalAlpha = 1;
    // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
    if (alive) requestAnimationFrame(frame);
  }
  frame();
}

// Déclenche l’effet visuel de confirmation d’une vente.
function animateSaleSuccess() {
  // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
  if (prefersReducedMotion()) return;
  celebrate();
  document
    .querySelector("main")
    ?.animate(
      [
        { transform: "scale(1)" },
        { transform: "scale(1.006)" },
        { transform: "scale(1)" },
      ],
      { duration: 450, easing: "ease-out" },
    );
}
