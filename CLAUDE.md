# Valou — dossier de reprise pour Claude Code

Ce fichier est lu automatiquement par Claude Code. Il résume tout ce qu'il faut savoir pour continuer le travail sans rien perdre.
Dernière mise à jour : 7 décembre 2026 (reprise depuis une session Cowork).

## Qui et comment

- **Thomas Gromesch** construit **Valou**, une appli d'immobilier et de rénovation pour la Belgique (Wallonie) : acheter, rénover, vendre ; le vrai coût d'une maison (prix, droits, notaire, travaux, prêt).
- **Thomas ne code pas.** Réponds **en français**, en le **tutoyant**, simplement, avec un minimum de texte. Pas de jargon : explique le résultat, pas la technique.
- Il écrit souvent en majuscules et avec des fautes de frappe : ce n'est pas de la colère, lis l'intention.
- Il envoie des captures d'écran du téléphone : c'est son principal moyen de montrer un problème.

## Règles absolues (ses mots)

- « Ne touche jamais aux clés, aux fichiers kozi-config.json et supabase/ sans demande explicite. Ne supprime aucun fichier sans demande explicite. »
  - Exception accordée : **`supabase/functions/lire-plan/`** (il a dit « Oui » pour la créer et la modifier). Ne jamais toucher `supabase/functions/lire-questionnaire/`, les clés, ni `kozi-config.json`.
