# État de préparation à l’homologation DGI

Date de vérification : 26 novembre 2026. Ce document est un audit technique du projet, pas une attestation de conformité fiscale.

## Conclusion

HelpStore n’est pas homologué comme système de facturation d’entreprise (SFE) par la DGI. La liste DGI publiée pour la situation au 22 octobre 2026 ne mentionne pas HelpStore. Le POS peut servir à la vente et à la gestion interne, mais ses reçus ne sont pas des factures normalisées. La DGI précise que les SFE utilisés en RDC doivent être homologués; e-DEF est la plateforme officielle permettant aux contribuables éligibles d’émettre des factures normalisées.

## Références DGI consultées

- [Note de service 01/254/DGI/DG/FACNO-TVA/LU/2024 — spécifications SFE, factures, statistiques, synchronisation et sécurité](https://dgi.gouv.cd/wp-content/uploads/2025/10/20241003131156.pdf)
- [Communiqué 01/010 du 25 février 2026 — évolution des groupes A, C et G, ajout de O et P](https://dgi.gouv.cd/wp-content/uploads/2026/02/FACNO-TVA.pdf)
- [Liste DGI des SFE homologués et DEF agréés — situation au 22 octobre 2026](https://dgi.gouv.cd/wp-content/uploads/2026/11/LISTE-DES-SFE-HOMOLOGUES-ET-DEFS-AGREE-AU-22-OCTOBRE-2026.pdf)
- [Portail e-DEF de la DGI](https://developper.dgirdc.cd/edef/)
- [Inscription DGI à l’environnement de test pour fournisseurs SFE et contribuables avec leur propre SFE](https://developper.dgirdc.cd/edef/esfe/registration)

## Changements déjà apportés

- La page Configuration permet d’enregistrer le nom de l’entreprise, le NIF, le RCCM, l’adresse du point de vente, le téléphone et l’adresse e-mail.
- Le POS permet d’enregistrer le type de client (PP, PM, PC, PL ou AO), son NIF ou numéro de référence, son adresse et ses contacts avec la vente.
- Le catalogue des produits et celui des services enregistrent un groupe de taxation A à P. Les taux connus des groupes A, B, C, E, F, G, O et P préremplissent l’estimation de TVA. Les groupes spéciaux ne sont pas simulés comme un simple taux.
- Les anciens articles sans groupe fiscal sont marqués « À confirmer »; ils ne sont pas automatiquement classés B à partir de leur seul taux historique.
- Le POS imprime maintenant le reçu à la validation du paiement. Le ticket comprend les données vendeur/client saisies, l’opérateur, le moyen de paiement, les lignes, le détail des estimations par groupe, FC/USD et le taux de change. Il est explicitement identifié comme reçu interne non fiscal.
- La page Configuration permet de choisir le papier thermique de 58 ou 80 mm, l’impression automatique et l’affichage des coordonnées du client. Une réimpression depuis le suivi des ventes porte la mention « DUPLICATA ».
- Les ventes, produits, services, dépenses, stock et paramètres sont centralisés dans PostgreSQL; les ventes et les mouvements de stock sont validés et enregistrés ensemble dans une transaction PostgreSQL.
- Les comptes POS utilisent des PIN hachés sur le serveur, des sessions signées et des rôles d’accès. Les PIN ne sont pas inclus dans les données renvoyées au navigateur.
- La configuration permet de télécharger et restaurer une sauvegarde JSON; configurez aussi des sauvegardes durables de la base PostgreSQL.

## Écarts qui empêchent l’homologation aujourd’hui

- Aucun connecteur au MCF/e-MCF n’est installé. Le POS ne reçoit donc ni identifiant DEF, ni code d’authentification, ni QR émis par le dispositif fiscal. La note DGI exige que la facture soit refusée sans ces éléments et que les données imprimées correspondent à celles transmises.
- Les factures normales, acomptes, avoirs et exportations, les numéros annuels continus, les rapports X/Z/A, les mouvements de caisse et les journaux/statistiques demandés ne sont pas tous implémentés selon le protocole DGI.
- Les groupes D, H, I, J, K, L, M et N ont des règles spécifiques qui ne sont pas prises en charge par le calcul actuel du POS. Le référentiel et les cas de test actualisés doivent être obtenus dans l’environnement développeur e-DEF.
- L’ajout des champs fiscaux et des groupes est une préparation de données; il ne rend pas une version homologuée et ne remplace pas les tests d’interopérabilité DGI.
- Le serveur local utilise HTTP sur le réseau privé; il ne doit pas être exposé à Internet sans couche TLS et revue de sécurité adaptée.

## Étape nécessaire pour poursuivre

Le fournisseur ou le contribuable candidat doit ouvrir son compte de test avec ses renseignements légaux et obtenir les accès, spécifications et parcours DEF (physique MCF ou e-MCF) à utiliser. Après réception de ces éléments, l’intégration peut être développée contre le contrat officiel, puis soumise aux tests et à la décision d’homologation. Ne partage pas de mot de passe DGI dans le code ou dans un message.

En attendant, utilisez un SFE homologué ou les outils e-DEF de la DGI pour les factures normalisées. HelpStore peut servir au suivi interne; ses tickets ne doivent pas être présentés comme des factures normalisées.
