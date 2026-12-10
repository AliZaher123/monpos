// Rôle du fichier : Synchronise le stockage local du navigateur avec les données du tenant via l’API.
"use strict";
(() => {
  // Liste blanche des données de boutique autorisées à circuler entre navigateur et serveur.
  const allowed = new Set([
    "helpstoreProducts",
    "helpstoreServices",
    "helpstoreInventory",
    "helpstoreSales",
    "helpstoreExpenses",
    "helpstoreConfig",
    "helpstoreCategories",
    "helpstoreUsers",
  ]);
  const seed = window.HelpStoreSeed || {};
  const original = {
    get: Storage.prototype.getItem,
    set: Storage.prototype.setItem,
    remove: Storage.prototype.removeItem,
  };
  // Répète le traitement pour chaque élément parcouru.
  for (const key of window.HelpStoreHiddenKeys || []) {
    allowed.delete(key);
    original.remove.call(localStorage, key);
  }
  const queued = new Map(),
    running = new Set();
  const badge = document.createElement("div");
  badge.className =
    "position-fixed bottom-0 end-0 m-2 px-2 py-1 small rounded bg-success text-white shadow";
  badge.setAttribute("role", "status");
  badge.setAttribute("aria-live", "polite");
  badge.textContent = "Synchronisé";
  // Connecte un événement du navigateur au traitement de la page.
  document.addEventListener(
    "DOMContentLoaded",
    () => document.body.appendChild(badge),
    { once: true },
  );

  // Regroupe le traitement nommé « cleanUsers » pour le réutiliser dans le reste du fichier.
  function cleanUsers(value) {
    // Lance l’opération qui peut échouer afin de traiter proprement son erreur.
    try {
      const users = JSON.parse(value);
      // Renvoie le résultat au code qui a appelé cette fonction.
      return JSON.stringify(
        Array.isArray(users)
          ? users.map(({ username, role, isPrimaryAdmin }) => ({
              username,
              role,
              isPrimaryAdmin: isPrimaryAdmin === true,
            }))
          : [],
      );
    } catch {
      // Renvoie le résultat au code qui a appelé cette fonction.
      return "[]";
    }
  }
  // Regroupe le traitement nommé « setStatus » pour le réutiliser dans le reste du fichier.
  function setStatus(message, error = false) {
    badge.textContent = message;
    badge.classList.toggle("bg-danger", error);
    badge.classList.toggle("bg-success", !error);
  }
  // Met les modifications locales en file et les transmet sans entremêler les écritures d’une clé.
  function enqueue(key, value, method = "POST") {
    // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
    if (!allowed.has(key)) return;
    queued.set(key, { key, value, method });
    setStatus("Synchronisation…");
    flush(key);
  }
  // Regroupe le traitement nommé « flush » pour le réutiliser dans le reste du fichier.
  async function flush(key) {
    // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
    if (running.has(key)) return;
    running.add(key);
    let rejectedMessage = "";
    // Répète le traitement tant que la condition reste vraie.
    while (queued.has(key)) {
      const operation = queued.get(key);
      queued.delete(key);
      // Lance l’opération qui peut échouer afin de traiter proprement son erreur.
      try {
        // Envoie une requête au serveur et récupère sa réponse.
        const response = await fetch("/api/data", {
          method: operation.method,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ key: operation.key, value: operation.value }),
          cache: "no-store",
        });
        // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
        if (!response.ok) {
          let result = {};
          // Lance l’opération qui peut échouer afin de traiter proprement son erreur.
          try {
            result = await response.json();
          } catch {}
          // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
          if (response.status === 401) {
            rejectedMessage = "Session expirée · reconnectez-vous.";
            location.href = "/pulse-login-touch.html";
            break;
          }
          // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
          if (response.status === 429 || response.status >= 500)
            throw new Error("sync_failed");
          // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
          if (!queued.has(key)) {
            // Lance l’opération qui peut échouer afin de traiter proprement son erreur.
            try {
              // Envoie une requête au serveur et récupère sa réponse.
              const latest = await fetch("/api/data", { cache: "no-store" });
              // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
              if (latest.ok) {
                const data = (await latest.json()).data || {};
                // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
                if (Object.prototype.hasOwnProperty.call(data, key))
                  apply(key, data[key]);
                // Gère le cas qui ne correspond pas à la condition précédente.
                else {
                  const oldValue = original.get.call(localStorage, key);
                  original.remove.call(localStorage, key);
                  window.dispatchEvent(
                    new StorageEvent("storage", {
                      key,
                      oldValue,
                      newValue: null,
                      storageArea: localStorage,
                      url: location.href,
                    }),
                  );
                }
              }
            } catch {}
          }
          rejectedMessage =
            result.error || "Modification refusée par le serveur.";
          continue;
        }
      } catch {
        // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
        if (!queued.has(key)) queued.set(key, operation);
        setStatus("Hors ligne · nouvelle tentative…", true);
        break;
      }
    }
    running.delete(key);
    // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
    if (rejectedMessage) setStatus(rejectedMessage, true);
    // Gère le cas qui ne correspond pas à la condition précédente.
    else if (!queued.size) setStatus("Synchronisé");
  }
  // Applique une valeur distante et notifie les pages pour qu’elles rafraîchissent leur affichage.
  function apply(key, value) {
    const oldValue = original.get.call(localStorage, key);
    // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
    if (oldValue === value) return;
    original.set.call(localStorage, key, value);
    window.dispatchEvent(
      new StorageEvent("storage", {
        key,
        oldValue,
        newValue: value,
        storageArea: localStorage,
        url: location.href,
      }),
    );
  }

  const existing = {};
  // Répète le traitement pour chaque élément parcouru.
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
    if (allowed.has(key)) existing[key] = original.get.call(localStorage, key);
  }
  // Répète le traitement pour chaque élément parcouru.
  for (const key of allowed) {
    // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
    if (Object.prototype.hasOwnProperty.call(seed, key)) apply(key, seed[key]);
    // Gère le cas qui ne correspond pas à la condition précédente.
    else if (Object.prototype.hasOwnProperty.call(existing, key)) {
      // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
      if (key === "helpstoreUsers") apply(key, cleanUsers(existing[key]));
      enqueue(key, existing[key]);
    }
  }
  Storage.prototype.setItem = function (key, value) {
    const name = String(key),
      raw = String(value),
      stored = name === "helpstoreUsers" ? cleanUsers(raw) : raw;
    original.set.call(this, name, stored);
    enqueue(name, raw);
  };
  Storage.prototype.removeItem = function (key) {
    const name = String(key);
    original.remove.call(this, name);
    enqueue(name, null, "DELETE");
  };

  // Relit périodiquement les données communes afin de recevoir les changements d’autres appareils.
  async function pull() {
    // Lance l’opération qui peut échouer afin de traiter proprement son erreur.
    try {
      // Envoie une requête au serveur et récupère sa réponse.
      const response = await fetch("/api/data", { cache: "no-store" });
      // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
      if (!response.ok) throw new Error("sync_failed");
      const result = await response.json();
      // Répète le traitement pour chaque élément parcouru.
      for (const [key, value] of Object.entries(result.data || {}))
        // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
        if (allowed.has(key) && !queued.has(key)) apply(key, value);
      // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
      if (!queued.size) setStatus("Synchronisé");
    } catch {
      setStatus("Hors ligne · nouvelle tentative…", true);
    }
    setTimeout(pull, 5000);
  }
  window.HelpStoreFlush = async (timeout = 10000) => {
    const until = Date.now() + timeout;
    // Répète le traitement tant que la condition reste vraie.
    while (Date.now() < until) {
      // Répète le traitement pour chaque élément parcouru.
      for (const key of queued.keys()) flush(key);
      // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
      if (!queued.size && !running.size) return true;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    // Renvoie le résultat au code qui a appelé cette fonction.
    return false;
  };
  window.HelpStoreStorageReady = window.HelpStoreFlush();
  setInterval(() => {
    // Répète le traitement pour chaque élément parcouru.
    for (const key of queued.keys()) flush(key);
  }, 3000);
  setTimeout(pull, 5000);
})();
