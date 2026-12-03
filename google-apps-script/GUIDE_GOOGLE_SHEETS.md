# Guide de connexion à Google Sheets

Ce guide explique comment relier le questionnaire en ligne (`https://elhicho.github.io/immersion-questionnaire/`) à une feuille Google Sheets pour centraliser automatiquement toutes les réponses.

---

## Étape 1 — Créer la feuille Google Sheets

1. Connectez-vous à [Google Sheets](https://sheets.google.com) avec votre compte Google.
2. Créez une nouvelle feuille vierge et donnez-lui un titre clair, par exemple :
   `IMMERSION SGSE - Réponses questionnaire juste besoin`.

---

## Étape 2 — Coller le script Google Apps Script

1. Dans votre feuille Google Sheets, cliquez dans le menu sur **Extensions** → **Apps Script**.
2. Supprimez tout le code déjà présent dans l’éditeur (`function myFunction() { ... }`).
3. Ouvrez le fichier [`Code.gs`](./Code.gs), copiez **tout son contenu** et collez-le dans l’éditeur Apps Script.
4. Cliquez sur l’icône **Enregistrer** (disquette, ou `Ctrl + S`) et donnez un nom au projet (ex. `Réception Questionnaire IMMERSION`).

---

## Étape 3 — Déployer le script en application Web

1. En haut à droite de l’éditeur Apps Script, cliquez sur **Déployer** → **Nouveau déploiement**.
2. À côté de « Sélectionner le type » (roue crantée), choisissez **Application Web**.
3. Configurez les paramètres suivants :
   - **Description** : `Réception questionnaire IMMERSION v1`
   - **Exécuter en tant que** : **Moi** *(votre adresse Google)*
   - **Qui a accès** : **Tout le monde** *(indispensable pour que les répondants d’IMMERSION puissent envoyer leurs réponses sans compte Google)*
4. Cliquez sur **Déployer**.
5. Lors de la première autorisation :
   - Cliquez sur **Autoriser l’accès** et choisissez votre compte Google.
   - Si un écran « Google n’a pas validé cette application » s’affiche, cliquez sur **Paramètres avancés** puis sur **Accéder à … (non sécurisé)** et enfin **Autoriser** (il s’agit uniquement de votre propre script relié à votre propre feuille).
6. Copiez l’**URL de l’application Web** affichée (elle commence par `https://script.google.com/macros/s/...` et se termine par `/exec`).

---

## Étape 4 — Vérifier l’URL dans le navigateur

Ouvrez l’URL `/exec` copiée dans un nouvel onglet de votre navigateur. Vous devez voir s’afficher :

```json
{"ok":true,"service":"immersion-questionnaire","status":"ready"}
```

Si ce message apparaît, le pont Google Sheets est prêt.

---

## Étape 5 — Activer l’envoi sur le site GitHub Pages

1. Ouvrez directement le fichier de configuration sur GitHub :
   [https://github.com/Elhicho/immersion-questionnaire/edit/main/public/config.json](https://github.com/Elhicho/immersion-questionnaire/edit/main/public/config.json)
2. Collez votre URL `/exec` dans le champ `"sheetsEndpoint"`, par exemple :

```json
{
  "sheetsEndpoint": "https://script.google.com/macros/s/VOTRE_ID_ICI/exec",
  "calculatorUrl": "https://elhicho.github.io/immersion-carbon-studio-site/",
  "collectionOpen": true
}
```

3. Cliquez sur **Commit changes...** en haut à droite.
4. Attendez environ **30 secondes** que GitHub Actions redéploie automatiquement le site.
5. Testez ensuite un envoi depuis le questionnaire : une nouvelle feuille **`Réponses`** apparaîtra automatiquement dans votre Google Sheet avec les colonnes formatées et votre première ligne de test.

---

## Fermer la collecte plus tard

Lorsque vous ne souhaitez plus recevoir de nouvelles réponses, modifiez `"collectionOpen": false` dans `public/config.json` (sur GitHub) et validez le commit. Le questionnaire affichera alors le message « Collecte fermée » tout en laissant l’accès au calculateur Carbon Studio disponible dans l’en-tête.
