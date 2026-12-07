// Valou — lecture de la photo d'un plan de maison avec Claude : pièces, cotes, position, étage.
// Fonction Supabase (Deno). Même clé que la lecture du questionnaire : le secret Supabase ANTHROPIC_API_KEY.
// La clé n'est jamais envoyée au navigateur.
import Anthropic from "npm:@anthropic-ai/sdk";

const ORIGINES_OK = [/^https:\/\/(www\.)?hoono\.be$/, /^http:\/\/localhost(:\d+)?$/, /^https:\/\/[a-z0-9-]+\.claudeusercontent\.com$/];
const MAX_PHOTOS = 10; // tout le dossier du plan (niveaux, façades, coupes), envoyé ensemble
const MAX_OCTETS = 4_500_000; // par photo, en base64

// Pas de types « ou null » : une valeur inconnue vaut 0 ou "" et redevient null plus bas.
const nombre = { type: "number", description: "en mètres ou m², 0 si inconnu" };
// Un point : x le long de la façade à rue (depuis le coin avant gauche), y vers l'arrière.
const points = {
  type: "array",
  items: { type: "object", additionalProperties: false, required: ["x", "y"], properties: { x: { type: "number" }, y: { type: "number" } } },
};
const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["lisible", "rue_photo", "indice_rue", "contour_photo", "cotes_lues", "largeur", "profondeur", "niveaux", "doutes"],
  properties: {
    rue_photo: { type: "string", enum: ["bas", "haut", "gauche", "droite"], description: "de quel côté de la PHOTO (telle qu'elle est envoyée, avant que tu la tournes) se trouve la façade à rue de la vue en plan principale" },
    contour_photo: { ...points, description: "les coins du contour de la vue en plan principale (le niveau avec le plus de pièces), dans le même ordre et en même nombre que son contour, mais placés sur la PHOTO telle qu'envoyée : x = fraction de la largeur (0 à gauche, 1 à droite), y = fraction de la hauteur (0 en haut, 1 en bas)" },
    indice_rue: { type: "string", description: "l'écriture du plan qui prouve ce côté, recopiée telle quelle (ex. « FAÇADE A RUE », « RUE DE … », « alignement », « trottoir ») ; vide si tu as deviné" },
    lisible: { type: "boolean", description: "false si la photo n'est pas un plan de logement ou est illisible" },
    cotes_lues: { type: "boolean", description: "true si les dimensions viennent de cotes ou d'une échelle écrites sur le plan ; false si elles sont estimées" },
    largeur: { ...nombre, description: "largeur extérieure de la maison (façade avant), en m ; 0 si inconnue" },
    profondeur: { ...nombre, description: "profondeur extérieure de la maison, en m ; 0 si inconnue" },
    niveaux: {
      type: "array",
      description: "un élément par étage dessiné (0 = rez-de-chaussée, 1 = premier étage, -1 = cave)",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["etage", "contour", "escaliers", "ouvertures", "pieces"],
        properties: {
          etage: { type: "integer" },
          contour: { ...points, description: "contour extérieur des murs de ce niveau, coins dans l'ordre, en m (vide si inconnu)" },
          ouvertures: {
            type: "array",
            description: "portes et fenêtres de ce niveau",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["type", "x", "y", "largeur"],
              properties: {
                type: { type: "string", enum: ["porte", "porte_entree", "porte_garage", "fenetre", "porte_fenetre"] },
                x: { type: "number", description: "milieu de l'ouverture, sur l'axe du mur, en m" },
                y: { type: "number", description: "milieu de l'ouverture, sur l'axe du mur, en m" },
                largeur: { type: "number", description: "largeur de l'ouverture, en m" },
              },
            },
          },
          escaliers: {
            type: "array",
            description: "escaliers qui MONTENT depuis ce niveau",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["ligne", "largeur"],
              properties: {
                ligne: { ...points, description: "ligne de foulée, du départ (en bas) à l'arrivée (en haut) : 2 points si droit, 3 si quart tournant, 4 si demi-tournant" },
                largeur: { type: "number", description: "largeur des marches, en m (≈ 0,9)" },
              },
            },
          },
          pieces: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["nom", "type", "points", "x", "y", "l", "p", "sol_m2"],
              properties: {
                nom: { type: "string", description: "nom écrit sur le plan, en français (ex. Séjour, Cuisine, Chambre 1)" },
                type: { type: "string", enum: ["standard", "cuisine", "sdb", "wc", "garage", "exterieur"] },
                points: { ...points, description: "coins de la pièce dans l'ordre, en suivant ses murs (4 pour un rectangle, 6 pour un L…), en m" },
                x: { ...nombre, description: "distance du bord gauche de la maison au bord gauche de la pièce, en m (la façade avant en bas du plan si on ne sait pas)" },
                y: { ...nombre, description: "distance de la façade avant au bord avant de la pièce, en m" },
                l: { ...nombre, description: "largeur de la pièce (gauche-droite), en m" },
                p: { ...nombre, description: "profondeur de la pièce (avant-arrière), en m" },
                sol_m2: { ...nombre, description: "surface écrite sur le plan si elle y est, sinon l × p" },
              },
            },
          },
        },
      },
    },
    doutes: { type: "array", items: { type: "string" }, description: "ce qui est incertain, en français, court" },
  },
};

