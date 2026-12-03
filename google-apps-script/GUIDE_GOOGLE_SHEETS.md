# Guide de connexion à Google Sheets (Version complète QJB)

Le questionnaire complet (comptes clients, soumissions, espace commercial, statuts, bilans et messages clients) s’appuie sur le script [`Code.gs`](./Code.gs) déployé en Application Web Google Apps Script et configuré dans [`public/config.json`](../public/config.json).

## Onglets créés automatiquement dans le Google Sheet

1. **`Projets`** : toutes les demandes clients (identité, statut, révision, message client, contraintes, critère de dimensionnement, 10 questions/importances, bilan, suivi après lancement).
2. **`ComptesClients`** : comptes créés par les clients (mots de passe salés et hachés).
3. **`ComptesCommerciaux`** : accès à l’espace commercial.
4. **`Sessions`** : jetons de session temporaires (7 jours côté client, 8 heures côté commercial).

## Ajouter ou modifier un compte commercial

1. Ouvrez l’onglet **`ComptesCommerciaux`** de votre Google Sheet.
2. Sur une nouvelle ligne (ou sur la ligne d’un compte existant à réinitialiser) :
   - **Colonne A (`email`)** : saisissez l’adresse e-mail du commercial (ex. `commercial@immersion.fr`).
   - **Colonne D (`mot_de_passe_temporaire`)** : saisissez le mot de passe souhaité.
3. Dès la première connexion de ce compte sur `connexion.html`, le script hache automatiquement le mot de passe dans les colonnes B (`salt`) et C (`password_hash`) et efface la colonne D.

## Mettre à jour le script si besoin

1. Ouvrez **Extensions → Apps Script** depuis votre Google Sheet.
2. Collez le contenu de [`Code.gs`](./Code.gs), enregistrez (`Ctrl+S`), puis cliquez sur **Déployer → Gérer les déploiements → Modifier (crayon) → Nouvelle version → Déployer** afin de conserver la même URL `/exec`.
