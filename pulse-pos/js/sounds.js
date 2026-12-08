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
    if (!context) context = new AudioContextClass();
    if (context.state === "suspended") context.resume().catch(() => {});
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
  window.HelpStoreSound = {
    prepare() { if (enabled()) getContext(); },
    play(kind = "success") {
      if (!enabled()) return;
      const ctx = getContext();
      if (!ctx) return;
      const start = ctx.currentTime + 0.02;
      if (kind === "error") {
        tone(ctx, 260, start, 0.18, 0.055, "triangle");
        tone(ctx, 190, start + 0.2, 0.22, 0.05, "triangle");
      } else {
        tone(ctx, 660, start, 0.12, 0.045);
        tone(ctx, 880, start + 0.13, 0.2, 0.045);
      }
    },
  };
})();
