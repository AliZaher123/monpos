// Rôle du fichier : Regroupe les animations visuelles de la page concernée.
function animateFormPulse(el) {
  // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches && el) {
    el.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.02)' }, { transform: 'scale(1)' }], { duration: 280 });
  }
}
