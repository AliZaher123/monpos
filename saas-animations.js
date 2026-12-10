// Rôle du fichier : Animations réutilisables des écrans SaaS.
'use strict';
(() => {
  // Anime les éléments principaux lors de l’ouverture de la page.
  function animateEntrance() {
    const targets = document.querySelectorAll('.card, .auth-card, .ticket-preview');
    targets.forEach((el, index) => {
      el.animate(
        [
          { opacity: 0, transform: 'translateY(14px) scale(0.99)' },
          { opacity: 1, transform: 'translateY(0) scale(1)' }
        ],
        {
          duration: 380,
          delay: Math.min(index * 70, 280),
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
          fill: 'both'
        }
      );
    });
  }

  // Ajoute un retour visuel aux boutons activés.
  function animateButtons() {
    // Relie le clic de l’utilisateur à l’action correspondante.
    document.addEventListener('click', (e) => {
      const btn = e.target.closest('.btn');
      // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
      if (!btn) return;
      btn.animate(
        [
          { transform: 'scale(1)' },
          { transform: 'scale(0.96)' },
          { transform: 'scale(1)' }
        ],
        { duration: 180, easing: 'ease-out' }
      );
    });
  }

  window.HelpStoreAnimateRows = (container) => {
    // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
    if (!container) return;
    const rows = container.querySelectorAll('tr');
    rows.forEach((row, i) => {
      row.animate(
        [
          { opacity: 0, transform: 'translateX(-8px)' },
          { opacity: 1, transform: 'translateX(0)' }
        ],
        {
          duration: 240,
          delay: Math.min(i * 35, 300),
          easing: 'ease-out',
          fill: 'both'
        }
      );
    });
  };

  // Configure l’ouverture et la fermeture du menu sur petit écran.
  function initNavbarToggler() {
    document.querySelectorAll('.navbar-toggler').forEach((toggler) => {
      const targetSel = toggler.getAttribute('data-bs-target');
      const target = targetSel ? document.querySelector(targetSel) : null;
      // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
      if (!target) return;
      toggler.removeAttribute('data-bs-toggle');
      // Relie le clic de l’utilisateur à l’action correspondante.
      toggler.addEventListener('click', () => {
        const isOpen = target.classList.toggle('show');
        toggler.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
      });
    });
  }

  // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
  if (document.readyState === 'loading') {
    // Connecte un événement du navigateur au traitement de la page.
    document.addEventListener('DOMContentLoaded', () => {
      animateEntrance();
      animateButtons();
      initNavbarToggler();
    });
  } else {
    animateEntrance();
    animateButtons();
    initNavbarToggler();
  }
})();
