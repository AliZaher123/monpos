function animateFormPulse(el) {
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches && el) {
    el.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.02)' }, { transform: 'scale(1)' }], { duration: 280 });
  }
}
