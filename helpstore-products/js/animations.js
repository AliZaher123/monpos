// Rôle du fichier : Regroupe les animations visuelles de la page concernée.
function animateListFade(el) {
  // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches && el) {
    el.animate([{ opacity: 0.55 }, { opacity: 1 }], { duration: 300 });
  }
}