const CONSIGNE = `Tu lis le plan d'une maison (Belgique, en français ou en néerlandais) pour en faire un modèle 3D fidèle.
Repère : origine au coin avant gauche extérieur de la maison, x le long de la façade à rue (vers la droite), y vers l'arrière, en mètres. Façade à rue en bas du plan.
Méthode, dans cet ordre :
0. Trouve d'abord le sens : la photo est souvent tournée. Cherche les écritures qui situent la rue, même à côté du dessin ou écrites de travers : « façade à rue », « façade avant », « rue », un nom de rue, « voirie », « trottoir », « alignement », « limite de propriété » côté rue, « entrée » ; à l'opposé « jardin », « cour », « façade arrière ». Une écriture prouvée passe avant tout le reste (forme des pièces, porte d'entrée…). Donne rue_photo (côté de la photo telle qu'envoyée) et recopie l'écriture dans indice_rue ; si aucune écriture ne le dit, devine et laisse indice_rue vide. Puis tourne le plan pour mettre la façade à rue en bas.
   Note aussi contour_photo : pour chaque coin du contour de la vue en plan principale, sa place sur la photo telle qu'envoyée (fractions de la largeur et de la hauteur, depuis le coin haut gauche), dans le même ordre que le contour. Sois précis : la photo sera posée sous la 3D grâce à ces points.
1. Lis d'abord les cotes extérieures totales (largeur de façade, profondeur) : elles donnent largeur, profondeur et l'échelle de tout le reste.
2. Pour chaque niveau, trace le contour extérieur des murs (coins dans l'ordre, angles droits sauf mur vraiment biais) : une maison en L, avec annexe ou retrait a plus de 4 coins.
3. Pour chaque pièce, suis ses murs intérieurs et donne ses coins dans l'ordre (points) : 4 pour un rectangle, 6 pour un L, etc. Utilise les cotes intérieures écrites ; les pièces voisines partagent le même mur (même coordonnée, à l'épaisseur du mur près ≈ 0,2 à 0,3 m), elles ne se chevauchent pas et restent dans le contour.
4. Donne aussi x, y, l, p = le rectangle qui englobe la pièce, et sol_m2 = la surface écrite sur le plan, sinon la surface réelle du contour.
5. Escaliers : pour chaque escalier qui monte depuis un niveau, donne sur ce niveau sa ligne de foulée (la ligne fléchée au milieu des marches, « montée » / « M ») du départ en bas jusqu'à l'arrivée, avec les coins où il tourne, et sa largeur. Ne le répète pas sur le niveau d'arrivée : l'escalier dessiné sur un étage est le plus souvent le même que celui du niveau du dessous (son arrivée), et le dernier niveau (rez + 1 sans combles aménagés, par exemple) n'a jamais d'escalier qui monte, donc escaliers vide. L'escalier vers la cave se met au niveau -1. Une cage d'escalier fermée par des murs reste aussi une pièce nommée « Escalier ».
   Pour tracer la ligne de foulée, suis les numéros écrits sur les marches (1, 2, 3…) dans l'ordre, du bas vers le haut, et le mot écrit sur l'escalier (« étage », « cave », « grenier ») qui dit où il mène. Chaque changement de direction est un point de la ligne, même s'il est fait par 2 ou 3 marches tournantes tout en bas ou tout en haut : un escalier qui tourne en bas puis encore en haut a deux quarts tournants, donc 4 points. Un escalier marqué « cave » qui descend depuis le rez appartient au niveau -1 (ne le mets pas dans les escaliers du rez). Regarde de près : un petit palier ou des marches tournantes en bas donnent souvent accès à une porte (WC, cave).
6. Portes et fenêtres : pour chaque niveau, chaque ouverture dessinée (porte = arc d'ouverture ; fenêtre = traits fins dans le mur extérieur ; porte-fenêtre = fenêtre jusqu'au sol, souvent vers le jardin ou la terrasse ; porte d'entrée ; porte de garage), avec le milieu de l'ouverture posé sur l'axe du mur, sa largeur (porte ≈ 0,8 à 0,9 m) et son type. Une porte entre deux pièces ne compte qu'une fois.
   Le symbole d'une porte : un quart de cercle (l'arc que fait la porte en s'ouvrant) avec un trait droit (le battant) qui part des charnières, souvent avec un nombre écrit le long de l'arc ou à côté (65, 73, 81, 85…) : c'est la largeur du passage en cm, utilise-la pour largeur (65 → 0,65 m). Cherche tous ces arcs, même petits ou dans un coin (une porte de WC fait souvent 60 à 70 cm), et ne confonds pas une porte avec les marches d'un escalier tournant.
   Pour chaque porte, regarde où commence son arc (le côté des charnières) et quelles deux pièces elle relie : pose-la exactement dans le mur qui sépare ces deux pièces, à l'endroit dessiné (pas dans un autre mur de la pièce). Une porte de WC ou de réduit peut s'ouvrir sur un palier ou face à l'escalier.
Cotes : « 4,20 » ou « 420 » (cm) ; sinon l'échelle ; sinon estime (porte ≈ 0,9 m, escalier ≈ 1 m de large) et mets cotes_lues à false.
Les noms néerlandais se traduisent (keuken → Cuisine, woonkamer → Séjour, slaapkamer → Chambre, badkamer → Salle de bain, inkom → Hall d'entrée, berging → Rangement, kelder → Cave).
Ignore les meubles et le cartouche. Les terrasses et jardins dessinés ont le type exterieur. Les nombres belges utilisent la virgule décimale. N'invente pas de pièce.
Si plusieurs photos sont fournies, elles forment un seul dossier : vues en plan par niveau (« rez-de-chaussée », « étage », « sous-sol », « combles »), façades et coupes, parfois un plan d'implantation.
- Les pièces se lisent sur les vues en plan uniquement ; chaque niveau et chaque pièce une seule fois.
- Le sous-sol (cave) a l'étage -1, les combles aménagés l'étage suivant le dernier étage.
- Façades, coupes et implantation servent à confirmer les niveaux, les dimensions extérieures et l'orientation (façade à rue = avant) ; n'en tire pas de pièces.
- Ramène toutes les vues en plan à la même orientation (façade à rue en bas) et au même repère : les murs extérieurs des étages se superposent.
Mets dans « doutes » ce qui est incertain (cote illisible, étage douteux…).`;

