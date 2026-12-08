/* Valou — Chantier : lecture automatique du plan.
   Les photos (ou les pages d'un PDF, transformées en images dans le téléphone) sont envoyées à la fonction
   Supabase « lire-plan » déjà en ligne (la même que la 3D de Valou, sans la modifier).
   Chaque photo est lue à part, toutes en même temps : l'attente est celle d'une seule photo. */
import { configServeur } from "../../js/donnees.js?v=202612080900";
import { reduire } from "../../js/photos.js?v=202612080900";

const V = "202612080900";

/* une image ou un PDF → des images JPEG (10 pages au plus) */
export async function pagesDe(fichier, max = 10) {
  if (!/pdf/i.test(fichier.type) && !/\.pdf$/i.test(fichier.name || "")) return [await reduire(fichier, 2000)];
  const pdfjs = await import(`./vendor/pdf.min.mjs?v=${V}`);
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(`./vendor/pdf.worker.min.mjs?v=${V}`, import.meta.url).href;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await fichier.arrayBuffer()) }).promise;
  const out = [];
  for (let i = 1; i <= Math.min(doc.numPages, max); i++) {
    const page = await doc.getPage(i), v0 = page.getViewport({ scale: 1 }), k = Math.min(4, 2000 / Math.max(v0.width, v0.height));
    const vue = page.getViewport({ scale: k }), c = document.createElement("canvas");
    c.width = Math.round(vue.width); c.height = Math.round(vue.height);
    const g = c.getContext("2d");
    g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
    await page.render({ canvasContext: g, viewport: vue }).promise;
    out.push(await new Promise(ok => c.toBlob(ok, "image/jpeg", 0.85)));
  }
  doc.destroy();
  return out;
}

const base64 = b => new Promise((ok, ko) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",")[1]); r.onerror = () => ko(r.error); r.readAsDataURL(b); });

/* lire une image ; etage : le niveau imposé (ou null) */
export async function lireUne(blob, etage) {
  const cfg = await configServeur();
  if (!cfg) throw new Error("le service de lecture n'est pas configuré");
  const h = { apikey: cfg.key, "Content-Type": "application/json" };
  if (!/^sb_/.test(cfg.key)) h.Authorization = "Bearer " + cfg.key;
  const url = cfg.url.replace(/\/$/, "") + "/functions/v1/lire-plan";
  const corps = { photos: [{ type: "image/jpeg", data: await base64(blob) }], ...(etage != null ? { etages: [etage] } : {}) };
  const ctl = new AbortController(), minuterie = setTimeout(() => ctl.abort(), 150000);
  try {
    let r;
    try { r = await fetch(url, { method: "POST", headers: h, body: JSON.stringify(corps), signal: ctl.signal }); }
    catch (e) {
      if (e.name === "AbortError") throw new Error("la lecture a pris trop de temps");
      if (navigator.onLine === false) throw new Error("pas de connexion internet");
      throw new Error("le service de lecture ne répond pas");
    }
    const j = await r.json().catch(() => ({}));
    if (r.status === 404) throw new Error("le service de lecture du plan n'est pas en ligne");
    if (!r.ok || !j.lu) throw new Error(j.erreur || `service indisponible (${r.status})`);
    return j.lu;
  } finally { clearTimeout(minuterie); }
}

/* lire plusieurs images en même temps (une 2e chance si le service est trop sollicité) */
export async function lireTout(blobs, etage, progres) {
  let fait = 0;
  const une = async b => {
    let e1;
    for (let essai = 0; essai < 2; essai++) {
      try { return await lireUne(b, blobs.length === 1 ? etage : null); }
      catch (e) { e1 = e; if (!/trop de demandes|indisponible|429|529/.test(e.message || "")) break; await new Promise(r => setTimeout(r, 4000 + Math.random() * 4000)); }
    }
    throw e1;
  };
  return Promise.all(blobs.map(b => une(b).then(lu => ({ lu }), erreur => ({ erreur })).finally(() => progres && progres(++fait, blobs.length))));
}

/* tourner une image de quarts de tour (sens inverse des aiguilles d'une montre), pour la mettre dans le sens du plan */
export async function tournerImage(blob, tour) {
  if (!tour) return blob;
  const img = await createImageBitmap(blob), W = img.width, H = img.height, c = document.createElement("canvas");
  c.width = tour % 2 ? H : W; c.height = tour % 2 ? W : H;
  const g = c.getContext("2d");
  if (tour === 1) { g.translate(0, W); g.rotate(-Math.PI / 2); }
  if (tour === 2) { g.translate(W, H); g.rotate(Math.PI); }
  if (tour === 3) { g.translate(H, 0); g.rotate(Math.PI / 2); }
  g.drawImage(img, 0, 0);
  return new Promise(ok => c.toBlob(ok, "image/jpeg", 0.85));
}
