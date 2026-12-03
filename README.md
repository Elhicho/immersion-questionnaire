# QJB Immersion — Questionnaire de juste besoin (Application complète)

Site publié sur GitHub Pages à partir de la branche complète `qjb-deploiement` de `june2yn14/immersion-questionnaire`, avec passage direct vers le calculateur Carbon Studio et base de données sur Google Sheets via Google Apps Script.

- **Questionnaire QJB en ligne :** [https://elhicho.github.io/immersion-questionnaire/](https://elhicho.github.io/immersion-questionnaire/)
- **Calculateur Carbon Studio :** [https://elhicho.github.io/immersion-carbon-studio-site/](https://elhicho.github.io/immersion-carbon-studio-site/)

## Pages et parcours inclus

- **Accueil (`public/index.html`) :** présentation, diaporama, accès au questionnaire, à l’espace client, à l’espace commercial et passage direct vers Carbon Studio (barre du haut, bouton principal et carte dédiée).
- **Compte client (`public/compte.html`) :** création de compte et connexion par adresse e-mail et mot de passe (12 caractères minimum).
- **Questionnaire (`public/questionnaire.html`) :** saisie en 2 étapes (10 questions avec importance, contraintes du site, critère de bon dimensionnement, consentement) puis passage vers le suivi ou Carbon Studio.
- **Espace client (`public/client.html`, `public/client.js`) :** suivi de l’état d’avancement (*Demande reçue*, *En cours d’étude*, *Projet validé*) et consultation des messages de l’équipe commerciale.
- **Espace commercial (`public/connexion.html`, `public/commercial.html`, `public/commercial.js`) :** authentification e-mail + mot de passe, tableau des dossiers, changement de statut, fiche détaillée, bilan des équipements, suivi après lancement et message visible par le client.

## Backend Google Sheets (`google-apps-script/Code.gs`)

Les données sont stockées dans 4 onglets du Google Sheet relié (`Projets`, `ComptesClients`, `ComptesCommerciaux`, `Sessions`). Aucun mot de passe n’est stocké dans ce dépôt : pour ajouter ou réinitialiser un compte commercial, renseignez son e-mail en colonne A et un mot de passe temporaire en colonne D de l’onglet privé `ComptesCommerciaux` (automatiquement haché et effacé lors de la première connexion).
