'use strict';
(() => {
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

  function animateButtons() {
    document.addEventListener('click', (e) => {
      const btn = e.target.closest('.btn');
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

  function initNavbarToggler() {
    document.querySelectorAll('.navbar-toggler').forEach((toggler) => {
      const targetSel = toggler.getAttribute('data-bs-target');
      const target = targetSel ? document.querySelector(targetSel) : null;
      if (!target) return;
      toggler.removeAttribute('data-bs-toggle');
      toggler.addEventListener('click', () => {
        const isOpen = target.classList.toggle('show');
        toggler.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
      });
    });
  }

  if (document.readyState === 'loading') {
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
