# HelpStore POS Web

Version web multi-boutique de HelpStore POS. Le serveur Node.js stocke les comptes et les données des boutiques dans PostgreSQL; Neon est le fournisseur utilisé pour l’hébergement de la base.

## Déploiement sur Render avec Neon

1. Créez une base PostgreSQL sur Neon et copiez son URL de connexion avec SSL activé (`sslmode=require`).
2. Connectez ce dépôt à Render comme Blueprint. `render.yaml` configure le service Node.js et sa vérification de santé `/healthz`.
3. Renseignez les variables secrètes demandées par Render :
   - `DATABASE_URL` : URL PostgreSQL de Neon, avec SSL.
   - `HELPSTORE_SESSION_SECRET` : valeur aléatoire d’au moins 32 caractères. Vous pouvez la générer avec `node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"`.
   - `SAAS_ADMIN_KEY` : clé privée d’au moins 16 caractères pour ouvrir la console superadmin.
4. Déployez le service. PostgreSQL crée ses tables au démarrage. `/healthz` vérifie la connexion à la base.
5. Connectez-vous à `/saas-superadmin.html` et créez le premier compte boutique depuis la console superadmin.

Ne publiez jamais l’URL de la base ni les secrets dans Git. Les copies de sauvegarde JSON téléchargées depuis Configuration sont des sauvegardes séparées; le répertoire `/tmp/helpstore` de Render est temporaire et ne remplace pas une sauvegarde durable de la base.

## Fonctions principales

- Console superadmin pour créer, modifier, suspendre, prolonger et supprimer les boutiques.
- Connexion SaaS du propriétaire et connexion POS par PIN pour les comptes utilisateurs.
- Caisse avec ventes, services, remises, modes de paiement, TVA et décrémentation du stock.
- Gestion des produits, services, catégories, stocks, dépenses, factures, rapports et comptes utilisateurs.
- Sauvegarde JSON et restauration depuis Configuration.
- Les ventes et mouvements de stock validés par la caisse sont écrits ensemble dans PostgreSQL.

## Développement local

Prérequis : Node.js 22.13 ou supérieur et une base PostgreSQL accessible.

```powershell
npm ci
$env:DATABASE_URL = "postgresql://...?...sslmode=require"
$env:HELPSTORE_SESSION_SECRET = "un-secret-local-d-au-moins-32-caracteres"
$env:SAAS_ADMIN_KEY = "une-cle-superadmin-de-16-caracteres-minimum"
npm start
```

Ouvrez ensuite `http://localhost:3001/saas-superadmin.html`. Gardez les variables secrètes dans l’environnement local et ne les ajoutez pas au dépôt.

## Importer une ancienne base SQLite

L’import crée une nouvelle boutique dans PostgreSQL et n’écrase aucune boutique existante. Gardez l’ancienne base et faites une sauvegarde PostgreSQL avant toute migration.

Dans PowerShell, renseignez les identifiants SaaS de la boutique à créer, puis lancez l’import :

```powershell
$env:DATABASE_URL = "postgresql://...?...sslmode=require"
$env:HELPSTORE_MIGRATION_NAME = "Ma boutique"
$env:HELPSTORE_MIGRATION_EMAIL = "proprietaire@example.com"
$env:HELPSTORE_MIGRATION_PASSWORD = "un-mot-de-passe-de-8-caracteres-minimum"
node .\scripts\import-sqlite.cjs "C:\chemin\vers\helpstore.sqlite"
```

Le script conserve les données reconnues et chiffre les PIN en clair de l’ancienne base avant l’import. Si aucun compte administrateur n’existe dans SQLite, définissez `HELPSTORE_MIGRATION_ADMIN_PIN` (4 à 12 chiffres) pour en créer un. Comme le serveur garde les boutiques en cache au démarrage, arrêtez-le avant l’import puis redémarrez-le après. Connectez-vous ensuite avec l’e-mail et le mot de passe SaaS indiqués, puis utilisez le PIN administrateur dans le POS.
