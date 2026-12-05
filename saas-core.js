'use strict';
const crypto = require('node:crypto');

const PLANS = {
  starter: {
    id: 'starter',
    name: 'Starter',
    priceMonthlyUsd: 0,
    maxUsers: 3,
    maxProducts: 200,
    features: ['1 boutique', '3 utilisateurs max', '200 produits max', 'Sauvegarde JSON']
  },
  pro: {
    id: 'pro',
    name: 'Pro',
    priceMonthlyUsd: 29,
    maxUsers: 15,
    maxProducts: 5000,
    features: ['15 utilisateurs', '5 000 produits', 'Rapports avancés', 'Support prioritaire']
  },
  enterprise: {
    id: 'enterprise',
    name: 'Enterprise',
    priceMonthlyUsd: 79,
    maxUsers: 100,
    maxProducts: 20000,
    features: ['100 utilisateurs', '20 000 produits', 'Audit complet', 'API & Multi-caisses']
  }
};

function getPlan(planId) {
  return PLANS[planId] || PLANS.starter;
}

function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'boutique';
}

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return { salt, hash };
}

function verifyPassword(password, salt, expectedHashHex) {
  if (!password || !salt || !expectedHashHex) return false;
  const actual = crypto.scryptSync(String(password), salt, 64);
  const expected = Buffer.from(expectedHashHex, 'hex');
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

module.exports = {
  PLANS,
  getPlan,
  slugify,
  hashPassword,
  verifyPassword
};
