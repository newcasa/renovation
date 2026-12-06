# Lecture de la photo d'un plan (Claude via Supabase)

Dans l'écran **🧊 La maison en 3D**, on photographie le plan de la maison puis on touche **🔍 Lire le plan**. La photo est envoyée à cette fonction, qui la fait lire par Claude. La fonction renvoie la largeur et la profondeur de la maison, et pour chaque étage les pièces avec leur nom, leur position, leurs dimensions et leur surface. Valou crée ou met à jour les pièces, et la 3D place chaque pièce là où elle est sur le plan.

Elle utilise **la même clé Anthropic** que la lecture du questionnaire (le secret `ANTHROPIC_API_KEY`). Rien à recréer de ce côté-là.

Sans cette fonction (ou si elle ne répond pas), l'appli continue de marcher : la 3D est construite à partir des pièces encodées, et la raison s'affiche sous le bouton.

## Mise en route (une seule fois, environ 5 minutes)

1. **Créer la fonction**
   Supabase → ton projet → **Edge Functions** → **Deploy a new function** → **Via Editor**.
   - Nom : `lire-plan` (exactement).
   - Remplace le code proposé par tout le contenu du fichier `index.ts` de ce dossier, puis **Deploy**.

2. **Laisser l'appli appeler la fonction**
   Dans la fonction → **Details** (ou **Settings**) → désactive **Verify JWT / Enforce JWT verification**, puis enregistre.
   La fonction refuse elle-même les appels qui ne viennent pas de hoono.be.

3. **La clé Anthropic**
   Rien à faire si la lecture du questionnaire marche déjà : le secret `ANTHROPIC_API_KEY` sert aux deux fonctions.
   Sinon, suis les étapes 3 à 5 du fichier `../lire-questionnaire/LISEZMOI.md`.

4. **Essayer**
   Sur hoono.be/apercu : une maison → **La visite** → **🧊 3D** → **📐 Photo du plan** → **🔍 Lire le plan**.
   « ✓ Plan lu » = la lecture marche. Sinon, la raison est écrite juste en dessous.

## Ce que lit la fonction

La largeur et la profondeur de la maison ; pour chaque étage, chaque pièce comme un rectangle (position, largeur, profondeur) avec sa surface ; si les cotes ont été lues sur le plan ou estimées ; ce qui est incertain (« À vérifier »).

## Réglages

- Modèle : `claude-opus-5-5`, avec repli automatique si Claude refuse une demande.
- Jusqu'à 10 photos par lecture, envoyées ensemble comme un seul dossier (vues en plan par niveau, façades, coupes), réduites par l'appli avant l'envoi.
- Coût : de l'ordre de 1 à 3 centimes par lecture, comme le questionnaire.
- Sites autorisés : hoono.be, localhost (essais) et la page de test privée.
