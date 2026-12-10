// Rôle du fichier : Fonctions partagées par les pages SaaS pour les appels API et l’affichage des réponses.
'use strict';
const crypto = require('node:crypto');

// Transforme un nom en identifiant URL propre et stable.
function slugify(text) {
  // Renvoie le résultat au code qui a appelé cette fonction.
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'boutique';
}

// Calcule une empreinte sécurisée du mot de passe pour son stockage.
function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(String(password), salt, 64).toString('hex');
  // Renvoie le résultat au code qui a appelé cette fonction.
  return { salt, hash };
}

// Compare un mot de passe saisi à son empreinte stockée.
function verifyPassword(password, salt, expectedHashHex) {
  // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
  if (!password || !salt || !expectedHashHex) return false;
  const actual = crypto.scryptSync(String(password), salt, 64);
  const expected = Buffer.from(expectedHashHex, 'hex');
  // Renvoie le résultat au code qui a appelé cette fonction.
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

module.exports = {
  slugify,
  hashPassword,
  verifyPassword
};
