# HelpStore POS – version web avec MongoDB Atlas

Cette copie contient uniquement le logiciel web. Les données du POS sont conservées dans MongoDB Atlas. Aucun fichier de base de données local n’est déployé.

## Préparer MongoDB Atlas

1. Créez un cluster Atlas (un cluster gratuit M0 suffit pour démarrer) et un utilisateur de base dédié au logiciel.
2. Dans **Network Access**, autorisez les connexions nécessaires depuis Render. Évitez d’exposer les identifiants de base dans Git.
3. Dans Atlas, copiez la chaîne de connexion **Drivers → Node.js**. Remplacez `<password>` par le mot de passe de l’utilisateur et conservez la base `helpstore` dans l’URI ou renseignez `MONGODB_DB`.

## Déployer sur Render

1. Publiez ce dossier dans un dépôt Git privé.
2. Dans Render, créez un Blueprint à partir de ce dépôt. Render lira `render.yaml`.
3. Renseignez les valeurs secrètes demandées :
   - `MONGODB_URI` : chaîne de connexion Atlas complète.
   - `HELPSTORE_SESSION_SECRET` : secret aléatoire d’au moins 32 caractères. Générez-en un avec `node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"`.
4. Déployez. `/healthz` confirme que MongoDB répond. La première ouverture permet la création du PIN administrateur.

Ne mettez jamais les variables secrètes ni une URI contenant le mot de passe dans Git. MongoDB Atlas est le stockage durable; `/tmp` sur Render ne sert qu’aux sauvegardes temporaires.

## Sauvegarde et restauration

Dans **Configuration**, téléchargez une sauvegarde JSON complète et gardez-la hors ligne. La restauration accepte les sauvegardes HelpStore JSON et crée une copie de sécurité avant le remplacement. Les sauvegardes Atlas dépendent du type de cluster; les fichiers temporaires Render ne sont pas des sauvegardes durables.

## Notes de déploiement

- Le serveur renvoie `X-Robots-Tag: noindex, nofollow, noarchive, nosnippet` pour empêcher l’indexation par les moteurs de recherche. Cela ne rend pas l’URL privée : le service reste accessible sur Internet et l’accès au POS repose sur l’authentification par PIN. Créez le PIN administrateur dès la première ouverture et ne partagez pas l’URL.
- L’application utilise le pilote Node.js officiel `mongodb` et le port `PORT` fourni par Render.
- Les modifications API sont traitées en série sur une instance. Gardez le service à une seule instance. Les ventes et mouvements de stock sont écrits ensemble dans une transaction MongoDB.
- Le POS conserve actuellement l’historique complet des ventes dans un document JSON. Le serveur refuse une donnée qui approche 12 Mo pour rester sous la limite de taille d’un document MongoDB; une boutique à fort volume devra partitionner l’historique.
- Les données de l’ancien SQLite ne sont pas importées automatiquement. Effectuez une migration explicite avant la mise en production si vous devez conserver les ventes ou comptes existants.
- La région Render est configurée sur Frankfurt. Ajustez-la pour rapprocher le serveur de votre cluster Atlas et des utilisateurs.

## Importer les données de l’ancien SQLite (facultatif)

Avant la première utilisation, définissez `MONGODB_URI` localement et lancez le script avec le chemin vers l’ancienne base :

```powershell
node .\scripts\import-sqlite.cjs "C:\chemin\vers\helpstore.sqlite"
```

Le script ne remplace aucune donnée Atlas existante par défaut. Ajoutez `--replace` uniquement si vous voulez remplacer les mêmes clés de données dans MongoDB par celles de la base source. Les sauvegardes `.sqlite` doivent être copiées avec leurs fichiers WAL/SHM associés si SQLite les utilise.

## Développement local

```sh
npm install
$env:MONGODB_URI = "mongodb+srv://..."
$env:HELPSTORE_SESSION_SECRET = "un-secret-local-d-au-moins-32-caracteres"
npm start
```
