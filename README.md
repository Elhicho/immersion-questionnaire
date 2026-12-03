# Questionnaire de juste besoin — IMMERSION × Arts et Métiers (SGSE)

Interface statique publiée sur GitHub Pages :  
[https://elhicho.github.io/immersion-questionnaire/](https://elhicho.github.io/immersion-questionnaire/)

Accès intégré au calculateur Carbon Studio :  
[https://elhicho.github.io/immersion-carbon-studio-site/](https://elhicho.github.io/immersion-carbon-studio-site/)

## Ce que contient cette page

- **Accueil et questionnaire en 5 étapes** : contexte projet anonyme, juste besoin, matériel (tuiles LED, casques immersifs, vidéoprojecteurs, autre), disponibilité des documents et récapitulatif avant envoi.
- **Passage direct vers Carbon Studio** : présent dans l’en-tête du site, en carte dédiée dès la première interface et après la confirmation d’envoi.
- **Sauvegarde locale et export JSON** : brouillon conservé dans le navigateur et téléchargement d’une copie JSON en secours ou après envoi.

## Configuration et collecte Google Sheets

Le comportement du site se règle sans recompiler le code via [`public/config.json`](./public/config.json) :

- `sheetsEndpoint` : URL `/exec` de l’application Web Google Apps Script.
- `calculatorUrl` : URL du calculateur Carbon Studio.
- `collectionOpen` : `true` pour ouvrir la collecte, `false` pour l’afficher fermée.

Pour relier votre feuille Google Sheets, suivez le guide [`google-apps-script/GUIDE_GOOGLE_SHEETS.md`](./google-apps-script/GUIDE_GOOGLE_SHEETS.md) avec le script [`google-apps-script/Code.gs`](./google-apps-script/Code.gs).