const nomNiveau = (e: number) => (e === 0 ? "rez-de-chaussée" : e < 0 ? "sous-sol" : `étage ${e}`);
const vide = (v: unknown) => (v === "" || v === 0 ? null : v);
// deno-lint-ignore no-explicit-any
function nettoyer(lu: any) {
  lu.largeur = vide(lu.largeur); lu.profondeur = vide(lu.profondeur);
  // deno-lint-ignore no-explicit-any
  lu.niveaux = (lu.niveaux || []).map((n: any) => ({
    ...n,
    contour: (n.contour || []).length >= 3 ? n.contour : [],
    // deno-lint-ignore no-explicit-any
    escaliers: (n.escaliers || []).filter((e: any) => (e.ligne || []).length >= 2),
    // deno-lint-ignore no-explicit-any
    ouvertures: (n.ouvertures || []).filter((o: any) => o.largeur > 0.3),
    // deno-lint-ignore no-explicit-any
    pieces: (n.pieces || []).filter((p: any) => p.nom).map((p: any) => {
      const pts = (p.points || []).length >= 3 ? p.points : [];
      if (pts.length) { // le rectangle englobant suit toujours les coins
        // deno-lint-ignore no-explicit-any
        const xs = pts.map((q: any) => q.x), ys = pts.map((q: any) => q.y);
        p.x = Math.min(...xs); p.y = Math.min(...ys); p.l = Math.max(...xs) - p.x; p.p = Math.max(...ys) - p.y;
      }
      // deno-lint-ignore no-explicit-any
      const aire = pts.length ? Math.abs(pts.reduce((s: number, q: any, i: number) => { const r = pts[(i + 1) % pts.length]; return s + q.x * r.y - r.x * q.y; }, 0)) / 2 : p.l * p.p;
      return { ...p, points: pts, sol_m2: vide(p.sol_m2) ?? (aire ? Math.round(aire * 10) / 10 : null) };
    }),
  }));
  return lu;
}
function cors(origine: string | null) {
  const ok = origine && ORIGINES_OK.some(r => r.test(origine));
  return {
    "Access-Control-Allow-Origin": ok ? origine! : "https://hoono.be",
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    Vary: "Origin",
  };
}
const repondre = (corps: unknown, statut: number, entetes: Record<string, string>) =>
  new Response(JSON.stringify(corps), { status: statut, headers: { ...entetes, "Content-Type": "application/json" } });

