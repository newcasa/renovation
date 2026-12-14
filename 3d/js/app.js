/* Valou — Chantier : l'écran (accueil des plans, éditeur : plan / 3D / visite, panneau de l'élément choisi,
   bibliothèque par métier, liste des travaux). Les données restent sur l'appareil : projets dans localStorage,
   photos (plan et éléments) dans IndexedDB. Aucun prix, aucun mot de passe. */
import * as M from "./modele.js?v=202612151500";
import { plan2D } from "./plan2d.js?v=202612151500";
import { vue3D } from "./vue3d.js?v=202612151500";
import { vignetteBloc, vignetteSol, vignetteAutre } from "./textures.js?v=202612151500";
import { cle, DEMO_DIR } from "../lib/commun.js?v=202612151500";
import { lireMaisons, ecrireMaisons } from "../lib/commun.js?v=202612151500";
import { pagesDe, lireTout, tournerImage, enJpeg, estPdf } from "./analyse.js?v=202612151500";
import { activerLangue, boutonLangue, changerLangue } from "./langue.js?v=202612151500";
import { nouveauCode, lireServeur, ecrireServeur } from "./synchro.js?v=202612151500";

const V = "202612151500";
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const nb = (v, d = 2) => (Math.round(v * 10 ** d) / 10 ** d).toLocaleString("fr-BE", { maximumFractionDigits: d });
const $ = s => document.querySelector(s);
const racine = $("#chantier");

/* un mur extérieur changé : le même changement aux autres niveaux */
function reporterExterieurs(avant) {
  if (!etat.P || !avant || !avant.size || etat.P.niveaux.length < 2) return;
  const n = M.propagerExterieurs(etat.P, avant);
  if (n) info(`Mur extérieur ajusté aussi sur ${n} autre${n > 1 ? "s" : ""} niveau${n > 1 ? "x" : ""}.`);
}
/* ---------- stockage des projets ---------- */
const CLE = cle("valou_chantier_projets");
/* prix du fournisseur du maçon : sur cet appareil seulement, jamais dans le plan ni chez le client */
const CLE_FOURN = cle("valou_macon_fournisseur");
/* les matériaux favoris du maçon (murs et sols), en tête du catalogue */
const CLE_FAV = cle("valou_macon_favoris");
const favoris = () => { try { return JSON.parse(localStorage.getItem(CLE_FAV) || "[]"); } catch (e) { return []; } };
const basculerFavori = id => { const F = favoris(), i = F.indexOf(id); if (i >= 0) F.splice(i, 1); else F.push(id); try { localStorage.setItem(CLE_FAV, JSON.stringify(F)); } catch (e) {} return i < 0; };
const prixFournisseur = () => { try { return JSON.parse(localStorage.getItem(CLE_FOURN) || "{}"); } catch (e) { return {}; } };
const lireProjets = () => { try { return JSON.parse(localStorage.getItem(CLE) || "[]"); } catch (e) { return []; } };
function ecrireProjet(P) {
  if (!P) return;
  P.modifie = Date.now();
  const L = lireProjets().filter(x => x.id !== P.id);
  L.unshift(P);
  try { localStorage.setItem(CLE, JSON.stringify(L)); } catch (e) { info("Mémoire du téléphone pleine : le plan n'a pas pu être enregistré."); return false; }
  if (P.synchro) planifierEnvoi(P.id);
  if (P.maisonId) { clearTimeout(ecrireProjet.t); ecrireProjet.t = setTimeout(() => synchroMaison(P), 1500); }
  return true;
}
/* ---------- les pièces de l'adresse dans Valou suivent le plan ----------
   nom, m² au sol nets, m² de murs (faces visibles), fenêtres : repris du plan (maison après travaux).
   Les choix de travaux de chaque pièce dans Valou sont gardés ; une pièce disparue du plan quitte la fiche. */
const sansAccent = s => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
const typeDe = nom => { const n = sansAccent(nom); return /terrasse|jardin|allee|pavage|passage|exterieur|cour\b/.test(n) ? "exterieur" : /cuisine/.test(n) && !/arri/.test(n) ? "cuisine" : /bain|douche/.test(n) ? "sdb" : /^wc|toilette/.test(n) ? "wc" : /garage/.test(n) ? "garage" : "standard"; };
function synchroMaison(P) {
  if (!P || !P.maisonId) return;
  const L = lireMaisons(), m = L.find(x => x.id === P.maisonId);
  if (!m) return;
  const meilleur = planDeMaison(m.id);
  if (meilleur && meilleur.id !== P.id) return; // seul le plan choisi pour l'adresse la commande
  let R;
  try { R = M.piecesPourMaison(P); } catch (e) { return; }
  m.pieces = m.pieces || [];
  const vus = new Set();
  R.forEach(r => {
    let pc = m.pieces.find(x => x.planId === r.planId);
    if (!pc) { pc = m.pieces.find(x => !x.planId && !vus.has(x.id) && sansAccent(x.nom) === sansAccent(r.nom)); if (pc) pc.planId = r.planId; }
    if (!pc) { pc = { id: M.nouvelId(), nom: r.nom, type: r.exterieur ? "exterieur" : typeDe(r.nom), sol: 0, murs: null, wi: [], c: m.pieces.length % 5, planId: r.planId }; m.pieces.push(pc); }
    vus.add(pc.id);
    if (pc.nom !== r.nom) { pc.nom = r.nom; if (!pc.typeMain) pc.type = r.exterieur ? "exterieur" : typeDe(r.nom); }
    pc.sol = r.sol; pc.solDuPlan = true;
    if (r.murs != null) { pc.murs = r.murs; pc.mursDuPlan = true; }
    if (Object.keys(r.chq).length || pc.chqDuPlan) { pc.chq = r.chq; pc.chqDuPlan = true; }
    pc.niveauPlan = r.niveau;
  });
  m.pieces = m.pieces.filter(pc => !pc.planId || vus.has(pc.id));
  const ordre = new Map(R.map((r, i) => [r.planId, i]));
  m.pieces.sort((a, b) => (ordre.get(a.planId) ?? 999) - (ordre.get(b.planId) ?? 999));
  if ((P.elements || []).some(e => e.type === "mur")) m.etages = Math.max(0, P.niveaux.filter(n => n.e > 0 && n.type !== "combles").length);
  m.planSynchro = Date.now();
  ecrireMaisons(L);
}
/* avant de quitter le plan (retour, autre appli, écran éteint, onglet fermé) : le champ en cours de saisie est validé, puis tout est enregistré */
function toutEnregistrer() {
  const a = document.activeElement;
  if (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName) && a.closest("#ed-panneau, .ed")) a.blur();
  if (etat.P) { ecrireProjet(etat.P); clearTimeout(ecrireProjet.t); synchroMaison(etat.P); }
}
window.addEventListener("pagehide", toutEnregistrer);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") toutEnregistrer(); });
/* le plan déjà fait pour une maison de Valou : d'abord celui qu'on a vraiment modifié, le plus récent */
const poidsPlan = P => ((P.elements || []).some(e => e.type === "mur") ? 1e6 : 0) + (P.elements || []).length;
const planDeMaison = id => lireProjets().filter(P => P.maisonId === id).sort((a, b) => poidsPlan(b) - poidsPlan(a) || (b.modifie || 0) - (a.modifie || 0))[0] || null;
const supprimerProjet = id => { try { localStorage.setItem(CLE, JSON.stringify(lireProjets().filter(x => x.id !== id))); } catch (e) {} };

/* ---------- photos (IndexedDB) ---------- */
const DB = cle("valou_chantier_photos");
let ouvDB = null;
const base = () => (ouvDB ||= new Promise((ok, ko) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore("photos", { keyPath: "id" }); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); }));
const tx = async (mode, f) => { const db = await base(); return new Promise((ok, ko) => { const t = db.transaction("photos", mode), r = f(t.objectStore("photos")); t.oncomplete = () => ok(r && r.result); t.onerror = () => ko(t.error); }); };
async function ajouterPhoto(fichier, max = 1600, telle = false) {
  const blob = telle ? fichier : await enJpeg(fichier, max, 0.8), id = M.nouvelId() + Date.now().toString(36);
  await tx("readwrite", s => s.put({ id, blob, date: Date.now() }));
  return id;
}
const urls = new Map();
async function urlPhoto(id) {
  if (urls.has(id)) return urls.get(id);
  const p = await tx("readonly", s => s.get(id)).catch(() => null);
  const u = p && p.blob ? URL.createObjectURL(p.blob) : "";
  urls.set(id, u);
  return u;
}

/* ---------- envoyer un plan vers un autre appareil (téléphone → PC) : un fichier avec le plan et ses photos ---------- */
function idsPhotos(o, S = new Set()) {
  if (Array.isArray(o)) o.forEach(x => idsPhotos(x, S));
  else if (o && typeof o === "object") for (const [k, v] of Object.entries(o)) {
    if (k === "photo" && typeof v === "string") S.add(v);
    else if (k === "photos" && Array.isArray(v)) v.forEach(x => typeof x === "string" && S.add(x));
    else if (v && typeof v === "object") idsPhotos(v, S);
  }
  return S;
}
const enTexte = blob => new Promise((ok, ko) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = ko; r.readAsDataURL(blob); });
async function exporterPlan(P) {
  toutEnregistrer();
  const photos = {};
  for (const id of idsPhotos(P)) { const p = await tx("readonly", s => s.get(id)).catch(() => null); if (p && p.blob) photos[id] = await enTexte(p.blob); }
  const nomF = `plan-${String(P.nom || "maison").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w-]+/g, "-").replace(/^-+|-+$/g, "").toLowerCase() || "maison"}.json`;
  const fichier = new File([JSON.stringify({ format: "valou-plan", version: 1, envoye: new Date().toISOString(), projet: P, photos })], nomF, { type: "application/json" });
  /* sur téléphone : le menu « Partager » (mail, WhatsApp, Drive…) ; sinon, on télécharge le fichier */
  if (navigator.canShare && navigator.canShare({ files: [fichier] })) {
    try { await navigator.share({ files: [fichier], title: P.nom }); return; } catch (e) { if (e && e.name === "AbortError") return; }
  }
  const a = document.createElement("a"); a.href = URL.createObjectURL(fichier); a.download = nomF; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  info("Fichier du plan enregistré dans tes téléchargements : envoie-le sur ton PC, puis ouvre-le avec « 📥 Ouvrir un plan reçu ».");
}
async function importerPlan(fichier) {
  let D;
  try { D = JSON.parse(await fichier.text()); } catch (e) { info("Ce fichier n'est pas un plan Valou."); return; }
  const P = D && D.format === "valou-plan" ? D.projet : D && D.format === "valou-chantier" ? D.projet : null;
  if (!P || !P.id || !Array.isArray(P.niveaux) || !Array.isArray(P.elements)) { info("Ce fichier n'est pas un plan Valou."); return; }
  const deja = lireProjets().find(x => x.id === P.id);
  if (deja && !confirm(`Tu as déjà le plan « ${deja.nom} » ici. Le remplacer par celui du fichier ?`)) return;
  for (const [id, u] of Object.entries(D.photos || {})) {
    try { const blob = await (await fetch(u)).blob(); await tx("readwrite", s => s.put({ id, blob, date: Date.now() })); urls.delete(id); } catch (e) {}
  }
  if (ecrireProjet(P) === false) return;
  info(`Plan « ${P.nom} » ouvert sur cet appareil.`);
  location.hash = `#/p/${P.id}`;
}
document.addEventListener("change", e => { if (e.target.matches && e.target.matches("[data-import-plan]") && e.target.files[0]) { importerPlan(e.target.files[0]); e.target.value = ""; } });

/* ---------- synchronisation automatique entre appareils (lien secret) ---------- */
const CLE_SYNC = cle("valou_chantier_synchro");
const lireSync = () => { try { return JSON.parse(localStorage.getItem(CLE_SYNC) || "{}"); } catch (e) { return {}; } };
const etatSync = code => lireSync()[code] || { version: 0, photos: [], empreinte: "" };
function noterSync(code, st) { const S = lireSync(); S[code] = st; try { localStorage.setItem(CLE_SYNC, JSON.stringify(S)); } catch (e) {} }
const empreinte = P => JSON.stringify({ ...P, modifie: 0, touche: 0 });
const lienSynchro = code => `${location.origin}${location.pathname.replace(/index\.html$/, "")}#/synchro/${code}`;
const sync = { minuteur: null, enCours: false, statut: "", heure: 0 };
function statutSync(s) {
  sync.statut = s; sync.heure = Date.now();
  if (!etat.P) return;
  if (etat.feuille === "synchro") { rendreChrome(); return; }
  const b = $(".ed-envoi"); if (b) { b.classList.toggle("sync-on", !!etat.P.synchro && s !== "absent" && s !== "hors-ligne"); b.classList.toggle("sync-ko", !!etat.P.synchro && (s === "absent" || s === "hors-ligne")); }
}
function planifierEnvoi(id) { clearTimeout(sync.minuteur); sync.minuteur = setTimeout(() => { sync.minuteur = null; envoyerSync(id); }, 2500); }
async function envoyerSync(id) {
  const P = lireProjets().find(x => x.id === id);
  if (!P || !P.synchro) return;
  if (sync.enCours) { planifierEnvoi(id); return; }
  const code = P.synchro, st = etatSync(code), emp = empreinte(P);
  if (emp === st.empreinte) return;
  sync.enCours = true;
  try {
    const photos = {};
    for (const pid of idsPhotos(P)) {
      if (st.photos.includes(pid)) continue;
      const ph = await tx("readonly", s => s.get(pid)).catch(() => null);
      if (ph && ph.blob) photos[pid] = await enTexte(ph.blob);
    }
    const v = await ecrireServeur(code, P, photos, st.version || 0);
    if (v == null) {
      /* l'autre appareil a enregistré entre-temps : on reprend sa version */
      await recevoirSync(code, true);
      info("Ton autre appareil avait modifié le plan entre-temps : sa version a été reprise.");
    } else {
      noterSync(code, { version: v, photos: [...new Set([...st.photos, ...Object.keys(photos)])], empreinte: emp });
      statutSync("ok");
    }
  } catch (e) {
    statutSync(e.absent ? "absent" : "hors-ligne");
    if (!e.absent) planifierEnvoiPlusTard(id);
  } finally { sync.enCours = false; }
}
function planifierEnvoiPlusTard(id) { clearTimeout(sync.minuteur); sync.minuteur = setTimeout(() => { sync.minuteur = null; envoyerSync(id); }, 30000); }
/* lire la version du serveur ; si elle est plus récente, elle remplace le plan de cet appareil */
async function recevoirSync(code, force = false) {
  const st = etatSync(code);
  const d = await lireServeur(code, st.photos);
  if (!d || !d.plan) return null;
  if (!force && d.version === st.version) return false;
  for (const [pid, u] of Object.entries(d.photos || {})) {
    try { const blob = await (await fetch(u)).blob(); await tx("readwrite", s => s.put({ id: pid, blob, date: Date.now() })); urls.delete(pid); } catch (e) {}
  }
  const P = { ...d.plan, synchro: code };
  noterSync(code, { version: d.version, photos: [...new Set([...st.photos, ...Object.keys(d.photos || {})])], empreinte: empreinte(P) });
  const L = lireProjets().filter(x => x.id !== P.id); L.unshift(P);
  try { localStorage.setItem(CLE, JSON.stringify(L)); } catch (e) { info("Mémoire pleine : le plan n'a pas pu être enregistré."); return null; }
  statutSync("ok");
  return P;
}
/* le plan ouvert : on regarde s'il a changé sur l'autre appareil (à l'ouverture, au retour sur l'appli, toutes les 20 s) */
async function verifierSync() {
  const P = etat.P;
  if (!P || !P.synchro || sync.minuteur || sync.enCours || document.visibilityState !== "visible") return;
  const a = document.activeElement;
  if (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName)) return;
  if (empreinte(P) !== etatSync(P.synchro).empreinte) { envoyerSync(P.id); return; }
  try {
    const N = await recevoirSync(P.synchro);
    if (!N || !etat.P || etat.P.id !== N.id) return;
    const niv = N.niveaux.some(n => n.id === etat.niv) ? etat.niv : (N.niveaux.find(n => n.e === 0) || N.niveaux[0]).id;
    Object.assign(etat, { P: N, niv, sel: etat.sel && M.parId(N, etat.sel) ? etat.sel : null });
    await Promise.all(Object.values(N.fonds || {}).map(F => urlPhoto(F.photo)));
    redessiner(); rendreChrome();
    if (v3d && etat.vue !== "plan") v3d.construire();
    info("Plan mis à jour depuis ton autre appareil.");
  } catch (e) { statutSync(e.absent ? "absent" : "hors-ligne"); }
}
setInterval(verifierSync, 20000);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") verifierSync(); });
async function activerSync() {
  const code = nouveauCode();
  app.modifier(Q => { Q.synchro = code; });
  clearTimeout(sync.minuteur); sync.minuteur = null;
  statutSync("envoi");
  await envoyerSync(etat.P.id);
}
async function ouvrirLienSync(code) {
  racine.innerHTML = `<main class="ch-accueil"><h1>🔄 Synchronisation…</h1><p class="mu">Récupération du plan depuis ton autre appareil.</p></main>`;
  try {
    const P = await recevoirSync(code, true);
    if (P) { info(`Plan « ${P.nom} » synchronisé sur cet appareil.`); location.replace(`#/p/${P.id}`); return; }
    info("Ce lien de synchro ne correspond à aucun plan.");
  } catch (e) { info(e.absent ? "La synchro n'est pas encore installée sur le serveur." : "Pas de connexion : réessaie quand tu as du réseau."); }
  location.replace("#/");
}

/* ---------- l'état de l'éditeur ---------- */
const etat = { avantApres: 0.5, aimant: localStorage.getItem(cle("valou_chantier_aimant")) !== "non", P: null, niv: null, sel: null, filtre: null, vue: "plan", feuille: null, panneauReduit: false, renommer: false, aLire: [] };
const hist = M.historique();
let plan = null, v3d = null, three = null, minuteur = null;

const app = {
  etat,
  miniPlan: P => dessinerMiniPlan(P),
  position: (x, y, dx, dy) => placerMiniPlan(x, y, dx, dy),
  urlFond: niv => { const F = etat.P && etat.P.fonds[niv]; return F && urls.get(F.photo); },
  /* début d'un glisser : on garde l'état des murs extérieurs pour reporter le changement sur les autres niveaux à la fin */
  noter: () => { hist.noter(etat.P); etat.extAvant = M.photoExterieurs(etat.P); },
  modifier(fn) {
    hist.noter(etat.P);
    const avant = new Set(etat.P.elements.map(e => e.id)), ext = M.photoExterieurs(etat.P);
    fn(etat.P);
    etat.P.touche = true;
    reporterExterieurs(ext);
    /* ce qui vient d'être créé : en mode Ma maison, c'est la maison telle qu'elle est ; en mode Travaux, c'est un travail */
    etat.P.elements.forEach(e => { if (avant.has(e.id)) return; if (etat.mode === "maison") { e.statut = "existant"; delete e.travaux; } else e.travaux = true; });
    app.enregistrer();
  },
  /* cloison tracée dans la visite : chaque point touché au sol ajoute un mur depuis le point précédent */
  pointVisite(p) {
    const T = etat.traceV;
    if (!T) return;
    const prec = T.pts[T.pts.length - 1], q = aimanterVisite(p, prec);
    if (prec && M.dist(prec, q) < 0.1) { info("Point trop près du précédent."); return; }
    T.pts.push(q);
    if (prec) app.modifier(P => { const w = M.creer("mur", etat.niv, { a: prec, b: q, ep: T.ep }, etat.mode === "travaux" ? "a_creer" : "existant"); if (T.mat) w.mat = T.mat; P.elements.push(w); T.murs = T.murs || []; T.murs[T.pts.length - 2] = w.id; });
    else v3d && v3d.construire();
    rendreAide();
    if (prec) info(`Mur de ${nb(M.dist(prec, q))} m`);
  },
  /* une cote touchée en 3D ou en visite : un petit champ s'ouvre là où on a touché (longueur d'un mur, ou hauteur d'un coin) */
  editerCote3D(cote, cx, cy) {
    const P = etat.P, sc = $("#ed-scene");
    if (!P || !sc || cote.t === "S") return; // les m² se lisent, ils ne se tapent pas
    const el = cote.t === "L" ? M.parId(P, cote.id) : null;
    let val;
    if (cote.t === "L") { if (!el) return; val = M.longueur(el); }
    else { const w = M.duNiveau(P, etat.niv).find(x => x.type === "mur" && (M.dist(x.geo.a, cote.p) < 0.03 || M.dist(x.geo.b, cote.p) < 0.03)); if (!w) return; const [hA, hB] = M.hauteursMur(P, w); val = M.dist(w.geo.a, cote.p) < 0.03 ? hA : hB; }
    document.querySelectorAll(".cote-in").forEach(x => x.remove());
    const r = sc.getBoundingClientRect(), inp = document.createElement("input");
    inp.className = "cote-in" + (cote.t === "H" ? " haut" : ""); inp.inputMode = "decimal"; inp.enterKeyHint = "done";
    inp.value = nb(val); inp.setAttribute("aria-label", cote.t === "L" ? "Longueur du mur en mètres" : "Hauteur du coin en mètres");
    inp.style.left = `${Math.max(4, Math.min(r.width - 96, cx - r.left - 46))}px`;
    inp.style.top = `${Math.max(4, Math.min(r.height - 40, cy - r.top - 17))}px`;
    sc.appendChild(inp);
    let fait = false;
    const valider = () => {
      if (fait) return; fait = true;
      const v = parseFloat(String(inp.value).replace(",", "."));
      inp.remove();
      if (!(v > 0.05 && v < 100) || Math.abs(v - val) < 0.004) return;
      if (cote.t === "L") app.modifier(Q => { const w = M.parId(Q, cote.id); if (w) M.allongerMur(Q, w, v, etat.traceV); });
      else if (v < 15) app.modifier(Q => M.changerHauteurCoin(Q, etat.niv, cote.p, v));
      info(cote.t === "L" ? `Mur de ${nb(v)} m` : `Coin à ${nb(v)} m de haut`);
    };
    inp.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); valider(); } if (e.key === "Escape") { fait = true; inp.remove(); } });
    inp.addEventListener("blur", valider);
    inp.focus(); inp.select();
  },
  /* en mode Travaux, la maison est figée : seuls les éléments ajoutés comme travaux se déplacent ou se suppriment */
  modifiable: el => !el.verrou && (etat.mode === "maison" || !!el.travaux),
  /* le cadenas sur le plan : verrouillé, l'élément ne bouge plus et ne se choisit plus en touchant autour */
  basculerVerrou(id) {
    const el = M.parId(etat.P, id); if (!el) return;
    const v = !el.verrou;
    app.modifier(Q => { const o = M.parId(Q, id); if (v) o.verrou = true; else delete o.verrou; });
    info(v ? "Verrouillé 🔒 : il ne bouge plus." : "Déverrouillé : tu peux de nouveau le déplacer.");
    rendreChrome(); redessiner();
  },
  enregistrer() {
    if (etat.extAvant) { const e = etat.extAvant; etat.extAvant = null; reporterExterieurs(e); }
    if (etat.P) lierPieces();
    /* enregistré tout de suite : rien ne se perd si on quitte le plan juste après */
    if (etat.P) ecrireProjet(etat.P);
    redessiner();
    rendreChrome();
  },
  rafraichirPanneau() { rendrePanneau(); },
  choisir(id, o = {}) {
    /* maçon : Maj + clic (ou appui long au doigt) ajoute ou retire un objet de la sélection */
    const ajout = etat.ajout; etat.ajout = false;
    if (etat.P && etat.P.pro && id && (ajout || (etat.multi && !etat.multiMaj))) {
      if (!etat.multi) { etat.multi = etat.sel && etat.sel !== id ? [etat.sel] : []; etat.multiMaj = true; etat.sel = null; etat.matActif = null; etat.nommer = false; }
      const i = etat.multi.indexOf(id); if (i >= 0) etat.multi.splice(i, 1); else etat.multi.push(id);
      if (!etat.multi.length && !etat.grpEdit) { etat.multi = null; etat.multiMaj = false; }
      redessiner(); rendreChrome(); return;
    }
    /* un simple clic sans Maj : on repart d'un seul objet */
    if (etat.multi && etat.multiMaj && !etat.grpEdit) { etat.multi = null; etat.multiMaj = false; etat.nommer = false; }
    /* sélection multiple : chaque toucher ajoute ou retire l'élément */
    if (etat.multi) {
      if (id) { const i = etat.multi.indexOf(id); if (i >= 0) etat.multi.splice(i, 1); else etat.multi.push(id); etat.multiCopie = false; }
      redessiner(); rendreChrome(); return;
    }
    /* maçon : un matériau choisi dans la boîte à outils se pose sur le mur ou la pièce touché */
    if (id && etat.matActif && etat.P && etat.P.pro) poserMatiere(id);
    etat.sel = id;
    etat.panneauReduit = false;
    etat.renommer = !!o.renommer;
    etat.detail = false; etat.mini = o.renommer ? "nom" : null;
    if (id) etat.feuille = null;
    redessiner(); rendreChrome();
    if (id && etat.vue === "plan" && plan) { const h = $("#ed-panneau"); plan.montrer(M.centreDe(etat.P, M.parId(etat.P, id)), h && !h.hidden ? h.getBoundingClientRect().height : 0); }
    if (o.renommer) setTimeout(() => { const i = $("#p-nom"); if (i) { i.focus(); i.select(); } }, 60);
  },
  poser(type, p) {
    const T = M.TYPES[type];
    if (T.forme === "ouverture") {
      const mp = M.murProche(etat.P, etat.niv, p, 0.7);
      if (!mp) { info("Touche un mur pour y poser une porte ou une fenêtre."); return; }
      app.modifier(P => { const el = M.creer(type, etat.niv, { mur: mp.m.id, t: M.r2(Math.max(T.l / 2, Math.min(mp.r.L - T.l / 2, mp.r.tc))) }); P.elements.push(el); compte++; });
    } else app.modifier(P => { const el = M.creer(type, etat.niv, {}); if (T.forme === "velux") { el.geo.x = p[0]; el.geo.y = p[1]; } else M.collerAuMur(P, el, p); P.elements.push(el); compte++; });
    rendreAide();
  },
  murChoisi(id, action, face, t) {
    if (action === "couper") {
      const m = M.parId(etat.P, id);
      if (!m || t < 0.1 || t > M.longueur(m) - 0.1) { info("Touche le mur plus loin de ses bouts."); return; }
      let ok = null;
      app.modifier(P => { ok = M.couperMur(P, id, t); });
      if (!ok) return;
      plan.choisirOutil("choisir"); etat.aide = null;
      info("Mur coupé en deux : touche un morceau pour le modifier ou le supprimer.");
      app.choisir(ok.id);
      return;
    }
    app.modifier(P => {
      const m = M.parId(P, id);
      if (action === "abattre") m.statut = "a_supprimer";
      if (action === "replafonner") m.faces[face] = { ...(m.faces[face] || {}), statut: "a_refaire" };
    });
    plan.choisirOutil("choisir"); etat.aide = null;
    app.choisir(id);
  },
  pieceChoisie(id, action) {
    app.modifier(P => { const pc = M.parId(P, id); if (action === "plafond") pc.faces.plafond = { ...(pc.faces.plafond || {}), statut: "a_refaire" }; });
    plan.choisirOutil("choisir"); etat.aide = null;
    app.choisir(id);
  },
  demanderCote(mesure) {
    demander(`Quelle est la vraie longueur de ce trait ?`, `Mesuré sur l'image : ${nb(mesure)} m (avant mise à l'échelle).`, "", v => {
      const L = parseFloat(String(v).replace(",", "."));
      plan.effacerMesure();
      if (!(L > 0)) return;
      app.modifier(P => M.mettreAEchelle(P, etat.niv, L / mesure));
      plan.cadrer();
      info(`Plan mis à l'échelle : ce trait mesure maintenant ${nb(L)} m.`);
      plan.choisirOutil("choisir"); etat.aide = null; rendreChrome();
    });
  },
  infoTrace() { rendreAide(); },
  infoLongueur(L) { const e = $("#aide-lg"); if (e) e.textContent = L == null ? "" : `${nb(L)} m`; },
  outilFini() { etat.aide = null; rendreChrome(); },
  info,
};
let compte = 0;

