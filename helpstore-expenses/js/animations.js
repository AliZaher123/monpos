function animateListFade(el) {
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches && el) {
    el.animate([{ opacity: 0.5 }, { opacity: 1 }], { duration: 280 });
  }
}
