(() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canvas = document.querySelector('#particles');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  let width = 0, height = 0, dpr = 1, particles = [], bursts = [], raf = 0;

  function resize() {
    dpr = Math.min(devicePixelRatio || 1, 2);
    width = innerWidth;
    height = innerHeight;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    particles = Array.from({ length: Math.min(90, Math.floor((width * height) / 14500)) }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: Math.random() * 2 + 1,
      phase: Math.random() * 6.28,
      speed: Math.random() * 0.02 + 0.004
    }));
  }

  function draw() {
    ctx.clearRect(0, 0, width, height);
    for (const p of particles) {
      p.phase += p.speed;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, 6.28);
      ctx.fillStyle = 'rgba(25,135,84,' + (0.08 + (Math.sin(p.phase) + 1) * 0.13) + ')';
      ctx.fill();
    }
    bursts = bursts.filter((p) => p.life > 0);
    for (const p of bursts) {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.09;
      p.life--;
      ctx.globalAlpha = Math.max(0, p.life / 60);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x, p.y, p.size, p.size);
    }
    ctx.globalAlpha = 1;
    if (!reduced || bursts.length) raf = requestAnimationFrame(draw);
  }

  function redraw() {
    cancelAnimationFrame(raf);
    resize();
    draw();
  }

  function celebrate(card) {
    const colors = ['#198754', '#57b88a', '#f4c95d', '#55b6a4', '#86c8a5'];
    for (let i = 0; i < 90; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = Math.random() * 6 + 2;
      bursts.push({
        x: width / 2,
        y: height / 2,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 2,
        life: 45 + Math.random() * 25,
        size: Math.random() * 6 + 3,
        color: colors[i % colors.length],
      });
    }
    if (reduced) draw();
    if (!reduced && card?.animate)
      card.animate(
        [{ transform: 'scale(1)' }, { transform: 'scale(1.025)' }, { transform: 'scale(1)' }],
        { duration: 650, easing: 'ease-out' },
      );
    return reduced ? 400 : 1000;
  }

  function shake(el) {
    if (!reduced && el?.animate) {
      el.animate(
        [
          { transform: 'translateX(0)' },
          { transform: 'translateX(-9px)' },
          { transform: 'translateX(9px)' },
          { transform: 'translateX(0)' },
        ],
        { duration: 350 },
      );
    }
  }

  function intro(welcome, card) {
    if (welcome?.animate)
      welcome.animate(
        [{ opacity: 0, transform: 'translateX(-20px)' }, { opacity: 1, transform: 'translateX(0)' }],
        { duration: reduced ? 1 : 600, easing: 'ease-out', fill: 'both' },
      );
    if (card?.animate)
      card.animate(
        [{ opacity: 0, transform: 'translateY(20px)' }, { opacity: 1, transform: 'translateY(0)' }],
        { duration: reduced ? 1 : 700, easing: 'ease-out', fill: 'both' },
      );
  }

  redraw();
  addEventListener('resize', redraw, { passive: true });

  window.tapEffect = function tapEffect(el) {
    if (!reduced && el) {
      el.animate([{ transform: 'scale(1)' }, { transform: 'scale(.92)' }, { transform: 'scale(1)' }], {
        duration: 170,
        easing: 'ease-out'
      });
    }
  };
  window.HelpStoreLoginFx = { celebrate, shake, intro };
})();