/* ---------- petits messages et questions ---------- */
function info(t) {
  const d = document.createElement("div");
  d.className = "toast"; if (Array.isArray(t)) t.forEach((x, i) => { if (i) d.append(" "); const s = document.createElement("span"); s.textContent = x; d.append(s); }); else d.textContent = t;
  document.body.appendChild(d);
  setTimeout(() => d.classList.add("parti"), 2600);
  setTimeout(() => d.remove(), 3200);
}
function demander(titre, sous, defaut, ok, type = "decimal") {
  const d = document.createElement("div");
  d.className = "modale";
  d.innerHTML = `<form class="modale-b"><b>${esc(titre)}</b>${sous ? `<p class="mu">${esc(sous)}</p>` : ""}<label class="champ-m"><input name="v" inputmode="${type}" value="${esc(defaut)}" autocomplete="off"><span>${type === "decimal" ? "m" : ""}</span></label><div class="modale-a"><button type="button" class="btn-2" data-x>Annuler</button><button class="btn-1">OK</button></div></form>`;
  document.body.appendChild(d);
  const i = d.querySelector("input");
  setTimeout(() => i.focus(), 50);
  d.querySelector("[data-x]").onclick = () => { d.remove(); plan && plan.effacerMesure(); };
  d.querySelector("form").onsubmit = e => { e.preventDefault(); d.remove(); ok(i.value); };
}

