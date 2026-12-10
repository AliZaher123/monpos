// Rôle du fichier : Génère les sons d’interface et respecte le réglage global d’activation.
(() => {
  let context;
  // Lit le réglage global qui autorise ou coupe les sons.
  function enabled() {
    // Lance l’opération qui peut échouer afin de traiter proprement son erreur.
    try {
      // Lit une valeur enregistrée dans le navigateur.
      return JSON.parse(localStorage.getItem("helpstoreConfig") || "{}").soundsEnabled !== false;
    } catch {
      // Renvoie le résultat au code qui a appelé cette fonction.
      return true;
    }
  }
  // Crée ou récupère le contexte audio du navigateur.
  function getContext() {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
    if (!AudioContextClass) return null;
    // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
    if (!context) {
      // Lance l’opération qui peut échouer afin de traiter proprement son erreur.
      try { context = new AudioContextClass(); } catch { return null; }
    }
    // Renvoie le résultat au code qui a appelé cette fonction.
    return context;
  }
  // Génère un son bref avec un oscillateur et un volume progressif.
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
  // Joue la séquence sonore correspondant à l’action.
  function playNow(ctx, kind) {
    const start = ctx.currentTime + 0.02;
    // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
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
      // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
      if (ctx?.state === "suspended") ctx.resume().catch(() => {});
    },
    play(kind = "success") {
      // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
      if (!enabled()) return;
      const ctx = getContext();
      // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
      if (!ctx) return;
      // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
      if (ctx.state === "suspended") ctx.resume().then(() => playNow(ctx, kind)).catch(() => {});
      // Gère le cas qui ne correspond pas à la condition précédente.
      else playNow(ctx, kind);
    },
  };
})();
