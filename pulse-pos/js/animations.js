const prefersReducedMotion = () =>
  matchMedia("(prefers-reduced-motion: reduce)").matches;

function animateCartRow(row) {
  if (prefersReducedMotion() || !row) return;
  row.animate(
    [
      { opacity: 0, transform: "translateX(12px)" },
      { opacity: 1, transform: "translateX(0)" },
    ],
    { duration: 220, easing: "ease-out" },
  );
}

function animateProductCard(el, index) {
  if (prefersReducedMotion() || !el) return;
  el.animate(
    [
      { opacity: 0, transform: "translateY(10px)" },
      { opacity: 1, transform: "translateY(0)" },
    ],
    { duration: 260, delay: index * 25, easing: "ease-out" },
  );
}

function animateAddToCart(source, countEl) {
  if (prefersReducedMotion()) return;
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

function celebrate() {
  const canvas = document.querySelector("#celebration");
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
  function frame() {
    ctx.clearRect(0, 0, w, h);
    let alive = false;
    for (const b of bits) {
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
    if (alive) requestAnimationFrame(frame);
  }
  frame();
}

function animateSaleSuccess() {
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