/* ---------- routeur ---------- */
function route() {
  /* venu de Valou (une maison) : on rouvre son plan, ou on le crée depuis la maison */
  const mv = location.hash.match(/^#\/maison\/(\w+)/);
  if (mv) {
    const deja = planDeMaison(mv[1]), m = !deja && lireMaisons().find(x => x.id === mv[1]);
    if (deja) { location.replace(`#/p/${deja.id}`); return; }
    if (m) { const N = M.depuisMaison(m); ecrireProjet(N); location.replace(`#/p/${N.id}`); return; }
    location.replace("#/"); return;
  }
  /* venu de l'espace maçon de Valou : le plan du chantier, ouvert pour y mettre les matériaux */
  /* venu de l'espace maçon avec un plan précis (une maison dessinée ou lue depuis ses plans) */
  const mpp = location.hash.match(/^#\/pro-plan\/(\w+)/);
  if (mpp) {
    const P = lireProjets().find(x => x.id === mpp[1]);
    if (P) { P.pro = "macon"; ecrireProjet(P); location.replace(`#/p/${P.id}`); return; }
    location.replace("#/"); return;
  }
  const mp = location.hash.match(/^#\/pro\/(\w+)(?:\/(.*))?/);
  if (mp) {
    let P = planDeMaison(mp[1]);
    if (!P) { P = M.exemple(); P.nom = decodeURIComponent(mp[2] || "") || "Chantier"; P.maisonId = mp[1]; P.demoPro = true; }
    P.pro = "macon"; ecrireProjet(P); location.replace(`#/p/${P.id}`); return;
  }
  const ms = location.hash.match(/^#\/synchro\/(\w{24,})/);
  if (ms) { fermerEditeur(); ouvrirLienSync(ms[1]); return; }
  const m = location.hash.match(/^#\/p\/(\w+)/);
  if (m) ouvrir(m[1]);
  /* Valou 3D est à part : l'accueil est la liste des plans */
  else accueil();
}
window.addEventListener("hashchange", route);

/* ---------- accueil ---------- */
function accueil() {
  fermerEditeur();
  const L = lireProjets(), maisons = lireMaisons();
  const avecPlan = m => (m.pieces || []).some(pc => pc.plan) || Object.keys(m.planContours || {}).length;
  racine.innerHTML = `
  <header class="ch-top"><a class="ch-logo" href="#/"><img src="img/logo-valou.png" alt="Valou"></a><b class="ch-titre">Valou 3D</b><span class="ch-d">${boutonLangue()}</span></header>
  <main class="ch-accueil">
    <h1>Montre les travaux à faire</h1>
    <p class="mu">Redessine le plan de ta maison, vois-la en 3D, marque ce qui existe et ce qu'il faut faire. L'artisan comprend tout sans se déplacer. Ici, aucun prix : on décrit, on ne chiffre pas.</p>
    <div class="ch-cartes">
      <button class="ch-carte" data-action="nouveau"><span>＋</span><b>Nouveau plan</b><small>Partir de zéro ou d'une photo du plan</small></button>
      <button class="ch-carte" data-action="exemple"><span>👀</span><b>Voir un exemple</b><small>Une maison fictive déjà remplie</small></button>
      <label class="ch-carte"><span>📥</span><b>Ouvrir un plan reçu</b><small>Le fichier envoyé depuis ton téléphone ou un autre appareil</small><input type="file" accept=".json,application/json" data-import-plan hidden></label>
    </div>
    ${maisons.length ? `<h2>Reprendre une maison de Valou</h2><div class="ch-liste">${maisons.map(m => { const D = planDeMaison(m.id); return `<div class="ch-ligne"><button class="ch-ligne-b" data-action="depuis" data-id="${esc(m.id)}"><span>🏠</span><span><b>${esc(m.adresse || m.nom || "Maison")}</b><small>${D ? `Ton plan, modifié le ${new Date(D.modifie).toLocaleDateString("fr-BE")} : touche pour le reprendre` : avecPlan(m) ? "Plan déjà lu : murs, pièces, portes et fenêtres repris" : "Pas encore de plan lu : on part d'un plan vide"}</small></span><span class="ch-fl">›</span></button>${D ? `<button class="ch-x" data-action="depuis-neuf" data-id="${esc(m.id)}" aria-label="Refaire un plan neuf" title="Refaire un plan neuf">↺</button>` : ""}</div>`; }).join("")}</div>` : ""}
    ${L.length ? `<h2>Mes plans</h2><div class="ch-liste">${L.map(P => `<div class="ch-ligne"><a href="#/p/${esc(P.id)}"><span>📐</span><span><b>${esc(P.nom)}</b><small>${P.elements.length} éléments · ${M.listeTravaux(P).length} postes de travaux · ${new Date(P.modifie).toLocaleDateString("fr-BE")}</small></span></a><button class="ch-x" data-action="suppr-projet" data-id="${esc(P.id)}" aria-label="Supprimer ce plan">🗑️</button></div>`).join("")}</div>` : ""}
  </main>`;
}

/* ---------- éditeur ---------- */
function ouvrir(id) {
  const P = lireProjets().find(x => x.id === id);
  if (!P) { location.hash = "#/"; return; }
  if (etat.P && etat.P.id === id && plan) return;
  fermerEditeur();
  Object.assign(etat, { P, mode: M.modeDe(P), niv: (P.niveaux.find(n => n.e === 0) || P.niveaux[0]).id, sel: null, filtre: null, vue: "plan", feuille: null, aide: null });
  hist.vider();
  etat.sigMurs = {};
  lierPieces(true); // à l'ouverture : les pièces se calent sur les murs
  /* un élément « À créer » n'existe pas encore : c'est un travail (plans faits avant les deux modes) */
  P.elements.forEach(e => { if (e.statut === "a_creer" && e.travaux === undefined) e.travaux = true; });
  racine.innerHTML = `
  <div class="ed">
    <header class="ed-top" id="ed-top"></header>
    <div class="ed-barre" id="ed-barre"></div>
    <div class="ed-scene" id="ed-scene"><div id="hote-plan" class="hote"></div><canvas id="c3d" class="hote" hidden></canvas><div class="ed-clavier" aria-hidden="true">⌨️ <span>Flèches : se déplacer</span> · <b>Z</b> <span>zoomer</span> · <b>S</b> <span>dézoomer</span> · <span>Maj + flèches : tourner</span></div><div id="ed-boite"></div><div id="ed-grp"></div><div id="ed-aide"></div><div id="ed-visite"></div><div id="ed-mini" hidden></div><div id="ed-op"></div><div id="ed-titre"></div><div id="ed-cote"></div></div>
    <nav class="ed-outils" id="ed-outils"></nav>
    <section class="ed-panneau" id="ed-panneau" hidden></section>
  </div>`;
  plan = plan2D($("#hote-plan"), app);
  /* les images du plan et les vignettes des photos */
  Promise.all(Object.values(P.fonds).map(F => urlPhoto(F.photo))).then(() => plan && plan.dessiner());
  rendreChrome();
  requestAnimationFrame(() => plan.cadrer());
  if (P.synchro) setTimeout(verifierSync, 300);
}
/* les pièces définies par les murs : après chaque changement de murs, elles se recalent, se réunissent ou se créent */
function lierPieces(silence = false) {
  const P = etat.P; if (!P) return;
  etat.sigMurs = etat.sigMurs || {};
  const msg = [];
  P.niveaux.forEach(N => {
    const sig = M.signatureMurs(P, N.id);
    if (etat.sigMurs[N.id] === sig) return;
    etat.sigMurs[N.id] = sig;
    const r = M.lierPiecesAuxMurs(P, N.id);
    if (r.creees) msg.push(`${r.creees} nouvelle${r.creees > 1 ? "s" : ""} pièce${r.creees > 1 ? "s" : ""} (espace fermé par les murs)`);
    if (r.fusionnees.length) msg.push(`${r.fusionnees.join(", ")} : réunie${r.fusionnees.length > 1 ? "s" : ""} à la pièce voisine (plus de cloison)`);
  });
  if (msg.length && !silence) info(msg.join(" · "));
}
function fermerEditeur() {
  toutEnregistrer();
  if (v3d) { v3d.detruire(); v3d = null; }
  plan = null;
  etat.P = null;
}
/* curseur de transparence du plan de fond, posé sur le plan */
function rendreOpacite() {
  const d = $("#ed-op"); if (!d) return;
  const avAp = etat.P && etat.mode === "travaux";
  d.classList.toggle("haut", etat.vue === "visite"); // en visite, le joystick est en bas : le curseur monte en haut
  if (!etat.P || (etat.vue !== "plan" && !avAp)) { d.innerHTML = ""; d.dataset.k = ""; return; }
  const F = etat.vue === "plan" && etat.P.fonds[etat.niv];
  const aim = etat.vue === "plan" ? `<button class="aimant ${etat.aimant ? "on" : ""}" data-action="aimant" aria-pressed="${etat.aimant}" title="Aimant">🧲<small>${etat.aimant ? "Aimant" : "Libre"}</small></button>` : "";
  /* curseur Avant ↔ Après : de la maison d'avant à la maison d'après travaux */
  const curseur = avAp ? `<label class="av-ap"><small>Avant</small><input type="range" min="0" max="1" step="0.02" value="${etat.avantApres ?? 0.5}" data-champ="avant-apres" aria-label="De la maison d'avant à la maison d'après"><small>Après</small></label>` : "";
  const cle_ = etat.vue + (F ? "f" : "") + etat.aimant + (avAp ? "a" : "");
  const r = d.querySelector('[data-champ="fond-op"]');
  if (d.dataset.k === cle_) { if (r && F && document.activeElement !== r) r.value = F.op ?? 0.55; return; }
  d.dataset.k = cle_;
  d.innerHTML = aim + (F ? `<label class="op-fond" title="Transparence du plan de fond"><span>🖼️</span><input type="range" min="0" max="1" step="0.05" value="${F.op ?? 0.55}" data-champ="fond-op" aria-label="Transparence du plan de fond"></label>` : "") + curseur;
}
function redessiner() {
  if (!etat.P) return;
  rendreOpacite();
  if (etat.vue === "plan") plan && plan.dessiner();
  else v3d && v3d.construire();
}
let enRemontee = false;
async function changerVue(v, anime = false) {
  /* de la visite au plan : on remonte vers le ciel, et la pièce où l'on était reste choisie */
  if (anime && v === "plan" && etat.vue === "visite" && v3d && !$("#c3d").hidden) {
    if (enRemontee) return;
    enRemontee = true;
    v3d.remonter(ici => {
      enRemontee = false;
      if (etat.vue !== "visite") return;
      const pc = M.pieceEn(etat.P, etat.niv, ici);
      if (pc) etat.sel = pc.id;
      changerVue("plan");
    });
    return;
  }
  /* une pièce choisie puis « Visite » : on arrive dedans en descendant du ciel */
  const choisie = v === "visite" && etat.vue !== "visite" && etat.sel && M.parId(etat.P, etat.sel);
  const piece = choisie && choisie.type === "piece" && choisie.niveau === etat.niv && choisie.geo.pts ? choisie : null;
  if (piece) { etat.sel = null; if (plan) plan.dessiner(); }
  if (v !== "visite") etat.traceV = null;
  if (v !== "plan" && plan && plan.outil.nom !== "choisir") { plan.choisirOutil("choisir"); etat.aide = null; }
  etat.vue = v;
  $("#hote-plan").hidden = v !== "plan";
  $("#c3d").hidden = v === "plan";
  rendreOpacite(); // bouton Aimant (et transparence du fond) : seulement sur le plan
  if (v === "plan") { plan.dessiner(); rendreChrome(); return; }
  rendreChrome();
  if (!three) {
    try { three = await import(`./vendor/three-valou.min.js?v=${V}`); }
    catch (e) { info("La 3D ne peut pas s'ouvrir sur cet appareil."); changerVue("plan"); return; }
  }
  if (!v3d) { v3d = vue3D(three, $("#c3d"), app); v3d.mode = v === "visite" ? "visite" : "orbite"; v3d.construire(); v3d.cadrer(); }
  else { v3d.mode = v === "visite" ? "visite" : "orbite"; v3d.construire(); }
  if (piece && etat.vue === "visite") v3d.plonger(M.centre(piece.geo.pts));
}

/* un menu déroulant (niveaux, métiers) se ferme quand on touche ailleurs */
document.addEventListener("pointerdown", e => { if (etat.menu && !e.target.closest(".menu-puces, .menu-b")) { etat.menu = null; rendreChrome(); } }, true);
/* ---------- haut de l'écran, filtres, outils, panneau ---------- */
function rendreChrome() {
  if (!etat.P) return;
  const P = etat.P, vue = etat.vue;
  $("#ed-top").innerHTML = `
    <a class="ed-ret" href="${P.pro ? "../apercu/#/pro/artisan" : "#/"}" aria-label="${P.pro ? "Retour aux demandes" : "Retour à mes plans"}">‹</a>
    <button class="ed-nom" data-action="renommer-projet">${esc(P.nom)}</button>
    <button class="ed-envoi ${P.synchro ? (sync.statut === "absent" || sync.statut === "hors-ligne" ? "sync-ko" : "sync-on") : ""}" data-action="feuille" data-f="synchro" aria-label="Synchroniser avec un autre appareil" title="Synchroniser avec un autre appareil">🔄</button><span class="ed-hist"><button data-action="annuler" ${hist.peutAnnuler || (plan && plan.dernierPoint) ? "" : "disabled"} aria-label="Annuler">↶</button><button data-action="retablir" ${hist.peutRetablir ? "" : "disabled"} aria-label="Rétablir">↷</button></span>
    ${boutonLangue()}`;
  const niveaux = M.niveauxTries(P).reverse();
  const tr = etat.mode === "travaux";
  $("#ed-barre").innerHTML = `
    <div class="seg mode">${[["maison", "🏠 Ma maison"], ["travaux", "🔨 Travaux"]].map(([k, t]) => `<button class="${etat.mode === k ? "on" : ""}" data-action="mode" data-m="${k}">${t}</button>`).join("")}</div>
    <div class="seg">${[["plan", "Plan"], ["3d", "3D"], ["visite", "Visite"]].map(([k, t]) => `<button class="${vue === k ? "on" : ""}" data-action="vue" data-v="${k}">${t}</button>`).join("")}</div>
    <div class="puces deux">${(() => {
      const N = M.niveauDe(P, etat.niv), m = M.METIERS.find(x => x.id === etat.filtre);
      return `<button class="puce menu-b ${etat.menu === "niveaux" ? "ouvert" : ""}" data-action="menu" data-m="niveaux"><span class="t">🏢 ${esc(N.nom)}${tr ? "" : ` <small class="h-niv">↕ ${nb(N.h)} m</small>`}</span><i>▾</i></button>`
        + (tr ? `<button class="puce menu-b ${etat.filtre ? "filtre" : ""} ${etat.menu === "metiers" ? "ouvert" : ""}" data-action="menu" data-m="metiers"><span class="t">${m ? `${m.ico} ${esc(m.nom)}` : "🧰 Tous les métiers"}</span><i>▾</i></button>` : "");
    })()}</div>
    ${etat.menu === "niveaux" ? `<div class="menu-puces">${niveaux.map(n => `<button class="${n.id === etat.niv ? "on" : ""}" data-action="niveau" data-id="${n.id}"><span>${esc(n.nom)}</span><small>↕ ${nb(n.h)} m</small></button>`).join("")}<hr><button data-action="feuille" data-f="niveaux">⚙️ <span>Réglages du niveau</span></button><button data-action="feuille" data-f="niveaux">＋ <span>Ajouter un étage, un grenier, un sous-sol</span></button></div>` : ""}
    ${etat.menu === "metiers" && tr ? `<div class="menu-puces">${[`<button class="${!etat.filtre ? "on" : ""}" data-action="filtre" data-m=""><span>🧰 Tous les métiers</span></button>`, ...M.METIERS.map(m => `<button class="${etat.filtre === m.id ? "on" : ""}" data-action="filtre" data-m="${m.id}"><span>${m.ico} ${esc(m.nom)}</span></button>`)].join("")}</div>` : ""}`;
  const o = plan ? plan.outil.nom : "choisir";
  const bouton = (act, ico, t, on, extra = "") => `<button class="${on ? "on" : ""}" data-action="${act}" ${extra}><span>${ico}</span><small>${t}</small></button>`;
  const liste = (tr ? bouton("feuille", "📋", "Travaux", etat.feuille === "liste", 'data-f="liste"') : "")
    + (P.pro ? bouton("feuille", "🧾", "Quantités", etat.feuille === "materiaux", 'data-f="materiaux"') : "");
  /* en Travaux : un bouton bien visible pour créer du neuf (escalier, chaudière, fenêtre…), dans toutes les vues */
  const neuf = `<button class="neuf ${etat.feuille === "biblio" ? "on" : ""}" data-action="feuille" data-f="biblio"><span>＋</span><small>Nouveau</small></button>`;
  $("#ed-outils").innerHTML = vue === "plan"
    ? bouton("outil", "👆", "Choisir", o === "choisir", 'data-o="choisir"')
      + (tr ? bouton("outil", "🧱", "Mur à créer", o === "mur", 'data-o="mur-creer"')
        : bouton("outil", "✏️", "Murs", o === "mur", 'data-o="mur"') + bouton("outil", "⬚", "Pièce", o === "piece", 'data-o="piece"'))
      + (tr ? neuf : bouton("feuille", "＋", "Ajouter", etat.feuille === "biblio", 'data-f="biblio"'))
      + (tr ? "" : bouton("feuille", "🖼️", "Photo", etat.feuille === "fond", 'data-f="fond"')) + liste
    : bouton("recentrer", "🎯", "Recentrer", false) + (vue === "3d" ? bouton("tous", "🏢", "Tous les niveaux", v3d && v3d.tous) : bouton("entrer", "🚶", "Au centre", false) + bouton("cloison-v", "🧱", tr ? "Mur à créer" : "Cloison", !!etat.traceV)) + (tr ? neuf : "") + liste;
  $("#ed-visite").innerHTML = vue === "visite" ? `<div class="joy" aria-label="Joystick : avancer, reculer, aller sur le côté"><div class="joy-b"></div></div><p class="pad-t">${etat.traceV ? "Joystick : bouger · glisser l'écran : regarder" : "Joystick : bouger · glisser l'écran : regarder · toucher le sol : y aller"}</p>` : "";
  if (vue !== "visite") { const mp = $("#ed-mini"); if (mp) { mp.hidden = true; mp.innerHTML = ""; } }
  rendreOpacite();
  rendreAide();
  rendreBoite();
  rendrePanneau();
}
/* maçon : le bloc de la cloison en cours (image + nom), qui ouvre le catalogue */
function boutonBloc(id) {
  const m = M.matMur(id);
  return `<button class="btn-2 petit bloc-c" data-action="boite">${m ? `<img src="${vignetteBloc(m)}" alt=""><span>${esc(m.nom)}</span>` : `🧰 <span>Choisir le bloc</span>`} ▾</button>`;
}
/* ---------- maçon : la boîte à outils des matériaux (déroulante, avec recherche) et le bandeau des favoris ---------- */
const matiere = id => M.matMur(id) || M.matSol(id) || M.matAutre(id) || (id === M.PLAFOND_HOURDIS.id ? M.PLAFOND_HOURDIS : null);
const imgMatiere = m => (m.type ? vignetteBloc(m) : m.groupe === "plafond" ? vignetteSol(M.matSol("hourdis")) : m.groupe ? vignetteAutre(m) : vignetteSol(m));
const plafondNeuf = () => ({ ep: M.PLAFOND_HOURDIS.ep, sens: "auto" });
function poserMatiere(id) {
  const P = etat.P, el = M.parId(P, id), mm = M.matMur(etat.matActif), ms = M.matSol(etat.matActif);
  if (!el) return;
  if (el.type === "mur" && mm) { if (el.mat !== mm.id) { app.modifier(() => { el.mat = mm.id; delete el.matL; delete el.matH; }); info(["Mur posé :", mm.nom, "✓"]); } return; }
  if (el.type === "piece" && ms) { if (el.mat !== ms.id) { app.modifier(() => { el.mat = ms.id; delete el.matEp; }); info([el.nom || "Pièce", ":", ms.nom, "✓"]); } return; }
  if (etat.matActif === M.PLAFOND_HOURDIS.id && el.type === "piece") { if (!el.plafondH) { app.modifier(() => { el.plafondH = plafondNeuf(); }); info([el.nom || "Pièce", ":", "plafond fermé en hourdis ✓"]); } return; }
  const au = M.matAutre(etat.matActif), ouv = M.TYPES[el.type] && M.TYPES[el.type].forme === "ouverture";
  if (au && au.groupe === "sousdalle" && el.type === "piece") { if (!(el.sousSol && el.sousSol.sous === au.sous)) { app.modifier(() => { el.sousSol = { sous: au.sous, ep: (el.sousSol && el.sousSol.ep) || au.ep }; }); info([el.nom || "Pièce", ":", au.nom, "✓"]); } return; }
  if (au && au.groupe === "treillis" && el.type === "piece") { if (el.treillis !== au.id) { app.modifier(() => { el.treillis = au.id; }); info([el.nom || "Pièce", ":", au.nom, "✓"]); } return; }
  if (au && au.groupe === "fondation" && el.type === "mur") { if (!el.fond) { app.modifier(() => { el.fond = { l: Math.max(M.FONDATION.l, Math.round(el.geo.ep * 100) + 20), h: M.FONDATION.h, sous: M.FONDATION.sous, sousEp: M.FONDATION.sousEp }; }); info("Fondation posée sous le mur ✓"); } return; }
  if (au && au.groupe === "linteau" && ouv) { if (el.linteau !== au.id) { app.modifier(() => { el.linteau = au.id; }); info([M.nomType(el), ":", au.nom, "✓"]); } return; }
  if (el.type === "mur" || el.type === "piece" || ouv) info(mm || (au && au.groupe === "fondation") ? "Ce matériau va sur un mur : touche un mur." : au && au.groupe === "linteau" ? "Un linteau va sur une porte ou une fenêtre : touche-la." : "Ce matériau va sur un sol : touche une pièce.");
}
/* maçon : les objets choisis d'abord (un, ou plusieurs avec ☑️) reçoivent le matériau touché dans la boîte */
function cibles() {
  if (!etat.P || !etat.P.pro) return [];
  const ids = etat.multi ? etat.multi : etat.sel ? [etat.sel] : [];
  return ids.map(id => M.parId(etat.P, id)).filter(Boolean);
}
const estOuv = el => M.TYPES[el.type] && M.TYPES[el.type].forme === "ouverture";
/* le champ que le matériau remplit, et les objets qui le reçoivent */
function recoit(A, el) {
  if (A.type) return el.type === "mur" ? "mat" : null;
  if (A.groupe === "fondation") return el.type === "mur" ? "fond" : null;
  if (A.groupe === "linteau") return estOuv(el) ? "linteau" : null;
  if (A.groupe === "treillis") return el.type === "piece" ? "treillis" : null;
  if (A.groupe === "sousdalle") return el.type === "piece" ? "sousSol" : null;
  if (A.groupe === "plafond") return el.type === "piece" ? "plafondH" : null;
  return el.type === "piece" ? "mat" : null;
}
const aDeja = (A, el, c) => (c === "fond" ? !!el.fond : c === "plafondH" ? !!el.plafondH : c === "sousSol" ? !!(el.sousSol && el.sousSol.sous === A.sous) : el[c] === A.id);
function appliquerSelection(id) {
  const A = matiere(id), L = cibles().map(el => [el, recoit(A, el)]).filter(([, c]) => c);
  if (!L.length) { info(A.type || A.groupe === "fondation" ? "Ce matériau va sur un mur : choisis un mur." : A.groupe === "linteau" ? "Un linteau va sur une porte ou une fenêtre : choisis-la." : "Ce matériau va sur un sol : choisis une pièce."); return; }
  /* déjà posé partout : on le retire (choisi par erreur) */
  const retirer = L.every(([el, c]) => aDeja(A, el, c));
  app.modifier(Q => L.forEach(([e0, c]) => {
    const el = M.parId(Q, e0.id) || e0;
    if (retirer) { delete el[c]; if (c === "mat") { delete el.matEp; delete el.matL; delete el.matH; } return; }
    if (c === "fond") { if (!el.fond) el.fond = { l: Math.max(M.FONDATION.l, Math.round(el.geo.ep * 100) + 20), h: M.FONDATION.h, sous: M.FONDATION.sous, sousEp: M.FONDATION.sousEp }; return; }
    if (c === "plafondH") { if (!el.plafondH) el.plafondH = plafondNeuf(); return; }
    if (c === "sousSol") { el.sousSol = { sous: A.sous, ep: (el.sousSol && el.sousSol.ep) || A.ep }; return; }
    if (c === "mat" && el.mat !== A.id) { delete el.matL; delete el.matH; delete el.matEp; }
    el[c] = A.id;
  }));
  const n = L.length, quoi = A.type || A.groupe === "fondation" ? (n > 1 ? "murs" : "mur") : A.groupe === "linteau" ? (n > 1 ? "ouvertures" : "ouverture") : (n > 1 ? "pièces" : "pièce");
  info(retirer ? [A.nom, ":", "retiré"] : [A.nom, ":", `posé sur ${n} ${quoi} ✓`]);
  rendreBoite(); rendrePanneau();
}
/* les groupes d'objets du maçon (ex. « Dalle du rez ») : P.groupes = [{ id, nom, ids }] */
const groupesVivants = P => (P.groupes || []).map(g => ({ ...g, ids: g.ids.filter(id => M.parId(P, id)) })).filter(g => g.ids.length);
function nomObjet(el) {
  if (!el) return "";
  if (el.type === "piece") return `${el.nom || "Pièce"} (${nb(M.surfaceSolMat(etat.P, el))} m²)`;
  if (el.type === "mur") return `Mur ${nb(M.longueur(el))} m`;
  return `${M.nomType(el)} ${Math.round((el.geo.l || 0) * 100)} cm`;
}
function idsDuGroupe(gk) {
  const P = etat.P, GR = groupesVivants(P);
  if (gk === "*") return null;
  if (gk.startsWith("o:")) return new Set([gk.slice(2)]);
  if (gk === "hors") { const d = new Set(GR.flatMap(g => g.ids)); return new Set(P.elements.filter(e => !d.has(e.id)).map(e => e.id)); }
  const g = GR.find(x => x.id === gk); return g ? new Set(g.ids) : new Set();
}
/* le résumé de la sélection : surfaces au sol, murs, ouvertures */
function resumeSelection() {
  const L = cibles(), pcs = L.filter(e => e.type === "piece"), murs = L.filter(e => e.type === "mur"), ouv = L.filter(estOuv);
  const r = [];
  if (pcs.length) { const s = pcs.reduce((t, e) => t + M.surfaceSol(etat.P, e), 0), sm = pcs.reduce((t, e) => t + M.surfaceAvecMurs(e), 0); r.push(`<b>${pcs.length} pièce${pcs.length > 1 ? "s" : ""}</b> · ${nb(s)} m² <span>au sol</span>${sm - s > 0.05 ? ` · ${nb(sm)} m² <span>jusqu'au milieu des murs</span>` : ""}`); }
  if (murs.length) r.push(`<b>${murs.length} mur${murs.length > 1 ? "s" : ""}</b> · ${nb(murs.reduce((t, e) => t + M.longueur(e), 0))} m · ${nb(murs.reduce((t, e) => t + M.surfaceMaconnerie(etat.P, e), 0))} m² <span>de mur</span>`);
  if (ouv.length) r.push(`<b>${ouv.length} <span>porte${ouv.length > 1 ? "s" : ""} ou fenêtre${ouv.length > 1 ? "s" : ""}</span></b>`);
  return { r, pcs };
}
function listeBoite() {
  const q = sansAccent(etat.cherche).trim(), F = favoris();
  const C = cibles(), pose = m => { const L = C.map(el => [el, recoit(m, el)]).filter(([, c]) => c); return L.length && L.every(([el, c]) => aDeja(m, el, c)); };
  const ligne = m => `<div class="bx-l ${etat.matActif === m.id || (C.length && pose(m)) ? "on" : ""}"><button class="bx-c" data-action="mat-actif" data-v="${m.id}"><img src="${imgMatiere(m)}" alt=""><span><b>${esc(m.nom)}</b><small>${m.type ? `${String(m.L).replace(".", ",")} × ${String(m.H).replace(".", ",")} cm` : m.groupe === "treillis" ? "<span>dans un sol</span>" : m.groupe === "linteau" ? "<span>sur une porte ou une fenêtre</span>" : m.groupe === "fondation" ? "<span>sous un mur</span>" : m.groupe === "sousdalle" ? `<span>sous la dalle d'une pièce</span> · ${m.ep} cm` : m.groupe === "plafond" ? "<span>ferme le dessus d'une pièce</span>" : `${m.ep} cm`}</small></span></button><button class="mat-fav ${F.includes(m.id) ? "on" : ""}" data-action="mat-fav" data-v="${m.id}" aria-label="Favori">${F.includes(m.id) ? "★" : "☆"}</button></div>`;
  const tous = [...M.MAT_MURS, ...M.MAT_SOLS, M.PLAFOND_HOURDIS, ...M.SOUS_DALLE, ...M.TREILLIS, M.FONDATION, ...M.LINTEAUX];
  if (q) { const mots = q.split(/\s+/), L = tous.filter(m => { const t = sansAccent(`${m.nom} ${m.type ? M.typeBloc(m.type).nom + " " + Math.round(m.ep * 100) + " " + m.liant : m.groupe === "treillis" ? "armature fer sol dalle" : m.groupe === "linteau" ? "porte fenetre ouverture" : m.groupe === "fondation" ? "semelle gravier beton" : m.groupe === "sousdalle" ? "sous dalle couche sol empierrement" : m.groupe === "plafond" ? "plafond fermer dessus plancher etage hourdis" : "sol dalle"} ${m.id}`); return mots.every(w => t.includes(w)); }); return L.length ? L.map(ligne).join("") : `<p class="mu petit"><span>Aucun matériau ne correspond.</span></p>`; }
  const groupe = (cle, t, L) => `<details class="bx-g" ${etat.boiteOuvert === cle ? "open" : ""} data-bx="${cle}"><summary>${t} <small>${L.length}</small></summary>${L.map(ligne).join("")}</details>`;
  const favs = F.map(matiere).filter(Boolean);
  return (favs.length ? groupe("fav", "⭐ <span>Mes favoris</span>", favs) : "")
    + M.TYPES_BLOCS.map(T => groupe(T.id, `<img src="${vignetteBloc(M.matMur(`${T.id}-${T.eps[Math.min(1, T.eps.length - 1)]}`))}" alt=""> <span>${esc(T.nom)}</span>`, M.MAT_MURS.filter(m => m.type === T.id))).join("")
    + groupe("sols", "🟫 <span>Sols</span>", M.MAT_SOLS)
    + groupe("plafonds", "🔝 <span>Plafonds</span>", [M.PLAFOND_HOURDIS])
    + groupe("sousdalle", `<img src="${vignetteAutre(M.SOUS_DALLE[0])}" alt=""> <span>Sous la dalle</span>`, M.SOUS_DALLE)
    + groupe("treillis", `<img src="${vignetteAutre(M.TREILLIS[1])}" alt=""> <span>Treillis</span>`, M.TREILLIS)
    + groupe("fondations", `<img src="${vignetteAutre(M.FONDATION)}" alt=""> <span>Fondations</span>`, [M.FONDATION])
    + groupe("linteaux", `<img src="${vignetteAutre(M.LINTEAUX[0])}" alt=""> <span>Linteaux</span>`, M.LINTEAUX);
}
function rendreBoite() {
  rendreSelGroupe();
  const h = $("#ed-boite"), sc = $("#ed-scene");
  if (!h) return;
  const on = etat.P && etat.P.pro && etat.vue !== "visite";
  if (sc) sc.classList.toggle("avec-boite", !!on);
  if (!on) { h.innerHTML = ""; return; }
  const A = matiere(etat.matActif), favs = favoris().map(matiere).filter(Boolean);
  h.innerHTML = `<div class="bx-bandeau">
      <button class="bx-btn ${etat.boite ? "on" : ""}" data-action="boite">🧰 <span>Boîte à outils</span> ${etat.boite ? "▴" : "▾"}</button>
      ${A ? `<span class="bx-actif"><img src="${imgMatiere(A)}" alt=""><b>${esc(A.nom)}</b><button data-action="mat-actif" data-v="" aria-label="Ne plus poser ce matériau">✕</button></span>` : ""}
      <div class="bx-favs">${favs.length ? favs.map(m => `<button class="${etat.matActif === m.id ? "on" : ""}" data-action="mat-actif" data-v="${m.id}"><img src="${imgMatiere(m)}" alt=""><span>${esc(m.nom)}</span></button>`).join("") : `<small class="mu">⭐ <span>Tes favoris s'afficheront ici.</span></small>`}</div>
    </div>
    ${etat.boite ? `<div class="bx-boite">${cibles().length ? `${etat.grpEdit ? `<div class="grp-nom"><b>📁</b><input id="grp-nom" placeholder="Nom du groupe : ex. Dalle du rez" value="${esc(etat.grpNom || "")}" autocomplete="off" aria-label="Nom du groupe"><button class="btn-1 petit" data-action="grp-valider">✓ <span>Terminé</span></button><small class="mu grp-ajout">👆 <span>Touche un objet sur le plan pour l'ajouter au groupe ou l'en retirer.</span></small></div>` : ""}<p class="bx-sel">☑️ <span>Pour ta sélection</span> : ${resumeSelection().r.join(" · ")}${(() => { const pcs = resumeSelection().pcs; if (!pcs.length) return "<br>";
      const sols = [...new Set(pcs.map(e => M.matSol(e.mat)).filter(Boolean))], sd = pcs.filter(e => e.sousSol), epS = e => (+e.matEp > 0 ? +e.matEp : M.matSol(e.mat).ep);
      return `<label class="bx-murs"><input type="checkbox" data-action="sol-murs" ${pcs.every(e => e.solMurs) ? "checked" : ""}> <span>Compter le sol jusqu'au milieu des murs</span></label>`
        + sols.map(ms => { const L = pcs.filter(e => e.mat === ms.id); return `<span class="bx-ep"><b>${esc(ms.nom)}</b> ${M.EPS_SOLS[ms.id].map(v => `<button data-action="ep-sel" data-m="${ms.id}" data-v="${v}" class="${L.every(e => epS(e) === v) ? "on" : ""}">${v} cm</button>`).join("")}</span>`; }).join("")
        + (pcs.some(e => e.mat === "hourdis") ? `<span class="bx-ep"><b>🧭 <span>Sens des hourdis</span></b> ${M.SENS_HOURDIS.map(([v, t]) => `<button data-action="sens-h-sel" data-v="${v}" class="${pcs.filter(e => e.mat === "hourdis").every(e => (e.sensHourdis || "auto") === v) ? "on" : ""}">${esc(t)}</button>`).join("")}</span>` : "")
        + (pcs.some(e => e.plafondH) ? `<span class="bx-ep"><b>🔝 <span>Sens des hourdis du plafond</span></b> ${M.SENS_HOURDIS.map(([v, t]) => `<button data-action="plaf-sens-sel" data-v="${v}" class="${pcs.filter(e => e.plafondH).every(e => (e.plafondH.sens || "auto") === v) ? "on" : ""}">${esc(t)}</button>`).join("")}</span>` : "")
        + (sd.length ? `<span class="bx-ep"><b><span>Sous la dalle</span></b> ${M.EPS_SOUS.map(v => `<button data-action="sous-ep-sel" data-v="${v}" class="${sd.every(e => e.sousSol.ep === v) ? "on" : ""}">${v} cm</button>`).join("")}</span>` : ""); })()}<small class="mu"><span>Touche un ou plusieurs matériaux : ils se posent tout de suite. Touche-le encore pour le retirer.</span></small></p>` : ""}<input id="mat-cherche" type="search" placeholder="Rechercher : béton 14, brique, hourdis…" value="${esc(etat.cherche || "")}" autocomplete="off"><div id="bx-liste">${listeBoite()}</div><p class="mu petit">${cibles().length ? "" : `<span>Choisis d'abord un objet (Maj + clic ou appui long pour en ajouter d'autres), puis touche les matériaux. Ou choisis un matériau, puis touche un mur ou une pièce.</span> `}☆ <span>= favori.</span></p></div>` : ""}`;
}
/* le compteur de la sélection, en avant-plan : Valider, puis nommer le groupe */
function rendreSelGroupe() {
  const h = $("#ed-grp");
  if (!h) return;
  const N = etat.multi ? etat.multi.length : 0;
  if (etat.P && etat.P.pro && etat.grpEdit && !etat.boite && etat.vue !== "visite") {
    h.innerHTML = `<div class="grp-pop"><div class="grp-ligne"><span class="grp-n">${N}</span><b>📁 ${esc(etat.grpNom || "")}</b></div><small>👆 <span>Touche un objet sur le plan pour l'ajouter au groupe ou l'en retirer.</span></small><div class="grp-pop-b"><button class="btn-2" data-action="boite-sel">🧰 <span>Matériaux</span></button><button class="btn-1" data-action="grp-valider">✓ <span>Terminé</span></button></div></div>`;
    return;
  }
  if (!(etat.P && etat.P.pro && N && !etat.grpEdit && etat.vue !== "visite")) { h.innerHTML = ""; return; }
  if (etat.nommer) {
    h.innerHTML = `<div class="grp-pop"><b>📁 <span>Nom du groupe</span></b><small class="mu">${N} objet${N > 1 ? "s" : ""}</small><input id="grp-nom" placeholder="ex. Dalle du rez" value="${esc(etat.grpNom || "")}" autocomplete="off" aria-label="Nom du groupe"><div class="grp-pop-b"><button class="btn-2" data-action="grp-retour">↩</button><button class="btn-1" data-action="grp-creer">✓ <span>OK, choisir les matériaux</span></button></div></div>`;
    setTimeout(() => { const i = $("#grp-nom"); if (i) i.focus({ preventScroll: true }); }, 30);
    return;
  }
  const { r } = resumeSelection();
  h.innerHTML = `<div class="grp-pop"><div class="grp-ligne"><span class="grp-n">${N}</span><b>${N > 1 ? "objets sélectionnés" : "objet sélectionné"}</b></div>${r.length ? `<small>${r.join("<br>")}</small>` : ""}<div class="grp-pop-b"><button class="btn-2" data-action="sel-vider" aria-label="Annuler la sélection">✕</button><button class="btn-1" data-action="grp-nommer">✓ <span>Valider</span></button></div><small class="mu">${matchMedia("(pointer: fine)").matches ? "<span>Maj + clic : ajouter ou retirer un objet</span>" : "<span>Appui long : ajouter ou retirer un objet</span>"}</small></div>`;
}
/* la bande d'aide de l'outil en cours */
function rendreAide() {
  const h = $("#ed-aide");
  if (!h) return;
  const o = plan && etat.vue === "plan" ? plan.outil : { nom: "choisir" }, n = o.nom;
  const fin = `<button class="btn-1 petit" data-action="terminer">Terminer</button>`;
  let t = "";
  if (etat.vue === "visite" && etat.traceV) {
    const L = etat.traceV.pts;
    t = `<p><b>${etat.mode === "travaux" ? "Mur à créer" : "Cloison"}</b> — ${L.length ? "touche le sol au coin suivant : le mur se trace depuis le dernier point (piquet orange)." : "touche le sol là où la cloison commence."} <span class="mu">Joystick pour bouger, glisse l'écran pour regarder.</span></p>
      <div class="aide-l">${L.length ? `<button class="btn-2 petit" data-action="annuler-point">↶ Point</button>` : ""}${etat.P.pro ? boutonBloc(etat.traceV.mat) : `<select id="ep-mur-v" aria-label="Épaisseur du mur">${[0.07, 0.1, 0.15, 0.2, 0.3].map(v => `<option value="${v}" ${Math.abs(etat.traceV.ep - v) < 0.001 ? "selected" : ""}>${Math.round(v * 100)} cm</option>`).join("")}</select>`}<button class="btn-1 petit" data-action="cloison-v">Terminer</button></div>`;
    h.innerHTML = `<div class="aide">${t}</div>`;
    return;
  }
  if (etat.multi && etat.P.pro) { h.innerHTML = ""; return; }
  if (etat.multi) {
    const N = etat.multi.length, autres = etat.P.niveaux.filter(x => x.id !== etat.niv);
    t = etat.multiCopie
      ? `<p><b>Copier ${N} élément${N > 1 ? "s" : ""} vers :</b> <span class="mu">au même endroit</span></p><div class="aide-l multi">${autres.map(x => `<button class="btn-1 petit" data-action="multi-vers" data-id="${x.id}">${esc(x.nom)}</button>`).join("")}<button class="btn-2 petit" data-action="multi-copier" aria-label="Retour">↩</button></div>`
      : etat.P.pro ? (() => { const { r, pcs } = resumeSelection(), tous = pcs.length && pcs.every(e => e.solMurs); void r; void tous; const s = pcs.reduce((t, e) => t + M.surfaceSolMat(etat.P, e), 0); return `<p><b>${N} choisi${N > 1 ? "s" : ""}</b>${pcs.length ? ` · ${nb(s)} m² <span>au sol</span>` : ""} · <span>touche pour ajouter ou retirer</span></p><div class="aide-l multi">${N ? `<button class="btn-1 petit" data-action="boite-sel">🧰 <span>Matériaux</span></button>` : ""}<button class="btn-2 petit" data-action="multi-tout">☑️ Tout</button><button class="btn-2 petit" data-action="multi-fin">✓ Fini</button></div>`; })()
      : `<p><b>${N} choisi${N > 1 ? "s" : ""}</b> · <span>touche pour ajouter ou retirer</span></p><div class="aide-l multi"><button class="btn-2 petit" data-action="multi-tout">☑️ Tout</button>${N && autres.length ? `<button class="btn-1 petit" data-action="multi-copier">📋 Copier</button>` : ""}${N ? `<button class="btn-2 petit rouge" data-action="multi-suppr" aria-label="Supprimer">🗑️</button>` : ""}<button class="btn-2 petit" data-action="multi-fin">✓ Fini</button></div>`;
    h.innerHTML = `<div class="aide">${t}</div>`;
    return;
  }
  if (n === "mur") {
    const dp = plan.dernierPoint;
    t = `<p>${o.statut === "a_creer" ? "<b>Mur à créer</b> — " : ""}${dp ? "Touche et glisse jusqu'au coin suivant. Le mur part du dernier point." : "Touche et glisse d'un coin à l'autre pour tracer un mur."} <span id="aide-lg" class="lg"></span></p>
      <div class="aide-l">${dp ? `<label class="champ-m"><input id="lg-suiv" inputmode="decimal" placeholder="Longueur"><span>m</span></label><span class="dirs">${[["0", "→"], ["90", "↑"], ["180", "←"], ["270", "↓"]].map(([d, f]) => `<button data-action="lg-dir" data-d="${d}" aria-label="Mur dans cette direction">${f}</button>`).join("")}</span><button class="btn-2 petit" data-action="annuler-point">↶ Point</button>` : ""}
      ${etat.P.pro ? boutonBloc(o.mat) : `<select id="ep-mur" aria-label="Épaisseur du mur">${[0.07, 0.1, 0.15, 0.2, 0.3, 0.4].map(v => `<option value="${v}" ${Math.abs((o.ep || 0.1) - v) < 0.001 ? "selected" : ""}>${Math.round(v * 100)} cm</option>`).join("")}</select>`}${fin}</div>`;
  } else if (n === "piece") {
    const C = plan.coinsPiece, ok = C.length >= 3;
    t = `<p>${C.length ? `<b>${C.length} coin${C.length > 1 ? "s" : ""}</b>${ok ? ` · <b>${nb(Math.round(M.aire(C) * 100) / 100)} m²</b>` : ""}. ` : ""}${ok ? "Touche <b>✓ Valider</b> pour fermer la pièce, ou continue à poser des coins." : "Touche l'intérieur d'un espace fermé par des murs : la pièce se crée toute seule. Ou touche chaque coin."}</p><div class="aide-l">${plan.dernierPoint ? `<button class="btn-2 petit" data-action="annuler-point">↶ Coin</button>` : ""}${ok ? `<button class="btn-1 petit valider" data-action="valider-piece">✓ Valider la pièce</button>` : ""}<button class="btn-2 petit" data-action="terminer">Fermer l'outil</button></div><div class="aide-l"><button class="petit ${plan.outil.exterieur ? "" : "on"}" data-action="piece-sorte" data-x="0">🏠 Intérieur</button><button class="petit ${plan.outil.exterieur ? "on" : ""}" data-action="piece-sorte" data-x="1">🌳 Extérieur</button></div>`;
  }
  else if (n === "escalier") t = `<p>Touche le bas de l'escalier puis le haut (ou glisse de l'un à l'autre).</p><div class="aide-l">${fin}</div>`;
  else if (n === "echelle") t = `<p><b>Mise à l'échelle</b> — touche les deux bouts d'une longueur que tu connais (par exemple un mur de 4,20 m), puis entre sa vraie longueur.</p><div class="aide-l">${fin}</div>`;
  else if (n === "poser") t = `<p>Touche le plan pour poser : <b>${esc(M.TYPES[o.type].nom)}</b>${M.TYPES[o.type].forme === "ouverture" ? " (sur un mur)" : M.TYPES[o.type].mural ? " (il se colle au mur le plus proche)" : ""}. ${compte ? `${compte} posé${compte > 1 ? "s" : ""}.` : ""}</p><div class="aide-l">${fin}</div>`;
  else if (n === "choisirMur") t = `<p>${o.action === "couper" ? "<b>Couper</b> — touche le mur à l'endroit où il faut le couper." : `Touche le mur ${o.action === "abattre" ? "à abattre" : "à replafonner, du côté de la face concernée"}.`}</p><div class="aide-l">${fin}</div>`;
  else if (n === "choisirPiece") t = `<p>Touche la pièce dont le plafond est à refaire.</p><div class="aide-l">${fin}</div>`;
  else if (etat.vue === "plan" && M.niveauSource(etat.P, etat.niv)) t = `<p><b>Niveau vide.</b> <span>Reprends le tour des murs extérieurs de la maison, puis dessine les cloisons.</span></p><div class="aide-l"><button class="btn-1 petit" data-action="remplir-niveau">🧱 Reprendre les murs extérieurs</button></div>`;
  else if (etat.vue === "plan" && etat.mode === "travaux" && !M.duNiveau(etat.P, etat.niv).length) t = `<p><b>Niveau vide.</b> <span>S'il existe déjà, dessine-le dans <b>🏠 Ma maison</b>. S'il est à construire, trace ses murs avec <b>🧱 Mur à créer</b> et ses pièces avec <b>＋ Nouveau → Pièce</b>.</span></p>`;
  else if (etat.vue === "plan" && !M.duNiveau(etat.P, etat.niv).length && !etat.P.fonds[etat.niv]) t = `<p><b>Pour commencer</b> : touche 🖼️ Photo pour faire lire ton plan automatiquement (photo ou PDF), ou trace les murs toi-même (✏️).</p>`;
  h.innerHTML = t ? `<div class="aide">${t}</div>` : "";
}

/* ---------- le panneau de l'élément choisi ---------- */
const puceStatut = (s, on, act, extra = "") => `<button class="st ${on ? "on" : ""}" style="--c:${s.c}" data-action="${act}" data-s="${s.id}" ${extra}><i>${s.ico}</i>${esc(s.nom)}</button>`;
const champ = (lab, id, val, unite, extra = "") => `<label class="champ"><span>${lab}</span><span class="champ-m"><input id="${id}" data-champ="${id}" inputmode="decimal" value="${esc(val)}" ${extra}><span>${unite}</span></span></label>`;
/* marches, palier et matériaux d'un escalier */
function champsMarches(el) {
  const P = etat.P, pr = M.profilEscalier(P, el), nv = (el.geo.via || []).length;
  const choix = (id, val, opts) => `<label class="champ"><span>${id === "mat" ? "Marches en" : id === "matPalier" ? "Sol du palier" : "Palier"}</span><select data-champ="${id}">${opts.map(([v, t]) => `<option value="${v}" ${String(val) === String(v) ? "selected" : ""}>${esc(t)}</option>`).join("")}</select></label>`;
  let c = `<div class="champs">${champ("Marches", "marches", pr.n, "", 'inputmode="numeric"')}${choix("mat", pr.mat, M.MATERIAUX)}`;
  if (nv) c += choix("palier", pr.palier ? pr.palier.i : "", [["", "Pas de palier"], ...el.geo.via.map((q, i) => [i, nv > 1 ? `Au ${i + 1}${i ? "e" : "er"} quart tournant` : "Au quart tournant"])]);
  if (pr.palier) c += champ("Marches pour monter au palier", "marchesPalier", pr.palier.nP, "", 'inputmode="numeric"') + choix("matPalier", pr.palier.mat, M.MATERIAUX);
  c += `</div>`;
  c += `<p class="mu petit">${pr.n} <span>marches de</span> ${Math.round(pr.mont * 100)} cm${pr.palier ? ` · <span>palier à</span> ${nb(pr.palier.z)} m, <span>puis</span> ${pr.n - pr.palier.nP} <span>marches</span>` : ""}.</p>`;
  if (!nv) c += `<p class="mu petit"><span>Pour un palier, ajoute d'abord un quart tournant (↱).</span></p>`;
  else if (pr.palier) c += `<p class="mu petit">🚽 <span>Une pièce sur le palier (un WC) : touche la pièce, puis 🟫 Sur palier.</span></p>`;
  return c;
}
/* l'élément choisi : une barre d'icônes fine sur le côté ; les réglages s'ouvrent dans une petite carte, et « ⋯ » ouvre tout */
/* garder la position de défilement quand le panneau se redessine (ex. après ✕ dans la liste) */
let clePanneau = null;
function rendrePanneau() {
  const h = $("#ed-panneau");
  const cle = `${etat.feuille || ""}|${etat.sel || ""}|${etat.detail ? 1 : 0}|${etat.mini || ""}`, garde = h && cle === clePanneau;
  const pos = garde ? [h.scrollTop, ...[...h.querySelectorAll(".pn-c")].map(x => x.scrollTop)] : null;
  const ouverts = garde ? [...h.querySelectorAll("details")].map(d => d.open) : null;
  rendrePanneau0();
  clePanneau = cle;
  if (ouverts) h.querySelectorAll("details").forEach((d, i) => { if (ouverts[i] != null) d.open = ouverts[i]; });
  if (pos && h) { h.scrollTop = pos[0]; h.querySelectorAll(".pn-c").forEach((x, i) => { if (pos[i + 1] != null) x.scrollTop = pos[i + 1]; }); }
}
function rendrePanneau0() {
  const h = $("#ed-panneau"), cote = $("#ed-cote"), ti = $("#ed-titre");
  if (!h) return;
  const P = etat.P, el = etat.sel && M.parId(P, etat.sel);
  const barre = el && !etat.feuille && !etat.detail;
  if (cote) { cote.innerHTML = barre ? barreCote(el) : ""; cote.hidden = !barre; }
  if (ti) { ti.innerHTML = el && !etat.feuille && !etat.detail ? titreEl(el) : ""; ti.hidden = !ti.innerHTML; }
  if (etat.feuille) { h.hidden = false; h.className = "ed-panneau feuille"; h.innerHTML = feuille(etat.feuille); return; }
  if (!el) { h.hidden = true; h.innerHTML = ""; return; }
  if (!etat.detail) {
    const m = etat.mini && miniCarte(el, etat.mini);
    h.hidden = !m; h.className = "ed-panneau mini"; h.innerHTML = m || "";
    return;
  }
  panneauComplet(h, P, el);
}
function titreEl(el) {
  const T = M.TYPES[el.type], f = T.forme;
  const mesure = f === "mur" ? `${nb(M.longueur(el))} m` : f === "piece" ? `${nb(M.surfaceSol(etat.P, el))} m²` : f === "escalier" ? `${nb(M.longueurLigne(M.ligneEscalier(el)))} m` : f === "ouverture" ? `${Math.round(el.geo.l * 100)} cm` : "";
  const st = etat.mode === "travaux" && el.statut !== "existant" ? M.statut(el.statut) : null;
  const av = el.remplace && M.parId(etat.P, el.remplace);
  const sous = etat.mode === "travaux" && (av || el.note) ? `<div class="note-el" style="--c:${st ? st.c : "#022250"}">${av ? `<small>⇄ <span>À la place de :</span> ${esc(M.nomType(av).toLowerCase())}</small>` : ""}${el.note ? `<p>📝 ${esc(el.note)}</p>` : ""}</div>` : "";
  return `<div class="titre-el"><span>${T.ico}</span><b>${f === "piece" ? (etat.mode === "travaux" && el.nomApres ? `<span>${esc(el.nom)}</span> → <span>${esc(el.nomApres)}</span>` : esc(el.nom)) : esc(M.nomType(el))}</b>${mesure ? `<small>${mesure}</small>` : ""}${st ? `<i style="--c:${st.c}">${st.ico}</i>` : ""}<button data-action="fermer" aria-label="Fermer">✕</button></div>${sous}`;
}
function barreCote(el) {
  const T = M.TYPES[el.type], f = T.forme, tr = etat.mode === "travaux", mod = app.modifiable(el), P = etat.P;
  const B = (act, ico, t, extra = "", cls = "") => `<button class="${cls}" data-action="${act}" ${extra}><span>${ico}</span><small>${t}</small></button>`;
  let h = "";
  if (tr && f !== "piece") h += M.STATUTS.map(s => `<button class="st-c ${el.statut === s.id ? "on" : ""}" style="--c:${s.c}" data-action="statut" data-s="${s.id}"><span>${s.ico}</span><small>${esc(s.court || s.nom)}</small></button>`).join("") + `<hr>`;
  if (mod) {
    if (f === "piece") { h += B("mini", "✏️", "Nom", 'data-m="nom"', etat.mini === "nom" ? "on" : ""); if (el.aVerifier) h += B("verifie", "✅", "C'est bon"); if (M.paliersDu(P, el.niveau).length) h += B("sur-palier", "🟫", "Sur palier", "", el.geo.surPalier ? "on" : ""); }
    else h += B("mini", "📏", f === "point" ? "Nombre" : "Mesures", 'data-m="mesures"', etat.mini === "mesures" ? "on" : "");
    if (f === "mur") { h += B("couper", "✂️", "Couper"); if (!tr && M.mursDoubles(P, el.niveau).some(([a, b]) => a === el.id || b === el.id)) h += B("fusion-mur", "⇉", "1 cloison", "", "or"); }
    if (f === "escalier") { h += B("mini", "🪜", "Marches", 'data-m="marches"', etat.mini === "marches" ? "on" : ""); h += B("tournant", "↱", "Tournant", 'data-d="1"'); if ((el.geo.via || []).length) h += B("tournant", "↩", "Retirer", 'data-d="-1"'); h += B("inverser-escalier", "⇅", "Sens"); }
    else if (f === "ouverture") { if (el.type !== "baie") h += B("pivoter", "⇅", "Sens", 'data-a="0"'); if (/^porte(_entree)?$/.test(el.type)) h += B("miroir", "⇆", "Miroir"); }
    else if (f !== "piece") h += B("pivoter", "⟲", "90°", 'data-a="90"');
    h += B("dupliquer", "⧉", "Copier") + B("multi", "☑️", "Plusieurs") + B("supprimer", "🗑️", "Suppr.", "", "rouge");
  }
  if (tr && f === "piece" && !mod && !el.verrou) h += B("mini", "✏️", "Nom après", 'data-m="nom"', (etat.mini === "nom" ? "on " : "") + (el.nomApres ? "a" : ""));
  if (tr && f === "ouverture" && !el.travaux) h += B("mini", "🔁", "Remplacer", 'data-m="remplacer"', etat.mini === "remplacer" ? "on" : "");
  if (tr) h += B("mini", "📝", "Note", 'data-m="note"', (etat.mini === "note" ? "on " : "") + (el.note ? "a" : ""));
  if (P.pro && (f === "mur" || f === "piece")) h += B("mini", "🧱", "Matériau", 'data-m="mat"', (etat.mini === "mat" ? "on " : "") + (el.mat || el.fond || el.treillis || el.sousSol ? "a" : ""));
  if (P.pro && f === "ouverture") h += B("mini", "▬", "Linteau", 'data-m="linteau"', (etat.mini === "linteau" ? "on " : "") + (el.linteau ? "a" : ""));
  h += `<label class="${(el.photos || []).length ? "a" : ""}"><span>📷</span><small>Photo${(el.photos || []).length ? ` (${el.photos.length})` : ""}</small><input type="file" accept="image/*" capture="environment" data-photo-el hidden></label>`;
  h += B("detail", "⋯", "Plus");
  return h;
}
const TYPES_PIECE = ["Chambre", "Salle de bain", "WC", "Bureau", "Dressing", "Grenier", "Living", "Cuisine", "Salle à manger", "Hall", "Buanderie", "Cave", "Garage"];
function miniCarte(el, k) {
  const T = M.TYPES[el.type], f = T.forme, P = etat.P;
  const x = `<button class="pn-x" data-action="mini-x" aria-label="Fermer">✕</button>`;
  let c = "", t = "";
  if (k === "nom" && etat.mode === "travaux" && !el.travaux) {
    const n = el.nomApres || el.nom;
    t = "Nom après travaux";
    c = `<p class="mu petit"><span>Aujourd'hui :</span> <b>${esc(el.nom)}</b></p><input id="p-nom" data-champ="nomApres" class="nom-in" value="${esc(n)}" aria-label="Nom après travaux"><div class="types-piece">${TYPES_PIECE.map(x => `<button data-action="nom-apres" data-n="${esc(x)}" class="${n === x ? "on" : ""}">${esc(x)}</button>`).join("")}</div>${el.nomApres ? `<div class="actions"><button class="btn-2" data-action="nom-apres" data-n="">↩ <span>Garder le nom</span> « ${esc(el.nom)} »</button></div>` : ""}`;
  }
  else if (k === "nom") { t = "Nom de la pièce"; c = `<input id="p-nom" data-champ="nom" class="nom-in" value="${esc(el.nom)}" aria-label="Nom de la pièce"><div class="types-piece">${TYPES_PIECE.map(n => `<button data-action="nom-piece" data-n="${esc(n)}" class="${el.nom === n ? "on" : ""}">${esc(n)}</button>`).join("")}</div><p class="mu petit">🌳 <span>Dehors</span></p><div class="types-piece ext">${M.PIECES_EXT.map(n => `<button data-action="nom-piece" data-n="${esc(n)}" class="${el.nom === n ? "on" : ""}">${esc(n)}</button>`).join("")}</div>`; }
  else if (k === "marches" && f === "escalier") { t = "Marches et palier"; c = champsMarches(el); }
  else if (k === "remplacer" && f === "ouverture") { t = `Remplacer ${M.nomType(el).toLowerCase()} par…`; c = `<div class="choix-remp">${["porte", "porte_fenetre", "fenetre", "porte_entree", "porte_garage", "baie"].filter(x => x !== el.type).map(x => `<button data-action="remplacer" data-t="${x}"><span>${M.TYPES[x].ico}</span>${esc(M.TYPES[x].nom)}</button>`).join("")}</div>`; }
  else if (k === "mat" && (f === "mur" || f === "piece")) {
    const ms = f === "piece" && M.matSol(el.mat), mm = f === "mur" && M.matMur(el.mat, el);
    t = f === "mur" ? "Matériau du mur" : "Sol de la pièce";
    const cur = mm || ms;
    c = (cur ? `<div class="mat-cur"><img src="${mm ? vignetteBloc(mm) : vignetteSol(ms)}" alt=""><b>${esc(cur.nom)}</b></div>` : `<p class="mu"><span>Aucun matériau.</span> <span>Ouvre la boîte à outils 🧰 en haut du plan, choisis un matériau, puis touche ce mur ou cette pièce.</span></p>`)
      + `<div class="actions"><button class="btn-2" data-action="boite">🧰 <span>Boîte à outils</span></button></div>`
      + (mm ? `<p class="mat-h"><span>Format du bloc</span> <small class="mu">(${esc(M.typeBloc(mm.type).nom)} : ${String(M.typeBloc(mm.type).L).replace(".", ",")} × ${String(M.typeBloc(mm.type).H).replace(".", ",")} cm)</small></p><div class="champs">${champ("Longueur", "matL", String(mm.L).replace(".", ","), "cm")}${champ("Hauteur", "matH", String(mm.H).replace(".", ","), "cm")}</div>`
        + (Math.abs(mm.ep - el.geo.ep) > 0.005 ? `<div class="actions"><button class="btn-2" data-action="mat-ep">📏 <span>Mettre le mur à l'épaisseur du bloc</span> (${Math.round(el.geo.ep * 100)} → ${String(Math.round(mm.ep * 1000) / 10).replace(".", ",")} cm)</button></div>` : "") : "")
      + (f === "mur" ? (() => { const [hA, hB] = M.hauteursMur(P, el), cmv = v => Math.round(v * 100), forme = el.geo.hp > 0 ? "pignon" : Math.abs(hA - hB) > 0.005 ? "pente" : "droit";
        return `<p class="mat-h">📐 <span>Hauteur du mur fini</span> <small class="mu">(<span>existant compris</span>)</small></p><div class="ep-ch">${[["droit", "▭ Droit"], ["pente", "◺ En pente"], ["pignon", "△ Pignon"]].map(([v, t]) => `<button data-action="forme-mur" data-v="${v}" class="${forme === v ? "on" : ""}">${esc(t)}</button>`).join("")}</div>`
          + `<div class="champs">${forme === "droit" ? champ("Hauteur", "hDroit", cmv(hA), "cm") : champ(forme === "pignon" ? "Aux bouts" : "Au début", forme === "pignon" ? "hBouts" : "hDeb", cmv(hA), "cm") + (forme === "pente" ? champ("À la fin", "hFin", cmv(hB), "cm") : champ("À la pointe", "hPointe", cmv(el.geo.hp), "cm"))}</div>`
          + `<p class="mat-h">🧱 <span>Mur existant en bas</span> <small class="mu">(<span>gardé, pas compté</span>)</small></p><div class="champs">${champ("Hauteur", "existH", el.existH > 0 ? cmv(el.existH) : "", "cm", `placeholder="0"`)}</div>`; })() : "")
      + (f === "mur" ? `<p class="mu petit">${nb(M.surfaceMaconnerie(P, el))} m² <span>de mur neuf, compté rang par rang, portes et fenêtres déduites</span>${mm ? ` · <b>${nb(Math.ceil(M.surfaceMaconnerie(P, el) * M.blocsParM2(mm) * (1 + M.HYPOTHESES.casse)))}</b> ${mm.type === "brique" ? "briques" : "blocs"}` : ""}</p>` : `<p class="mu petit">${nb(M.surfaceSol(P, el))} m² <span>au sol</span>${M.surfaceAvecMurs(el) - M.surfaceSol(P, el) > 0.05 ? ` · ${nb(M.surfaceAvecMurs(el))} m² <span>jusqu'au milieu des murs</span>` : ""}</p><label class="bx-murs"><input type="checkbox" data-action="sol-murs-1" ${el.solMurs ? "checked" : ""}> <span>Compter le sol jusqu'au milieu des murs</span></label>`)
      + (ms ? `<p class="mat-h"><span>Épaisseur</span> <small class="mu">(<span>${esc(ms.aide)}</span>)</small></p><div class="ep-ch">${(M.EPS_SOLS[ms.id] || []).map(v => `<button data-action="mat-epx" data-v="${v}" class="${(+el.matEp > 0 ? +el.matEp : ms.ep) === v ? "on" : ""}">${v} cm</button>`).join("")}</div><div class="champs">${champ("Autre épaisseur", "matEp", +el.matEp > 0 ? el.matEp : ms.ep, "cm")}</div>` : "")
      + (ms && ms.id === "hourdis" ? (() => { const c = M.calepinageHourdis(el); return `<p class="mat-h">🧭 <span>Sens des hourdis</span></p><div class="ep-ch">${M.SENS_HOURDIS.map(([v, t]) => `<button data-action="sens-h" data-v="${v}" class="${(el.sensHourdis || "auto") === v ? "on" : ""}">${esc(t)}</button>`).join("")}</div>${c ? `<p class="mu petit"><span>Portée</span> ${nb(c.portee)} m → <b>${c.n} <span>hourdis de</span> ${nb(c.lg)} m</b> (${Math.round(M.HYPOTHESES.largeurHourdis * 100)} cm <span>de large</span>, + 2 × ${Math.round(M.HYPOTHESES.appuiHourdis * 100)} cm <span>d'appui</span>)</p>` : ""}`; })() : "")
      + (el.mat ? `<div class="actions"><button data-action="mat" data-v="">✕ <span>Retirer le matériau</span></button></div>` : "")
      + (f === "piece" ? (() => { const ph = el.plafondH; if (!ph) return `<p class="mat-h">🔝 <span>Plafond</span></p><div class="actions"><button class="btn-2" data-action="plaf-h" data-v="1">🔝 <span>Fermer le plafond en hourdis</span></button></div>`;
        const c = M.calepinageHourdis(el, M.HYPOTHESES, ph.sens), ep = +ph.ep > 0 ? +ph.ep : M.PLAFOND_HOURDIS.ep;
        return `<p class="mat-h">🔝 <span>Plafond en hourdis</span> <small class="mu">(<span>épaisseur de la dalle de compression</span>)</small></p><div class="ep-ch">${M.EPS_SOLS.hourdis.map(v => `<button data-action="plaf-ep" data-v="${v}" class="${ep === v ? "on" : ""}">${v} cm</button>`).join("")}</div><p class="mat-h">🧭 <span>Sens des hourdis</span></p><div class="ep-ch">${M.SENS_HOURDIS.map(([v, t]) => `<button data-action="plaf-sens" data-v="${v}" class="${(ph.sens || "auto") === v ? "on" : ""}">${esc(t)}</button>`).join("")}</div>${c ? `<p class="mu petit"><span>Portée</span> ${nb(c.portee)} m → <b>${c.n} <span>hourdis de</span> ${nb(c.lg)} m</b> · ${nb(M.surfaceSolMat(P, el) * ep / 100)} m³ <span>de béton de compression</span></p>` : ""}<div class="actions"><button data-action="plaf-h" data-v="">✕ <span>Laisser le plafond ouvert</span></button></div>`; })() : "")
      + (f === "piece" ? (() => { const c = el.sousSol; return `<p class="mat-h">🪨 <span>Sous la dalle</span></p><div class="ep-ch">${M.SOUS_DALLE.map(x => `<button data-action="sous-sol" data-v="${x.sous}" class="${c && c.sous === x.sous ? "on" : ""}">${esc(x.court)}</button>`).join("")}${c ? `<button data-action="sous-sol" data-v="">✕ <span>Rien</span></button>` : ""}</div>${c ? `<div class="ep-ch">${M.EPS_SOUS.map(v => `<button data-action="sous-ep" data-v="${v}" class="${c.ep === v ? "on" : ""}">${v} cm</button>`).join("")}</div><div class="champs">${champ("Autre épaisseur", "sousEp", c.ep, "cm")}</div><p class="mu petit">${nb(M.surfaceSolMat(P, el) * c.ep / 100)} m³</p>` : ""}`; })() : "")
      + (f === "piece" ? (() => { const tr = M.matAutre(el.treillis); return `<p class="mat-h"><span>Treillis dans le sol</span></p><div class="ep-ch">${M.TREILLIS.map(x => `<button data-action="treillis" data-v="${x.id}" class="${el.treillis === x.id ? "on" : ""}">${x.maille} × ${x.maille} Ø${x.diam}</button>`).join("")}${tr ? `<button data-action="treillis" data-v="">✕ <span>Sans treillis</span></button>` : ""}</div><p class="mu petit"><span>Le treillis s'ajoute au sol, il ne le remplace pas. Mailles en mm.</span></p>`; })() : "")
      + (f === "mur" ? (() => { const fo = M.fondationDe(el); return fo
        ? `<p class="mat-h">🪨 <span>Fondation sous le mur</span></p><div class="champs">${champ("Largeur", "fondL", fo.l, "cm")}${champ("Hauteur", "fondH", fo.h, "cm")}</div><div class="champs"><label class="champ"><span>Dessous</span><select data-champ="fondSous">${M.SOUS_COUCHES.map(([v, t]) => `<option value="${v}" ${fo.sous === v ? "selected" : ""}>${esc(t)}</option>`).join("")}</select></label>${fo.sous !== "aucun" ? champ("Épaisseur", "fondEp", fo.sousEp, "cm") : ""}</div><p class="mu petit">${nb(M.longueur(el) * fo.l / 100 * fo.h / 100)} m³ <span>de béton</span>${fo.sous !== "aucun" ? ` · ${nb(M.longueur(el) * fo.l / 100 * fo.sousEp / 100)} m³ <span>dessous</span>` : ""}</p><div class="actions"><button data-action="fond" data-v="">✕ <span>Retirer la fondation</span></button></div>`
        : `<div class="actions"><button class="btn-2" data-action="fond" data-v="1">🪨 <span>Ajouter une fondation sous ce mur</span></button></div>`; })() : "");
  }
  else if (k === "linteau" && f === "ouverture") {
    t = "Linteau";
    c = `<div class="ep-ch li-ch">${M.LINTEAUX.map(x => `<button data-action="linteau" data-v="${x.id}" class="${el.linteau === x.id ? "on" : ""}"><img src="${vignetteAutre(x)}" alt="">${esc(x.nom)}</button>`).join("")}</div>`
      + `<p class="mu petit"><span>Longueur</span> : <b>${nb(M.longueurLinteau(el))} m</b> (${nb(el.geo.l)} m + 2 × ${Math.round(M.HYPOTHESES.appuiLinteau * 100)} cm <span>d'appui</span>)</p>`
      + (el.linteau ? `<div class="actions"><button data-action="linteau" data-v="">✕ <span>Retirer le linteau</span></button></div>` : "");
  }
  else if (k === "note") { t = "Note pour l'artisan"; c = `<textarea data-champ="note" rows="2" placeholder="Ex. : prise double, à 1,10 m du sol">${esc(el.note)}</textarea>`; }
  else if (k === "mesures") {
    t = "Mesures";
    if (f === "mur") c = `<div class="champs">${champ("Longueur", "longueur", nb(M.longueur(el)), "m")}${champ("Épaisseur", "ep", Math.round(el.geo.ep * 100), "cm")}${champ("Hauteur", "h", el.geo.h > 0 ? nb(el.geo.h) : "", "m", `placeholder="${nb(M.hauteurNiveau(P, el.niveau))}"`)}</div>`;
    else if (f === "ouverture") c = `<div class="champs"><label class="champ"><span>Type</span><select data-champ="type">${["porte", "porte_entree", "porte_garage", "fenetre", "porte_fenetre", "baie"].map(t => `<option value="${t}" ${el.type === t ? "selected" : ""}>${esc(M.TYPES[t].nom)}</option>`).join("")}</select></label>${champ("Largeur", "l", Math.round(el.geo.l * 100), "cm")}${champ("Hauteur", "oh", Math.round(el.geo.h * 100), "cm")}${champ("Allège", "b", Math.round(el.geo.b * 100), "cm")}</div>${M.surelevation(P, el) > 0 ? `<p class="mu petit">🟫 <span>Monte avec la pièce sur le palier</span> (+${nb(M.surelevation(P, el))} m).</p>` : ""}`;
    else if (f === "velux") c = `<div class="champs">${champ("Largeur", "l", Math.round(el.geo.l * 100), "cm")}${champ("Longueur", "p", Math.round(el.geo.p * 100), "cm")}</div>`;
    else if (f === "escalier") c = `<div class="champs">${champ("Largeur", "larg", Math.round(el.geo.larg * 100), "cm")}${(el.geo.via || []).length ? "" : champ("Longueur", "longueur", nb(M.dist(el.geo.a, el.geo.b)), "m")}</div>`;
    else if (f === "point") c = `<div class="champs">${champ("Quantité", "quantite", el.quantite || 1, "", 'inputmode="numeric"')}</div>`;
  }
  if (!c) return "";
  return `<div class="pn-t"><b>${t}</b>${x}</div><div class="pn-c">${c}</div>`;
}
function panneauComplet(h, P, el) {
  h.hidden = false;
  h.className = "ed-panneau" + (etat.panneauReduit ? " reduit" : "");
  const T = M.TYPES[el.type], f = T.forme;
  const c = M.centreDe(P, el), pc = f !== "piece" && f !== "mur" && M.pieceEn(P, el.niveau, c);
  const apres = f === "piece" && etat.mode === "travaux" && !el.travaux;
  const titre = f === "piece" ? (apres ? `<input id="p-nom" data-champ="nomApres" class="nom-in" value="${esc(el.nomApres || el.nom)}" aria-label="Nom après travaux">` : `<input id="p-nom" data-champ="nom" class="nom-in" value="${esc(el.nom)}" aria-label="Nom de la pièce">`) : `<b>${esc(M.nomType(el))}</b>`;
  const metiers = M.metiersDe(el).map(m => M.metier(m)).map(m => `<span class="tag">${m.ico} ${esc(m.nom)}</span>`).join("");
  let corps = "";
  const tr = etat.mode === "travaux", mod = app.modifiable(el);
  if (tr && !mod) corps += `<p class="mu petit astuce">🏠 <span>Fait partie de la maison : choisis ce qu'il faut faire. Pour changer sa forme ou sa place, passe dans « Ma maison ».</span></p>`;
  else if (f === "mur" || f === "piece" || f === "escalier") corps += `<p class="mu petit astuce">👆 <span>${f === "piece" ? "Glisse la pièce pour la déplacer, ou ses ronds pour changer sa forme." : f === "escalier" ? "Glisse l'escalier pour le déplacer, ou ses ronds pour l'allonger." : "Glisse le mur pour le déplacer, ou ses ronds pour l'allonger."}</span></p>`;
  else if (f !== "ouverture") corps += `<p class="mu petit astuce">👆 <span>Glisse-le pour le déplacer.</span></p>`;
  else corps += `<p class="mu petit astuce">👆 <span>Glisse-la le long du mur pour la déplacer.</span></p>`;
  if (tr && f !== "piece") corps += `<div class="sts">${M.STATUTS.map(s => puceStatut(s, el.statut === s.id, "statut")).join("")}</div>`;
  if (f === "mur") {
    if (mod) corps += `<div class="champs">${champ("Longueur", "longueur", nb(M.longueur(el)), "m")}${champ("Épaisseur", "ep", Math.round(el.geo.ep * 100), "cm")}${champ("Hauteur", "h", el.geo.h > 0 ? nb(el.geo.h) : "", "m", `placeholder="${nb(M.hauteurNiveau(P, el.niveau))}"`)}</div>`;
    if (mod && !tr && P.niveaux.length > 1) corps += `<div class="actions"><button data-action="exterieur" class="${el.exterieur ? "on" : ""}">🏠 <span>${el.exterieur ? "Mur extérieur : ce que tu changes se fait à tous les étages" : "Mur intérieur — en faire un mur extérieur (suit à tous les étages)"}</span></button></div>`;
    if (tr) ["A", "B"].forEach(k => {
      const F = el.faces[k] || { statut: "existant" }, z = M.zoneFace(P, el, k), partiel = ["t0", "t1", "h0", "h1"].some(x => F[x] !== undefined && F[x] !== "");
      corps += `<div class="face"><div class="face-t"><span><b>Face ${k}</b> · <span>${esc(M.coteFace(P, el, k))}</span></span><span>${nb(M.surfaceFace(P, el, k))} m²</span></div>
        <div class="sts petit">${M.STATUTS.filter(s => s.id !== "a_creer").map(s => puceStatut(s, F.statut === s.id, "face-statut", `data-f="${k}"`)).join("")}</div>
        <details ${partiel ? "open" : ""}><summary>Seulement une partie de la face</summary><div class="champs">${champ("De", `f${k}-t0`, nb(z.t0), "m")}${champ("À", `f${k}-t1`, nb(z.t1), "m")}${champ("Hauteur de", `f${k}-h0`, nb(z.z0), "m")}${champ("à", `f${k}-h1`, nb(z.z1), "m")}</div><small class="mu">Mesures depuis le bout ${k === "A" ? "de départ" : "de départ"} du mur et depuis le sol. Portes et fenêtres déduites.</small></details></div>`;
    });
  } else if (f === "ouverture") {
    if (mod) corps += `<div class="champs"><label class="champ"><span>Type</span><select data-champ="type">${["porte", "porte_entree", "porte_garage", "fenetre", "porte_fenetre", "baie"].map(t => `<option value="${t}" ${el.type === t ? "selected" : ""}>${esc(M.TYPES[t].nom)}</option>`).join("")}</select></label>${champ("Largeur", "l", Math.round(el.geo.l * 100), "cm")}${champ("Hauteur", "oh", Math.round(el.geo.h * 100), "cm")}${champ("Allège", "b", Math.round(el.geo.b * 100), "cm")}</div>`;
    if (M.surelevation(P, el) > 0) corps += `<p class="mu petit">🟫 <span>Monte avec la pièce sur le palier</span> (+${nb(M.surelevation(P, el))} m).</p>`;
  } else if (f === "velux") { if (mod) corps += `<div class="champs">${champ("Largeur", "l", Math.round(el.geo.l * 100), "cm")}${champ("Longueur", "p", Math.round(el.geo.p * 100), "cm")}</div>`; }
  else if (f === "escalier" && !mod) corps += `<p class="mu"><span>Largeur</span> : <b>${Math.round(el.geo.larg * 100)} cm</b></p>`;
  else if (f === "escalier") {
    const nv = (el.geo.via || []).length;
    corps += `<div class="champs">${champ("Largeur", "larg", Math.round(el.geo.larg * 100), "cm")}${nv ? `<p class="mu"><span>Longueur</span> : <b>${nb(M.longueurLigne(M.ligneEscalier(el)))} m</b></p>` : champ("Longueur", "longueur", nb(M.dist(el.geo.a, el.geo.b)), "m")}</div>`;
    corps += `<div class="actions"><button data-action="tournant" data-d="1">↱ <span>Ajouter un quart tournant</span></button>${nv ? `<button data-action="tournant" data-d="-1">↶ <span>Retirer un quart tournant</span></button>` : ""}</div>`;
    corps += `<p class="mu petit">${nv ? `<span>${nv} quart${nv > 1 ? "s" : ""} tournant${nv > 1 ? "s" : ""}.</span> ` : ""}<span>Tire les ronds pour faire longer les murs à l'escalier : chaque rond du milieu est un quart tournant.</span></p>`;
    corps += champsMarches(el);
  }
  else if (f === "point") corps += `<div class="champs">${champ("Quantité", "quantite", el.quantite || 1, "", 'inputmode="numeric"')}</div>`;
  else if (f === "piece") {
    if (el.aVerifier && mod) corps += `<div class="alerte">⚠️ <b>À vérifier</b> : <span>${esc(el.aVerifier)}</span>. <span>Tire les coins pour corriger la forme.</span> <button class="btn-2 petit" data-action="verifie">C'est bon</button></div>`;
    corps += `<p class="mu"><span>Surface au sol</span> : <b>${nb(M.surfaceSol(P, el))} m²</b> · <span>${el.geo.pts.length} coins</span>${el.exterieur ? "" : ` · <span>hauteur ${nb(M.hauteurNiveau(P, el.niveau))} m</span>`}</p>`;
    if (mod) corps += `<div class="actions"><button data-action="piece-ext" class="${el.exterieur ? "on" : ""}">🌳 <span>${el.exterieur ? "Pièce extérieure (sans plafond) : la remettre à l'intérieur" : "C'est une pièce extérieure (terrasse, jardin…)"}</span></button></div>`;
    if (M.paliersDu(P, el.niveau).length && mod) corps += `<div class="actions"><button data-action="sur-palier" class="${el.geo.surPalier ? "on" : ""}">🟫 <span>${el.geo.surPalier ? "Posée sur le palier : la remettre au sol" : "Poser la pièce sur le palier de l'escalier"}</span></button></div>`;
    if (tr) [["plafond", "Plafond"], ["sol", "Sol"]].forEach(([k, t]) => { const F = el.faces[k] || { statut: "existant" }; corps += `<div class="face"><div class="face-t"><b>${t}</b><span>${nb(M.surfaceSol(P, el))} m²</span></div><div class="sts petit">${M.STATUTS.filter(s => s.id !== "a_creer" && s.id !== "a_supprimer").map(s => puceStatut(s, F.statut === s.id, "face-statut", `data-f="${k}"`)).join("")}</div></div>`; });
  }
  const tourne = f === "ouverture" ? (el.type !== "baie" ? `<button data-action="pivoter" data-a="0">⇅ Sens</button>` : "") + (/^porte(_entree)?$/.test(el.type) ? `<button data-action="miroir">⇆ Miroir</button>` : "") : f === "escalier" ? `<button data-action="inverser-escalier">⇅ Sens</button><button data-action="pivoter" data-a="90">⟳ 90°</button>` : `<button data-action="pivoter" data-a="15">⟲ 15°</button><button data-action="pivoter" data-a="-15">⟳ 15°</button><button data-action="pivoter" data-a="90">⟲ 90°</button>`;
  if (mod && f === "mur" && !tr && M.mursDoubles(P, el.niveau).some(([a, b]) => a === el.id || b === el.id)) corps += `<div class="alerte">⇉ <span>Un autre mur est collé contre celui-ci.</span> <button class="btn-1 petit" data-action="fusion-mur">Faire une seule cloison</button></div>`;
  if (mod) corps += `<div class="actions">${f === "mur" ? `<button data-action="couper">✂️ Couper</button>` : ""}${tourne}<button data-action="dupliquer">⧉ Dupliquer</button><button class="rouge" data-action="supprimer">🗑️ Supprimer</button></div>`;
  if (tr) corps += `<label class="champ note"><span>Note pour l'artisan</span><textarea data-champ="note" rows="2" placeholder="Ex. : prise double, à 1,10 m du sol">${esc(el.note)}</textarea></label>`;
  corps += `<div class="photos">${(el.photos || []).map(id => `<span class="ph"><img data-photo="${esc(id)}" alt="Photo"><button data-action="suppr-photo" data-id="${esc(id)}" aria-label="Retirer la photo">✕</button></span>`).join("")}<label class="ph-aj">📷<small>Photo</small><input type="file" accept="image/*" capture="environment" data-photo-el hidden></label><label class="ph-aj">🖼️<small>Galerie</small><input type="file" accept="image/*" multiple data-photo-el hidden></label></div>`;
  h.innerHTML = `<div class="pn-t" data-action="reduire"><span class="pn-ico">${T.ico}</span>${titre}${pc ? `<small class="mu">${esc(pc.nom)}</small>` : ""}<span class="pn-tags">${metiers}</span><button class="pn-x" data-action="fermer" aria-label="Fermer">✕</button></div><div class="pn-c">${corps}</div>`;
  h.querySelectorAll("img[data-photo]").forEach(i => urlPhoto(i.dataset.photo).then(u => { i.src = u; }));
}

/* ---------- les feuilles : bibliothèque, photo du plan, niveaux, liste des travaux ---------- */
function feuille(k) {
  const P = etat.P, ferme = `<button class="pn-x" data-action="fermer" aria-label="Fermer">✕</button>`;
  if (k === "biblio") {
    const tr = etat.mode === "travaux";
    const groupes = M.BIBLIOTHEQUE.filter(g => !etat.filtre || g.metier === etat.filtre).map(g => ({ ...g, items: tr ? g.items : g.items.filter(it => !/^action:/.test(it.k) || /^action:(piece|piece-ext|etage)$/.test(it.k)) })).filter(g => g.items.length);
    return `<div class="pn-t"><b>${tr ? "Créer du neuf" : "Ajouter à la maison"}</b><small class="mu">${tr ? "choisis, puis touche le plan" : "par corps de métier"}</small>${ferme}</div><div class="pn-c">${groupes.map(g => { const m = M.metier(g.metier); return `<h3>${m.ico} ${esc(m.nom)}</h3><div class="biblio">${g.items.map(it => { const T = M.TYPES[it.k] || {}; return `<button data-action="biblio" data-k="${it.k}"><span>${it.ico || T.ico}</span><small>${esc(it.nom || T.nom)}</small></button>`; }).join("")}</div>`; }).join("")}${tr ? `<p class="mu petit">Un élément ajouté ici est un travail « À créer ». Tu peux changer son statut ensuite.</p>` : `<p class="mu petit">Ce que tu ajoutes ici fait partie de la maison telle qu'elle est aujourd'hui.</p>`}</div>`;
  }
  if (k === "fond") {
    const F = P.fonds[etat.niv];
    return `<div class="pn-t"><b>Le plan</b><small class="mu">${esc(M.niveauDe(P, etat.niv).nom)}</small>${ferme}</div><div class="pn-c">
      <h3>🔍 Lecture automatique</h3>
      <p class="mu">Claude lit ton plan (photo ou PDF) et dessine les murs, les pièces, les portes, les fenêtres et l'escalier. Tu corriges ensuite ce qui ne va pas.</p>
      <div class="actions"><label class="btn-2">📷 Prendre une photo<input type="file" accept="image/*" capture="environment" data-lire hidden></label><label class="btn-2">🖼️ Photos de la galerie<input type="file" accept="image/*" multiple data-lire hidden></label><label class="btn-2">📄 PDF<input type="file" accept="application/pdf,.pdf" multiple data-lire hidden></label></div>
      ${etat.aLire.length ? `<div class="a-lire">${etat.aLire.map((x, i) => `<div class="a-lire-v">${x.pdf ? `<span class="a-lire-pdf">📄<small>${esc(x.nom)}</small></span>` : `<img src="${x.url}" alt="">`}<button data-action="a-lire-x" data-i="${i}" aria-label="Retirer">✕</button></div>`).join("")}</div>
      <div class="actions"><button class="btn-1" data-action="lire-plan">🔍 <span>${etat.aLire.length > 1 ? `Lire les ${etat.aLire.length} documents` : "Lire le plan"}</span></button></div>` : ""}
      <p class="mu petit">Ajoute autant de photos que tu veux (jusqu'à 10) : reprends une photo après l'autre, ou choisis-en plusieurs dans la galerie. Puis touche « Lire ». Une seule photo : elle est lue comme « ${esc(M.niveauDe(P, etat.niv).nom)} ». Plusieurs photos : Claude trouve les étages. Le dessin des niveaux lus est remplacé.</p>
      <h3>✏️ Ou je redessine moi-même</h3>
      <p class="mu">Mets la photo (ou l'image) du plan de ce niveau en fond, puis redessine les murs par-dessus.</p>
      <div class="actions"><label class="btn-2">📷 Prendre en photo<input type="file" accept="image/*" capture="environment" data-fond hidden></label><label class="btn-2">🖼️ Image ou PDF<input type="file" accept="image/*,application/pdf,.pdf" data-fond hidden></label></div>
      ${F ? `<label class="champ"><span>Transparence de la photo</span><input type="range" min="0.1" max="1" step="0.05" value="${F.op ?? 0.55}" data-champ="fond-op"></label>
      <div class="actions"><button class="btn-1" data-action="echelle">📏 Mettre à l'échelle</button><button class="rouge" data-action="suppr-fond">Retirer la photo</button></div>
      <p class="mu petit">Mise à l'échelle : touche les deux bouts d'une longueur connue (par exemple un mur de 4,20 m) et entre sa vraie longueur. Tout le niveau se met à la bonne taille.</p>` : ""}
      ${M.mursDoubles(P, etat.niv).length ? `<h3>⇉ Murs doubles</h3><p class="mu">Deux pièces côte à côte ont chacune leur mur : <span>${M.mursDoubles(P, etat.niv).length} endroit${M.mursDoubles(P, etat.niv).length > 1 ? "s" : ""}</span>.</p><div class="actions"><button class="btn-1" data-action="fusion-tous">Faire une seule cloison partout</button></div>` : ""}
      ${(() => { const n = M.corrigerMurs(M.clone(P), etat.niv); return n ? `<h3>🪄 <span>Coins des murs</span></h3><p class="mu"><span>Des murs ne se touchent pas bien</span> : <span>${n} endroit${n > 1 ? "s" : ""}</span>.</p><div class="actions"><button class="btn-1" data-action="corriger-murs">🪄 <span>Raccorder les murs</span></button></div>` : ""; })()}
      ${M.duNiveau(P, etat.niv).length && !F ? `<div class="actions"><button class="btn-2" data-action="echelle">📏 Mettre à l'échelle avec une cote connue</button></div>` : ""}
    </div>`;
  }
  if (k === "synchro") {
    const s = sync.statut, depuis = sync.heure ? Math.max(0, Math.round((Date.now() - sync.heure) / 1000)) : null;
    const etatT = !P.synchro ? "" : s === "absent" ? `<p class="alerte-s">⚠️ <span>La synchro n'est pas encore installée sur le serveur : colle le fichier</span> <b>supabase/plans-synchro.sql</b> <span>dans Supabase (SQL Editor → Run).</span></p>` : s === "hors-ligne" ? `<p class="alerte-s">📶 <span>Pas de connexion pour le moment : les changements partiront dès que le réseau revient.</span></p>` : s === "envoi" ? `<p class="mu">⏳ <span>Envoi en cours…</span></p>` : `<p class="ok-s">✓ <span>Synchronisé</span></p>`;
    return `<div class="pn-t"><b>🔄 Synchroniser avec un autre appareil</b>${ferme}</div><div class="pn-c">
      ${P.synchro ? `${etatT}
      <p class="mu"><span>Ouvre ce lien une fois sur ton PC (ou un autre téléphone) : ensuite, chaque changement passe tout seul d'un appareil à l'autre.</span></p>
      <input id="lien-sync" class="lien-sync" readonly value="${esc(lienSynchro(P.synchro))}" aria-label="Lien de synchro" onfocus="this.select()">
      <div class="actions"><button class="btn-1" data-action="copier-lien-sync">📋 Copier le lien</button>${navigator.share ? `<button class="btn-2" data-action="partager-lien-sync">📤 Partager le lien</button>` : ""}</div>
      <p class="mu petit">🔒 <span>Garde ce lien pour toi : quiconque l'a peut voir et modifier ce plan.</span></p>
      <div class="actions"><button class="btn-2" data-action="envoyer-plan">📁 Envoyer plutôt un fichier</button><button class="rouge" data-action="arreter-sync">Arrêter la synchro ici</button></div>`
      : `<p class="mu"><span>Ton plan est enregistré sur ce téléphone seulement. Active la synchro pour le retrouver sur ton PC, toujours à jour, sans rien renvoyer.</span></p>
      <div class="actions"><button class="btn-1" data-action="activer-sync">🔄 Activer la synchro</button></div>
      <p class="mu petit"><span>Ou, sans synchro :</span></p>
      <div class="actions"><button class="btn-2" data-action="envoyer-plan">📁 Envoyer un fichier</button></div>`}
    </div>`;
  }
  if (k === "niveaux") {
    const N = M.niveauDe(P, etat.niv);
    const src = M.niveauSource(P, etat.niv, true), dessus = M.typeNiveau(N) === "combles" ? `＋ Étage sous « ${esc(N.nom)} »` : `＋ Étage au-dessus de « ${esc(N.nom)} »`;
    return `<div class="pn-t"><b>Niveau : ${esc(N.nom)}</b>${ferme}</div><div class="pn-c">
      <div class="types-niv">${M.TYPES_NIVEAU.map(([k, t]) => `<button class="${M.typeNiveau(N) === k ? "on" : ""}" data-action="type-niveau" data-t="${k}">${{ sous_sol: "🕳️", rez: "🚪", etage: "🏢", combles: "🏠" }[k]} ${esc(t)}</button>`).join("")}</div>
      ${N.type === "combles" && etat.mode === "travaux" ? `<div class="rehausse"><h3>⬆️ <span>Rehausser le grenier après travaux</span></h3><p class="mu petit"><span>Aujourd'hui :</span> <span>faîte</span> ${nb(N.h)} m · <span>murets</span> ${nb(N.muret ?? 1)} m</p><div class="champs">${champ("Faîte après travaux", "niv-h-ap", N.rehausse && N.rehausse.h > 0 ? nb(N.rehausse.h) : "", "m", `placeholder="${nb(N.h)}"`)}${champ("Murets après travaux", "niv-muret-ap", N.rehausse && N.rehausse.muret > 0 ? nb(N.rehausse.muret) : "", "m", `placeholder="${nb(N.muret ?? 1)}"`)}</div><p class="mu petit"><span>Glisse le curseur Avant / Après en 3D pour voir la toiture monter.</span></p>${N.rehausse ? `<div class="actions"><button class="btn-2" data-action="sans-rehausse">↩ Pas de rehausse</button></div>` : ""}</div>` : ""}
      <div class="champs"><label class="champ"><span>Nom</span><input data-champ="niv-nom" value="${esc(N.nom)}"></label>${N.type === "combles" ? champ("Hauteur au faîte (le plus haut)", "niv-h", nb(N.h), "m") + champ("Hauteur des murets (sous la pente)", "niv-muret", nb(N.muret ?? 1), "m") : champ("Hauteur de l'étage (sol → plafond)", "niv-h", nb(N.h), "m")}</div>
      ${N.type === "combles" ? `<label class="champ"><span>Le faîte (le haut du toit) va</span><select data-champ="niv-faite"><option value="x" ${N.faite !== "y" ? "selected" : ""}>parallèle à la rue</option><option value="y" ${N.faite === "y" ? "selected" : ""}>de la rue vers l'arrière</option></select></label>
      <p class="mu petit"><span>Le plafond descend en pente du faîte jusqu'aux murets, au-dessus des murs extérieurs. On le voit en 3D et en visite.</span></p>` : `<p class="mu petit"><span>Par exemple 2 m pour une cave. Les murs, l'escalier et les étages au-dessus suivent.</span></p>`}
      ${src && M.duNiveau(P, etat.niv).length ? `<div class="actions"><button class="btn-2" data-action="refaire-murs">🧱 Refaire les murs extérieurs (comme « ${esc(src.nom)} »)</button></div>` : ""}
      ${plan && plan.guide ? `<div class="actions"><button class="btn-2" data-action="copier-cloisons">📋 Reprendre les cloisons de « ${esc(plan.guide.nom)} »</button></div>` : ""}
      <p class="mu petit">Les modifications ci-dessus concernent <b>${esc(N.nom)}</b>. Pour un autre niveau, touche son nom en haut.</p>
      <div class="actions"><button class="btn-2" data-action="aj-niveau" data-d="0">${dessus}</button><button class="btn-2" data-action="aj-niveau" data-d="0" data-t="combles">＋ Grenier mansardé</button><button class="btn-2" data-action="aj-niveau" data-d="1">＋ Sous-sol</button>${P.niveaux.length > 1 ? `<button class="rouge" data-action="suppr-niveau">Supprimer ce niveau</button>` : ""}</div></div>`;
  }
  if (k === "lecture" && etat.lecture) {
    const r = etat.lecture;
    return `<div class="pn-t"><b>Plan lu</b>${ferme}</div><div class="pn-c">
      <p class="ok-l">✅ <span>${r.pieces} pièces</span> · <span>${r.murs} murs</span> · <span>${r.ouvertures} portes et fenêtres</span></p>
      ${r.aVerifier ? `<p class="alerte">⚠️ <span>${r.aVerifier} pièce${r.aVerifier > 1 ? "s" : ""} à vérifier</span> <span>(en rouge sur le plan) : touche-la pour voir pourquoi, puis tire ses coins pour la corriger.</span></p>` : ""}
      ${r.cotes ? `<p class="mu">Les dimensions viennent des cotes écrites sur le plan.</p>` : `<p class="alerte">⚠️ Pas de cotes lues sur le plan : les dimensions sont estimées. Vérifie avec une longueur que tu connais.</p>`}
      ${r.illisibles ? `<p class="alerte">⚠️ <span>${r.illisibles} photo${r.illisibles > 1 ? "s" : ""} pas lue${r.illisibles > 1 ? "s" : ""}</span> <span>(illisible, pas un plan, ou pas de réponse).</span></p>` : ""}
      ${r.doutes.length ? `<details><summary>Ce que Claude n'a pas pu lire avec certitude (${r.doutes.length})</summary><ul class="doutes">${r.doutes.map(d => `<li>${esc(d)}</li>`).join("")}</ul></details>` : ""}
      <div class="actions"><button class="btn-1" data-action="vue" data-v="3d">Voir en 3D</button><button data-action="echelle">📏 Vérifier l'échelle</button><button data-action="annuler-lecture">↶ Annuler la lecture</button></div>
      <p class="mu petit">Tout reste modifiable : murs, pièces, portes et fenêtres, comme si tu les avais dessinés.</p></div>`;
  }
  if (k === "materiaux") {
    const F = prixFournisseur(), H = M.HYPOTHESES, tout = M.listeMateriaux(P).lignes, GR = groupesVivants(P);
    const tot = tout.reduce((s, l) => s + (F[l.id] > 0 ? F[l.id] * l.q : 0), 0);
    const tables = (lignes, gk) => [["fondations", "🪨 <span>Fondations</span>"], ["murs", "🧱 <span>Murs</span>"], ["linteaux", "▬ <span>Linteaux</span>"], ["sols", "🟫 <span>Sols</span>"], ["plafonds", "🔝 <span>Plafonds</span>"]].map(([g, t]) => { const L = lignes.filter(l => l.groupe === g); return L.length ? `<h3>${t}</h3><table class="liste mat-l">${L.map(l => `<tr><td><b>${esc(l.nom)}</b><small>${esc(l.sous)}</small></td><td class="r"><b>${nb(l.q)}</b> ${esc(l.u)}</td><td class="x">${l.retirer ? `<button class="mat-x" data-action="mat-retirer" data-g="${gk}" data-i="${lignes.indexOf(l)}" aria-label="Retirer de la liste">✕</button>` : ""}</td></tr>`).join("")}</table>` : ""; }).join("");
    const envois = gk => `<div class="actions grp-env"><button class="btn-1" data-action="envoyer" data-g="${gk}" data-a="client">📤 <span>Au client</span></button><button class="btn-2" data-action="envoyer" data-g="${gk}" data-a="negociant">🛒 <span>Commander au négociant</span></button></div>`;
    const blocGroupe = g => { const L = M.listeMateriaux(P, H, new Set(g.ids)).lignes; return `<section class="grp"><div class="grp-t"><b>📁</b><input class="grp-nom-l" data-g="${g.id}" value="${esc(g.nom)}" autocomplete="off" aria-label="Nom du groupe"><button data-action="grp-suppr" data-g="${g.id}" aria-label="Supprimer le groupe">🗑️</button></div><p class="grp-obj">${g.ids.map(id => `<span class="grp-o">${esc(nomObjet(M.parId(P, id)))}<button data-action="grp-oter" data-g="${g.id}" data-id="${id}" aria-label="Retirer du groupe">✕</button></span>`).join("")}<button class="grp-plus" data-action="grp-modif" data-g="${g.id}">➕ <span>Ajouter un objet</span></button></p>${L.length ? tables(L, g.id) + envois(g.id) : `<p class="mu petit"><span>Pas encore de matériau : touche ➕ pour en choisir.</span></p>`}</section>`; };
    const dans = new Set(GR.flatMap(g => g.ids)), seuls = P.elements.filter(e => !dans.has(e.id)).map(e => ({ e, L: M.listeMateriaux(P, H, new Set([e.id])).lignes })).filter(o => o.L.length);
    const blocSeul = ({ e, L }) => `<section class="grp grp-seul"><div class="grp-t"><b>📄</b><input class="grp-nom-l" data-obj="${e.id}" value="" placeholder="${esc(nomObjet(e))}" autocomplete="off" aria-label="Nom de l'objet"></div><p class="mu petit"><span>Donne-lui un nom</span>${GR.length ? ` <span>ou mets-le dans un groupe</span> : <select class="obj-vers" data-obj="${e.id}" aria-label="Mettre dans un groupe"><option value="">📁 …</option>${GR.map(g => `<option value="${g.id}">${esc(g.nom)}</option>`).join("")}</select>` : ""}</p>${tables(L, "o:" + e.id)}${envois("o:" + e.id)}</section>`;
    return `<div class="pn-t"><b>🧾 Liste des matériaux</b><small class="mu">${esc(P.nom)}</small>${ferme}</div><div class="pn-c">
      <p class="mu petit grp-aide">☑️ <span>Choisis des objets, donne un nom au groupe, choisis les matériaux, puis valide : le groupe s'ajoute ici.</span> ✏️ <span>Touche un nom pour le changer.</span></p>
      ${GR.map(blocGroupe).join("")}
      ${seuls.map(blocSeul).join("")}
      ${tout.length ? `${GR.length + seuls.length > 1 ? `<details class="grp-tout"><summary>🧾 <span>Tout le chantier</span></summary>${tables(tout, "*")}${envois("*")}</details>` : ""}
        <p class="mu petit">✕ <span>retire un matériau choisi par erreur (↶ pour annuler).</span></p>
        <p class="mu petit">📐 <span>Estimation à vérifier</span> : <span>blocs comptés d'après leur format</span>, +${Math.round(H.casse * 100)} % <span>de casse</span>, <span>joints de 1 cm (3 mm pour le béton cellulaire)</span>, +${Math.round(H.perteMortier * 100)} % <span>de mortier</span>, <span>linteaux</span> + 2 × ${Math.round(H.appuiLinteau * 100)} cm <span>d'appui</span>, <span>treillis en panneaux de</span> ${String(H.panneauTreillis[0]).replace(".", ",")} × ${String(H.panneauTreillis[1]).replace(".", ",")} m +${Math.round(H.recouvrement * 100)} % <span>de recouvrement</span>. <span>* = format changé à la main.</span></p>
        <p class="mu petit"><span>Le client et le négociant reçoivent les quantités, sans aucun prix.</span></p>
        <details class="fourn" ${Object.keys(F).length ? "open" : ""}><summary>🔒 <span>Prix de mon fournisseur</span></summary>
          <p class="mu petit"><span>Visible seulement par toi : jamais montré au client. Tape le prix unitaire hors TVA de ton fournisseur.</span></p>
          <table class="liste mat-l">${tout.map(l => `<tr><td><b>${esc(l.nom)}</b><small>${nb(l.q)} ${esc(l.u)}</small></td><td class="r"><label class="fp"><input type="number" min="0" step="any" inputmode="decimal" data-fprix="${esc(l.id)}" value="${F[l.id] ?? ""}" aria-label="Prix unitaire : ${esc(l.nom)}"><i>€/${esc(l.u === "blocs" ? "bloc" : l.u === "briques" ? "brique" : l.u === "litres" ? "litre" : l.u === "panneaux" ? "panneau" : l.u === "pièces" ? "pièce" : l.u)}</i></label>${F[l.id] > 0 ? `<small>${nb(F[l.id] * l.q)} €</small>` : ""}</td></tr>`).join("")}</table>
          ${tot > 0 ? `<p class="fp-tot"><span>Total chez mon fournisseur</span> : <b>${nb(tot)} €</b> <small class="mu">HTVA</small></p>` : ""}
        </details>`
      : `<p class="mu"><span>Aucun matériau posé pour l'instant. Ouvre la boîte à outils 🧰 en haut du plan, choisis un matériau, puis touche un mur ou une pièce.</span></p>`}
    </div>`;
  }
  if (k === "liste") {
    const L = M.listeTravaux(P).filter(l => !etat.filtre || l.metier === etat.filtre);
    const parM = M.METIERS.map(m => ({ m, L: L.filter(l => l.metier === m.id) })).filter(g => g.L.length);
    return `<div class="pn-t"><b>Travaux à faire</b><small class="mu">${L.length} poste${L.length > 1 ? "s" : ""}</small>${ferme}</div><div class="pn-c">
      ${parM.length ? parM.map(({ m, L }) => `<h3>${m.ico} ${esc(m.nom)}</h3><table class="liste">${L.map(l => `<tr data-action="aller" data-id="${l.id}"><td><span class="st-p" style="--c:${M.statut(l.statut).c}">${M.statut(l.statut).ico}</span></td><td><b>${esc(l.libelle)}</b><small>${[l.detail, l.piece && l.piece !== l.detail ? l.piece : "", l.niveau].filter(Boolean).map(x => `<span>${esc(x)}</span>`).join(" · ")}${l.note ? `<br>📝 ${esc(l.note)}` : ""}</small></td><td class="r"><b>${nb(l.quantite)}</b> ${esc(l.unite === "pièce" && l.quantite > 1 ? "pièces" : l.unite)}</td></tr>`).join("")}</table>`).join("") : `<p class="mu">Rien à faire pour l'instant. Choisis un élément et donne-lui un statut (À refaire, À créer…).</p>`}
      <p class="mu petit">Quantités et m² seulement : cet outil décrit les travaux, il ne donne pas de prix.</p></div>`;
  }
  return "";
}

/* ---------- lecture automatique du plan ---------- */
async function lireLePlan(fichiers) {
  const P = etat.P;
  if (!P) return;
  const voile = document.createElement("div");
  voile.className = "modale";
  voile.innerHTML = `<div class="modale-b lecture"><b>⏳ Lecture du plan…</b><p class="mu" id="lec-et">Préparation des images…</p><p class="mu petit">Ça prend environ une minute. Garde l'écran allumé.</p></div>`;
  document.body.appendChild(voile);
  const etape = t => { const e = voile.querySelector("#lec-et"); if (e) e.textContent = t; };
  try {
    let pages = [];
    let rate = null;
    for (const f of fichiers) { try { pages.push(...(await pagesDe(f))); } catch (e) { rate ||= e; } if (pages.length >= 10) break; }
    pages = pages.slice(0, 10);
    if (!pages.length) throw rate || new Error("aucune image");
    const ids = [];
    for (const b of pages) ids.push(await ajouterPhoto(b, 0, true));
    const etage = pages.length === 1 ? M.niveauDe(P, etat.niv).e : null;
    etape(pages.length > 1 ? `0 sur ${pages.length} images lues` : "Claude lit le plan…");
    const R = await lireTout(pages, etage, (fait, tot) => etape(`${fait} sur ${tot} images lues`));
    const lectures = R.map((r, i) => ({ lu: r.lu, photo: ids[i], etage, erreur: r.erreur, blob: pages[i] }));
    const ok = lectures.filter(x => x.lu && x.lu.lisible);
    if (!ok.length) {
      const err = lectures.find(x => x.erreur);
      throw new Error(err ? err.erreur.message : "la photo ne ressemble pas à un plan, ou elle est illisible");
    }
    /* si on a quitté le plan pendant la lecture, le résultat va quand même dans le bon plan, enregistré */
    const ici = etat.P && etat.P.id === P.id, Q = ici ? etat.P : lireProjets().find(x => x.id === P.id);
    if (!Q) { voile.remove(); return; }
    if (ici) hist.noter(etat.P);
    const res = M.depuisLecture(Q, lectures);
    /* outil intelligent : les coins mal fermés et les bouts qui dépassent sont raccordés tout de suite */
    Q.niveaux.forEach(n => M.corrigerMurs(Q, n.id));
    /* la photo de chaque niveau lu, calée sous le dessin (et tournée dans le bon sens) */
    for (const f of res.fonds) {
      const c = M.calerFond(f.contour, f.contourPhoto);
      if (!c) continue;
      const blob = lectures.find(x => x.photo === f.photo).blob;
      const id = c.tour ? await ajouterPhoto(await tournerImage(blob, c.tour), 0, true) : f.photo;
      await urlPhoto(id);
      Q.fonds[f.niveau] = { photo: id, x: c.x, y: c.y, w: c.w, h: c.h, op: 0.35 };
    }
    etat.aLire.forEach(x => x.url && URL.revokeObjectURL(x.url)); etat.aLire = [];
    if (Q !== etat.P) {
      ecrireProjet(Q); voile.remove(); info("Plan lu et enregistré.");
      if (etat.P && etat.P.id === Q.id) { etat.P = Q; redessiner(); rendreChrome(); }
      return;
    }
    etat.lecture = res;
    etat.niv = res.niveaux.includes(etat.niv) ? etat.niv : res.niveaux[0] || etat.niv;
    etat.sel = null; etat.feuille = "lecture";
    if (etat.vue !== "plan") await changerVue("plan");
    app.enregistrer();
    plan.cadrer();
  } catch (e) {
    voile.remove();
    demanderOk("La lecture n'a pas marché", `${e.message || e}. Tu peux réessayer, ou redessiner le plan toi-même par-dessus la photo.`);
    return;
  }
  voile.remove();
}
function demanderOk(titre, texte) {
  const d = document.createElement("div");
  d.className = "modale";
  d.innerHTML = `<div class="modale-b"><b>${esc(titre)}</b><p class="mu">${esc(texte)}</p><div class="modale-a"><button class="btn-1">OK</button></div></div>`;
  document.body.appendChild(d);
  d.querySelector("button").onclick = () => d.remove();
}

/* ---------- mini-plan de la visite : l'étage vu de dessus, avec ma position et où je regarde ---------- */
let miniGrand = false, miniBoite = null, miniPos = null;
const MINI_R = 4.5; // petit mini-plan : 9 m autour de moi, centré sur ma position
function cadrerMiniPlan() {
  const svg = document.querySelector("#ed-mini svg"); if (!svg || !miniBoite) return;
  const [x0, y0, x1, y1] = miniBoite;
  const b = miniGrand || !miniPos ? [x0, y0, x1, y1] : [miniPos[0] - MINI_R, miniPos[1] - MINI_R, miniPos[0] + MINI_R, miniPos[1] + MINI_R];
  svg.setAttribute("viewBox", `${b[0].toFixed(2)} ${(-b[3]).toFixed(2)} ${(b[2] - b[0]).toFixed(2)} ${(b[3] - b[1]).toFixed(2)}`);
}
function dessinerMiniPlan(P) {
  const d = $("#ed-mini"); if (!d) return;
  if (!P) { d.hidden = true; d.innerHTML = ""; return; }
  const E = P.elements.filter(e => e.niveau === etat.niv);
  const pcs = E.filter(e => e.type === "piece" && e.geo && e.geo.pts && e.geo.pts.length >= 3), murs = E.filter(e => e.type === "mur" && e.geo && e.geo.a && e.geo.b);
  const X = [], Y = [];
  /* cadrage sur la maison (murs et pièces intérieures) : le jardin et la terrasse ne rapetissent pas tout */
  const dedans = pcs.filter(e => !e.exterieur);
  dedans.forEach(e => e.geo.pts.forEach(p => { X.push(p[0]); Y.push(p[1]); }));
  murs.forEach(e => { X.push(e.geo.a[0], e.geo.b[0]); Y.push(e.geo.a[1], e.geo.b[1]); });
  if (!X.length) pcs.forEach(e => e.geo.pts.forEach(p => { X.push(p[0]); Y.push(p[1]); }));
  if (!X.length) { d.hidden = true; d.innerHTML = ""; return; }
  const m = 0.6, x0 = Math.min(...X) - m, x1 = Math.max(...X) + m, y0 = Math.min(...Y) - m, y1 = Math.max(...Y) + m;
  miniBoite = [x0, y0, x1, y1];
  const f = v => (Math.round(v * 100) / 100);
  /* y du plan vers le haut (façade à rue en bas), comme sur le plan */
  d.innerHTML = `<svg viewBox="${f(x0)} ${f(-y1)} ${f(x1 - x0)} ${f(y1 - y0)}" aria-label="Mini-plan de l'étage : ta position"><g transform="scale(1,-1)">
    ${[...pcs].sort((a, b) => (b.exterieur ? 1 : 0) - (a.exterieur ? 1 : 0)).map(e => `<polygon points="${e.geo.pts.map(p => `${f(p[0])},${f(p[1])}`).join(" ")}" class="${e.exterieur ? "mp-ext" : "mp-pc"}"/>`).join("")}
    ${murs.map(e => `<line x1="${f(e.geo.a[0])}" y1="${f(e.geo.a[1])}" x2="${f(e.geo.b[0])}" y2="${f(e.geo.b[1])}" stroke-width="${Math.max(0.08, e.geo.ep || 0.15)}" class="mp-mur"/>`).join("")}
    <g id="mp-moi"><path d="M0,0 L-1,2 A2.25,2.25 0 0 1 1,2 Z" class="mp-cone"/><circle r="0.25" class="mp-pt"/></g></g></svg>`;
  d.classList.toggle("grand", miniGrand);
  d.hidden = false;
  cadrerMiniPlan();
}
function placerMiniPlan(x, y, dx, dy) {
  const g = document.getElementById("mp-moi"); if (!g) return;
  /* le cône est dessiné vers +y : on le tourne vers la direction du regard */
  const a = Math.atan2(-dx, dy) * 180 / Math.PI;
  g.setAttribute("transform", `translate(${x.toFixed(2)},${y.toFixed(2)}) rotate(${a.toFixed(1)})`);
  miniPos = [x, y];
  if (!miniGrand) cadrerMiniPlan();
}
document.addEventListener("click", e => { const d = e.target.closest("#ed-mini"); if (!d) return; miniGrand = !miniGrand; d.classList.toggle("grand", miniGrand); cadrerMiniPlan(); });

/* ---------- joystick de la visite : haut = avancer, bas = reculer, côtés = pas de côté ---------- */
let joy = null;
document.addEventListener("pointerdown", e => {
  const j = e.target.closest(".joy");
  if (!j || !v3d) return;
  e.preventDefault();
  j.setPointerCapture(e.pointerId);
  const r = j.getBoundingClientRect();
  joy = { id: e.pointerId, el: j, cx: r.left + r.width / 2, cy: r.top + r.height / 2, R: r.width / 2 - 8, dx: 0, dy: 0, t: performance.now() };
  bougerJoy(e);
  const pas = t => {
    if (!joy) return;
    const dt = Math.min(0.05, (t - joy.t) / 1000); joy.t = t;
    const n = Math.hypot(joy.dx, joy.dy);
    if (n > 0.12) { const v = 1.8 * Math.min(1, n) * dt; v3d.bouger(-joy.dy * v, joy.dx * v); }
    joy.raf = requestAnimationFrame(pas);
  };
  joy.raf = requestAnimationFrame(pas);
});
function bougerJoy(e) {
  if (!joy || e.pointerId !== joy.id) return;
  let dx = (e.clientX - joy.cx) / joy.R, dy = (e.clientY - joy.cy) / joy.R;
  const n = Math.hypot(dx, dy);
  if (n > 1) { dx /= n; dy /= n; }
  joy.dx = dx; joy.dy = dy;
  const b = joy.el.querySelector(".joy-b");
  if (b) b.style.transform = `translate(${dx * joy.R}px, ${dy * joy.R}px)`;
}
document.addEventListener("pointermove", bougerJoy);
const finJoy = e => {
  if (!joy || e.pointerId !== joy.id) return;
  cancelAnimationFrame(joy.raf);
  const b = joy.el.querySelector(".joy-b");
  if (b) b.style.transform = "";
  joy = null;
};
document.addEventListener("pointerup", finJoy);
document.addEventListener("pointercancel", finJoy);

/* ---------- actions ---------- */
/* aimant de la visite (en mètres) : coins des murs, angle droit avec le mur précédent, longueur ronde, sur un mur proche */
function aimanterVisite(p, depuis) {
  const P = etat.P, coins = [];
  M.duNiveau(P, etat.niv).forEach(e => { if (e.type === "mur") coins.push(e.geo.a, e.geo.b); });
  if (etat.traceV) coins.push(...etat.traceV.pts);
  if (!etat.aimant) return p.map(M.r2);
  let best = null;
  coins.forEach(c => { const d = M.dist(p, c); if (d < 0.3 && (!best || d < best.d)) best = { d, c }; });
  if (best) return [...best.c];
  let q = [...p];
  if (depuis) {
    const dx = q[0] - depuis[0], dy = q[1] - depuis[1], ang = Math.abs((Math.atan2(dy, dx) * 180) / Math.PI) % 90;
    if (ang < 10 || ang > 80) { if (Math.abs(dx) > Math.abs(dy)) q[1] = depuis[1]; else q[0] = depuis[0]; }
    const L = M.dist(depuis, q), Lr = Math.round(L * 20) / 20;
    if (L > 0.01) q = [depuis[0] + ((q[0] - depuis[0]) * Lr) / L, depuis[1] + ((q[1] - depuis[1]) * Lr) / L];
  }
  const mp = M.murProche(P, etat.niv, q, 0.2);
  if (mp) q = mp.r.q;
  return q.map(M.r2);
}
function annuler() {
  if (etat.vue === "visite" && etat.traceV && etat.traceV.pts.length) {
    const avecMur = etat.traceV.pts.length >= 2;
    etat.traceV.pts.pop();
    if (etat.traceV.murs) etat.traceV.murs.length = Math.max(0, etat.traceV.pts.length - 1);
    if (!avecMur) { rendreAide(); v3d && v3d.construire(); return; }
  }
  if (plan && etat.vue === "plan" && plan.annulerTrace() === "fait") { rendreAide(); rendreChrome(); return; }
  const r = hist.annuler(etat.P); if (r) { etat.P = r; if (etat.sel && !M.parId(r, etat.sel)) etat.sel = null; ecrireProjet(r); redessiner(); rendreChrome(); } }
function retablir() { const r = hist.retablir(etat.P); if (r) { etat.P = r; ecrireProjet(r); redessiner(); rendreChrome(); } }
function outil(nom, o = {}) {
  if (etat.vue !== "plan") changerVue("plan");
  compte = 0;
  etat.feuille = null; etat.sel = null;
  plan.choisirOutil(nom, o);
  /* maçon : le mur tracé est fait du dernier bloc choisi */
  const bc = nom === "mur" && etat.P && etat.P.pro && M.matMur(etat.matActif);
  if (bc) { plan.outil.mat = bc.id; plan.outil.ep = bc.ep; }
  rendreChrome();
  /* le plan se recadre sous la bande d'aide, pour qu'elle ne cache rien */
  const a = $("#ed-aide");
  if (nom !== "choisir" && a) plan.cadrer({ haut: a.offsetHeight + 12 });
}

/* sur téléphone, le toucher qui choisit un élément du plan produit ensuite un « clic » au même endroit :
   le panneau qui vient de s'ouvrir sous le doigt le recevait (et se refermait). On l'ignore. */
document.addEventListener("click", e => {
  const f = etat.finToucher;
  if (f && Date.now() - f.t < 450 && Math.hypot(e.clientX - f.x, e.clientY - f.y) < 30 && !e.target.closest("svg.plan2d")) { e.stopPropagation(); e.preventDefault(); }
}, true);
document.addEventListener("click", e => {
  const b = e.target.closest("[data-action]");
  if (!b) return;
  const a = b.dataset.action, P = etat.P, el = P && etat.sel && M.parId(P, etat.sel);
  if (a === "langue") { changerLangue(); return; }
  if (a === "nouveau") { const N = M.nouveauProjet("Mon plan"); ecrireProjet(N); location.hash = `#/p/${N.id}`; return; }
  if (a === "exemple") { const N = M.exemple(); ecrireProjet(N); location.hash = `#/p/${N.id}`; return; }
  if (a === "depuis") {
    /* la maison a déjà un plan : on le rouvre tel que tu l'as laissé, on n'en refait pas un neuf */
    const deja = planDeMaison(b.dataset.id);
    if (deja) { location.hash = `#/p/${deja.id}`; return; }
    const m = lireMaisons().find(x => x.id === b.dataset.id); if (!m) return; const N = M.depuisMaison(m); ecrireProjet(N); location.hash = `#/p/${N.id}`; return;
  }
  if (a === "depuis-neuf") { if (!confirm("Refaire un plan neuf depuis la maison ? Ton plan actuel reste dans « Mes plans ».")) return; const m = lireMaisons().find(x => x.id === b.dataset.id); if (!m) return; const N = M.depuisMaison(m); ecrireProjet(N); location.hash = `#/p/${N.id}`; return; }
  if (a === "suppr-projet") { if (confirm("Supprimer ce plan ? Cette action est définitive.")) { supprimerProjet(b.dataset.id); accueil(); } return; }
  if (!P) return;
  if (a === "renommer-projet") { demander("Nom du plan", "", P.nom, v => { if (v.trim()) app.modifier(Q => { Q.nom = v.trim(); }); }, "text"); return; }
  if (a === "annuler") { annuler(); return; }
  if (a === "envoyer-plan") { exporterPlan(P); return; }
  if (a === "activer-sync") { activerSync(); return; }
  if (a === "copier-lien-sync") { const u = lienSynchro(P.synchro); (navigator.clipboard ? navigator.clipboard.writeText(u) : Promise.reject()).then(() => info("Lien copié : colle-le dans un mail ou un message vers ton autre appareil."), () => { const i = $("#lien-sync"); if (i) { i.select(); document.execCommand("copy"); info("Lien copié."); } }); return; }
  if (a === "partager-lien-sync") { const u = lienSynchro(P.synchro); if (navigator.share) navigator.share({ title: P.nom, text: "Mon plan Valou", url: u }).catch(() => {}); else info("Copie le lien et envoie-le-toi."); return; }
  if (a === "arreter-sync") { if (!confirm("Arrêter la synchro de ce plan sur cet appareil ? Le plan reste ici, mais ne suivra plus les changements de l'autre appareil.")) return; app.modifier(Q => { delete Q.synchro; }); etat.feuille = null; rendreChrome(); return; }
  if (a === "retablir") { retablir(); return; }
  if (a === "vue") { changerVue(b.dataset.v, true); return; }
  if (a === "menu") { etat.menu = etat.menu === b.dataset.m ? null : b.dataset.m; rendreChrome(); return; }
  if (a === "niveau") {
    etat.menu = null;
    if (etat.niv === b.dataset.id) { rendreChrome(); return; }
    etat.niv = b.dataset.id; etat.sel = null; etat.multi = null;
    if (plan.outil.nom !== "choisir") plan.choisirOutil("choisir");
    rendreChrome();
    if (etat.vue === "plan") plan.cadrer(); else { if (etat.vue === "visite") v3d.entrer(); v3d.construire(); if (etat.vue === "3d") v3d.cadrer(); }
    return;
  }
  if (a === "filtre") { etat.menu = null; etat.filtre = b.dataset.m || null; redessiner(); rendreChrome(); return; }
  if (a === "outil") { if (b.dataset.o === "mur-creer") outil("mur", { statut: "a_creer", ep: 0.1 }); else outil(b.dataset.o); return; }
  if (a === "mode") {
    if (etat.mode === b.dataset.m) return;
    etat.mode = b.dataset.m; etat.P.mode = etat.mode; ecrireProjet(etat.P);
    etat.sel = null; etat.filtre = null; etat.lecture = null; etat.multi = null;
    if (["fond", "liste", "lecture", "biblio"].includes(etat.feuille)) etat.feuille = null;
    if (plan) plan.choisirOutil("choisir");
    redessiner(); rendreChrome();
    info(etat.mode === "maison" ? "Ma maison : dessine et modifie la maison telle qu'elle est." : "Travaux : touche un élément pour dire ce qu'il faut faire. Pour un escalier, une chaudière, une fenêtre… neufs : ＋ Nouveau.");
    return;
  }
  if (a === "terminer") { plan.terminer(); return; }
  if (a === "piece-sorte") { plan.outil.exterieur = b.dataset.x === "1"; rendreAide(); return; }
  if (a === "valider-piece") { plan.terminer(); return; }
  if (a === "cloison-v") {
    if (etat.traceV) { const n = Math.max(0, etat.traceV.pts.length - 1); etat.traceV = null; if (n) info(`${n} mur${n > 1 ? "s" : ""} tracé${n > 1 ? "s" : ""}.`); }
    else { const bc = etat.P.pro && M.matMur(etat.matActif); etat.traceV = { pts: [], ep: bc ? bc.ep : 0.1, ...(bc ? { mat: bc.id } : {}) }; etat.sel = null; }
    v3d && v3d.construire(); rendreChrome(); return;
  }
  if (a === "annuler-point") { annuler(); rendreAide(); return; }
  if (a === "lg-dir") {
    const L = parseFloat(($("#lg-suiv") || {}).value?.replace(",", "."));
    if (!(L > 0)) { info("Entre d'abord la longueur du mur."); return; }
    plan.longueurSuivante(L, +b.dataset.d);
    return;
  }
  if (a === "feuille" && b.dataset.f === "biblio" && etat.vue !== "plan") { changerVue("plan").then(() => { etat.feuille = "biblio"; etat.sel = null; rendreChrome(); }); return; } // on pose sur le plan
  if (a === "feuille") { etat.menu = null; etat.feuille = etat.feuille === b.dataset.f ? null : b.dataset.f; if (etat.feuille) etat.sel = null; rendreChrome(); return; }
  if (a === "a-lire-x") { const x = etat.aLire.splice(+b.dataset.i, 1)[0]; if (x && x.url) URL.revokeObjectURL(x.url); rendrePanneau(); return; }
  if (a === "lire-plan") { const L = etat.aLire.map(x => x.f); if (L.length) lireLePlan(L); return; }
  if (a === "mini") { etat.mini = etat.mini === b.dataset.m ? null : b.dataset.m; rendrePanneau(); if (etat.mini) setTimeout(() => { const i = $("#ed-panneau input, #ed-panneau textarea"); if (i && etat.mini !== "mesures") i.focus(); }, 50); return; }
  if (a === "mat") {
    app.modifier(() => { if (b.dataset.v) { if (el.mat !== b.dataset.v) { delete el.matL; delete el.matH; } el.mat = b.dataset.v; } else { delete el.mat; delete el.matEp; delete el.matL; delete el.matH; } });
    rendrePanneau(); if (v3d && etat.vue !== "plan") v3d.construire(); return;
  }
  if (a === "mat-epx" && el) { app.modifier(() => { el.matEp = +b.dataset.v; }); rendrePanneau(); return; }
  if (a === "sous-sol" && el) { const v = b.dataset.v, D = M.SOUS_DALLE.find(x => x.sous === v); app.modifier(() => { if (D) el.sousSol = { sous: v, ep: (el.sousSol && el.sousSol.ep) || D.ep }; else delete el.sousSol; }); rendrePanneau(); return; }
  if (a === "sous-ep" && el && el.sousSol) { app.modifier(() => { el.sousSol = { ...el.sousSol, ep: +b.dataset.v }; }); rendrePanneau(); return; }
  if (a === "treillis" && el) { app.modifier(() => { if (b.dataset.v) el.treillis = b.dataset.v; else delete el.treillis; }); rendrePanneau(); return; }
  if (a === "linteau" && el) { app.modifier(() => { if (b.dataset.v) el.linteau = b.dataset.v; else delete el.linteau; }); rendrePanneau(); return; }
  if (a === "fond" && el) { app.modifier(() => { if (b.dataset.v) el.fond = { l: Math.max(M.FONDATION.l, Math.round(el.geo.ep * 100) + 20), h: M.FONDATION.h, sous: M.FONDATION.sous, sousEp: M.FONDATION.sousEp }; else delete el.fond; }); rendrePanneau(); return; }
  if (a === "mat-retirer") {
    const l = M.listeMateriaux(etat.P, M.HYPOTHESES, idsDuGroupe(b.dataset.g || "*")).lignes[+b.dataset.i];
    if (!l || !l.retirer) return;
    const { champ: c, ids } = l.retirer;
    app.modifier(Q => ids.forEach(id => { const x = M.parId(Q, id); if (!x) return; delete x[c]; if (c === "mat") { delete x.matEp; delete x.matL; delete x.matH; } }));
    info(["Retiré de la liste :", l.nom, "(↶ pour annuler)"]); rendrePanneau(); return;
  }
  if (a === "mat-fav") { const on = basculerFavori(b.dataset.v); info(on ? "Ajouté à tes favoris ⭐" : "Retiré de tes favoris."); rendrePanneau(); rendreAide(); rendreBoite(); return; }
  if (a === "boite") { etat.boite = !etat.boite; rendreBoite(); if (etat.boite) setTimeout(() => { const i = $("#mat-cherche"); if (i && matchMedia("(pointer: fine)").matches) i.focus(); }, 30); return; }
  if (a === "mat-actif" && b.dataset.v && cibles().length && (etat.multi || cibles().some(x => recoit(matiere(b.dataset.v), x)))) { appliquerSelection(b.dataset.v); return; }
  if (a === "mat-actif") {
    etat.matActif = b.dataset.v || null; etat.boite = false;
    const mm = M.matMur(etat.matActif);
    if (mm && plan && plan.outil.nom === "mur") { plan.outil.mat = mm.id; plan.outil.ep = mm.ep; }
    if (mm && etat.traceV) { etat.traceV.mat = mm.id; etat.traceV.ep = mm.ep; }
    rendreBoite(); rendreAide();
    const A = matiere(etat.matActif);
    info(A ? [A.nom, ":", A.type ? "touche un mur pour le poser, ou trace un mur avec." : A.groupe === "fondation" ? "touche un mur pour la poser dessous." : A.groupe === "linteau" ? "touche une porte ou une fenêtre." : A.groupe === "treillis" ? "touche une pièce : il s'ajoute à son sol." : A.groupe === "sousdalle" ? "touche une pièce : la couche se met sous sa dalle." : A.groupe === "plafond" ? "touche une pièce : son plafond se ferme." : "touche une pièce pour le poser."] : "Plus de matériau à poser.");
    return;
  }
  if (a === "mat-ep" && el) { const mm = M.matMur(el.mat, el); if (mm) { app.modifier(() => { el.geo.ep = mm.ep; }); rendrePanneau(); } return; }


  if (a === "envoyer") {
    const gk = b.dataset.g, g = groupesVivants(etat.P).find(x => x.id === gk), L = M.listeMateriaux(etat.P, M.HYPOTHESES, idsDuGroupe(gk)).lignes;
    const titre = `${etat.P.nom}${g ? ` — ${g.nom}` : gk.startsWith("o:") ? ` — ${nomObjet(M.parId(etat.P, gk.slice(2)))}` : ""}`, lignes = L.map(l => `• ${l.nom} : ${nb(l.q)} ${l.u}`).join("\n"), objets = g ? `\n(${g.ids.map(id => nomObjet(M.parId(etat.P, id))).join(", ")})` : "";
    const t = b.dataset.a === "negociant"
      ? `Bonjour,\nJe voudrais commander pour le chantier ${titre} :\n${lignes}\nMerci de me confirmer la disponibilité et le délai de livraison.`
      : `Liste des matériaux — ${titre}${objets}\n${lignes}\n(Estimation du maçon, à vérifier.)`;
    if (navigator.share) navigator.share({ title: b.dataset.a === "negociant" ? "Commande de matériaux" : "Liste des matériaux", text: t }).catch(() => {});
    else navigator.clipboard?.writeText(t).then(() => info(b.dataset.a === "negociant" ? "Commande copiée : colle-la dans un message au négociant." : "Liste copiée : colle-la dans un message au client."), () => info("Copie impossible sur cet appareil."));
    return;
  }
  if (a === "grp-valider") {
    const ids = [...(etat.multi || [])];
    if (!ids.length) { info("Choisis d'abord des objets sur le plan."); return; }
    const n = (etat.P.groupes || []).length, nom = (etat.grpNom || "").trim() || `Groupe ${n + 1}`, ed = etat.grpEdit;
    app.modifier(Q => { Q.groupes = Q.groupes || []; const g = ed && Q.groupes.find(x => x.id === ed); if (g) { g.nom = nom; g.ids = ids; } else Q.groupes.push({ id: "g" + Date.now().toString(36), nom, ids }); });
    etat.multi = null; etat.multiMaj = false; etat.boite = false; etat.grpNom = ""; etat.grpEdit = null; etat.sel = null; etat.feuille = "materiaux";
    redessiner(); rendreChrome(); info(["Groupe enregistré :", nom, "✓"]); return;
  }
  if (a === "grp-modif") {
    const g = groupesVivants(etat.P).find(x => x.id === b.dataset.g); if (!g) return;
    etat.feuille = null; etat.sel = null; etat.matActif = null; etat.multi = [...g.ids]; etat.multiMaj = true; etat.grpEdit = g.id; etat.grpNom = g.nom; etat.boite = false;
    const e0 = M.parId(etat.P, g.ids[0]); if (e0 && e0.niveau) etat.niv = e0.niveau;
    redessiner(); rendreChrome(); return;
  }
  if (a === "grp-oter") { const { g: gid, id } = b.dataset; app.modifier(Q => { const g = (Q.groupes || []).find(x => x.id === gid); if (g) g.ids = g.ids.filter(x => x !== id); }); rendrePanneau(); return; }
  if (a === "grp-suppr") { const id = b.dataset.g; app.modifier(Q => { Q.groupes = (Q.groupes || []).filter(x => x.id !== id); }); info("Groupe supprimé (les matériaux restent posés)."); rendrePanneau(); return; }
  if (a === "liste-client") {
    const L = M.listeMateriaux(etat.P).lignes, t = `Liste des matériaux — ${etat.P.nom}\n` + L.map(l => `• ${l.nom} : ${nb(l.q)} ${l.u}`).join("\n") + "\n(Estimation du maçon, à vérifier.)";
    if (navigator.share) navigator.share({ title: "Liste des matériaux", text: t }).catch(() => {});
    else navigator.clipboard?.writeText(t).then(() => info("Liste copiée : colle-la dans un message au client."), () => info("Copie impossible sur cet appareil."));
    return;
  }
  if (a === "remplacer") {
    let nv = null;
    app.modifier(Q => { nv = M.remplacerOuverture(Q, M.parId(Q, el.id), b.dataset.t); });
    if (!nv) return;
    etat.sel = nv.id; etat.mini = "note";
    info(`${M.TYPES[nv.type].nom} à la place : écris la note pour l'artisan.`);
    rendreChrome(); redessiner();
    setTimeout(() => { const i = $("#ed-panneau textarea"); if (i) i.focus(); }, 50);
    return;
  }
  if (a === "mini-x") { etat.mini = null; rendrePanneau(); return; }
  if (a === "detail") { etat.detail = true; etat.mini = null; rendrePanneau(); return; }
  if (a === "fermer") { etat.feuille = null; etat.sel = null; redessiner(); rendreChrome(); return; }
  if (a === "reduire") { if (e.target.closest("input,button")) return; etat.panneauReduit = !etat.panneauReduit; rendrePanneau(); return; }
  if (a === "biblio") {
    const k = b.dataset.k;
    if (k === "action:creer") outil("mur", { statut: "a_creer", ep: 0.1 });
    else if (k === "action:abattre") outil("choisirMur", { action: "abattre" });
    else if (k === "action:replafonner") outil("choisirMur", { action: "replafonner" });
    else if (k === "action:plafond") outil("choisirPiece", { action: "plafond" });
    else if (k === "escalier") outil("escalier", { statut: "a_creer" });
    else if (k === "action:piece") outil("piece");
    else if (k === "action:piece-ext") outil("piece", { exterieur: true });
    else if (k === "action:etage") { etat.feuille = "niveaux"; etat.sel = null; rendreChrome(); }
    else if (k === "action:rehausse") {
      const G = M.niveauDe(P, etat.niv).type === "combles" ? M.niveauDe(P, etat.niv) : P.niveaux.find(n => n.type === "combles");
      if (!G) { etat.feuille = "niveaux"; etat.sel = null; rendreChrome(); info("Pas encore de grenier : ajoute d'abord un grenier mansardé (dans 🏠 Ma maison s'il existe déjà)."); }
      else { const change = G.id !== etat.niv; etat.niv = G.id; etat.feuille = "niveaux"; etat.sel = null; rendreChrome(); if (change) { redessiner(); if (etat.vue === "plan") plan.cadrer(); } }
    }
    else outil("poser", { type: k });
    return;
  }
  if (a === "echelle") { outil("echelle"); return; }
  if (a === "annuler-lecture") { annuler(); etat.lecture = null; etat.feuille = null; rendreChrome(); if (etat.vue === "plan") plan.cadrer(); return; }
  if (a === "suppr-fond") { app.modifier(Q => { delete Q.fonds[etat.niv]; }); return; }
  if (a === "sans-rehausse") { app.modifier(Q => { delete M.niveauDe(Q, etat.niv).rehausse; }); rendreChrome(); if (v3d && etat.vue !== "plan") v3d.construire(); return; }
  if (a === "aj-niveau") { let n, rempli = false; app.modifier(Q => { n = M.ajouterNiveau(Q, b.dataset.d === "1", b.dataset.t || null, etat.niv); rempli = M.murerNiveau(Q, n.id, etat.mode === "travaux" ? "a_creer" : "existant"); }); etat.niv = n.id; etat.feuille = "niveaux"; rendreChrome(); redessiner(); if (etat.vue === "plan") plan.cadrer(); info(rempli ? (n.type === "combles" ? "Grenier créé avec les murs extérieurs de la maison : règle la hauteur au faîte et les murets." : `${n.nom} créé avec les murs extérieurs de la maison : dessine ensuite les cloisons.`) : `${n.nom} ajouté : choisis son type et sa hauteur.`); return; }
  if (a === "type-niveau") {
    const t = b.dataset.t; let rempli = false;
    app.modifier(Q => { const N = M.niveauDe(Q, etat.niv); N.type = t; if (t === "combles") { N.muret = N.muret ?? 1; N.faite = N.faite || "x"; if (/^Étage \d+$/.test(N.nom)) N.nom = "Grenier"; rempli = M.murerNiveau(Q, N.id, etat.mode === "travaux" ? "a_creer" : "existant"); } });
    rendreChrome(); redessiner(); if (rempli) { if (etat.vue === "plan") plan.cadrer(); info("Grenier créé avec les murs extérieurs de la maison : règle la hauteur au faîte et les murets."); } return;
  }
  if (a === "refaire-murs") {
    if (!confirm("Les murs extérieurs de ce niveau sont remplacés par le tour de la maison. Les cloisons, portes et fenêtres restent. Continuer ?")) return;
    app.modifier(Q => { M.murerNiveau(Q, etat.niv, etat.mode === "travaux" ? "a_creer" : "existant", true); }); rendreChrome(); redessiner(); info("Murs extérieurs refaits."); return;
  }
  if (a === "copier-cloisons") {
    const G = plan.guide; if (!G) return; let n = 0;
    app.modifier(Q => { n = M.copierCloisons(Q, etat.niv, G.id, etat.mode === "travaux" ? "a_creer" : "existant"); });
    etat.feuille = null; rendreChrome(); redessiner(); info(n ? `${n} cloison${n > 1 ? "s" : ""} reprise${n > 1 ? "s" : ""} : déplace ou supprime celles qui ne sont pas à cet étage.` : "Aucune cloison à reprendre."); return;
  }
  if (a === "remplir-niveau") { app.modifier(Q => { M.murerNiveau(Q, etat.niv, etat.mode === "travaux" ? "a_creer" : "existant"); }); rendreChrome(); redessiner(); if (etat.vue === "plan") plan.cadrer(); info("Murs extérieurs repris : dessine ensuite les cloisons."); return; }
  if (a === "piece-ext") { app.modifier(() => { if (el.exterieur) delete el.exterieur; else el.exterieur = true; }); rendreChrome(); redessiner(); return; }
  if (a === "nom-apres") { app.modifier(() => { const n = b.dataset.n; if (n && n !== el.nom) el.nomApres = n; else delete el.nomApres; }); etat.mini = null; rendreChrome(); redessiner(); return; }
  if (a === "nom-piece") { app.modifier(() => { el.nom = b.dataset.n; if (M.PIECES_EXT.includes(el.nom)) el.exterieur = true; else if (TYPES_PIECE.includes(el.nom)) delete el.exterieur; }); etat.mini = null; rendreChrome(); redessiner(); return; }
  if (a === "suppr-niveau") {
    const n = M.duNiveau(P, etat.niv).length;
    if (n && !confirm(`Ce niveau contient ${n} élément${n > 1 ? "s" : ""}. Le supprimer quand même ?`)) return;
    app.modifier(Q => { Q.elements = Q.elements.filter(x => x.niveau !== etat.niv); Q.niveaux = Q.niveaux.filter(x => x.id !== etat.niv); delete Q.fonds[etat.niv]; });
    etat.niv = (P.niveaux.find(x => x.e === 0) || etat.P.niveaux[0]).id; etat.feuille = null; rendreChrome(); redessiner();
    return;
  }
  if (a === "aller") {
    const x = M.parId(P, b.dataset.id);
    if (!x) return;
    etat.feuille = null;
    if (x.niveau !== etat.niv) { etat.niv = x.niveau; if (etat.vue === "plan") plan.cadrer(); }
    app.choisir(x.id);
    return;
  }
  if (a === "aimant") { etat.aimant = !etat.aimant; try { localStorage.setItem(cle("valou_chantier_aimant"), etat.aimant ? "oui" : "non"); } catch (e) {} rendreOpacite(); info(etat.aimant ? "Aimant activé : les points s'accrochent aux murs et aux coins." : "Aimant coupé : les points vont exactement sous ton doigt."); return; }
  if (a === "recentrer") { v3d && v3d.cadrer(); return; }
  if (a === "tous") { if (v3d) { v3d.tous = !v3d.tous; v3d.cadrer(); rendreChrome(); } return; }
  if (a === "entrer") { v3d && (v3d.entrer(), v3d.demander()); return; }
  if (a === "avancer") { v3d && v3d.avancer(+b.dataset.k * 1); return; }
  if (a === "tourner") { v3d && v3d.tourner(+b.dataset.a * 0.4); return; }
  if (a === "corriger-murs") { let n = 0; app.modifier(Q => { n = M.corrigerMurs(Q, etat.niv); }); info(`${n} raccord${n > 1 ? "s" : ""} fait${n > 1 ? "s" : ""} : les coins sont fermés et les murs se touchent.`); return; }
  if (a === "fusion-tous") { let n = 0; app.modifier(Q => { n = M.fusionnerMursDoubles(Q, etat.niv, { seul: "*" }); }); info(`${n} cloison${n > 1 ? "s" : ""} refaite${n > 1 ? "s" : ""} : un seul mur, avec toute l'épaisseur.`); return; }
  if (a === "multi") { etat.matActif = null; etat.grpEdit = null; etat.grpNom = ""; etat.multi = el ? [el.id] : []; etat.multiCopie = false; etat.sel = null; etat.feuille = null; if (plan && plan.outil.nom !== "choisir") plan.choisirOutil("choisir"); redessiner(); rendreChrome(); const ab = $("#ed-aide"); if (etat.vue === "plan" && ab) plan.cadrer({ haut: ab.offsetHeight + 12 }); return; }
  if (a === "sol-murs-1" && el) { const on = b.checked; app.modifier(() => { if (on) el.solMurs = true; else delete el.solMurs; }); rendrePanneau(); return; }
  if (a === "forme-mur" && el) {
    const v = b.dataset.v, [hA, hB] = M.hauteursMur(etat.P, el), hx = M.hauteurMur(etat.P, el);
    app.modifier(() => { const g = el.geo; delete g.h;
      if (v === "droit") { g.h = hx; delete g.ha; delete g.hb; delete g.hp; }
      else if (v === "pente") { delete g.hp; g.ha = Math.min(hA, hB) < hx - 0.005 ? Math.min(hA, hB) : M.r2(hx / 4); g.hb = hx; }
      else { const bout = Math.min(hA, hB) < hx - 0.005 ? Math.min(hA, hB) : M.r2(hx / 4); g.ha = bout; g.hb = bout; g.hp = hx; } });
    rendrePanneau(); return;
  }
  if (a === "plaf-h" && el) { const on = !!b.dataset.v; app.modifier(() => { if (on) el.plafondH = plafondNeuf(); else delete el.plafondH; }); info(on ? "Plafond fermé en hourdis ✓" : "Plafond laissé ouvert."); rendrePanneau(); return; }
  if (a === "plaf-ep" && el && el.plafondH) { app.modifier(() => { el.plafondH = { ...el.plafondH, ep: +b.dataset.v }; }); rendrePanneau(); return; }
  if (a === "plaf-sens" && el && el.plafondH) { app.modifier(() => { el.plafondH = { ...el.plafondH, sens: b.dataset.v }; }); rendrePanneau(); return; }
  if (a === "plaf-sens-sel") { const v = b.dataset.v, ids = cibles().filter(e => e.plafondH).map(e => e.id); app.modifier(Q => ids.forEach(id => { const e = M.parId(Q, id); if (e && e.plafondH) e.plafondH = { ...e.plafondH, sens: v }; })); rendreBoite(); return; }
  if (a === "sens-h" && el) { const v = b.dataset.v; app.modifier(() => { if (v === "auto") delete el.sensHourdis; else el.sensHourdis = v; }); rendrePanneau(); return; }
  if (a === "sens-h-sel") { const v = b.dataset.v, ids = cibles().filter(e => e.mat === "hourdis").map(e => e.id); app.modifier(Q => ids.forEach(id => { const e = M.parId(Q, id); if (!e) return; if (v === "auto") delete e.sensHourdis; else e.sensHourdis = v; })); rendreBoite(); return; }
  if (a === "ep-sel") { const ids = cibles().filter(e => e.type === "piece" && e.mat === b.dataset.m).map(e => e.id); app.modifier(Q => ids.forEach(id => { const e = M.parId(Q, id); if (e) e.matEp = +b.dataset.v; })); rendreBoite(); return; }
  if (a === "sous-ep-sel") { const ids = cibles().filter(e => e.type === "piece" && e.sousSol).map(e => e.id); app.modifier(Q => ids.forEach(id => { const e = M.parId(Q, id); if (e && e.sousSol) e.sousSol = { ...e.sousSol, ep: +b.dataset.v }; })); rendreBoite(); return; }
  if (a === "sel-vider") { etat.multi = null; etat.multiMaj = false; etat.nommer = false; redessiner(); rendreChrome(); return; }
  if (a === "grp-nommer") { etat.nommer = true; etat.grpNom = ""; rendreSelGroupe(); return; }
  if (a === "grp-retour") { etat.nommer = false; rendreSelGroupe(); return; }
  if (a === "grp-creer") {
    const ids = [...(etat.multi || [])]; if (!ids.length) return;
    const nom = (etat.grpNom || "").trim() || `Groupe ${(etat.P.groupes || []).length + 1}`, gid = "g" + Date.now().toString(36);
    app.modifier(Q => { Q.groupes = Q.groupes || []; Q.groupes.push({ id: gid, nom, ids }); });
    etat.nommer = false; etat.grpEdit = gid; etat.grpNom = nom; etat.boite = true; etat.feuille = null;
    redessiner(); rendreChrome(); info(["Groupe créé :", nom, "— choisis ses matériaux."]); return;
  }
  if (a === "boite-sel") { etat.boite = true; rendreBoite(); return; }
  if (a === "sol-murs") { const pcs = cibles().filter(e => e.type === "piece"), on = b.checked; app.modifier(Q => pcs.forEach(e0 => { const e = M.parId(Q, e0.id) || e0; if (on) e.solMurs = true; else delete e.solMurs; })); info(on ? "Sol compté jusqu'au milieu des murs ✓" : "Sol compté entre les murs."); rendreBoite(); return; }
  if (a === "multi-fin") { etat.multi = null; redessiner(); rendreChrome(); return; }
  if (etat.multi && a === "multi-tout") { const vu = etat.mode === "maison" ? M.vueMaison(P) : P; etat.multi = vu.elements.filter(e => e.niveau === etat.niv && M.TYPES[e.type]).map(e => e.id); redessiner(); rendreChrome(); return; }
  if (etat.multi && a === "multi-copier") { etat.multiCopie = !etat.multiCopie; rendreChrome(); return; }
  if (etat.multi && a === "multi-suppr") {
    const N = etat.multi.length;
    if (!confirm(`Supprimer ${N} élément${N > 1 ? "s" : ""} ?`)) return;
    const ids = [...etat.multi];
    app.modifier(Q => ids.forEach(id => { if (M.parId(Q, id)) M.supprimer(Q, id); }));
    etat.multi = []; redessiner(); rendreChrome(); return;
  }
  if (etat.multi && a === "multi-vers") {
    const N = M.niveauDe(P, b.dataset.id), ids = [...etat.multi];
    let r = null;
    app.modifier(Q => { r = M.copierVersNiveau(Q, ids, N.id, etat.mode === "travaux" ? "a_creer" : null); });
    etat.multi = null; etat.multiCopie = false; etat.niv = N.id; etat.sel = null;
    rendreChrome();
    if (etat.vue === "plan") plan.cadrer(); else { if (etat.vue === "visite") v3d.entrer(); v3d.construire(); if (etat.vue === "3d") v3d.cadrer(); }
    info(`${r.faits.length} élément${r.faits.length > 1 ? "s" : ""} copié${r.faits.length > 1 ? "s" : ""} ici.${r.rates ? ` ${r.rates} porte${r.rates > 1 ? "s" : ""} ou fenêtre${r.rates > 1 ? "s" : ""} sans mur à cet endroit : pas copiée${r.rates > 1 ? "s" : ""}.` : ""}`);
    return;
  }
  if (!el) return;
  if (a === "verifie") { app.modifier(() => { delete el.aVerifier; }); return; }
  if (a === "statut") { app.modifier(() => { el.statut = b.dataset.s; }); return; }
  if (a === "face-statut") { app.modifier(() => { el.faces[b.dataset.f] = { ...(el.faces[b.dataset.f] || {}), statut: b.dataset.s }; }); return; }
  if (a === "miroir") { app.modifier(Q => { const o = M.parId(Q, el.id); o.geo.mir = !o.geo.mir; }); info("Porte en miroir : les charnières changent de côté."); return; }
  if (a === "pivoter") { app.modifier(Q => M.pivoter(Q, el, +b.dataset.a)); return; }
  if (a === "inverser-escalier") { app.modifier(() => { const pr = M.profilEscalier(etat.P, el); [el.geo.a, el.geo.b] = [el.geo.b, el.geo.a]; if (el.geo.via) el.geo.via.reverse(); if (pr.palier) { el.geo.palier = el.geo.via.length - 1 - pr.palier.i; el.geo.marchesPalier = pr.n - pr.palier.nP; } }); return; }
  if (a === "exterieur") { app.modifier(() => { el.exterieur = !el.exterieur; }); return; }
  if (a === "sur-palier") {
    const pal = M.paliersDu(etat.P, el.niveau);
    if (!pal.length) return;
    /* le palier le plus proche de la pièce */
    const c = M.centre(el.geo.pts), proche = pal.sort((x, y) => M.dist(c, M.profilEscalier(etat.P, x).palier.centre) - M.dist(c, M.profilEscalier(etat.P, y).palier.centre))[0];
    app.modifier(() => { if (el.geo.surPalier) delete el.geo.surPalier; else el.geo.surPalier = proche.id; });
    info(el.geo.surPalier ? `${el.nom} est posée sur le palier (+${nb(M.solPiece(etat.P, el))} m).` : `${el.nom} est remise au sol.`);
    return;
  }
  if (a === "tournant") { app.modifier(() => { if (b.dataset.d === "1") M.ajouterTournant(el); else M.retirerTournant(el); }); return; }
  if (a === "fusion-mur") { let id = null; app.modifier(Q => { const avant = new Set(Q.elements.map(e => e.id)); M.fusionnerMursDoubles(Q, el.niveau, { seul: el.id }); const n = Q.elements.filter(e => !avant.has(e.id) && e.type === "mur").sort((x, y) => y.geo.ep - x.geo.ep)[0]; id = n && n.id; }); if (id) app.choisir(id); info("Une seule cloison, avec toute l'épaisseur."); return; }
  if (a === "couper") { outil("choisirMur", { action: "couper" }); return; }
  if (a === "dupliquer") { let c; app.modifier(Q => { c = M.dupliquer(Q, el.id); }); if (c) app.choisir(c.id); return; }
  if (a === "supprimer") { app.modifier(Q => M.supprimer(Q, el.id)); etat.sel = null; rendreChrome(); redessiner(); return; }
  if (a === "suppr-photo") { app.modifier(() => { el.photos = el.photos.filter(x => x !== b.dataset.id); }); return; }
});

/* champs du panneau : appliqués quand on quitte le champ (ou touche OK sur le clavier) */
document.addEventListener("change", async e => {
  const t = e.target, P = etat.P;
  if (!P) return;
  if (t.matches("[data-lire]") && t.files && t.files.length) {
    const L = [...t.files];
    t.value = "";
    for (const f of L) { if (etat.aLire.length >= 10) { info("10 documents au plus pour une lecture."); break; } etat.aLire.push({ f, pdf: estPdf(f), nom: f.name || "PDF", url: estPdf(f) ? "" : URL.createObjectURL(f) }); }
    rendrePanneau();
    const bl = $("[data-action=lire-plan]");
    if (bl) bl.scrollIntoView({ block: "end", behavior: "smooth" });
    return;
  }
  if (t.matches("[data-fond]") && t.files && t.files[0]) {
    const fichier = t.files[0];
    info("Photo du plan en cours d'ajout…");
    let id;
    try { id = /pdf/i.test(fichier.type) || /\.pdf$/i.test(fichier.name) ? await ajouterPhoto((await pagesDe(fichier, 1))[0], 0, true) : await ajouterPhoto(fichier, 2400); }
    catch (e) { info("Ce fichier ne peut pas être ouvert."); return; }
    const u = await urlPhoto(id);
    const img = new Image();
    img.onload = () => {
      const w = 12, h = (12 * img.height) / img.width;
      app.modifier(Q => { Q.fonds[etat.niv] = { photo: id, x: 0, y: 0, w, h, op: 0.55 }; });
      plan.cadrer();
      outil("echelle");
    };
    img.src = u;
    return;
  }
  const el = etat.sel && M.parId(P, etat.sel);
  if (t.matches("[data-photo-el]") && el && t.files) {
    const ids = [];
    for (const f of t.files) ids.push(await ajouterPhoto(f));
    app.modifier(() => { el.photos = [...(el.photos || []), ...ids]; });
    return;
  }
  if (t.dataset.fprix != null) { const v = parseFloat(String(t.value).replace(",", ".")), F = prixFournisseur(); if (v >= 0 && t.value.trim()) F[t.dataset.fprix] = v; else delete F[t.dataset.fprix]; try { localStorage.setItem(CLE_FOURN, JSON.stringify(F)); } catch (e) {} rendrePanneau(); return; }
  const k = t.dataset.champ;
  if (!k) return;
  const num = parseFloat(String(t.value).replace(",", "."));
  if (k === "niv-nom") { app.modifier(Q => { M.niveauDe(Q, etat.niv).nom = t.value.trim() || "Niveau"; }); return; }
  if (k === "niv-h-ap" || k === "niv-muret-ap") {
    const champN = k === "niv-h-ap" ? "h" : "muret";
    if (t.value.trim() && !(num >= 0.3 && num < 10)) { info("Hauteur entre 0,30 m et 10 m."); return; }
    app.modifier(Q => { const N = M.niveauDe(Q, etat.niv), R = { ...(N.rehausse || {}) }; if (t.value.trim()) R[champN] = num; else delete R[champN]; if (R.h > 0 || R.muret > 0) N.rehausse = R; else delete N.rehausse; });
    rendreChrome(); if (v3d && etat.vue !== "plan") v3d.construire(); return;
  }
  if (k === "niv-muret") { if (!(num >= 0.3 && num < 8)) { info("Muret entre 0,30 m et 8 m."); return; } app.modifier(Q => { M.niveauDe(Q, etat.niv).muret = num; }); return; }
  if (k === "niv-faite") { app.modifier(Q => { M.niveauDe(Q, etat.niv).faite = t.value; }); return; }
  if (k === "niv-h") { if (!(num >= 1.5 && num < 8)) { info("Hauteur entre 1,50 m et 8 m."); return; } app.modifier(Q => { M.niveauDe(Q, etat.niv).h = num; }); return; }
  if (k === "fond-op") { app.modifier(Q => { Q.fonds[etat.niv].op = +t.value; }); return; }
  if ((k === "matL" || k === "matH") && el) {
    if (t.value.trim() && !(num >= 2 && num <= 200)) { info("Format du bloc entre 2 et 200 cm."); return; }
    const T = M.typeBloc((M.matMur(el.mat) || {}).type), d = T && (k === "matL" ? T.L : T.H);
    app.modifier(() => { if (!t.value.trim() || num === d) delete el[k]; else el[k] = num; }); rendrePanneau(); return;
  }
  if ((k === "fondL" || k === "fondH" || k === "fondEp") && el && el.fond) {
    if (!(num > 0 && num <= 300)) { info("Entre 1 et 300 cm."); return; }
    app.modifier(() => { el.fond = { ...el.fond, [k === "fondL" ? "l" : k === "fondH" ? "h" : "sousEp"]: num }; }); rendrePanneau(); return;
  }
  if (k === "sousEp" && el && el.sousSol) { if (!(num > 0 && num <= 100)) { info("Entre 1 et 100 cm."); return; } app.modifier(() => { el.sousSol = { ...el.sousSol, ep: num }; }); rendrePanneau(); return; }
  if (k === "fondSous" && el && el.fond) { app.modifier(() => { el.fond = { ...el.fond, sous: t.value }; }); rendrePanneau(); return; }
  if (k === "matEp" && el) { if (!(num > 0 && num < 100)) { info("Épaisseur entre 1 et 99 cm."); return; } app.modifier(() => { el.matEp = num; }); return; }
  if (!el) return;
  app.modifier(() => {
    const g = el.geo, cm = v => Math.max(0.01, v / 100);
    if (k === "nom") el.nom = t.value.trim() || "Pièce";
    else if (k === "nomApres") { const n = t.value.trim(); if (n && n !== el.nom) el.nomApres = n; else delete el.nomApres; }
    else if (k === "note") el.note = t.value;
    else if (k === "type") { el.type = t.value; const T = M.TYPES[t.value]; g.l = T.l; g.h = T.h; g.b = T.b; }
    else if (k === "longueur" && num > 0.05) { if (el.type === "escalier") { const L = M.dist(g.a, g.b) || 1; g.b = [M.r2(g.a[0] + ((g.b[0] - g.a[0]) * num) / L), M.r2(g.a[1] + ((g.b[1] - g.a[1]) * num) / L)]; } else M.changerLongueur(el, num, etat.P); }
    else if (k === "ep" && num > 0) g.ep = cm(num);
    else if (k === "h") { g.h = num > 0 ? num : undefined; delete g.ha; delete g.hb; delete g.hp; }
    else if (k === "hDroit" && num > 0) { g.h = num / 100; delete g.ha; delete g.hb; delete g.hp; }
    else if (k === "hBouts" && num > 0) { g.ha = num / 100; g.hb = num / 100; }
    else if (k === "hDeb") { if (num > 0) g.ha = num / 100; else delete g.ha; }
    else if (k === "hFin") { if (num > 0) g.hb = num / 100; else delete g.hb; }
    else if (k === "hPointe") { if (num > 0) g.hp = num / 100; else delete g.hp; }
    else if (k === "existH") { if (num > 0) el.existH = num / 100; else delete el.existH; }
    else if (k === "l" && num > 0) g.l = cm(num);
    else if (k === "oh" && num > 0) g.h = cm(num);
    else if (k === "b" && num >= 0) g.b = num / 100;
    else if (k === "p" && num > 0) g.p = cm(num);
    else if (k === "larg" && num > 0) g.larg = cm(num);
    else if (k === "marches" && num >= 2 && num <= 60) g.marches = Math.round(num);
    else if (k === "mat") g.mat = t.value;
    else if (k === "matPalier") g.matPalier = t.value;
    else if (k === "palier") { if (t.value === "") delete g.palier; else { g.palier = +t.value; if (!g.matPalier) g.matPalier = "carrelage"; } }
    else if (k === "marchesPalier" && num >= 1) g.marchesPalier = Math.round(num);
    else if (k === "quantite" && num >= 1) el.quantite = Math.round(num);
    else if (/^f[AB]-/.test(k)) { const f = k[1], c = k.slice(3); el.faces[f] = { ...(el.faces[f] || {}), [c]: isFinite(num) ? num : "" }; }
  });
});
/* Entrée dans le champ « longueur du prochain mur » = mur vers la droite si une seule direction a du sens */
document.addEventListener("keydown", e => {
  if (e.key === "Enter" && e.target.id === "lg-suiv") { e.preventDefault(); info("Choisis la direction : → ↑ ← ↓"); }
  if ((e.key === "Delete" || e.key === "Backspace") && etat.sel && app.modifiable(M.parId(etat.P, etat.sel) || {}) && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { app.modifier(Q => M.supprimer(Q, etat.sel)); etat.sel = null; rendreChrome(); redessiner(); }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) { e.preventDefault(); e.shiftKey ? retablir() : annuler(); }
});
/* boîte à outils : un seul groupe ouvert à la fois, et il reste ouvert quand la boîte se redessine */
document.addEventListener("toggle", e => {
  const d = e.target;
  if (!d.matches || !d.matches("details.bx-g")) return;
  if (d.open) { etat.boiteOuvert = d.dataset.bx; document.querySelectorAll("details.bx-g[open]").forEach(x => { if (x !== d) x.open = false; }); }
  else if (etat.boiteOuvert === d.dataset.bx) etat.boiteOuvert = null;
}, true);
/* la scène ne défile jamais (un champ qui prend le focus la faisait glisser) */
document.addEventListener("scroll", e => { if (e.target && e.target.id === "ed-scene" && e.target.scrollTop) e.target.scrollTop = 0; }, true);
/* Maj + clic, ou appui long au doigt : ajouter un objet à la sélection (lu par app.choisir) */
let appui = null;
document.addEventListener("pointerdown", e => { appui = { t: Date.now(), x: e.clientX, y: e.clientY, maj: e.shiftKey, doigt: e.pointerType !== "mouse" }; }, true);
document.addEventListener("pointerup", e => { if (!appui) return; etat.ajout = e.shiftKey || appui.maj || (appui.doigt && Date.now() - appui.t > 450 && Math.hypot(e.clientX - appui.x, e.clientY - appui.y) < 12); }, true);
document.addEventListener("keydown", e => {
  if (e.target.id === "grp-nom" && e.key === "Enter") { e.preventDefault(); const b = document.querySelector(etat.grpEdit ? '[data-action="grp-valider"]' : '[data-action="grp-creer"]'); if (b) b.click(); }
  if (e.key === "Escape" && etat.multi && etat.multiMaj && !etat.grpEdit && !/INPUT|TEXTAREA/.test(e.target.tagName)) { etat.multi = null; etat.multiMaj = false; etat.nommer = false; redessiner(); rendreChrome(); }
});
document.addEventListener("input", e => {
  if (e.target.id === "grp-nom") { etat.grpNom = e.target.value; return; }
  if (e.target.id === "mat-cherche") { etat.cherche = e.target.value; const l = $("#bx-liste"); if (l) l.innerHTML = listeBoite(); return; }
  if (e.target.id === "ep-mur" && plan) plan.outil.ep = +e.target.value;
  if (e.target.dataset && e.target.dataset.champ === "avant-apres") {
    etat.avantApres = +e.target.value;
    if (!etat.avApDemande) { etat.avApDemande = true; requestAnimationFrame(() => { etat.avApDemande = false; if (etat.vue === "plan") plan && plan.dessiner(); else v3d && v3d.construire(); }); }
  }
  if (e.target.dataset && e.target.dataset.champ === "fond-op") { const i = document.getElementById("fond-img"); if (i) i.setAttribute("opacity", e.target.value); document.querySelectorAll('[data-champ="fond-op"]').forEach(r => { if (r !== e.target) r.value = e.target.value; }); }
});
document.addEventListener("change", e => {
  const t = e.target;
  if (t.classList && t.classList.contains("grp-nom-l")) {
    const nom = t.value.trim(); if (!nom && t.dataset.obj) return;
    if (t.dataset.g) app.modifier(Q => { const g = (Q.groupes || []).find(x => x.id === t.dataset.g); if (g) g.nom = nom || g.nom; });
    else app.modifier(Q => { Q.groupes = Q.groupes || []; Q.groupes.push({ id: "g" + Date.now().toString(36), nom, ids: [t.dataset.obj] }); });
    info(["Nom enregistré :", nom, "✓"]); rendrePanneau(); return;
  }
  if (t.classList && t.classList.contains("obj-vers") && t.value) {
    app.modifier(Q => { const g = (Q.groupes || []).find(x => x.id === t.value); if (g && !g.ids.includes(t.dataset.obj)) g.ids.push(t.dataset.obj); });
    info("Objet ajouté au groupe ✓"); rendrePanneau(); return;
  }
  if (e.target.id === "ep-mur" && plan) plan.outil.ep = +e.target.value; if (e.target.id === "ep-mur-v" && etat.traceV) etat.traceV.ep = +e.target.value; });
/* appui long : pas de menu ni de recherche sur le téléphone */
document.addEventListener("contextmenu", e => { if (e.target.closest(".ed-scene")) e.preventDefault(); });

activerLangue(DEMO_DIR, () => { if (etat.P) rendreChrome(); else route(); });
route();