- « RÈGLE D'OR : tu ne modifies JAMAIS demo/ directement pour une nouvelle demande. Tout se fait d'abord dans test/. demo/ ne change que pour une demande au statut a_publier. »
- Ne jamais publier de contenu de vraies agences comme de fausses annonces (les annonces de l'aperçu sont fictives).

## Où se fait le travail actuel

**Tout le travail en cours vise l'aperçu commercial : `apercu/` → https://hoono.be/apercu/**

- Dépôt GitHub : `newcasa/renovation`, branche `main`, publié par **GitHub Pages** sur le domaine **hoono.be** (fichier `CNAME`).
- Site statique : HTML + modules ES purs, aucun build, aucune dépendance npm.
- Autres dossiers : `/` = ancienne appli complète, `demo/` = démo investisseurs (règle d'or ci-dessus), `test/` = bac à sable de la démo.

### Après chaque modification (toujours)

1. **Monter le numéro de cache `?v=`** partout dans `apercu/`. Le format est `AAAAMMJJHHMM`, actuellement `202612070045` :
   `cd apercu && grep -rl "202612070045" . | xargs sed -i 's/202612070045/NOUVEAU/g'`
   Le numéro se trouve dans `index.html`, dans les imports de `js/*.js` et dans `tarifs-artisans/index.html`.
2. `node --check` sur chaque fichier JS modifié.
3. Tester avec Playwright (voir plus bas).
4. Commit avec un message en français, puis push sur `main`.
5. Vérifier le déploiement : `gh api "repos/newcasa/renovation/actions/runs?per_page=1" --jq '.workflow_runs[0]|.status+" "+(.conclusion//"")'` (attendre `completed success`, environ 1 minute).
6. Donner à Thomas un lien du type **`https://hoono.be/apercu/?v=NOUVEAU`**.

## Structure de `apercu/`

| Fichier | Rôle |
|---|---|
| `index.html` | `data-version="commercial"` : les données locales ont le suffixe `__commercial` (voir `cle()` dans `js/chemins.js`) |
| `js/app.js` | Tous les écrans (gros fichier, environ 3 000 lignes). Routeur par hash (`#/maison/:id`, `/d`, `/3d`…), clics via `data-action` |
| `js/moteur.js` | Calculs : travaux par pièce, murs, extérieurs, châssis, budget, prêt |
| `js/maison3d.js` | **La 3D maison** (canvas 2D fait maison) : `modeleMaison()` et `vue3D()` |
| `js/vitrine.js` | Écrans pros (agence, artisan…), onglet « Retours des acheteurs » |
| `js/annonces.js` | Annonces fictives ; `boost: true` = mise en avant payée (seules celles-ci vont dans le carrousel) |
| `js/photos.js` | Photos dans IndexedDB |
| `js/stockage.js`, `format.js`, `donnees.js`, `chemins.js`, `questionnaire.js`, `documents.js` | Stockage, mise en forme, prix de référence, chemins, questionnaire de visite, documents |
| `js/vendor/heic2any.min.js` | Conversion des photos HEIF d'iPhone |
| `css/valou.css` | Tous les styles (les blocs récents sont ajoutés en fin de fichier) |
| `i18n-it.json` | **Dictionnaire français → italien** (environ 1 400 entrées) |
| `maison-demo.json` | 2 maisons de présentation : Rue des Vignes 14 (plus chère à l'achat, moins chère au final) et Rue de la Station 52 |

### Traduction FR / IT

- Un petit bouton FR | IT en haut à droite.
- Un MutationObserver traduit les textes et les attributs de l'écran à partir de `i18n-it.json`.
- Les nombres sont remplacés par `{n}` dans les clés, avec la regex `/\d(?:\d|[  ](?=\d)|[.,](?=\d)| (?=\d{3}(?!\d)))*/g`.
- **Toute nouvelle phrase affichée doit être ajoutée au dictionnaire.** Écrire le JSON compact, avec `ensure_ascii=False` et `separators=(',',':')`.

## Ce qui a été fait (sessions précédentes, en bref)

### Organisation de l'appli
- **Onglets « J'achète »** : La visite / Après la visite / Projet.
- **Onglets « Je rénove »** : La visite / Les artisans / Projet.

### La visite
- **Bloc « À ne pas oublier »** : une liste déroulante, dont « Apporter un mètre laser ».
- **Questionnaire** : un bouton pour le télécharger et un pour photographier le questionnaire rempli.
- **Les espaces** :
  - un espace ouvert en premier, dans lequel on glisse les pièces par appui long de 350 ms au doigt, puis un bouton ＋ « Espace ouvert 2 » ;
  - ensuite les tuiles des pièces, avec des icônes fixes dans un ordre fixe (`PIECES_DEFAUT`) ;
  - les extérieurs : Terrasse, Jardin et Passage extérieur, à part.
- **Technique** : en icônes (dimensions, toit, gros travaux 🔨, châssis).

### Après la visite
Chauffage souhaité, équipements (icône 🪛, électricité avec le tableau électrique), réglages.

### Projet
- Les blocs sont repliés et un seul est ouvert à la fois.
- La banque finance **au maximum 80 %** ; l'appli affiche l'apport minimum.
- Bloc « Travaux dans le prêt » : on choisit les travaux inclus dans le prêt.

### Contacter (barre du bas)
- Toutes les maisons, avec une couleur par catégorie : J'achète, Je rénove, Je vends.
- Ensuite toutes les catégories de profils pros.

### Annonces et favoris
- Bouton « Ajouter aux favoris » et bouton « Pas intéressé » (que l'agence voit).
- « Mes favoris » en vignettes sur 2 colonnes.
- Un bouton Filtres commun à la carte et à la liste ; une carte plus petite.

### Je vends
Pièce par pièce : état des murs et des sols, m², photos en rafale.

### Divers
- **Photos en rafale** : partout sauf le questionnaire, on enchaîne les photos sans quitter l'appli.
- Appui long sur une tuile : plus de recherche Google sur le téléphone (CSS user-select et touch-callout, plus contextmenu et selectstart bloqués).

## La maison en 3D depuis les photos du plan (chantier en cours)

### Le parcours
Une maison → La visite → lien **🧊 3D** (route `#/maison/:id/3d`, fonction `ecran3D(m)` dans `app.js`) :

- **Photos du plan** :
  - 📷 appareil photo ou 🖼️ galerie, jusqu'à 10 photos lues ensemble comme un seul dossier (vues en plan, façades, coupes) ;
  - stockées avec `nomPiece: "Plan"`, ✕ pour retirer une photo.
- **🔍 Lire le plan** : `lirePlan()` envoie les photos réduites à la fonction Supabase `lire-plan`, puis `appliquerPlan(m, lu)` :
  - crée ou met à jour les pièces, avec `pc.plan = {e, x, y, l, p, pts:[[x,y]…]}` et `pc.sol` (la surface) ;
  - remplit `m.planContours[e]` (contour des murs extérieurs), `m.planEscaliers[e]` (`[{ligne:[[x,y]…], larg}]`) et `m.planOuvertures[e]` (`[{t, x, y, l}]`, où `t` vaut porte, porte_entree, porte_garage, fenetre ou porte_fenetre) ;
  - remplit `m.planLu = {date, cotes, doutes}`.
- **Diagnostic d'erreur** : si l'appel échoue, un petit appel sans photo dit si la fonction tourne :
  - « la fonction ne répond pas » → déploiement raté ou Verify JWT activé ;
  - « la fonction marche, mais elle a coupé » → lecture trop longue.

### Repère du plan
- Origine au **coin avant gauche extérieur**.
- **x** le long de la façade à rue, **y** vers l'arrière, en mètres.
- Façade à rue **en bas** du plan.

### Le rendu `js/maison3d.js`
- **Technique** : canvas 2D, projection yaw/pitch, faces triées du plus loin au plus proche (tri du peintre).
- **Gestes** : glisser pour tourner, deux doigts ou molette pour zoomer, toucher une pièce pour la nommer.
- **Boutons** : Tout / Rez / Étage N / 🏠 Toit / 📐 Vue de dessus (`v3d.dessus(on)`).
- **Pièces** : polygones ; les murs suivent les côtés ; les murs extérieurs sont détectés grâce au contour ; pas de cloison entre deux pièces d'un même espace ouvert.
- **Murs tournés vers la caméra** : coupés bas pour voir l'intérieur.
- **Étages** : écartés (vue éclatée) quand le toit n'est pas posé.
- **Orientation** : `Y = cy - y` dans `proj()`, et caméra `cam = [sin yaw, -cos yaw]`. Avant cette correction, la 3D était **inversée gauche-droite** : ne pas la remettre.
- **Escaliers** : marches le long de la ligne de foulée, jusqu'au niveau du dessus. **Le dernier niveau n'a jamais d'escalier qui monte** : un escalier lu là-haut est redescendu au niveau du dessous, et l'étage affiche la **trémie** en gris. Si aucun escalier n'est lu, une pièce nommée « Escalier » reçoit des marches droites.
- **Portes et fenêtres** : posées sur le mur le plus proche (à moins de 0,4 m) et marquées au sol pour la vue de dessus. Les fenêtres ne sont devinées que si le plan n'en donne aucune.

### La fonction Supabase `supabase/functions/lire-plan/index.ts`

**Réglages :**
- Deno, SDK Anthropic, modèle `claude-opus-5-5`, avec repli automatique (`betas: ["server-side-fallback-2026-07-01"], fallbacks: "default"`).
- Sortie JSON stricte (`output_config.format` json_schema), `effort: "medium"`.
- **`max_tokens: 20000` au maximum** : au-delà d'environ 21 000, le SDK refuse un appel sans streaming, et la fonction plantait après 4 secondes.
- Supabase coupe toute fonction après **150 s** : ne pas monter l'effort à `high` avec 8 photos.
- Clé : secret Supabase `ANTHROPIC_API_KEY`, partagé avec lire-questionnaire.
- Origines autorisées : hoono.be, localhost et `*.claudeusercontent.com`. **Verify JWT doit rester désactivé.**
- Projet Supabase : ref **`qgwxdasygdxopsygjeoz`**.
- Page du code : https://supabase.com/dashboard/project/qgwxdasygdxopsygjeoz/functions/lire-plan/code
- Journaux : https://supabase.com/dashboard/project/qgwxdasygdxopsygjeoz/functions/lire-plan/logs

**Le schéma lu :**
- largeur, profondeur, `cotes_lues`, `doutes` ;
- par niveau : `contour`, `escaliers` (ligne de foulée, largeur), `ouvertures` et `pieces` (nom, type, `points`, x, y, l, p, `sol_m2`).

**La consigne** suit une méthode en 6 étapes : cotes extérieures d'abord, puis contour, puis coins des pièces sans chevauchement, puis rectangle englobant et surface, puis escaliers, puis portes et fenêtres.

**Déploiement :**
- Jusqu'ici, Thomas **copiait-collait** le fichier dans l'éditeur Supabase puis touchait Deploy (la session Cowork n'avait pas accès à supabase.co).
- **Dans Claude Code sur son ordinateur**, si le CLI Supabase est installé et connecté (`supabase login`, puis `supabase link --project-ref qgwxdasygdxopsygjeoz`), on peut déployer directement avec `supabase functions deploy lire-plan --no-verify-jwt`. **Demander à Thomas avant le premier déploiement.**
- **À vérifier au début de la reprise :** la dernière version (escalier du dernier étage = arrivée) a-t-elle bien été recollée dans Supabase ? Elle correspond au commit `8d5ad6a`.

## Prochaines étapes (proposées à Thomas, en attente de son « go »)

Retour de Thomas sur sa maison réelle « Rue bois de mont 277 » (rez + 1, avec sous-sol). Les pièces lues sont : Living 16,15 m², Dégagement 4,86, Escalier 4,11, Hall 3,48, Bains 3,61, Cuisine 11,09, Réduit 8,05… Deux problèmes :

1. **Bug à la rotation**
   - **Cause :** le tri du peintre se trompe avec beaucoup de petites pièces et de longs murs (murs qui passent devant les pièces, escalier coupé).
   - **Solution recommandée :** passer le rendu à **three.js** (WebGL, avec un tampon de profondeur). Le fichier doit être servi localement dans `apercu/js/vendor/` ou importé d'un CDN avec une version fixe.
   - **À garder :**
     - la même API (`modeleMaison`, `vue3D(canvas, modele, opts)` → `{niveau, toit, dessus, etat, dessiner}`) ;
     - les mêmes boutons et gestes, les pièces cliquables, les noms des pièces ;
     - la vue éclatée, la vue de dessus orientée comme le plan, le repère (x vers la droite, y vers l'arrière, sans miroir).
   - **Ajouts possibles :** des murs avec une vraie épaisseur, des ouvertures découpées dans les murs.
2. **Le Living lu en L alors qu'il est rectangulaire sur le plan**
   - **Cause :** une erreur de lecture de Claude (les coins font le tour du Dégagement et de l'Escalier).
   - **Contrôle automatique :** si la surface du polygone s'écarte trop de `sol_m2` écrite sur le plan (plus d'environ 20 %), ou si le polygone chevauche une autre pièce, marquer la pièce « À vérifier » en rouge et revenir au rectangle.
   - **Puis la correction à la main en vue de dessus :** toucher une pièce, faire glisser ses coins et ses bords, enregistrer dans `pc.plan.pts`.

Ordre proposé : three.js, puis le contrôle des surfaces, puis la correction à la main.

## Tests

- **Serveur local** à la racine du dépôt : `python3 -m http.server 8765`, puis http://localhost:8765/apercu/
- **Playwright** (Chromium) : profil `devices['iPhone 13']` ; bloquer les polices Google (`p.route('**/fonts.googleapis.com/**', r => r.abort())`).
- **Lecture du plan simulée** : `p.route('**/functions/v1/lire-plan', r => r.fulfill({status:200, contentType:'application/json', body: JSON.stringify({lu})}))`, avec une maison en L (contour, pièces en `points`, escaliers, ouvertures).
- **Accès à la 3D** : depuis l'accueil, ouvrir une maison des favoris (`.fav a`), puis `.v3d-lien`.
- **Traduction italienne** : mettre la langue dans localStorage, puis `p.reload()`.
- **Moteur de la démo** : `node --test demo/tests/moteur.test.mjs`
