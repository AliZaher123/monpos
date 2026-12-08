(() => {
  let context;
  function enabled() {
    try {
      return JSON.parse(localStorage.getItem("helpstoreConfig") || "{}").soundsEnabled !== false;
    } catch {
      return true;
    }
  }
  function getContext() {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return null;
    if (!context) {
      try { context = new AudioContextClass(); } catch { return null; }
    }
    return context;
  }
  function tone(ctx, frequency, start, duration, volume, type = "sine") {
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(gain);
    gain.connect(ctx.destination);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.02);
  }
  function playNow(ctx, kind) {
    const start = ctx.currentTime + 0.02;
    if (kind === "error") {
      tone(ctx, 260, start, 0.18, 0.055, "triangle");
      tone(ctx, 190, start + 0.2, 0.22, 0.05, "triangle");
    } else if (kind === "sale") {
      tone(ctx, 587, start, 0.13, 0.055);
      tone(ctx, 740, start + 0.14, 0.13, 0.055);
      tone(ctx, 988, start + 0.28, 0.24, 0.06);
    } else if (kind === "category") {
      tone(ctx, 520, start, 0.07, 0.025);
    } else if (kind === "confirm") {
      tone(ctx, 760, start, 0.12, 0.06);
    } else {
      tone(ctx, 660, start, 0.12, 0.045);
      tone(ctx, 880, start + 0.13, 0.2, 0.045);
    }
  }
  window.HelpStoreSound = {
    prepare() {
      const ctx = enabled() ? getContext() : null;
      if (ctx?.state === "suspended") ctx.resume().catch(() => {});
    },
    play(kind = "success") {
      if (!enabled()) return;
      const ctx = getContext();
      if (!ctx) return;
      if (ctx.state === "suspended") ctx.resume().then(() => playNow(ctx, kind)).catch(() => {});
      else playNow(ctx, kind);
    },
  };
})();
