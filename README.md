# Matchs VSVC

Site statique des matchs des équipes VSVC (VolleyBall Sport Vaujours Coubron, FSGT, VB 93), en ligne sur **[vsvc.fr](https://vsvc.fr/)**, hébergé sur GitHub Pages.

- `index.html` : le site. Il lit l'agenda Google public via l'API Google Calendar v3 (clé API, pas d'OAuth).
- `apps-script/` : la synchro FSGT → Google Agenda (Google Apps Script), lancée à la main une fois par phase.

## 1. Clé API Google Calendar

1. [console.cloud.google.com](https://console.cloud.google.com) → créer un projet (ex. `vsvc-site`).
2. **API et services › Bibliothèque** → activer **Google Calendar API**.
3. **API et services › Identifiants › Créer des identifiants › Clé API**.
4. Modifier la clé :
   - **Restrictions relatives aux applications** : *Sites Web (référents HTTP)*, ajouter
     `https://vsvc.fr/*` et `https://www.vsvc.fr/*` (plus `http://localhost/*` pour tester en local).
   - **Restrictions relatives aux API** : *Google Calendar API* uniquement.
5. Coller la clé dans `index.html` → `CONFIG.API_KEY`.

La clé est visible dans le code source, c'est normal : restreinte à votre domaine et à l'API Calendar en lecture d'un agenda public, elle ne permet rien d'autre.

L'agenda doit être public : Google Agenda › Paramètres de l'agenda › *Autorisations d'accès* › **Rendre disponible publiquement** (afficher tous les détails).

## 2. GitHub Pages et domaine vsvc.fr

1. **Settings › Pages** → *Deploy from a branch* → `main` / `/ (root)`.
2. **Custom domain** : `vsvc.fr` (c'est ce qui crée le fichier `CNAME` du dépôt), puis cocher **Enforce HTTPS**.
   L'ancienne adresse `bilelz.github.io/vsvc` redirige vers https://vsvc.fr/.

Zone DNS chez OVH (domaine acheté chez OVH) :

```
@    IN A     185.199.108.153
@    IN A     185.199.109.153
@    IN A     185.199.110.153
@    IN A     185.199.111.153
@    IN AAAA  2606:50c0:8000::153
@    IN AAAA  2606:50c0:8001::153
@    IN AAAA  2606:50c0:8002::153
@    IN AAAA  2606:50c0:8003::153
www  IN CNAME bilelz.github.io.
```

Pas de redirection web OVH sur le domaine. Le certificat HTTPS (Let's Encrypt) est géré et renouvelé par GitHub.

L'image de partage (`og.jpg`) et l'adresse de la page sont écrites en dur dans les balises `og:` / `twitter:` de `index.html` :
à changer si le domaine change. WhatsApp garde les aperçus en cache par lien : pour tester une nouvelle image, partager `https://vsvc.fr/?v=2`.

L'icône (`icons/icon-*.png`) est dessinée en HTML dans `icons/source.html` : l'ouvrir dans Chrome et faire une capture 512 × 512.
La version à fond plein pour Android (`icons/icon-maskable-*.png`, que le téléphone découpe à sa forme) et iPhone (`icons/icon-apple-180.png`, réduction de la version 512) se fait de même avec `icons/maskable-source.html`.
L'image de partage reprend l'en-tête du site en style VSVC VI sombre : lancer `python3 -m http.server` à la racine du dépôt,
ouvrir `http://localhost:8000/icons/og-source.html` dans une fenêtre de 1200 × 630 et faire une capture.
Le ballon est l'emoji 🏐 de Noto Emoji (Apache 2.0).

## 3. Synchro FSGT (Apps Script)

Dans votre projet Apps Script existant, remplacer `Code.gs` et `appsscript.json` par ceux de `apps-script/`.
La partie page web (`doGet`) a été retirée : **supprimez l'ancien déploiement Application Web** (Déployer › Gérer les déploiements › Archiver).

- `setup()` : une fois, supprime les anciens déclencheurs automatiques et fait une synchro.
- `syncFsgt()` : au début de chaque phase (aller, retour). Relit le menu FSGT, trouve les poules VSVC, crée/met à jour les matchs.
  Les matchs décalés à la main par les capitaines ne sont pas remis à la date FSGT.
- `dryRun()` : affiche ce que le script lit sur le site, sans rien écrire.
- `deleteAll()` : supprime les matchs créés par le script (pas ceux ajoutés à la main), pour repartir de zéro.

## Liens utiles du site

- https://vsvc.fr/#1, https://vsvc.fr/#a : prochains matchs d'une équipe (VSVC 1, VSVC A…)

Flèches ← → du clavier : semaine précédente / suivante.
