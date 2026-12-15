# CLAUDE.md

Site des matchs du club VSVC (volley FSGT), en ligne sur https://vsvc.fr. Installation, clé API, DNS et synchro FSGT : voir `README.md`.

## Structure

- `index.html` : tout le site (HTML, CSS, JS) dans un seul fichier, sans build ni dépendance. Le JS lit l'agenda Google public (API Calendar v3, clé dans `CONFIG.API_KEY`).
- `apps-script/Code.gs` : synchro FSGT → Google Agenda, collée à la main dans Apps Script ; ce dépôt n'en est qu'une copie.
- `manifest.webmanifest` + `icons/` : appli installable (PWA). Pas de service worker, et c'est voulu : le contenu est toujours à jour.
- `og.jpg` : image de partage. Les sources des images (`icons/*.html`) sont décrites dans le README.

## Déploiement

Un push sur `main` met le site en ligne (GitHub Pages, environ 40 s). Ne pas pousser sans l'accord de l'utilisateur. Après un push, suivre le run avec `gh run watch`, puis vérifier le changement sur https://vsvc.fr avec `curl`.

## Tester

- Servir le dépôt : `python3 -m http.server 8765`. La clé API autorise `localhost`, donc les vrais matchs se chargent.
- Captures avec Chrome sans fenêtre : `"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --screenshot=… --window-size=… --virtual-time-budget=5000`. Chaque test demande un `--user-data-dir` neuf, sinon le localStorage d'un test fausse le suivant.
- Le style et le thème viennent du localStorage (`vsvc-style` = `vi`, `vsvc-theme` = `light` / `dark`), comme les équipes suivies (`vsvc-fav`, liste JSON, ex. `["VSVC 1"]`). Pour les forcer, passer par une page temporaire sur le même serveur qui les écrit, puis la supprimer.
- Vérifier la syntaxe du JS : extraire les `<script>` en ligne et lancer `node --check`.

## Règles du site

- **Content-Security-Policy** (balise `<meta>` dans `<head>`) : tout script, image ou connexion externe doit y être autorisé. Aujourd'hui seuls Google (API) et GoatCounter le sont.
- **Mentions légales / Confidentialité** (dialog `#mLegal`) : les mettre à jour à chaque changement de mesure d'audience, de stockage navigateur ou de service tiers. Le site promet « aucun cookie » et rien d'enregistré dans le navigateur pour la mesure d'audience : ne pas utiliser localStorage, sessionStorage ni cookies pour le suivi.
- **GoatCounter** : les événements passent par `track("nom")` (`lien-match`, `equipe-*`, `partage-*`, `clic-*`, `installer`, `signaler-changement`, `style-*` et `theme-*` au changement, `vue-<style>-<thème>` à chaque visite hors rechargement).
- **Deux styles × deux thèmes** : Classique (défaut) et VSVC VI (`[data-style="vi"]`, coucher de soleil façon GTA VI), chacun en clair et en sombre. Vérifier les quatre combinaisons quand on touche au visuel. La couleur de la barre (`theme-color`) suit cette combinaison (`syncBar`).
- **Emoji en image** : n'utiliser que Noto Emoji (Apache 2.0), jamais une capture de l'emoji Apple, puis le créditer dans les mentions légales.
- **Feature flags** dans `CONFIG` : `REPORT` (bouton ✏️ de la fiche d'un match, formulaire « Signaler un report de match », désactivé jusqu'aux matchs retour). `vsvc.fr/?report` l'active seulement pour qui ouvre ce lien. `FAV` (équipes suivies : ☆ Suivre, ★, « ★ Mes équipes », prévu pour Noël), même principe avec `vsvc.fr/?fav`. Menu caché « Options de test » : 5 touchers rapides sur le bouton clair/sombre ; il active ces fonctions sur l'appareil seulement (localStorage `vsvc-flags`).

## Style de travail

- Interface, commentaires du code et messages de commit sont en français.
- L'utilisateur préfère un site sobre pour un petit club : proposer avant d'ajouter des fonctions ou des boutons, et montrer un aperçu (capture) des changements visuels.
