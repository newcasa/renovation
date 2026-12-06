// Valou — lecture de la photo d'un plan de maison avec Claude : pièces, cotes, position, étage.
// Fonction Supabase (Deno). Même clé que la lecture du questionnaire : le secret Supabase ANTHROPIC_API_KEY.
// La clé n'est jamais envoyée au navigateur.
import Anthropic from "npm:@anthropic-ai/sdk";

const ORIGINES_OK = [/^https:\/\/(www\.)?hoono\.be$/, /^http:\/\/localhost(:\d+)?$/, /^https:\/\/[a-z0-9-]+\.claudeusercontent\.com$/];
const MAX_PHOTOS = 10; // tout le dossier du plan (niveaux, façades, coupes), envoyé ensemble
const MAX_OCTETS = 4_500_000; // par photo, en base64

// Pas de types « ou null » : une valeur inconnue vaut 0 ou "" et redevient null plus bas.
const nombre = { type: "number", description: "en mètres ou m², 0 si inconnu" };
const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["lisible", "cotes_lues", "largeur", "profondeur", "niveaux", "doutes"],
  properties: {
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
        required: ["etage", "pieces"],
        properties: {
          etage: { type: "integer" },
          pieces: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["nom", "type", "x", "y", "l", "p", "sol_m2"],
              properties: {
                nom: { type: "string", description: "nom écrit sur le plan, en français (ex. Séjour, Cuisine, Chambre 1)" },
                type: { type: "string", enum: ["standard", "cuisine", "sdb", "wc", "garage", "exterieur"] },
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

const CONSIGNE = `Tu lis la photo d'un plan de maison (Belgique, en français ou en néerlandais) pour en faire un modèle simple.
Pour chaque étage dessiné, donne chaque pièce comme un rectangle : position (x, y) depuis le coin avant gauche de la maison, largeur l et profondeur p, en mètres, et sa surface.
Utilise les cotes écrites (« 4,20 », « 420 » en cm) ou l'échelle si elle existe ; sinon estime d'après les proportions et une porte ≈ 0,9 m, et mets cotes_lues à false.
Une pièce en L ou de forme irrégulière : prends le rectangle qui l'englobe et la surface réelle dans sol_m2.
Les noms néerlandais se traduisent (keuken → Cuisine, woonkamer → Séjour, slaapkamer → Chambre, badkamer → Salle de bain, inkom → Hall d'entrée).
Ignore les meubles, les cotes de détail et le cartouche. Les terrasses et jardins dessinés ont le type exterieur.
Les nombres belges utilisent la virgule décimale. N'invente pas de pièce qui n'est pas sur le plan.
Si plusieurs photos sont fournies, elles forment un seul dossier de permis ou d'architecte : vues en plan par niveau (« rez-de-chaussée », « étage », « sous-sol », « combles »), et aussi façades (« façade à rue », « façade arrière ») et coupes (« coupe A-A »).
- Les pièces se lisent sur les vues en plan uniquement ; chaque niveau et chaque pièce une seule fois, même s'ils apparaissent sur deux photos.
- Le sous-sol (cave) a l'étage -1, les combles aménagés l'étage suivant le dernier étage.
- Les façades et les coupes servent à confirmer le nombre de niveaux et l'orientation (la façade à rue = l'avant de la maison) ; n'en tire pas de pièces.
- Si les vues en plan n'ont pas toutes la même orientation, ramène-les toutes à la même : façade à rue en bas.
Mets dans « doutes » ce qui est incertain (cote illisible, étage douteux…).`;

const vide = (v: unknown) => (v === "" || v === 0 ? null : v);
// deno-lint-ignore no-explicit-any
function nettoyer(lu: any) {
  lu.largeur = vide(lu.largeur); lu.profondeur = vide(lu.profondeur);
  // deno-lint-ignore no-explicit-any
  lu.niveaux = (lu.niveaux || []).map((n: any) => ({ ...n, pieces: (n.pieces || []).filter((p: any) => p.nom).map((p: any) => ({ ...p, sol_m2: vide(p.sol_m2) ?? (p.l && p.p ? Math.round(p.l * p.p * 10) / 10 : null) })) }));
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
  try {
    photos = (await req.json()).photos;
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
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "medium", format: { type: "json_schema", schema: SCHEMA } },
      system: CONSIGNE,
      messages: [{
        role: "user",
        content: [
          ...photos.map(p => ({ type: "image" as const, source: { type: "base64" as const, media_type: p.type as "image/jpeg", data: p.data } })),
          { type: "text" as const, text: "Lis ce plan et renvoie les pièces avec leur position." },
        ],
      }],
    });
    if (reponse.stop_reason === "refusal") return repondre({ erreur: "lecture refusée" }, 422, h);
    if (reponse.stop_reason === "max_tokens") return repondre({ erreur: "réponse trop longue" }, 502, h);
    const bloc = reponse.content.find(b => b.type === "text");
    if (!bloc || bloc.type !== "text") return repondre({ erreur: "pas de réponse" }, 502, h);
    return repondre({ lu: nettoyer(JSON.parse(bloc.text)) }, 200, h);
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
    throw e;
  }
});