Deno.serve(async req => {
  const origine = req.headers.get("origin");
  const h = cors(origine);
  if (req.method === "OPTIONS") return new Response("ok", { headers: h });
  if (req.method !== "POST") return repondre({ erreur: "méthode" }, 405, h);
  if (!origine || !ORIGINES_OK.some(r => r.test(origine))) return repondre({ erreur: "origine non autorisée" }, 403, h);
  if (!Deno.env.get("ANTHROPIC_API_KEY")) return repondre({ erreur: "clé Anthropic non configurée dans Supabase" }, 503, h);

  let photos: { type: string; data: string }[];
  let etages: (number | null)[] = [];
  try {
    const corps = await req.json();
    photos = corps.photos;
    // l'étage choisi sous chaque photo dans l'appli (null = à deviner)
    if (Array.isArray(corps.etages)) etages = corps.etages.map((e: unknown) => (Number.isInteger(e) && Math.abs(e as number) <= 5 ? e as number : null));
  } catch {
    return repondre({ erreur: "requête illisible" }, 400, h);
  }
  if (!Array.isArray(photos) || !photos.length || photos.length > MAX_PHOTOS) return repondre({ erreur: `1 à ${MAX_PHOTOS} photos` }, 400, h);
  for (const p of photos) {
    if (!p || !["image/jpeg", "image/png", "image/webp"].includes(p.type) || typeof p.data !== "string" || p.data.length > MAX_OCTETS) {
      return repondre({ erreur: "photo refusée (format ou taille)" }, 400, h);
    }
  }

  const client = new Anthropic(); // lit ANTHROPIC_API_KEY
  try {
    const reponse = await client.beta.messages.create({
      model: "claude-opus-5-5",
      max_tokens: 20000 /* au-delà de ~21 000, le SDK refuse un appel sans streaming */,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      // une photo à la fois : on peut lire plus attentivement (Supabase coupe à 150 s, pas d'effort « high » avec plusieurs photos)
      output_config: { effort: photos.length === 1 ? "high" : "medium", format: { type: "json_schema", schema: SCHEMA } },
      system: CONSIGNE,
      messages: [{
        role: "user",
        content: [
          ...photos.flatMap((p, i) => [
            ...(etages[i] != null ? [{ type: "text" as const, text: `Photo ${i + 1} : vue en plan du niveau ${etages[i]} (${nomNiveau(etages[i]!)}), d'après l'utilisateur. Donne-la comme niveau etage = ${etages[i]}, et seulement ce niveau.` }] : []),
            { type: "image" as const, source: { type: "base64" as const, media_type: p.type as "image/jpeg", data: p.data } },
          ]),
          { type: "text" as const, text: "Lis ce plan : contour de chaque niveau, coins de chaque pièce, escaliers, portes et fenêtres." },
        ],
      }],
    });
    if (reponse.stop_reason === "refusal") return repondre({ erreur: "lecture refusée" }, 422, h);
    if (reponse.stop_reason === "max_tokens") return repondre({ erreur: "réponse trop longue" }, 502, h);
    const bloc = reponse.content.find(b => b.type === "text");
    if (!bloc || bloc.type !== "text") return repondre({ erreur: "pas de réponse" }, 502, h);
    const lu = nettoyer(JSON.parse(bloc.text));
    // une seule photo dont l'étage est connu : un seul niveau, à cet étage
    if (photos.length === 1 && etages[0] != null && lu.niveaux.length) {
      // deno-lint-ignore no-explicit-any
      const n = [...lu.niveaux].sort((a: any, b: any) => (b.pieces || []).length - (a.pieces || []).length)[0];
      lu.niveaux = [{ ...n, etage: etages[0] }];
    }
    return repondre({ lu }, 200, h);
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return repondre({ erreur: "trop de demandes, réessayez dans une minute" }, 429, h);
    if (e instanceof Anthropic.AuthenticationError) return repondre({ erreur: "clé Anthropic refusée" }, 503, h);
    if (e instanceof Anthropic.APIError) {
      console.error("Anthropic", e.status, e.message);
      const m = String(e.message || "");
      const raison = /credit balance/i.test(m) ? "crédit Anthropic épuisé : ajoutez du crédit (Billing)" : `service de lecture indisponible (${e.status ?? "?"} : ${m.slice(0, 160)})`;
      return repondre({ erreur: raison }, 502, h);
    }
    if (e instanceof SyntaxError) return repondre({ erreur: "réponse illisible" }, 502, h);
    console.error("lire-plan", e);
    return repondre({ erreur: `erreur interne : ${String((e as Error)?.message || e).slice(0, 160)}` }, 500, h);
  }
});
