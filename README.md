# Matchs VSVC

Site statique des matchs des équipes VSVC (FSGT, VB 93), hébergé sur GitHub Pages.

- `index.html` : le site. Il lit l'agenda Google public via l'API Google Calendar v3 (clé API, pas d'OAuth).
- `apps-script/` : la synchro FSGT → Google Agenda (Google Apps Script), lancée à la main une fois par phase.

## 1. Clé API Google Calendar

1. [console.cloud.google.com](https://console.cloud.google.com) → créer un projet (ex. `vsvc-site`).
2. **API et services › Bibliothèque** → activer **Google Calendar API**.
3. **API et services › Identifiants › Créer des identifiants › Clé API**.
4. Modifier la clé :
   - **Restrictions relatives aux applications** : *Sites Web (référents HTTP)*, ajouter
     `https://<utilisateur>.github.io/*` (et votre domaine perso s'il y en a un, ex. `https://volley.mondomaine.fr/*`).
   - **Restrictions relatives aux API** : *Google Calendar API* uniquement.
5. Coller la clé dans `index.html` → `CONFIG.API_KEY`.

La clé est visible dans le code source, c'est normal : restreinte à votre domaine et à l'API Calendar en lecture d'un agenda public, elle ne permet rien d'autre.

L'agenda doit être public : Google Agenda › Paramètres de l'agenda › *Autorisations d'accès* › **Rendre disponible publiquement** (afficher tous les détails).

## 2. GitHub Pages

1. Créer un dépôt (ex. `vsvc-matchs`), y pousser `index.html` à la racine.
2. **Settings › Pages** → *Deploy from a branch* → `main` / `/ (root)`.
3. Le site est en ligne sur `https://<utilisateur>.github.io/vsvc-matchs/`.

Domaine perso (optionnel) : **Settings › Pages › Custom domain** `volley.mondomaine.fr`, puis chez votre registrar un enregistrement
`CNAME volley → <utilisateur>.github.io`. Cocher *Enforce HTTPS*. Penser à ajouter ce domaine dans les référents de la clé API.

## 3. Synchro FSGT (Apps Script)

Dans votre projet Apps Script existant, remplacer `Code.gs` et `appsscript.json` par ceux de `apps-script/`.
La partie page web (`doGet`) a été retirée : **supprimez l'ancien déploiement Application Web** (Déployer › Gérer les déploiements › Archiver).

- `setup()` : une fois, supprime les anciens déclencheurs automatiques et fait une synchro.
- `syncFsgt()` : au début de chaque phase (aller, retour). Relit le menu FSGT, trouve les poules VSVC, crée/met à jour les matchs.
  Les matchs décalés à la main par les capitaines ne sont pas remis à la date FSGT.
- `dryRun()` : affiche ce que le script lit sur le site, sans rien écrire.
- `deleteAll()` : supprime les matchs créés par le script (pas ceux ajoutés à la main), pour repartir de zéro.

## Liens utiles du site

- `#aujourdhui` : matchs du jour
- `#semaine+1`, `#semaine-1` : semaine suivante / précédente
- `#equipe-vsvc-1` : prochains matchs d'une équipe

Flèches ← → du clavier : semaine précédente / suivante.
