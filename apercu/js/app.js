/* Valou — prototype de démonstration. Écrans : accueil, ajouter une maison, le vrai coût d'une maison, comparer, dossier pour la banque. */
import { chargerReferences, configServeur } from "./donnees.js?v=202612151200";
import { VERSION, DEMO_DIR, cle, img } from "./chemins.js?v=202612151200";
import { mursEspace, preparerEspaces, EXTERIEURS, extDe, calculerBudget, coutTotal, mensualite, HYPOTHESES, FIABILITE, unitePoste, mursPiece, RATIO_MURS, travauxChauffage, CHAUFFAGE_ACTUEL, CHAUFFAGE_SOUHAITE, EMETTEURS, TYPES_PIECE, SOLS, MURS, PLAFONDS, WC, POSTES_PIECES, MARCHES_PAR_ESCALIER, CHASSIS, CHASSIS_TYPES, chassisNombre, LABELS_PEB, COULEURS_PEB, OBLIGATION_PEB, concerneParObligation, travauxEnergie } from "./moteur.js?v=202612151200";
import { lireMaisons, ecrireMaisons, nouvelId } from "./stockage.js?v=202612151200";
import { euros, euros2, nombre, esc } from "./format.js?v=202612151200";
import { ecranPro, ecranMoteur, ecranFeuille, ecranDemoPro, METIERS, ficheNegociant, ARTISANS_EXEMPLE, ARTISANS, RAYONS_NEG, cleLigne, CHANTIERS_TYPES, prixChantierType } from "./vitrine.js?v=202612151200";
import { ecranQuestionnaire, PIECES_QUESTIONNAIRE, maisonDepuisQuestionnaire, RAPPELS_VISITE, GROS_TRAVAUX } from "./questionnaire.js?v=202612151200";
import { ajouterPhoto, listerPhotos, renommerPhoto, supprimerPhoto, supprimerPhotosMaison, memeNom, pieceDePhoto } from "./photos.js?v=202612151200";
import { modeleMaison, vue3D, boiteNiveau, quartDeTour, transformerNiveau, coteRuePhoto } from "./maison3d.js?v=202612151200";
import { AGENCES, ANNONCES_PHOTOS as ANNONCES, ETATS, DESC, PEBC, house } from "./annonces.js?v=202612151200";
import { TYPES_DOCS, ajouterDoc, listerDocs, supprimerDoc, supprimerDocsMaison } from "./documents.js?v=202612151200";

let R = null;
let maisons = lireMaisons();
/* l'estimation rapide (cases cochées à l'ajout) n'existe plus : ses lignes « toute la maison » pour des postes de pièce sont retirées.
   Les postes de la maison (toiture, électricité…) restent : on les retrouve dans « Rénovations générales ». */
maisons.forEach(m => { m.fraisNotaire = null; delete m.notaireReel; }); // les frais de notaire sont toujours calculés (plus de montant encodé)
maisons.forEach(m => { if (m.travaux) m.travaux = m.travaux.filter(l => l.pieceId || l.src === "chauffage" || !POSTES_PIECES.test(l.k)); });
const $app = document.getElementById("app");
const sauver = () => ecrireMaisons(maisons);
const trouver = id => maisons.find(m => m.id === id);
/* version d'essai pour les particuliers (hoono.be/demo/#/essai) : sans les maisons de démonstration ni les pages pour les professionnels */
let essai = VERSION === "particulier";
try { if (VERSION === "complete") essai = localStorage.getItem(cle("valou_mode")) === "essai"; } catch (e) {}
const changerMode = v => {
  if (VERSION === "particulier") v = true; // la version Particuliers reste toujours en mode essai
  else if (VERSION !== "complete") v = false; // les versions Artisans et Négociants n'ont pas de mode essai
  essai = v; try { v ? localStorage.setItem(cle("valou_mode"), "essai") : localStorage.removeItem(cle("valou_mode")); } catch (e) {} };
const visibles = () => maisons; // les maisons d'exemple sont aussi montrées dans la version d'essai (étiquetées « Fictive »)
/* deux parcours : « J'achète une maison » (prix, droits, notaire, travaux) et « Je rénove ma maison » (travaux seuls) */
const projetDe = m => (m && m.projet === "renovation" ? "renovation" : "achat");
let parcours = "achat";
try { const pv = localStorage.getItem(cle("valou_parcours")); parcours = pv === "renovation" || pv === "vente" ? pv : "achat"; } catch (e) {}
const choisirParcours = p => { parcours = p === "renovation" || p === "vente" ? p : "achat"; try { localStorage.setItem(cle("valou_parcours"), parcours); } catch (e) {} };
const achats = () => visibles().filter(m => projetDe(m) === "achat");

/* ---------- regroupement des postes pour l'affichage ---------- */
const GROUPES = ["Cuisine et salle de bain", "Finitions intérieures", "Menuiseries", "Électricité", "Sanitaire et chauffage", "Gros œuvre", "Isolation", "Toiture", "Extérieurs", "Escalier"];
const groupe = p => (/^(meu_|wc_)/.test(p.k) ? "Cuisine et salle de bain" : p.g === "Espaces" ? "Finitions intérieures" : p.g === "Sanitaire" ? "Sanitaire et chauffage" : p.g);

/* ---------- petits composants ---------- */
const badge = f => (f ? `<span class="badge b-${f}" title="${esc(FIABILITE[f].d)}">${esc(FIABILITE[f].t)}</span>` : "");
const qte = (Q, u) => `${nombre(Q)} ${Q > 1 && (u === "pièce" || u === "escalier") ? u + "s" : u}`;
const pebBadge = (l, grand) => (l ? `<span class="peb ${grand ? "grand" : ""}" style="--peb:${COULEURS_PEB[l]}" title="Label PEB ${l}">PEB ${l}</span>` : "");
const fourchette = t => `${euros(t[0], 100)} – ${euros(t[2], 100)}`;

/* ---------- langue : français / italien (traduction de l'écran affiché, dictionnaire i18n-it.json) ---------- */
let langue = "fr", DICO = null, obsLangue = null;
try { langue = localStorage.getItem(cle("valou_langue")) === "it" ? "it" : "fr"; } catch (e) {}
const NUM_I18N = /\d(?:\d|[\u202f\u00a0](?=\d)|[.,](?=\d)| (?=\d{3}(?!\d)))*/g;
function traduireTexte(v) {
  const t = v.replace(/\s+/g, " ").trim();
  if (!t || !DICO) return null;
  let r = DICO[t];
  if (r == null) { const nums = t.match(NUM_I18N); if (!nums) return null; const k = DICO[t.replace(NUM_I18N, "{n}")]; if (k == null) return null; let i = 0; r = k.replace(/\{n\}/g, () => nums[i++] ?? ""); }
  if (r === t) return null;
  return v.match(/^\s*/)[0] + r + v.match(/\s*$/)[0];
}
function traduireArbre(racine) {
  if (langue !== "it" || !DICO || !racine) return;
  if (racine.nodeType === 3) { const r = traduireTexte(racine.nodeValue); if (r != null) racine.nodeValue = r; return; }
  if (racine.nodeType !== 1) return;
  const w = document.createTreeWalker(racine, NodeFilter.SHOW_TEXT); let n; const L = [];
  while ((n = w.nextNode())) { const pe = n.parentElement; if (pe && pe.tagName !== "SCRIPT" && pe.tagName !== "STYLE") L.push(n); }
  L.forEach(x => { const r = traduireTexte(x.nodeValue); if (r != null) x.nodeValue = r; });
  [racine, ...racine.querySelectorAll("[placeholder],[aria-label],[title]")].forEach(e => ["placeholder", "aria-label", "title"].forEach(a => { const v = e.getAttribute && e.getAttribute(a); if (v) { const r = traduireTexte(v); if (r != null) e.setAttribute(a, r); } }));
}
function suivreLangue() {
  if (obsLangue) { obsLangue.disconnect(); obsLangue = null; }
  document.documentElement.lang = langue;
  if (langue !== "it" || !DICO) return;
  traduireArbre(document.body);
  obsLangue = new MutationObserver(M => {
    obsLangue.disconnect();
    M.forEach(x => (x.type === "characterData" ? traduireArbre(x.target) : x.addedNodes.forEach(traduireArbre)));
    obsLangue.observe(document.body, { childList: true, subtree: true, characterData: true });
  });
  obsLangue.observe(document.body, { childList: true, subtree: true, characterData: true });
}
function chargerLangue() {
  if (langue !== "it") { suivreLangue(); return Promise.resolve(); }
  if (DICO) { suivreLangue(); return Promise.resolve(); }
  return fetch(DEMO_DIR + "i18n-it.json", { cache: "no-cache" }).then(r => r.json()).then(d => { DICO = d; suivreLangue(); }).catch(() => {});
}
function changerLangue(l) {
  langue = l === "it" ? "it" : "fr";
  try { localStorage.setItem(cle("valou_langue"), langue); } catch (e) {}
  chargerLangue().then(() => afficher());
}
chargerLangue();

function entete(actif) {
  const lien = (h, t, id) => `<a class="nav-i ${actif === id ? "on" : ""}" href="${h}">${t}</a>`;
  const plusActif = ["pro", "moteur", "feuille", "plus"].includes(actif);
  const nbDevis = R ? devisAUtiliser() : 0; // devis reçus pas encore utilisés dans un dossier
  /* barre du bas (téléphone) : 4 boutons au pouce */
  /* depuis une maison, « Contacter » ouvre directement les artisans de cette maison */
  const mc = location.hash.match(/^#\/(?:maison|contacts|dossier)\/(\w+)/), lienContact = mc && trouver(mc[1]) ? `#/contacts/${mc[1]}` : "#/contacts";
  const bas = (h, ico, t, on) => `<a class="bb-i ${on ? "on" : ""}" href="${h}"${on ? ' aria-current="page"' : ""}><span class="bb-ico" aria-hidden="true">${ico}</span><span>${t}</span></a>`;
  return `<header class="top">
    <a href="#/" class="marque" aria-label="Valou, accueil"><img src="${img("logo-valou.png")}" alt="Valou"></a>
    <nav class="nav-haut" aria-label="Menu">${lien("#/", "Mes maisons", "maisons")}${lien("#/comparer", "Comparer", "comparer")}${lien(lienContact, `Contacter${nbDevis ? ` <span class="pastille">${nbDevis}</span>` : ""}`, "contacts")}${essai
      ? lien("#/avis", "💬 Mon avis", "avis")
      : `${lien("#/pro", "Professionnels", "pro")}`}</nav>
    <span class="top-d"><button class="lang-btn" data-action="langue" aria-label="Langue : français ou italien"><span class="${langue === "fr" ? "on" : ""}">FR</span><span class="${langue === "it" ? "on" : ""}">IT</span></button>${essai ? `<span class="badge-essai">Version d'essai</span>` : ""}<button class="aide-btn" data-action="tuto" title="Voir le didacticiel pour cette page" aria-label="Voir le didacticiel pour cette page">❔<span> Didacticiel</span></button></span>
  </header>
  <nav class="barre-bas" aria-label="Menu principal">
    ${bas("#/", "🏠", "Maisons", actif === "maisons")}${bas("#/comparer", "⚖️", "Comparer", actif === "comparer")}${bas(lienContact, `📨${nbDevis ? `<span class="pastille bb-p">${nbDevis}</span>` : ""}`, "Contacter", actif === "contacts")}${essai
      ? bas("#/avis", "💬", "Mon avis", actif === "avis")
      : bas("#/plus", "☰", "Plus", plusActif)}
  </nav>`;
}

/* ---------- écran « Plus » (téléphone) : les autres pages ---------- */
function ecranPlus() {
  const L = [
    ["#/pro", "💼", "Professionnels", "Artisans, négociants, courtiers et agences"],
    ["#/questionnaire", "📝", "Questionnaire de visite", "Une page à imprimer pour la visite"],
  ];
  return `${entete("plus")}<main class="etroit">
    <h1>Plus</h1>
    <div class="plus-liste">${L.map(([h, i, t, d]) => `<a class="plus-i" href="${h}"><span class="plus-ico">${i}</span><span><b>${t}</b><small>${d}</small></span><span class="fl">›</span></a>`).join("")}</div>
    
  </main>`;
}

/* ---------- écran : annonces des agences ---------- */
let filtreA = "tout"; // filtres rapides retirés : on garde commune, prix maximum, chambres
const maisonDeAnnonce = id => maisons.find(m => m.annonceId === id);
let vueA = null; try { vueA = localStorage.getItem(cle("valou_vue_annonces")); } catch (e) {}
const FA = { co: "", prix: "", ch: "", etat: "" };
let filtresOuverts = false;
/* les filtres valent pour la carte et pour la liste */
const annoncesFiltrees = () => ANNONCES.filter(a => (!FA.co || a.co === FA.co) && (!FA.prix || a.p <= +FA.prix) && (!FA.ch || a.ch >= +FA.ch)
  && (!FA.etat || (FA.etat === "renover" ? ETATS[a.e].k >= 2 : ETATS[a.e].k < 2)));
function blocAnnonces() {
  const L = annoncesFiltrees()
    .sort((x, y) => (y.boost ? 1 : 0) - (x.boost ? 1 : 0));
  /* carrousel : seulement les annonces que les agences ont payées pour être mises en avant */
  const tous = ANNONCES.filter(a => a.boost);
  const carte = a => {
    const m = maisonDeAnnonce(a.id), g = AGENCES[a.ag];
    let vrai = "";
    if (m && R) { const c = coutTotal(m, calculerBudget(R, m)); vrai = `<div class="an-vrai"><span><small>Vrai coût Valou</small><b>${euros(c.total[1], 100)}</b></span><span class="an-pct">+${Math.round((c.total[1] - c.prix) / c.prix * 100)} %</span></div>`; }
    return `<article class="an-carte ${a.boost ? "an-boost" : ""}">
      <div class="an-ph">${a.photo ? `<img src="${a.photo}" alt="${esc(a.t)}" loading="lazy">` : house(a)}${a.boost ? `<span class="an-tag or">★ Mise en avant</span>` : `<span class="an-tag">${esc(ETATS[a.e].t)}</span>`}</div>
      <div class="an-bd">
        <div class="an-l1"><b class="an-prix">${euros(a.p)}</b>${pebBadge(a.peb)}</div>
        <b>${esc(a.t)}</b><span class="mu petit-t">${esc(a.co)} · ${esc(a.q)}</span>
        <span class="an-faits">🛏 ${a.ch} ch. · 📐 ${a.m2} m²${a.te ? ` · 🌳 ${nombre(a.te)} m²` : ""} · 🗓 ${a.an}</span>
        ${vrai}
        ${VIS[a.id] ? `<span class="an-badge-v">✓ Visite demandée</span>` : ""}
        <a class="btn ${m ? "sec" : ""}" href="#/annonce/${a.id}">${m ? "Suivre mon achat" : "Voir et demander une visite"}</a>
        <span class="an-ag"><i style="background:${g.c}">${esc(g.i)}</i>${esc(g.n)}${a.fiche ? ` · <a href="${a.fiche}" target="_blank" rel="noopener">Voir la fiche</a>` : ` · 📞 ${esc(g.tel)}`}</span>
      </div></article>`;
  };
  const communes = [...new Set(ANNONCES.map(a => a.co))].sort();
  const sel = (k, t, opts) => `<label class="an-sel">${t}<select data-af="${k}"><option value="">Toutes</option>${opts.map(([v, l]) => `<option value="${v}" ${String(FA[k]) === String(v) ? "selected" : ""}>${l}</option>`).join("")}</select></label>`;
  return `<h2 id="annonces">Choisissez une maison à visiter</h2>
    ${tous.length ? `<div class="an-car-box">
      <div class="an-car" id="an-car">${tous.map((a, i) => `<a class="an-slide" href="#/annonce/${a.id}" aria-label="${esc(a.t)}">
        <img src="${a.photo}" alt="" loading="${i < 2 ? "eager" : "lazy"}">
        <span class="an-tag">${esc(ETATS[a.e].t)}</span>
        <span class="an-slide-t"><b>${euros(a.p)}</b><span>${esc(a.t)}</span><small>${esc(a.co)} · ${a.m2} m² · ${a.ch} ch.</small></span></a>`).join("")}</div>
      <button class="an-car-fl g" data-action="car" data-d="-1" aria-label="Annonce précédente">‹</button><button class="an-car-fl d" data-action="car" data-d="1" aria-label="Annonce suivante">›</button>
      <span class="an-car-nb">★ Mises en avant</span>
    </div>` : ""}
    <div class="an-vues" role="tablist" aria-label="Rechercher">
      <button class="an-vue ${vueA === "carte" ? "on" : ""}" data-action="vue-annonces" data-v="carte" role="tab" aria-selected="${vueA === "carte"}"><span>🗺️</span><b>Sur la carte</b><small>Les prix affichés à l'adresse</small></button>
      <button class="an-vue ${vueA === "liste" ? "on" : ""}" data-action="vue-annonces" data-v="liste" role="tab" aria-selected="${vueA === "liste"}"><span>📋</span><b>En liste</b><small>Les annonces en photos</small></button>
    </div>
    ${(() => { const nF = ["co", "prix", "ch", "etat"].filter(k => FA[k]).length;
      return `<div class="an-filtres-barre"><button class="btn sec an-filtres-btn ${filtresOuverts ? "on" : ""}" data-action="filtres-annonces">⚙️ Filtres${nF ? ` <span class="pastille">${nF}</span>` : ""}</button><span class="mu">${L.length} annonce${L.length > 1 ? "s" : ""}</span>${nF ? `<button class="btn lien" data-action="filtres-vider">Effacer</button>` : ""}</div>
      ${filtresOuverts ? `<div class="an-sels">${sel("co", "Commune", communes.map(c => [c, c]))}${sel("prix", "Prix maximum", [150000, 200000, 250000, 300000].map(v => [v, euros(v)]))}${sel("ch", "Chambres", [[2, "2 ou plus"], [3, "3 ou plus"], [4, "4 ou plus"]])}${sel("etat", "État", [["renover", "À rénover"], ["bon", "Bon état ou à rafraîchir"]])}</div>` : ""}`; })()}
    ${vueA === "carte" ? `<div class="an-map" id="an-map"><p class="mu">Chargement de la carte…</p></div>` : ""}
    ${vueA === "liste" ? `
      <div class="an-grille">${L.map(carte).join("") || `<div class="vide carte"><p>Aucune annonce avec ces critères.</p></div>`}</div>` : ""}
    <p class="mu petit-t an-note">Annonces Immo-Renos. Artisans et autres professionnels fictifs.</p>`;
}
let VIS = null; // demandes de visite, par annonce
let PI = null; // annonces « pas intéressé », avec les raisons, vues par l'agence
let piOuvert = null; // annonce dont le formulaire « pas intéressé » est ouvert
const RAISONS_PI = ["Prix trop élevé", "Trop de travaux", "Emplacement", "Surface ou nombre de chambres", "Pas d'extérieur", "Autre"];
function ecranAnnonce(a) {
  const m = maisonDeAnnonce(a.id), g = AGENCES[a.ag], v = VIS[a.id];
  let vrai = "";
  if (m && R) { const c = coutTotal(m, calculerBudget(R, m)); vrai = `<div class="an-vrai"><span><small>Vrai coût Valou${(m.pieces || []).length ? "" : " (sans les travaux)"}</small><b>${euros(c.total[1], 100)}</b></span><a class="btn sec petit-btn" href="#/maison/${m.id}">Ouvrir</a></div>`; }
  const etape = (n, quand, titre, etat, corps) => `<section class="an-etape ${etat}"><span class="quand">${quand}</span><h3><span class="num">${etat === "fait" ? "✓" : n}</span>${titre}</h3>${corps}</section>`;
  return `${entete("maisons")}<main>
    <a href="#/" class="retour">← Les annonces</a>
    <div class="an-fiche"><div>
      <div class="an-fiche-ph">${a.photo ? `<img src="${a.photo}" alt="${esc(a.t)}">` : house(a)}</div>
      <h1 style="margin-top:14px">${esc(a.t)}</h1>
      <p class="mu">${esc(a.co)} · ${esc(a.q)}</p>
      <div class="an-faits2"><div><small>Prix</small><b>${euros(a.p)}</b></div><div><small>Surface</small><b>${a.m2} m²</b></div><div><small>Chambres</small><b>${a.ch}</b></div><div><small>Salles de bain</small><b>${a.sdb || 1}</b></div>${a.te ? `<div><small>Jardin</small><b>${nombre(a.te)} m²</b></div>` : ""}<div><small>État</small><b>${esc(ETATS[a.e].t)}</b></div></div>
      <p class="an-ag"><i style="background:${g.c}">${esc(g.i)}</i>${esc(g.n)}${a.fiche ? ` · <a href="${a.fiche}" target="_blank" rel="noopener">Voir la fiche complète</a>` : ""}</p>
      ${blocChoixAnnonce(a, m)}
      ${vrai}
    </div><div>
      ${etape(1, "Maintenant", "Demander une visite", v ? "fait" : "actif", v
        ? `<p>Demande envoyée à <b>${esc(g.n)}</b> le ${esc(new Date(v.date).toLocaleDateString("fr-BE"))} · ${esc(v.creneau)}.</p><button class="btn lien" data-action="visite-annuler" data-annonce="${a.id}">Modifier ma demande</button>`
        : `<form id="f-visite-an" data-annonce="${a.id}"><div class="champs">
            <label>Quand êtes-vous disponible ?<select name="creneau"><option>En semaine, en journée</option><option>En semaine, après 17 h</option><option>Le samedi</option><option>Peu importe</option></select></label>
            <label>Votre téléphone<input name="tel" type="tel" inputmode="tel" placeholder="04 … ou 04xx …" required></label>
            <label class="large">Un message pour l'agence <small class="mu">(facultatif)</small><textarea name="msg" rows="2" placeholder="Ex. : je viendrai avec un artisan."></textarea></label>
          </div><button class="btn" type="submit">📅 Demander une visite</button></form>`)}
      ${!m ? etape(2, "Avant et pendant la visite", "Remplir la maison", "", `<p><button class="btn sec" data-action="annonce-favori" data-annonce="${a.id}">⭐ Ajouter aux favoris</button></p>`) : etape(2, "Avant et pendant la visite", "Remplir la maison : à vous de choisir", (m.pieces || []).length ? "fait" : "actif", `<div class="an-modes">
        <div class="an-mode"><b>📱 Directement dans l'appli</b><small class="mu">À remplir pendant la visite</small>
          <button class="btn" data-action="annonce-remplir" data-mode="appli" data-annonce="${a.id}">Remplir dans l'appli</button></div>
        <div class="an-mode"><b>📝 Avec le questionnaire papier</b>
          <a class="btn sec" href="${URL_QUESTIONNAIRE()}" target="_blank" rel="noopener">⬇️ Télécharger le formulaire</a>
          ${m ? `<button class="btn" data-action="photo-formulaire" data-id="${m.id}">📷 Photo du formulaire rempli</button>` : ""}
          <small class="mu an-conseil">Conseil : remplissez déjà les données connues (adresse, prix, surface, chambres…) avant la visite, pour gagner du temps sur place.</small></div>
      </div>`)}
    </div></div>
  </main>`;
}
function ouvrirAnnonce(id, mode) {
  const m = maisonDeAnnonce(id) || creerFavori(id); if (!m) return;
  if (mode) { m.mode = mode === "papier" ? "papier" : "appli"; sauver(); }
  ongletsM[m.id] = "travaux";
  location.hash = `#/maison/${m.id}`;
}
/* seul « Ajouter aux favoris » crée l'adresse d'une annonce */
function creerFavori(id) {
  const a = ANNONCES.find(x => x.id === id); if (!a) return null;
  let m = maisonDeAnnonce(id);
  if (!m) {
    choisirParcours("achat");
    const fac = { mitoyenne: 2, beletage: 2, semi: 3, pierre: 3, villa: 4, fermette: 4 }[a.ty] || null;
    /* photo de l'annonce gardée avec la maison */
    m = creerMaison({ ...brouillonVide(), projet: "achat", nom: a.t, commune: a.co, prix: a.p, annee: a.an, surface: a.m2, facades: fac, etages: a.ty === "appart" ? 0 : 1,
      etat: a.e === "bon" ? "bon" : a.e === "rafraichir" ? "rafraichir" : "renover", peb: a.peb, uniqueHabitation: true });
    m.annonceId = a.id; m.agence = AGENCES[a.ag].n; sauver();
  }
  if (PI && PI[id]) { delete PI[id]; ecrire("valou_pasinteresse", PI); }
  return m;
}

/* J'achète : mes favoris, petites vignettes avec photo, en deux colonnes */
function vignetteFavori(m) {
  const b = calculerBudget(R, m), c = coutTotal(m, b), a = m.annonceId ? ANNONCES.find(x => x.id === m.annonceId) : null;
  const ph = photosDe(m).find(p => p.nomPiece !== "Plan");
  const img = a && a.photo ? `<img src="${a.photo}" alt="" loading="lazy">` : ph ? `<img src="${ph.url}" alt="" loading="lazy">` : house(m.illus ? { ...m.illus, id: 900 + (m.illus.hue || 0) } : { ty: "mitoyenne", e: m.etat, id: 900, hue: (m.nom || "").length });
  return `<div class="fav"><a href="#/maison/${m.id}"><div class="fav-ph">${img}</div>
    <div class="fav-t"><b>${esc(m.nom || "Maison sans nom")}</b><small class="mu">${esc(m.commune || "")}</small><small class="fav-prix">Prix ${euros(c.prix)}</small><span class="fav-p"><small>Vrai coût</small> ${euros(c.total[1], 100)}</span></div></a>
    <button class="fav-x" data-action="suppr-demande" data-id="${m.id}" aria-label="Retirer ${esc(m.nom || "cette maison")} des favoris">✕</button></div>`;
}
function blocFavoris(L) {
  return `<section class="favoris"><h2>⭐ Mes favoris${L.length ? ` <small class="mu">${L.length}</small>` : ""}</h2>
    ${L.length ? `<div class="fav-grille">${L.map(vignetteFavori).join("")}</div>` : `<p class="mu">Aucun favori pour l'instant.</p>`}</section>`;
}
/* fiche d'une annonce : ajouter aux favoris, ou « pas intéressé » (l'agence le voit pour faire le point avec le vendeur) */
function blocChoixAnnonce(a, m) {
  const p = PI[a.id];
  if (m) return `<div class="an-choix"><span class="an-fav-on">⭐ Dans mes favoris</span><a class="btn sec petit-btn" href="#/maison/${m.id}">Ouvrir</a></div>`;
  if (p) return `<div class="an-choix an-pi-ok"><span>👎 Pas intéressé · l'agence est prévenue${p.raisons.length ? ` (${esc(p.raisons.join(", ").toLowerCase())})` : ""}</span><button class="btn lien" data-action="pi-annuler" data-annonce="${a.id}">Annuler</button></div>`;
  if (piOuvert === a.id) return `<form class="an-pi" id="f-pi" data-annonce="${a.id}"><b>Pourquoi cette maison ne vous intéresse pas ?</b>
      <div class="an-pi-raisons">${RAISONS_PI.map(r => `<label class="cb"><input type="checkbox" name="r" value="${esc(r)}"> ${esc(r)}</label>`).join("")}</div>
      <label>Un mot pour l'agence <small class="mu">(facultatif)</small><textarea name="msg" rows="2" placeholder="Ex. : je reviens si le prix baisse."></textarea></label>
      <div class="an-choix"><button class="btn" type="submit">Envoyer à l'agence</button><button class="btn lien" type="button" data-action="pi-fermer">Annuler</button></div></form>`;
  return `<div class="an-choix"><button class="btn" data-action="annonce-favori" data-annonce="${a.id}">⭐ Ajouter aux favoris</button><button class="btn sec" data-action="pi-ouvrir" data-annonce="${a.id}">👎 Pas intéressé</button></div>`;
}
/* espace agence : les retours des acheteurs, annonce par annonce */
function retoursAgence() {
  if (!VIS) VIS = lire("valou_visites", {});
  if (!PI) PI = lire("valou_pasinteresse", {});
  const L = ANNONCES.map(a => ({ a, fav: maisons.filter(m => m.annonceId === a.id).length, vis: VIS[a.id] ? 1 : 0, pi: PI[a.id] ? [PI[a.id]] : [] }));
  const parRaison = r => L.reduce((t, x) => t + x.pi.filter(p => p.raisons.includes(r)).length, 0);
  const tot = L.reduce((t, x) => t + x.pi.length, 0);
  return `<section class="carte"><h2>Retours des acheteurs</h2>
    <div class="ret-chiffres"><div><small>Favoris</small><b>${L.reduce((t, x) => t + x.fav, 0)}</b></div><div><small>Visites demandées</small><b>${L.reduce((t, x) => t + x.vis, 0)}</b></div><div><small>Pas intéressés</small><b>${tot}</b></div></div>
    ${tot ? `<p class="ret-raisons">${RAISONS_PI.filter(parRaison).map(r => `<span class="puce">${esc(r)} · ${parRaison(r)}</span>`).join("")}</p>` : ""}</section>
    ${L.map(({ a, fav, vis, pi }) => `<article class="carte ret-an"><div class="ret-tete">${a.photo ? `<img src="${a.photo}" alt="">` : ""}<div><b>${esc(a.t)}</b><small class="mu">${esc(a.co)} · ${euros(a.p)}</small></div></div>
      <div class="ret-ligne"><span>⭐ ${fav} favori${fav > 1 ? "s" : ""}</span><span>📅 ${vis} visite${vis > 1 ? "s" : ""}</span><span class="${pi.length ? "ret-pi" : ""}">👎 ${pi.length} pas intéressé${pi.length > 1 ? "s" : ""}</span></div>
      ${pi.map(p => `<p class="ret-avis">« ${esc(p.raisons.join(", ") || "Sans raison")} »${p.msg ? ` — ${esc(p.msg)}` : ""} <small class="mu">${esc(new Date(p.date).toLocaleDateString("fr-BE"))}</small></p>`).join("")}
      ${pi.length ? `<p class="ret-vendeur">À faire le point avec le vendeur</p>` : ""}</article>`).join("")}`;
}
/* ---------- écran : accueil ---------- */
function carteMaison(m) {
  const b = calculerBudget(R, m), c = coutTotal(m, b), reno = projetDe(m) === "renovation";
  return `<div class="m-case"><a class="carte maison ${reno ? "m-reno" : ""}" href="#/maison/${m.id}">
    <div class="m-tete"><b>${esc(m.nom || "Maison sans nom")}</b>${pebBadge(m.peb)}${m.exemple ? `<span class="badge b-exemple">Fictive</span>` : ""}</div>
    <div class="mu">${esc(m.commune || "")}${m.annee ? ` · ${esc(m.annee)}` : ""}${+m.facades ? ` · ${m.facades} façades` : ""}${m.surface ? ` · ${nombre(m.surface)} m²` : ""}</div>
    <div class="m-chiffres">${reno
      ? `<div><small>Budget de la rénovation</small><b class="or">${euros(c.total[1], 100)}</b></div><div><small>Pièces</small><b>${(m.pieces || []).length}</b></div>`
      : `<div><small>Prix demandé</small><b>${euros(c.prix)}</b></div><div><small>Vrai coût estimé</small><b class="or">${euros(c.total[1], 100)}</b></div>`}</div>
  </a><button class="m-suppr" data-action="suppr-demande" data-id="${m.id}" aria-label="Supprimer ${esc(m.nom || "cette maison")}" title="Supprimer">🗑</button></div>`;
}
const PARCOURS = {
  achat: { ico: "🏠", t: "J'achète une maison", d: "Le vrai coût avant de faire une offre : prix, droits, notaire et travaux.",
    h: `Combien cette maison va-t-elle <em>vraiment</em> vous coûter ?`, p: "Prix d'achat, droits d'enregistrement, notaire et travaux : le vrai budget, poste par poste, avant de faire une offre.",
    ajout: "＋ Ajouter une nouvelle adresse",
    av: ["Le vrai coût avant de faire une offre : prix, droits, notaire et travaux", "Vos maisons comparées sur leur vrai coût, PEB compris", "La visite guidée pièce par pièce, avec les photos", "Un dossier complet pour la banque", "Votre projet envoyé aux artisans, qui le comprennent sans se déplacer"] },
  renovation: { ico: "🔨", t: "Je rénove ma maison", d: "Le budget de vos travaux, les aides et vos artisans.",
    h: `Combien va <em>vraiment</em> coûter votre rénovation ?`, p: "Pièce par pièce, le budget de vos travaux. Puis les aides, le prêt travaux et votre projet envoyé aux artisans de votre choix.",
    ajout: "＋ Ajouter ma maison à rénover",
    av: ["Le budget de vos travaux, pièce par pièce", "Les travaux qui améliorent votre PEB", "Les aides à la rénovation et le prêt travaux", "Un dossier pour la banque", "Votre projet envoyé aux artisans de votre choix, métier par métier"] },
};
PARCOURS.vente = { ico: "🏷️", t: "Je vends ma maison", d: "Faites-la estimer par les pros de votre choix.",
  h: `Vendez au <em>bon prix</em>, avec les pros de votre choix`, p: "Décrivez votre maison : seuls les agences et investisseurs que vous choisissez vous contactent pour l'estimer. Personne d'autre ne reçoit vos coordonnées." };
const INVESTISSEURS = [{ k: "inv1", n: "Invest Pierre Wallonie", d: "Investisseur professionnel · achat rapide, sans visites multiples", c: "#022250", i: "IP" }, { k: "inv2", n: "Meuse Patrimoine", d: "Investisseur professionnel · rachète des maisons à rénover", c: "#5A606B", i: "MP" }];
let vente = null;
const venteVide = () => ({ nom: "", commune: "", type: "maison", surface: "", chambres: "", annee: "", etat: "rafraichir", peb: "", prix: "", message: "", pros: [], pieces: [], joindre: "on", envoi: null });
/* Je vends : description facultative pièce par pièce, jointe à la demande d'estimation */
const ETATS_VT = [["", "—"], ["bon", "Bon état"], ["rafraichir", "À rafraîchir"], ["refaire", "À refaire"]];
const VM = { id: "vente" }; // photos des pièces à vendre, gardées sur l'appareil comme celles d'une maison
let vtEdit = null; // pièce en cours (id), « __nom » pour choisir le nom d'une nouvelle pièce
const etatVt = k => (ETATS_VT.find(e => e[0] === k) || [, ""])[1].toLowerCase();
function blocPiecesVente(v) {
  const P = v.pieces || [], m2 = P.reduce((t, x) => t + (+x.m2 || 0), 0), PH = photosDe(VM);
  P.forEach(x => { if (!x.id) x.id = nouvelId(); });
  const photosP = x => PH.filter(ph => ph.nomPiece === x.id);
  const sel = (x, f, t) => `<label>${t}<select data-vp="${x.id}:${f}">${ETATS_VT.map(([k, l]) => `<option value="${k}" ${(x[f] || "") === k ? "selected" : ""}>${l}</option>`).join("")}</select></label>`;
  const deja = P.map(x => x.nom), noms = PIECES_QUESTIONNAIRE.map(x => x[0]).filter(n => n !== "Autre :" && !deja.some(d => memeNom(d, n)));
  const fiche = x => { const F = photosP(x); return `<div class="vt-piece en-cours">
        <div class="vt-p-tete"><input data-vp="${x.id}:nom" value="${esc(x.nom)}" aria-label="Nom de la pièce"><button type="button" class="x" data-action="vente-suppr-piece" data-id="${x.id}" aria-label="Supprimer ${esc(x.nom)}">✕</button></div>
        <div class="champs">
          <label>Surface (m²)<input type="number" min="0" step="any" inputmode="decimal" data-vp="${x.id}:m2" value="${esc(x.m2 ?? "")}" placeholder="ex. 15"></label>
          ${sel(x, "sol", "Sols")}${sel(x, "murs", "Murs")}${sel(x, "plafond", "Plafond")}${sel(x, "chassis", "Châssis")}
          <label class="large">Remarque<input data-vp="${x.id}:note" value="${esc(x.note || "")}" placeholder="Ex. : parquet chêne, cuisine de 2019"></label>
        </div>
        ${F.length ? `<div class="galerie">${F.map(ph => `<figure class="vignette"><a href="${ph.url}" target="_blank" rel="noopener"><img src="${ph.url}" alt="Photo : ${esc(x.nom)}" loading="lazy"></a><figcaption><button type="button" class="x" data-action="vente-suppr-photo" data-id="${ph.id}" aria-label="Supprimer la photo">✕</button></figcaption></figure>`).join("")}</div>` : ""}
        <p class="vt-p-actions"><button type="button" class="btn sec btn-photo" data-action="rafale-vente" data-id="${x.id}">📷 Prendre des photos</button><label class="btn sec btn-photo">🖼️ Galerie<input type="file" accept="image/*" multiple data-vtphoto="${x.id}" hidden></label>
        <button type="button" class="btn" data-action="vente-valider-piece">✓ Valider la pièce</button></p></div>`; };
  const resume = x => { const n = photosP(x).length, et = [["sol", "sols"], ["murs", "murs"], ["plafond", "plafond"], ["chassis", "châssis"]].filter(([f]) => x[f]).map(([f, t]) => `${t} : ${etatVt(x[f])}`);
    return `<div class="vt-piece vt-fait"><button type="button" class="vt-p-ouvrir" data-action="vente-ouvrir-piece" data-id="${x.id}"><b>✓ ${esc(x.nom)}</b><small class="mu">${[+x.m2 ? `${nombre(+x.m2)} m²` : "", ...et, n ? `📷 ${n}` : ""].filter(Boolean).join(" · ") || "à compléter"}</small><span class="vt-mod">Modifier</span></button></div>`; };
  const enCours = P.some(x => x.id === vtEdit);
  return `<details class="vt-pieces" ${P.length || vtEdit || ouverts.has("vt-pieces") ? "open" : ""} data-ouvert="vt-pieces">
      <summary><b>🏠 Pièce par pièce</b> <small class="mu">facultatif${P.length ? ` · ${P.length} pièce${P.length > 1 ? "s" : ""}${m2 ? ` · ${nombre(m2)} m²` : ""}` : ""}</small></summary>
      ${P.map(x => (x.id === vtEdit ? fiche(x) : resume(x))).join("")}
      ${enCours ? "" : vtEdit === "__nom" ? `<div class="ajout-piece"><select id="vt-np" aria-label="Nom de la pièce">${noms.map(n => `<option>${esc(n)}</option>`).join("")}<option value="__autre">Autre nom…</option></select>
        <button type="button" class="btn" data-action="vente-ajout-piece">Continuer →</button><button type="button" class="btn lien" data-action="vente-annuler-nom">Annuler</button></div>`
        : `<p><button type="button" class="btn sec" data-action="vente-nom-piece">＋ ${P.length ? "Ajouter une autre pièce" : "Ajouter une pièce"}</button></p>`}
      ${P.length ? `<label class="cb"><input type="checkbox" name="joindre" ${v.joindre ? "checked" : ""}> Communiquer ces infos et les photos aux professionnels choisis</label>` : ""}
    </details>`;
}
/* garde ce qui est tapé dans le formulaire avant de le redessiner */
function capterVente() {
  const f = document.getElementById("f-vente"); if (!f) return;
  const fd = new FormData(f);
  vente = { ...vente, ...Object.fromEntries([...fd.entries()].filter(([k]) => k !== "pro")), pros: fd.getAll("pro"), joindre: fd.get("joindre") || ((vente.pieces || []).length ? "" : "on") };
}
function venteCorps() {
  if (!vente) vente = lire("valou_vente", venteVide());
  const v = vente, pros = [...Object.entries(AGENCES).map(([k, g]) => ({ k, n: g.n, d: `Agence immobilière · ${g.v}`, c: g.c, i: g.i })), ...INVESTISSEURS];
  if (v.envoi) {
    const choisis = pros.filter(p => v.envoi.pros.includes(p.k));
    return `<section class="carte"><h2>✓ Demande d'estimation envoyée</h2>
      <p>${esc(v.nom)}${v.commune ? `, ${esc(v.commune)}` : ""} · ${v.surface ? `${nombre(v.surface)} m²` : ""}${v.prix ? ` · prix souhaité ${euros(+v.prix)}` : ""}</p>
      <p class="mu">Envoyée le ${esc(new Date(v.envoi.date).toLocaleDateString("fr-BE"))} à ${choisis.length} professionnel${choisis.length > 1 ? "s" : ""}. Ils vous contactent en général sous 48 heures.</p>
      ${(v.pieces || []).length && v.joindre ? `<p>🏠 Description jointe : ${v.pieces.length} pièce${v.pieces.length > 1 ? "s" : ""}${v.pieces.some(x => +x.m2) ? ` · ${nombre(v.pieces.reduce((t, x) => t + (+x.m2 || 0), 0))} m²` : ""}</p>
      <ul class="vt-recap">${v.pieces.map(x => `<li><b>${esc(x.nom)}</b>${+x.m2 ? ` · ${nombre(+x.m2)} m²` : ""}${[["sol", "sols"], ["murs", "murs"], ["plafond", "plafond"], ["chassis", "châssis"]].filter(([f]) => x[f]).map(([f, t]) => ` · ${t} : ${(ETATS_VT.find(e => e[0] === x[f]) || [, ""])[1].toLowerCase()}`).join("")}${x.note ? ` · « ${esc(x.note)} »` : ""}${photosDe(VM).filter(ph => ph.nomPiece === x.id).length ? ` · 📷 ${photosDe(VM).filter(ph => ph.nomPiece === x.id).length}` : ""}</li>`).join("")}</ul>` : ""}
      <div class="choix-liste">${choisis.map(p => `<div class="cb vt-pro"><span class="an-ag"><i style="background:${p.c}">${esc(p.i)}</i></span><span><b>${esc(p.n)}</b><small class="mu">${esc(p.d)}</small><small class="vt-st">⏳ Va vous contacter</small></span></div>`).join("")}</div>
      <p class="actions-g"><button class="btn" data-action="vente-vrai-cout">Voir le vrai coût pour un acheteur</button><button class="btn sec" data-action="vente-modifier">Modifier ma demande</button></p></section>
      <section class="carte"><h2>Pourquoi le vrai coût aide à vendre</h2></section>`;
  }
  const champ = (id, t, type = "text", extra = "") => `<label>${t}<input name="${id}" type="${type}" value="${esc(v[id])}" ${extra}></label>`;
  return `<form id="f-vente" class="carte">
    <h2>Étape 1 · Votre maison</h2>
    <div class="champs">
      ${champ("nom", "Adresse", "text", 'placeholder="Ex. : rue des Tilleuls 12" required')}
      ${champ("commune", "Commune", "text", 'placeholder="Ex. : Seraing" required')}
      <label>Type de bien<select name="type">${[["maison", "Maison"], ["appartement", "Appartement"], ["terrain", "Terrain"]].map(([k, t]) => `<option value="${k}" ${v.type === k ? "selected" : ""}>${t}</option>`).join("")}</select></label>
      ${champ("surface", "Surface habitable (m²)", "number", 'min="10" inputmode="numeric"')}
      ${champ("chambres", "Chambres", "number", 'min="0" inputmode="numeric"')}
      ${champ("annee", "Année de construction", "number", 'min="1800" max="2030" inputmode="numeric"')}
      <label>État général<select name="etat">${[["bon", "Bon état"], ["rafraichir", "À rafraîchir"], ["renover", "À rénover"]].map(([k, t]) => `<option value="${k}" ${v.etat === k ? "selected" : ""}>${t}</option>`).join("")}</select></label>
      <label>Label PEB<select name="peb"><option value="">Je ne sais pas</option>${LABELS_PEB.map(l => `<option ${v.peb === l ? "selected" : ""}>${l}</option>`).join("")}</select></label>
      ${champ("prix", "Prix souhaité (€, facultatif)", "number", 'min="0" inputmode="numeric"')}
      <label class="large">Un mot pour les professionnels <small class="mu">(facultatif)</small><textarea name="message" rows="2" placeholder="Ex. : je souhaite vendre dans les 6 mois.">${esc(v.message)}</textarea></label>
    </div>
    ${v.type === "terrain" ? "" : blocPiecesVente(v)}
    <h2>Étape 2 · Qui peut vous contacter ?</h2>
    
    <div class="choix-liste">${pros.map(p => `<label class="cb vt-pro"><input type="checkbox" name="pro" value="${p.k}" ${v.pros.includes(p.k) ? "checked" : ""}><span class="an-ag"><i style="background:${p.c}">${esc(p.i)}</i></span><span><b>${esc(p.n)}</b><small class="mu">${esc(p.d)}</small></span></label>`).join("")}</div>
    <button class="btn" type="submit">📨 Envoyer ma demande d'estimation</button>
  </form>`;
}
function ecranAccueil() {
  const P = PARCOURS[parcours], L = visibles().filter(m => projetDe(m) === parcours);
  const nb = p => (p === "vente" ? ((vente || lire("valou_vente", venteVide())).envoi ? 1 : 0) : visibles().filter(m => projetDe(m) === p).length);
  return `${entete("maisons")}
  <main>
    <div class="parcours" role="tablist" aria-label="Votre projet">${["achat", "renovation", "vente"].map(k => `<button class="pc-choix ${parcours === k ? "on" : ""}" data-action="parcours" data-p="${k}" role="tab" aria-selected="${parcours === k}">
      <span class="pc-c-ico">${PARCOURS[k].ico}</span><span><b><span class="pc-long">${PARCOURS[k].t}</span><span class="pc-court">${{ achat: "J'achète", renovation: "Je rénove", vente: "Je vends" }[k]}</span></b><small>${PARCOURS[k].d}</small></span>${nb(k) ? `<span class="pc-nb">${nb(k)}</span>` : ""}</button>`).join("")}</div>
    ${parcours === "achat" ? blocAnnonces() : ""}
    <section class="hero ${parcours === "achat" ? "hero-achat" : ""}">
      ${parcours === "achat" ? `<h2>Une autre maison ?</h2>` : `<h1>${P.h}</h1>`}
      ${parcours === "achat" ? "" : `<p>${esc(P.p)}</p>`}
      ${parcours === "vente" ? "" : `<span class="actions-g"><a class="btn" href="#/ajouter">${P.ajout}</a></span>`}
    </section>
    ${essai ? `<section class="carte essai-info"><b>Version d'essai</b>
      <p>Vos maisons restent <b>sur ce téléphone</b> : pas de compte, rien n'est envoyé. L'envoi aux artisans et à la banque est simulé, et les artisans et négociants affichés sont fictifs.</p>
      <a class="btn sec petit-btn" href="#/avis">💬 Donner mon avis</a></section>` : ""}
    ${parcours === "achat" ? blocFavoris(L) : parcours === "vente" ? venteCorps() : (L.length ? `<h2>${parcours === "achat" ? "Les maisons que je visite" : "Ma maison à rénover"}</h2><div class="grille">${L.map(carteMaison).join("")}</div>`
      : `<div class="vide carte"><p>${parcours === "achat" ? "Ajoutez la maison que vous visitez : son vrai coût s'affiche tout de suite." : "Ajoutez votre maison : vous verrez le budget de vos travaux, pièce par pièce."}</p><a class="btn" href="#/ajouter">${P.ajout}</a></div>`)}
  </main>`;
}

/* ---------- écran : ajouter une maison ---------- */
let brouillon = null;
const FACADES = [[2, "2 façades (mitoyenne)"], [3, "3 façades (semi-mitoyenne)"], [4, "4 façades (isolée)"]];
const txtFacades = m => (+m.facades ? `${m.facades} façades` : "");
const ETAGES = [[0, "Rez seul (plain-pied)"], [1, "Rez + 1 étage"], [2, "Rez + 2 étages"], [3, "Rez + 3 étages"]];
const HAUTEUR_ETAGE = 3; // m par niveau
const txtEtages = m => (m.etages == null || m.etages === "" ? "" : +m.etages ? `rez + ${m.etages}` : "plain-pied");
const brouillonVide = () => ({ nom: "", commune: "", prix: "", annee: "", surface: "", facades: "", etages: "", etat: "rafraichir", uniqueHabitation: true, choix: {}, chauffage: { actuel: "gaz", souhaite: "garder", emetteurs: "garder" } });

/* bloc chauffage, utilisé dans le formulaire et sur la fiche maison */
function blocChauffage(ch, attr, sansEmetteurs) {
  const c = { actuel: "gaz", souhaite: "garder", emetteurs: "garder", ...(ch || {}) };
  const sel = (f, t, L) => `<label>${t}<select ${attr}="${f}">${L.map(([v, x]) => `<option value="${v}" ${c[f] === v ? "selected" : ""}>${esc(x)}</option>`).join("")}</select></label>`;
  return `<div class="champs chauffage">
    ${sel("actuel", "Chauffage existant", CHAUFFAGE_ACTUEL)}
    ${sel("souhaite", "Chauffage souhaité", CHAUFFAGE_SOUHAITE)}
    ${sansEmetteurs ? "" : sel("emetteurs", "Radiateurs ou chauffage au sol", EMETTEURS)}
    ${sansEmetteurs ? "" : c.emetteurs === "rad" ? `<label>Nombre de radiateurs<input type="number" min="0" inputmode="numeric" ${attr}="nbRad" value="${esc(c.nbRad ?? "")}"></label>` : ""}
    ${sansEmetteurs ? "" : c.emetteurs === "sol" ? `<label>Surface chauffée au sol (m²)<input type="number" min="0" inputmode="numeric" ${attr}="solM2" value="${esc(c.solM2 ?? "")}" placeholder="surface habitable"></label>` : ""}
  </div>`;
}

function ecranAjouter() {
  if (!brouillon || brouillon.projet !== parcours) brouillon = { ...brouillonVide(), projet: parcours };
  const b = brouillon, reno = parcours === "renovation";
  const champ = (id, t, type = "text", extra = "") =>
    `<label>${t}${/required/.test(extra) ? ' <b class="oblig-e">*</b>' : ""}<input name="${id}" type="${type}" value="${esc(b[id])}" ${extra}></label>`;
  return `${entete("")}
  <main class="etroit">
    <a href="#/" class="retour">← Mes maisons</a>
    <h1>${reno ? "Ajouter ma maison à rénover" : "Ajouter une maison à acheter"}</h1>
    ${reno ? "" : `<p class="depuis-photo">Questionnaire pas encore imprimé ? ${boutonPartagerQ("lien-o")}</p>`}
    <form id="f-ajout" class="carte">
      <h2>${reno ? "Ce que vous savez de votre maison" : "Étape 1 · Avant la visite : ce que vous savez déjà"}</h2>
      <div class="champs">
        ${champ("nom", "Adresse", "text", `placeholder="Ex. : rue des Tilleuls 12" autocomplete="street-address" required`)}
        ${champ("commune", "Commune", "text", 'placeholder="Ex. : Seraing"')}
        ${reno ? "" : champ("prix", "Prix demandé (€)", "number", 'min="0" inputmode="numeric" required')}
        ${champ("annee", "Année de construction", "number", 'min="1800" max="2030" inputmode="numeric" required')}
        ${champ("surface", "Surface habitable (m²)", "number", 'min="10" inputmode="numeric" required')}
        <label>Nombre d'étages <b class="oblig-e">*</b><select name="etages" required><option value="" disabled ${b.etages === "" ? "selected" : ""}>Choisir…</option>${ETAGES.map(([v, t]) => `<option value="${v}" ${b.etages !== "" && +b.etages === v ? "selected" : ""}>${t}</option>`).join("")}</select></label>
        <label>Nombre de façades<select name="facades"><option value="">Je ne sais pas</option>${FACADES.map(([v, t]) => `<option value="${v}" ${+b.facades === v ? "selected" : ""}>${t}</option>`).join("")}</select></label>
        <label>${reno ? "Label PEB (si vous avez un certificat)" : "Label PEB (certificat de l'annonce)"}<select name="peb"><option value="">Je ne sais pas</option>${LABELS_PEB.map(l => `<option ${b.peb === l ? "selected" : ""}>${l}</option>`).join("")}</select></label>
        <label>Chauffage existant<select name="chauffageActuel">${CHAUFFAGE_ACTUEL.map(([v, t]) => `<option value="${v}" ${(b.chauffageActuel || "gaz") === v ? "selected" : ""}>${t}</option>`).join("")}</select></label>
        <label>État général<select name="etat">
          ${[["bon", "Bon état"], ["rafraichir", "À rafraîchir"], ["renover", "À rénover (support abîmé)"]].map(([v, t]) => `<option value="${v}" ${b.etat === v ? "selected" : ""}>${t}</option>`).join("")}
        </select></label>
${reno ? "" : `<label class="cb large"><input type="checkbox" name="uniqueHabitation" ${b.uniqueHabitation ? "checked" : ""}> Ce sera ma seule habitation, et j'y habiterai (droits d'enregistrement réduits à 3 % en Wallonie)</label>`}
      </div>
      <p class="mu petit-t"><b class="oblig-e">*</b> obligatoire. Ensuite, la fiche de la maison vous guide : imprimer le questionnaire de visite, le remplir au stylo et prendre les photos pendant la visite, photographier la feuille, puis compléter ce qui manque (carrelage ou parquet, futur chauffage…).</p>
      <button class="btn" type="submit">${reno ? "Voir le budget de la rénovation →" : "Voir le vrai coût →"}</button>
    </form>
  </main>`;
}

function creerMaison(b, exemple = false) {
  const m = {
    id: nouvelId(),
    projet: b.projet === "renovation" ? "renovation" : "achat",
    nom: b.nom, commune: b.commune, prix: b.projet === "renovation" ? 0 : +b.prix || 0, annee: +b.annee || null, surface: +b.surface || 0, facades: +b.facades || null, etages: b.etages === "" || b.etages == null ? null : +b.etages,
    etat: b.etat, uniqueHabitation: !!b.uniqueHabitation, fraisNotaire: null, exemple, peb: b.peb || null, pebConso: +b.pebConso || null,
    rep: { etat: b.etat === "renover" ? "oui" : "non" },
  };
  m.travaux = [];
  m.chauffage = { ...b.chauffage, actuel: b.chauffageActuel || (b.chauffage || {}).actuel || "gaz" };
  appliquerChauffage(m);
  maisons.unshift(m);
  sauver();
  return m;
}

/* radiateurs / chauffage au sol : choix des pièces dans « La technique » */
function blocEmetteursPieces(m, chf) {
  const P = (m.pieces || []).filter(pc => pc.type !== "garage" && pc.type !== "exterieur");
  if (!P.length) return "";
  const ra = P.filter(pc => pc.hc === "ra" && pc.hr), so = P.filter(pc => pc.hc === "sol" && pc.hr);
  const nbRad = ra.reduce((t, pc) => t + (+pc.hn || 0), 0), m2Sol = so.reduce((t, pc) => t + (+pc.sol || 0), 0);
  const ligne = (pc, mode) => {
    const on = pc.hc === mode && pc.hr;
    return `<div class="hp-ligne${on ? " on" : ""}"><label class="cb"><input type="checkbox" data-hpc="${pc.id}:${mode}" ${on ? "checked" : ""}> ${esc(pc.nom)}${!on && pc.hr && pc.hc && pc.hc !== mode ? ` <small class="mu">(${pc.hc === "ra" ? "radiateurs" : "au sol"})</small>` : ""}</label>
      ${on && mode === "ra" ? `<label class="hp-nb">Nombre<input type="number" min="0" step="1" inputmode="numeric" data-hpn="${pc.id}" value="${esc(pc.hn ?? "")}" placeholder="ex. 1"></label>` : ""}
      ${on && mode === "sol" ? `<small class="mu hp-nb">${String(+pc.sol || 0).replace(".", ",")} m²</small>` : ""}</div>`;
  };
  return `<div class="hp-bloc">
    <h3>♨️ Radiateurs <small class="mu">${ra.length ? `${nombre(nbRad)} radiateur${nbRad > 1 ? "s" : ""} · ${ra.length} pièce${ra.length > 1 ? "s" : ""}` : "aucune pièce"}</small></h3>
    
    ${P.map(pc => ligne(pc, "ra")).join("")}
  </div>
  <div class="hp-bloc">
    <h3>🔥 Chauffage au sol <small class="mu">${so.length ? `${String(m2Sol).replace(".", ",")} m² · ${so.length} pièce${so.length > 1 ? "s" : ""}` : "aucune pièce"}</small></h3>
    
    ${P.map(pc => ligne(pc, "sol")).join("")}
  </div>
  ${chf.rad === "nouv" ? `<p class="mu petit-t">Comptés en nouveau raccordement (pas de chauffage existant).</p>` : ""}`;
}

/* (re)génère les lignes du chauffage à partir des choix */
function appliquerChauffage(m) {
  /* avec des pièces, les radiateurs et le chauffage au sol se remplissent pièce par pièce */
  const r = travauxChauffage((m.pieces || []).length ? { ...m.chauffage, emetteurs: "garder" } : m.chauffage, m.surface);
  m.travaux = (m.travaux || []).filter(l => l.src !== "chauffage").concat(r.lignes.map(l => ({ ...l, id: nouvelId() })));
  m.rep = { ...(m.rep || {}), rad: r.rad };
}

/* maisons de démonstration : demo/maison-demo.json (fictives, à remplacer par de vraies maisons) */
let DEMO = null;
function chargerDemo() {
  if (!DEMO || !DEMO.maisons) return null;
  maisons = maisons.filter(m => !m.demo);
  const L = DEMO.maisons.map(d => {
    const m = { ...JSON.parse(JSON.stringify(d)), id: nouvelId(), demo: true, exemple: true, demoVersion: DEMO.version, rep: { ...(d.rep || {}) }, pieces: (d.pieces || []).map(p => ({ ...p, wi: [...(p.wi || [])] })), travaux: d.travaux.map(t => ({ ...t, id: nouvelId() })) };
    if (m.chauffage) appliquerChauffage(m);
    return m;
  });
  maisons.unshift(...L);
  selection = null;
  sauver();
  return L[0];
}

const boutonPhotosMaison = m => { const n = photosDe(m).length; return `<a class="btn sec" href="#/maison/${m.id}/photos">📷 Photos de la visite${n ? ` (${n})` : ""}</a>`; };

/* ---------- « Je rénove ma maison » : financement ---------- */
/* courtiers et banque (fictifs) : on leur envoie le dossier pour la banque */
const COURTIERS = [
  { id: "c1", nom: "Crédit Clair", lieu: "Liège", desc: "Courtier en crédit hypothécaire : compare les offres de plusieurs banques pour vous.", tel: "04 000 09 01", email: "creditclair@exemple.be" },
  { id: "c2", nom: "Prêt Malin", lieu: "Seraing", desc: "Prêts achat et travaux, prêts rénovation et Rénopack.", tel: "04 000 09 02", email: "pretmalin@exemple.be" },
  { id: "banque", nom: "Ma banque", lieu: "", desc: "Envoyer le dossier directement au conseiller de votre banque.", tel: "", email: "" },
];
function blocCourtier(m, cO) {
  const E = m.envoiCourtier || {};
  return `<section class="carte courtier">
    <h2>🏦 Courtier et banque</h2>
    <p class="mu">Envoyez votre dossier complet (coût total${projetDe(m) === "achat" && m.offre ? " avec votre offre" : ""}, financement, travaux et devis retenus) à un courtier ou à votre banque. Coût total : <b>${euros(cO.total[1], 100)}</b>.</p>
    <div class="co-liste">${COURTIERS.map(k => `<div class="co-i">
      <div><b>${esc(k.nom)}</b>${k.id !== "banque" ? ` <span class="badge b-exemple">Exemple fictif</span>` : ""}<small class="mu">${esc([k.lieu, k.desc].filter(Boolean).join(" · "))}</small>${k.tel ? `<small class="mu">📞 ${esc(k.tel)} · ✉️ ${esc(k.email)}</small>` : ""}</div>
      ${E[k.id] ? `<span class="dr-ok">✓ Dossier envoyé le ${esc(new Date(E[k.id]).toLocaleDateString("fr-BE"))}</span>` : `<button class="btn sec petit-btn" data-action="courtier-envoyer" data-id="${k.id}">📨 Envoyer mon dossier</button>`}
    </div>`).join("")}</div>
    <p class="mu petit-t"><a href="#/dossier/${m.id}">Voir mon dossier pour la banque</a>.</p>
  </section>`;
}
/* ---------- type de toiture : on clique sur le schéma ---------- */
const TOITS = [ // dessins en 3D (vue de trois quarts : façade, côté et pans du toit)
  ["plat", "Toit plat", '<polygon class="f-mur" points="5.2,49.9 45.2,49.9 45.2,31.9 5.2,31.9"/><polygon class="f-cote" points="45.2,49.9 62.6,38.1 62.6,20.1 45.2,31.9"/><polygon class="f-trou" points="22.2,49.9 28.2,49.9 28.2,38.9 22.2,38.9"/><polygon class="f-vitre" points="10.2,42.9 18.2,42.9 18.2,36.9 10.2,36.9"/><polygon class="f-vitre" points="32.2,42.9 40.2,42.9 40.2,36.9 32.2,36.9"/><polygon class="f-vitre2" points="50.8,39.1 56.4,35.3 56.4,29.3 50.8,33.1"/><polygon class="f-toit2" points="46.0,32.7 65.8,19.3 65.8,16.3 46.0,29.7"/><polygon class="f-toit" points="2.0,32.7 46.0,32.7 46.0,29.7 2.0,29.7"/><polygon class="f-toit3" points="2.0,29.7 46.0,29.7 65.8,16.3 21.8,16.3"/>'],
  ["appentis", "Une pente", '<polygon class="f-mur" points="5.2,49.9 45.2,49.9 45.2,31.9 5.2,31.9"/><polygon class="f-cote" points="45.2,49.9 62.6,38.1 62.6,6.1 45.2,31.9"/><polygon class="f-trou" points="22.2,49.9 28.2,49.9 28.2,38.9 22.2,38.9"/><polygon class="f-vitre" points="10.2,42.9 18.2,42.9 18.2,36.9 10.2,36.9"/><polygon class="f-vitre" points="32.2,42.9 40.2,42.9 40.2,36.9 32.2,36.9"/><polygon class="f-vitre2" points="50.8,39.1 56.4,35.3 56.4,29.3 50.8,33.1"/><polygon class="f-toit" points="3.0,33.7 45.0,33.7 63.6,6.1 21.6,6.1"/>'],
  ["batiere", "Deux pentes", '<polygon class="f-mur" points="5.2,49.9 45.2,49.9 45.2,31.9 5.2,31.9"/><polygon class="f-cote" points="45.2,49.9 62.6,38.1 62.6,20.1 45.2,31.9"/><polygon class="f-trou" points="22.2,49.9 28.2,49.9 28.2,38.9 22.2,38.9"/><polygon class="f-vitre" points="10.2,42.9 18.2,42.9 18.2,36.9 10.2,36.9"/><polygon class="f-vitre" points="32.2,42.9 40.2,42.9 40.2,36.9 32.2,36.9"/><polygon class="f-vitre2" points="50.8,39.1 56.4,35.3 56.4,29.3 50.8,33.1"/><polygon class="f-cote" points="45.2,31.9 62.6,20.1 53.9,11.0"/><polygon class="f-toit" points="3.0,33.7 45.0,33.7 54.9,11.0 12.9,11.0"/>'],
  ["croupe", "Quatre pans", '<polygon class="f-mur" points="5.2,49.9 45.2,49.9 45.2,31.9 5.2,31.9"/><polygon class="f-cote" points="45.2,49.9 62.6,38.1 62.6,20.1 45.2,31.9"/><polygon class="f-trou" points="22.2,49.9 28.2,49.9 28.2,38.9 22.2,38.9"/><polygon class="f-vitre" points="10.2,42.9 18.2,42.9 18.2,36.9 10.2,36.9"/><polygon class="f-vitre" points="32.2,42.9 40.2,42.9 40.2,36.9 32.2,36.9"/><polygon class="f-vitre2" points="50.8,39.1 56.4,35.3 56.4,29.3 50.8,33.1"/><polygon class="f-toit2" points="45.0,33.7 64.8,20.3 42.9,11.0"/><polygon class="f-toit" points="3.0,33.7 45.0,33.7 42.9,11.0 24.9,11.0"/>'],
  ["pointe", "En pointe", '<polygon class="f-mur" points="5.2,49.9 45.2,49.9 45.2,31.9 5.2,31.9"/><polygon class="f-cote" points="45.2,49.9 62.6,38.1 62.6,20.1 45.2,31.9"/><polygon class="f-trou" points="22.2,49.9 28.2,49.9 28.2,38.9 22.2,38.9"/><polygon class="f-vitre" points="10.2,42.9 18.2,42.9 18.2,36.9 10.2,36.9"/><polygon class="f-vitre" points="32.2,42.9 40.2,42.9 40.2,36.9 32.2,36.9"/><polygon class="f-vitre2" points="50.8,39.1 56.4,35.3 56.4,29.3 50.8,33.1"/><polygon class="f-toit2" points="45.0,33.7 64.8,20.3 33.9,2.0"/><polygon class="f-toit" points="3.0,33.7 45.0,33.7 33.9,2.0"/>'],
  ["mansarde", "Mansardé", '<polygon class="f-mur" points="5.2,49.9 45.2,49.9 45.2,31.9 5.2,31.9"/><polygon class="f-cote" points="45.2,49.9 62.6,38.1 62.6,20.1 45.2,31.9"/><polygon class="f-trou" points="22.2,49.9 28.2,49.9 28.2,38.9 22.2,38.9"/><polygon class="f-vitre" points="10.2,42.9 18.2,42.9 18.2,36.9 10.2,36.9"/><polygon class="f-vitre" points="32.2,42.9 40.2,42.9 40.2,36.9 32.2,36.9"/><polygon class="f-vitre2" points="50.8,39.1 56.4,35.3 56.4,29.3 50.8,33.1"/><polygon class="f-cote" points="45.2,31.9 48.3,18.8 53.9,11.0 59.5,11.2 62.6,20.1"/><polygon class="f-toit" points="3.3,33.5 45.3,33.5 49.3,18.8 7.3,18.8"/><polygon class="f-toit3" points="7.3,18.8 49.3,18.8 54.9,11.0 12.9,11.0"/>'],
];
const nomToit = k => (TOITS.find(t => t[0] === k) || [])[1] || "";
const schemaToit = forme => `<svg viewBox="0 0 68 52" aria-hidden="true">${forme}</svg>`;
/* surface du toit d'après la largeur de façade, la profondeur et la pente : surface = emprise ÷ cos(pente) */
const PENTE_DEFAUT = { plat: 0, appentis: 15, batiere: 35, croupe: 35, pointe: 40, mansarde: 25 };
const POSTES_TOIT_M2 = /^i_(dp|st|cv_\d|cp_\d|to_1|to_2)$/;
function calcToiture(m) {
  const D = m.toitDim || {}, t = m.toiture, l = +D.larg, pr = +D.prof;
  if (!t || !(l > 0) || !(pr > 0)) return null;
  const deb = +D.debord || 0, L = l + 2 * deb, P = pr + 2 * deb, pente = D.pente != null && D.pente !== "" ? +D.pente : PENTE_DEFAUT[t];
  const rad = x => (x * Math.PI) / 180, emprise = L * P;
  let surf, detail;
  if (t === "plat") { surf = emprise; detail = "toit plat : longueur × largeur"; }
  else if (t === "mansarde") {
    const b = 0.15 * P, brisis = (2 * L * b) / Math.cos(rad(70)), terr = (L * (P - 2 * b)) / Math.cos(rad(pente));
    surf = brisis + terr; detail = `brisis à 70° (${nombre(Math.round(brisis))} m²) + terrasson à ${pente}° (${nombre(Math.round(terr))} m²)`;
  } else {
    surf = emprise / Math.cos(rad(pente));
    const pans = { appentis: "1 pan", batiere: `2 pans de ${nombre(Math.round(surf / 2))} m²`, croupe: "4 pans", pointe: "4 pans" }[t];
    detail = `${pans}, pente ${pente}°`;
  }
  const goutt = { plat: 2 * (L + P), appentis: L, batiere: 2 * L, croupe: 2 * (L + P), pointe: 2 * (L + P), mansarde: 2 * L }[t];
  return { surf: Math.round(surf), detail, goutt: Math.round(goutt), combles: Math.round(l * pr), pente, deb };
}
/* surface des façades : (2 × largeur + côtés libres × profondeur) × 3 m par niveau */
function calcFacades(m) {
  const D = m.toitDim || {}, l = +D.larg, pr = +D.prof, f = +m.facades;
  if (!(l > 0) || !(pr > 0) || !f || m.etages == null || m.etages === "") return null;
  const cotes = f - 2, niveaux = +m.etages + 1, haut = niveaux * HAUTEUR_ETAGE, long = 2 * l + cotes * pr;
  return { surf: Math.round(long * haut), long, haut, cotes, niveaux };
}
function blocDimensions(m) {
  const D = m.toitDim || {}, r = calcFacades(m);
  const ch = (k, t, ph) => `<label>${t}<span class="saisie"><input type="number" min="0" step="any" inputmode="decimal" data-tdim="${k}" value="${esc(D[k] ?? "")}" placeholder="${ph}"><i>m</i></span></label>`;
  const manque = [!(+D.larg > 0) && "la largeur", !(+D.prof > 0) && "la profondeur", !+m.facades && "le nombre de façades", (m.etages == null || m.etages === "") && "le nombre d'étages"].filter(Boolean);
  return `<section class="carte">
      <h2>Les dimensions de la maison${icQ((m.depuisPhoto || {}).dims)}</h2>
      <div class="toit-dim">
        ${ch("larg", "Largeur de la façade", "ex. 9")}
        ${ch("prof", "Profondeur de la maison", "ex. 10")}
        <label>Nombre de façades<select data-f="facades"><option value="">?</option>${FACADES.map(([v, t]) => `<option value="${v}" ${+m.facades === v ? "selected" : ""}>${v} façades</option>`).join("")}</select></label>
        <label>Nombre d'étages<select data-f="etages"><option value="" ${m.etages == null || m.etages === "" ? "selected" : ""}>À choisir</option>${ETAGES.map(([v, t]) => `<option value="${v}" ${m.etages != null && m.etages !== "" && +m.etages === v ? "selected" : ""}>${v ? `Rez + ${v}` : "Plain-pied"}</option>`).join("")}</select></label>
      </div>
      ${r ? `<div class="toit-res">
        <div class="ligne"><span>Surface des façades</span><b>≈ ${nombre(r.surf)} m²</b></div>
        <small class="mu">(${r.cotes ? `2 × ${nombre(D.larg)} m + ${r.cotes} × ${nombre(D.prof)} m` : `2 × ${nombre(D.larg)} m, avant et arrière`}) × ${nombre(r.haut)} m de haut (${r.niveaux} niveau${r.niveaux > 1 ? "x" : ""} de ${HAUTEUR_ETAGE} m). Fenêtres et portes non déduites, pignons non comptés. Dans « Isolation » ci-dessous, touchez « = ${nombre(r.surf)} » à côté d'un poste de façade.</small>
      </div>` : `<p class="mu petit-t">Il manque ${manque.join(", ")} pour calculer la surface des façades${manque.some(x => /largeur|profondeur/.test(x)) ? " et du toit" : ""}.</p>`}
    </section>`;
}
/* ---------- Technique : les gros travaux en questions simples (oui / non), quantités reprises des dimensions ---------- */
function setFixe(m, k, q) {
  const l = m.travaux.find(x => !x.pieceId && x.src !== "chauffage" && x.k === k);
  if (q > 0) { if (l) { l.q = q; delete l.auto; } else m.travaux.push({ id: nouvelId(), piece: "Toute la maison", k, q }); }
  else m.travaux = m.travaux.filter(x => x !== l);
}
function grosTravaux(m) {
  const rt = calcToiture(m), rf = calcFacades(m), plat = m.toiture === "plat";
  return [
    ["couv", "🏠", "Refaire la couverture du toit", rt && [["i_dp", rt.surf], ["i_st", plat ? 0 : rt.surf], [plat ? "i_cv_4" : "i_cv_1", rt.surf], ["i_zi", rt.goutt]], "choisissez le type de toit et tapez les dimensions"],
    ["isoT", "🧤", plat ? "Isoler le toit plat" : "Isoler la toiture (sous les pentes)", rt && [[plat ? "i_to_2" : "i_to_1", rt.surf]], "choisissez le type de toit et tapez les dimensions"],
    ["isoF", "🧱", "Isoler les façades par l'extérieur", rf && [["i_fa_3", rf.surf]], "complétez les dimensions de la maison"],
    ["crepi", "🎨", "Refaire l'enduit des façades", rf && [["i_fa_1", rf.surf]], "complétez les dimensions de la maison"],
    ["porte", "🚪", "Remplacer la porte d'entrée", [["i_pe", 1]], ""],
  ];
}
const ligneFixe = (m, k) => m.travaux.find(x => !x.pieceId && x.src !== "chauffage" && x.k === k);
function basculerGros(m, g) {
  const G = grosTravaux(m).find(x => x[0] === g);
  if (!G || !G[3]) return;
  const P = G[3].filter(([, q]) => q > 0), oui = P.every(([k]) => ligneFixe(m, k));
  P.forEach(([k, q]) => setFixe(m, k, oui ? 0 : q));
}
function blocGrosTravaux(m) {
  return `<section class="carte gros-t">
      <h2>Qu'est-ce qui est à refaire ?${icQ((m.depuisPhoto || {}).gros)}</h2>
      
      ${(m.aCompleter || []).filter(k => !ligneFixe(m, k)).length ? `<p class="alerte-mini">📝 Coché sur le questionnaire, quantité à compléter plus bas : ${m.aCompleter.filter(k => !ligneFixe(m, k)).map(k => esc(R.postes[k] ? R.postes[k].n : k)).join(", ")}.</p>` : ""}
      <div class="gt-liste">${grosTravaux(m).map(([g, ico, t, P, manque]) => {
        const actifs = P ? P.filter(([, q]) => q > 0) : [], oui = actifs.length && actifs.every(([k]) => ligneFixe(m, k));
        return P ? `<button type="button" class="gt ${oui ? "on" : ""}" data-action="gros" data-g="${g}" aria-pressed="${!!oui}"><span class="gt-ico">${ico}</span><span class="gt-t">${t}</span><span class="gt-r">${oui ? "✓ Oui" : "Non"}</span></button>`
          : `<div class="gt off"><span class="gt-ico">${ico}</span><span class="gt-t">${t}<small class="mu">Pour cela : ${manque}.</small></span></div>`;
      }).join("")}</div>
    </section>`;
}
function blocToiture(m) {
  return `<section class="carte">
      <h2>La toiture</h2>
      
      <div class="toits">${TOITS.map(([k, t, f]) => `<button type="button" class="toit-c ${m.toiture === k ? "on" : ""}" data-action="toit" data-t="${k}" aria-pressed="${m.toiture === k}">${schemaToit(f)}<span>${t}</span></button>`).join("")}</div>
      ${m.toiture ? (() => {
        const D = m.toitDim || {}, r = calcToiture(m);
        const ch = (k, t, ph, suf) => `<label>${t}<span class="saisie"><input type="number" min="0" step="any" inputmode="decimal" data-tdim="${k}" value="${esc(D[k] ?? "")}" placeholder="${ph}"><i>${suf}</i></span></label>`;
        return `<h3 class="td-titre">Calculer la surface du toit</h3>
        <div class="toit-dim">
          ${m.toiture === "plat" ? "" : ch("pente", m.toiture === "mansarde" ? "Pente du haut (terrasson)" : "Pente du toit", String(PENTE_DEFAUT[m.toiture]), "°")}
          ${ch("debord", "Débord du toit", "0", "m")}
        </div>
        ${r ? `<div class="toit-res">
          <div class="ligne"><span>Surface de toiture</span><b>≈ ${nombre(r.surf)} m²</b></div>
          <small class="mu">${esc(r.detail)}${r.deb ? `, débord de ${String(r.deb).replace(".", ",")} m compris` : ""}.</small>
          <div class="ligne"><span>${m.toiture === "plat" ? "Rives (tour du toit)" : "Gouttières"}</span><b>≈ ${nombre(r.goutt)} m</b></div>
          <div class="ligne"><span>Sol des combles (isolation)</span><b>≈ ${nombre(r.combles)} m²</b></div>
          <small class="mu">Dans « Toiture » et « Isolation » ci-dessous, touchez « = … » à côté d'un poste pour reprendre ces mesures. ${m.toiture === "plat" ? "" : `Pente non connue ? ${PENTE_DEFAUT[m.toiture]}° est une pente courante en Wallonie.`} À confirmer par le couvreur.</small>
        </div>` : `<p class="mu petit-t">Tapez la largeur et la profondeur dans « Les dimensions de la maison » : la surface du toit se calcule avec la pente.</p>`}`;
      })() : ""}
    </section>`;
}
/* ---------- travaux inclus ou non dans la demande de prêt (par groupe ; imprévus et TVA au prorata) ---------- */
/* camembert du vrai coût : une couleur par portion ; contour rouge autour de la part financée par la banque */
function camembert(parts, finance, total, propre, compact) {
  parts = parts.filter(p => p[1] > 0);
  if (!total || !parts.length) return "";
  const cx = 100, cy = 100, R = 70, ep = 30, C = 2 * Math.PI * R;
  let acc = 0;
  const segs = parts.map(([t, v, col, motif]) => { const l = (v / total) * C; const x = `<circle r="${R}" cx="${cx}" cy="${cy}" fill="none" stroke="${motif ? "url(#cb-hach)" : col}" stroke-width="${ep}" stroke-dasharray="${l.toFixed(2)} ${(C - l).toFixed(2)}" stroke-dashoffset="${(-acc).toFixed(2)}" transform="rotate(-90 ${cx} ${cy})"><title>${esc(t)} : ${euros(v)}</title></circle>`; acc += l; return x; }).join("");
  const f = Math.min(1, Math.max(0, finance / total)), Ro = R + ep / 2 + 4, Ri = R - ep / 2 - 4, debut = 1 - f; // la part payée vous-même est au début du cercle, la part de la banque à la fin
  const pt = (r, a) => [(cx + r * Math.cos(a)).toFixed(2), (cy + r * Math.sin(a)).toFixed(2)];
  let contour = "";
  if (f >= 0.999) contour = `<circle r="${Ro}" cx="${cx}" cy="${cy}" class="cb-rouge"/><circle r="${Ri}" cx="${cx}" cy="${cy}" class="cb-rouge"/>`;
  else if (f > 0.001) {
    const a0 = -Math.PI / 2 + debut * 2 * Math.PI, a1 = -Math.PI / 2 + 2 * Math.PI, g = f > 0.5 ? 1 : 0;
    const [x0, y0] = pt(Ro, a0), [x1, y1] = pt(Ro, a1), [x2, y2] = pt(Ri, a1), [x3, y3] = pt(Ri, a0);
    contour = `<path class="cb-rouge" d="M${x0} ${y0} A${Ro} ${Ro} 0 ${g} 1 ${x1} ${y1} L${x2} ${y2} A${Ri} ${Ri} 0 ${g} 0 ${x3} ${y3} Z"/>`;
  }
  const svg = `<svg viewBox="0 0 200 200" role="img" aria-label="Répartition du vrai coût"><defs><pattern id="cb-hach" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="#DCE4F1"/><rect width="3" height="6" fill="#9FB3D6"/></pattern></defs>${segs}${contour}
      <text x="100" y="94" text-anchor="middle" class="cb-t1">Total</text><text x="100" y="112" text-anchor="middle" class="cb-t2">${euros(total, 100)}</text></svg>`;
  if (compact) return svg;
  return `<div class="camembert">
    ${svg}
    <ul class="cb-leg">${parts.map(([t, v, col, motif]) => `<li><i style="background:${motif ? "repeating-linear-gradient(45deg,#9FB3D6 0 3px,#DCE4F1 3px 6px)" : col}"></i><span>${esc(t)}</span><b>${euros(v, 100)}</b></li>`).join("")}
      <li class="cb-banque"><i></i><span>Financé par la banque${f ? ` (${Math.round(f * 100)} %)` : ""}</span><b>${euros(finance, 100)}</b></li>
      ${propre ? `<li class="cb-propre"><i></i><span>Payé par vous (apport${parts.some(p => p[3]) ? " et travaux hors prêt" : ""}) : hors du contour</span><b>${euros(propre, 100)}</b></li>` : ""}</ul>
  </div>`;
}
/* la banque finance au maximum 80 % du prix d'achat et des travaux mis dans le prêt ; le reste (droits, notaire, 20 %) vient de l'apport */
const QUOTITE_MAX = 80;
const plafondBanque = (X, hors) => Math.round((QUOTITE_MAX / 100) * Math.max(0, (X.prix || 0) + X.travaux[1] - (hors || 0)));
const empruntBanque = (X, hors, apport) => Math.max(0, Math.min(X.total[1] - (hors || 0) - (apport || 0), plafondBanque(X, hors)));
const apportMinimum = (X, hors) => Math.max(0, X.total[1] - (hors || 0) - plafondBanque(X, hors));
function alerteQuotite(X, hors, apport) {
  const min = apportMinimum(X, hors);
  return `<div class="ligne"><span>Maximum de la banque (${QUOTITE_MAX} %)</span><b>${euros(plafondBanque(X, hors), 100)}</b></div>
    ${apport < min ? `<p class="alerte-mini">⚠️ La banque finance au maximum ${QUOTITE_MAX} %${X.prix ? " du prix et des travaux" : " des travaux"} : il faut au moins <b>${euros(min, 100)}</b> d'apport${apport ? ` (vous avez ${euros(apport)}, il manque ${euros(min - apport, 100)})` : ""}.</p>` : ""}`;
}
function travauxPret(m, b, travauxMoy) {
  /* travaux à inclure ou non dans le prêt : poste par poste (TVA et imprévus au prorata) ; « Devis » si un devis est reçu pour son métier */
  const H = new Set((m.fin || {}).horsPret || []), recus = devisRecus(m);
  let tous = 0, ex = 0;
  const L = b.postes.filter(p => p.total[1] > 0).map(p => {
    const k = "po:" + p.k, mt = METIERS.find(x => x.id !== "general" && x.f(p.k));
    tous += p.total[1]; if (H.has(k)) ex += p.total[1];
    return { k, g: p.n, grp: groupe(p), s: p.total[1], devis: !!(mt && recus.some(r => r.metier === mt.id)) };
  });
  const groupes = L.sort((x, y) => GROUPES.indexOf(x.grp) - GROUPES.indexOf(y.grp)).map(z => ({ ...z, v: tous ? Math.round(travauxMoy * z.s / tous) : 0, inclus: !H.has(z.k) }));
  return { groupes, hors: tous ? Math.round(travauxMoy * ex / tous) : 0 };
}
function blocTravauxPret(m, tp, ouvert) {
  if (!tp.groupes.length) return "";
  const n = tp.groupes.filter(x => x.inclus).length, id = "pret-" + m.id;
  if (ouvert) {
    const dans = tp.groupes.filter(x => x.inclus).reduce((t, x) => t + x.v, 0);
    return `<div class="pret-trav pret-ouvert">
      <div class="pt-tot"><div><small>Dans le prêt</small><b>${euros(dans, 100)}</b></div><div><small>Payés vous-même</small><b>${euros(tp.hors, 100)}</b></div></div>
      <p class="pt-tous"><button class="btn lien" data-action="pret-tous" data-v="1">Tout inclure</button> · <button class="btn lien" data-action="pret-tous" data-v="0">Tout retirer</button></p>
      ${[...new Set(tp.groupes.map(x => x.grp))].map(g => `<h4 class="pt-sous">${esc(g)}</h4>${tp.groupes.filter(x => x.grp === g).map(x => `<label class="cb pt-l"><input type="checkbox" data-pret="${esc(x.k)}" ${x.inclus ? "checked" : ""}><span>${lx(x.g)} <em class="pt-src ${x.devis ? "devis" : ""}">${x.devis ? "Devis" : "Estimation"}</em></span><b class="${x.inclus ? "" : "pt-hors"}">${euros(x.v, 100)}</b></label>`).join("")}`).join("")}
    </div>`;
  }
  const ligne = x => `<label class="cb pt-l"><input type="checkbox" data-pret="${esc(x.k)}" ${x.inclus ? "checked" : ""}><span>${lx(x.g)} <em class="pt-src ${x.devis ? "devis" : ""}">${x.devis ? "Devis" : "Estimation"}</em></span><b class="${x.inclus ? "" : "pt-hors"}">${euros(x.v, 100)}</b></label>`;
  const grps = [...new Set(tp.groupes.map(x => x.grp))];
  return `<details class="pret-trav" data-ouvert="${id}" ${ouverts.has(id) ? "open" : ""}>
    <summary class="pt-tete"><span><b>Travaux inclus dans le prêt</b><small class="mu">${n} sur ${tp.groupes.length}${tp.hors ? ` · ${euros(tp.hors, 100)} payés vous-même` : " · touchez pour choisir"}</small></span></summary>
    
    ${grps.map(g => `<h4 class="pt-sous">${esc(g)}</h4>${tp.groupes.filter(x => x.grp === g).map(ligne).join("")}`).join("")}
  </details>`;
}
function blocFinancerRenovation(m, b, c, sansActions = false) {
  const tp = travauxPret(m, b, c.travaux[1]);
  const f = m.fin || {}, apport = +f.apport || 0, emprunt = empruntBanque(c, tp.hors, apport), mens = mensualite(emprunt, f.taux, f.duree);
  const ch = (k, t, suf, ph) => `<label>${t}<span class="saisie"><input type="number" min="0" step="any" inputmode="decimal" data-fin="${k}" value="${esc(f[k] ?? "")}" placeholder="${ph}"><i>${suf}</i></span></label>`;
  return `<div class="fin-page">
    <section class="carte">
      <h2>Simulation de financement</h2>
      <div class="champs">
        <div class="ligne"><span>Budget de la rénovation (moyen)</span><b>${euros(c.total[1], 100)}</b></div>
        ${blocTravauxPret(m, tp)}
        ${ch("apport", "Épargne que vous y mettez", "€", "ex. 10000")}
        <div class="ligne"><span>Montant à emprunter (prêt travaux)</span><b>${euros(emprunt, 100)}</b></div>
        ${alerteQuotite(c, tp.hors, apport)}
        ${ch("taux", "Taux annuel du prêt (si vous l'avez)", "%", "taux de la banque")}
        ${ch("duree", "Durée du prêt", "ans", "ex. 10")}
        ${mens ? `<div class="ligne"><span>Mensualité estimée (hors assurance)</span><b>${euros(mens)} / mois</b></div>` : ""}
        <small class="mu">Le Rénopack (prêt à taux zéro de la Wallonie) peut financer une partie des travaux : conditions à vérifier. Les aides ne sont pas déduites du budget.</small>
      </div>
    </section>
    ${aides()}
  </div>
  ${sansActions ? "" : `<div class="actions">
    <span class="actions-g"><a class="btn" href="#/dossier/${m.id}">Dossier pour la banque →</a></span>
    <button class="btn lien" data-action="suppr-demande" data-id="${m.id}">🗑 Supprimer cette maison</button>
  </div>`}`;
}
/* ---------- envoyer le projet aux artisans (démonstration) ---------- */
function panneauEnvoi(m, b) {
  const metiers = METIERS.filter(x => x.id !== "general" && b.postes.some(p => x.f(p.k) && p.QL > 0));
  const nbPhotos = photosDe(m).length;
  if (m.envoi && envoiOuvert !== m.id) return `<section class="carte envoi ok-envoi"><b>📨 Projet envoyé aux artisans le ${esc(new Date(m.envoi.date).toLocaleDateString("fr-BE"))}</b>
    <p class="mu">${esc(m.envoi.metiers.map(id => (METIERS.find(x => x.id === id) || {}).t).filter(Boolean).join(", "))} · avec le budget${nbPhotos ? ` et ${nbPhotos} photo${nbPhotos > 1 ? "s" : ""}` : ""}.</p>
    <span class="actions-g">${essai ? "" : `<a class="btn sec" href="#/pro/artisan">Voir ce que reçoit l'artisan →</a>`}<button class="btn lien" data-action="envoi-ouvrir">Renvoyer</button></span></section>`;
  if (envoiOuvert !== m.id) return `<section class="carte envoi"><div class="env-tete"><div><b>Trouver les artisans</b><p class="mu">Envoyez le projet chiffré${nbPhotos ? `, avec ses ${nbPhotos} photo${nbPhotos > 1 ? "s" : ""},` : ""} aux artisans de votre zone : ils comprennent le chantier sans se déplacer.</p></div>
    <button class="btn" data-action="envoi-ouvrir" ${metiers.length ? "" : "disabled"}>📨 Envoyer le projet aux artisans</button></div></section>`;
  return `<section class="carte envoi"><b>À quels artisans envoyer le projet ?</b>
    <div class="choix-liste">${metiers.map(x => `<label class="cb"><input type="checkbox" data-envoi-metier="${x.id}" checked> ${esc(x.t)} <small class="mu">(${b.postes.filter(p => x.f(p.k) && p.QL > 0).length} poste${b.postes.filter(p => x.f(p.k) && p.QL > 0).length > 1 ? "s" : ""})</small></label>`).join("")}</div>
    
    <span class="actions-g"><button class="btn" data-action="envoi-ok">Envoyer</button><button class="btn lien" data-action="envoi-annuler">Annuler</button></span></section>`;
}

/* ---------- carte « Performance énergétique (PEB) » ---------- */
function carteEnergie(m, b) {
  const e = travauxEnergie(b), oblig = projetDe(m) === "achat" && concerneParObligation(m.peb);
  const grp = [...new Set(e.postes.map(p => p.groupe))].map(g => [g, e.postes.filter(p => p.groupe === g).reduce((s, p) => s + p.total[1], 0)]);
  return `<section class="carte energie">
    <div class="en-tete"><h2>Performance énergétique (PEB)</h2>${pebBadge(m.peb, true)}</div>
    <div class="champs">
      <label>Label du certificat PEB<select data-peb="peb"><option value="">Je ne sais pas</option>${LABELS_PEB.map(l => `<option ${m.peb === l ? "selected" : ""}>${l}</option>`).join("")}</select></label>
      <label>Consommation (kWh/m²/an)<input type="number" min="0" inputmode="numeric" data-peb="pebConso" value="${esc(m.pebConso ?? "")}" placeholder="sur le certificat"></label>
    </div>
    ${!m.peb ? `<p class="mu petit-t">Le certificat PEB est obligatoire dans les annonces de vente en Wallonie : demandez-le à l'agence ou au vendeur.</p>` : ""}
    ${oblig ? `<div class="alerte peb-alerte"><b>⚠️ Projet d'obligation de rénovation (pas encore en vigueur)</b>
      <p>Pour un logement classé ${OBLIGATION_PEB.labels.join(", ")} acheté à partir de ${OBLIGATION_PEB.aPartirDe}, l'acheteur devrait atteindre au moins le label <b>${OBLIGATION_PEB.cible}</b> dans les <b>${OBLIGATION_PEB.delaiAns} ans</b> après l'acte.</p>
      <small>${esc(OBLIGATION_PEB.statut)}</small></div>` : ""}
    <h3>Travaux de cette maison qui améliorent le PEB</h3>
    ${e.postes.length ? `<div class="recap recap-en">${grp.map(([g, t]) => `<div><span>${esc(g)}</span><b>${euros(t, 10)}</b></div>`).join("")}
      <div class="tot-en"><span>Total des travaux énergétiques (moyen)</span><b>${euros(e.total[1], 100)}</b></div></div>`
      : `<p class="mu">Aucun pour l'instant : isolation (toiture, façades), châssis, porte d'entrée, chauffage.${oblig ? " Avec ce label, ils seront sans doute nécessaires." : ""}</p>`}
    ${["F", "G"].includes(m.peb) ? `<p class="mu petit-t">Logement à faible label PEB : les aides wallonnes à la rénovation (Rénopack) visent ces logements. Conditions à vérifier.</p>` : ""}
    
  </section>`;
}

/* ---------- écran : le vrai coût d'une maison (en 5 onglets) ---------- */
const ONGLETS_M = [["travaux", "La visite"], ["apres", "Après la visite"], ["projet", "Projet"]]; // J'achète : les artisans se contactent depuis « Contacter »
const ONGLETS_R = [["travaux", "Les travaux"], ["artisans", "Les artisans"], ["projet", "Projet"]];
const ongletsDe = m => (projetDe(m) === "renovation" ? ONGLETS_R : ONGLETS_M);
const ongletsM = {}; // onglet ouvert, par maison
const techP = {}; // partie de la technique ouverte, par maison
const pjOuvert = {}; // bloc du projet ouvert, par maison
const equipG = {}; // groupe d'équipements ouvert, par maison
const sousArt = {}; // sous-onglet des artisans : choix ou devis
/* J'achète : deux chemins pour remplir la maison (dans l'appli ou avec le questionnaire papier) */
/* J'achète : les espaces, la technique et « À compléter » n'apparaissent qu'après le choix du chemin */
const remplissageCommence = m => projetDe(m) !== "achat" || m.mode === "appli" || (m.mode === "papier" && !!m.questLu) || (!("mode" in m) && (m.pieces || []).length > 0);
function blocModeRemplir(m) {
  if (projetDe(m) !== "achat") return "";
  if (!remplissageCommence(m)) return `<section class="carte"><h2>Remplir la maison : à vous de choisir</h2><div class="an-modes">
      <div class="an-mode"><b>📱 Directement dans l'appli</b><small class="mu">À remplir pendant la visite</small><button class="btn" data-action="mode-remplir" data-mode="appli">Remplir dans l'appli</button></div>
      <div class="an-mode"><b>📝 Avec le questionnaire papier</b><a class="btn sec" href="${URL_QUESTIONNAIRE()}" target="_blank" rel="noopener">⬇️ Télécharger le formulaire</a><button class="btn" data-action="photo-formulaire" data-id="${m.id}">📷 Photo du formulaire rempli</button><small class="mu an-conseil">Conseil : remplissez déjà les données connues (adresse, prix, surface, chambres…) avant la visite, pour gagner du temps sur place.</small></div>
    </div></section>`;
  return `<p class="mode-m">${m.mode === "papier" ? `📝 Avec le questionnaire papier · <a class="btn lien" href="${URL_QUESTIONNAIRE()}" target="_blank" rel="noopener">⬇️ Formulaire</a> · <button class="btn lien" data-action="photo-formulaire" data-id="${m.id}">📷 Photo du formulaire</button>` : "📱 Directement dans l'appli"} · <button class="btn lien" data-action="mode-remplir" data-mode="">Changer</button></p>`;
}
const ongletMaison = m => (ongletsDe(m).some(([id]) => id === ongletsM[m.id]) ? ongletsM[m.id] : "travaux");
/* groupes de postes et réglages ouverts par l'utilisateur (fermés par défaut) */
const ouverts = new Set();
let allerA = null; // id d'un bloc à montrer au prochain affichage (ex. « pv-2 » après la visite)
document.addEventListener("toggle", e => { const d = e.target; if (d.dataset && d.dataset.ouvert) d.open ? ouverts.add(d.dataset.ouvert) : ouverts.delete(d.dataset.ouvert); }, true);
function ecranMaison(m) {
  const b = calculerBudget(R, m), c = coutTotal(m, b);
  const cO = projetDe(m) === "achat" && +m.offre > 0 ? coutTotal({ ...m, prix: +m.offre }, b) : c; // simulation d'une offre
  const surcout = c.total[1] - c.prix, pct = c.prix ? Math.round((surcout / c.prix) * 100) : 0;
  const manques = b.postes.filter(p => p.manques.length);

  /* barre de composition du coût (valeurs moyennes) */
  const reno = projetDe(m) === "renovation";
  const parts = (reno
    ? [["Matériaux (HTVA)", b.MAT[1], "p1"], ["Main-d'œuvre (HTVA)", b.MO[1], "p2"], ["TVA", b.TVA[1], "p3"], [`Imprévus (${b.pi} %)${b.ANN[1] ? " et container" : ""}`, b.IM[1] + b.ANN[1], "p4"]]
    : [["Prix d'achat", c.prix, "p1"], ["Droits d'enregistrement", c.droits, "p2"], ["Notaire", c.notaire || 0, "p3"], ["Travaux (TVA et imprévus compris)", c.travaux[1], "p4"]]).filter(x => x[1] > 0);
  const somme = parts.reduce((s, x) => s + x[1], 0) || 1;
  const barre = `<div class="barre" role="img" aria-label="Composition du coût">${parts.map(([t, v, k]) => `<span class="${k}" style="width:${(v / somme) * 100}%" title="${esc(t)} : ${euros(v)}"></span>`).join("")}</div>
    <ul class="legende">${parts.map(([t, v, k]) => `<li><i class="${k}"></i>${esc(t)}<b>${euros(v, k === "p4" ? 100 : 1)}</b></li>`).join("")}${!reno && c.notaire == null ? `<li><i class="p3"></i>Notaire<b class="manque">à compléter</b></li>` : ""}</ul>`;

  /* budget travaux par groupe */
  const parG = {};
  b.postes.forEach(p => (parG[groupe(p)] = parG[groupe(p)] || []).push(p));
  const lignesG = GROUPES.filter(g => parG[g]).map(g => {
    const L = parG[g], t = L.reduce((s, p) => [s[0] + p.total[0], s[1] + p.total[1], s[2] + p.total[2]], [0, 0, 0]);
    return `<details class="grp"><summary><span>${esc(g)}</span><span class="r">${euros(t[1], 100)}</span></summary>
      ${L.map(p => `<details class="poste"><summary><span>${esc(p.n)} <small class="mu">${esc(qte(p.Q, p.u))}</small></span><span class="r">${badge(p.fiab)} ${euros(p.total[1], 10)}</span></summary>${detailPoste(p, b)}</details>`).join("")}
    </details>`;
  }).join("");

  /* hypothèses */
  const hyp = b.hypo.map(h => {
    const H = HYPOTHESES[h];
    return `<label>${esc(H.t)}<select data-h="${h}">${H.o.map(([v, t]) => `<option value="${v}" ${b.rep[h] === v ? "selected" : ""}>${esc(t)}</option>`).join("")}</select></label>`;
  }).join("");

  /* les pièces (cartes) */
  const parPiece = id => b.lignes.filter(l => l.pieceId === id);
  const cartesPieces = (m.pieces || []).map(pc => {
    const L = parPiece(pc.id), t = L.reduce((s, l) => s + (l.fiab ? l.total[1] : 0), 0);
    return `<div class="carte-piece" style="${stylePiece(m, pc)}"><a href="#/maison/${m.id}/piece/${pc.id}${reno ? "" : "/d"}">
        <span class="pc-ico">${iconePiece(pc)}</span><b>${esc(pc.nom)}${icQ(pc.depuisPhoto)}</b>
        <small class="mu">${pc.sol ? `${String(pc.sol).replace(".", ",")} m²` : "surface à remplir"}</small>
        <small class="pc-res">${esc(resumePiece(pc)) || "Rien de coché"}</small>${(m.espacesOuverts || []).some(e => (e.pieces || []).includes(pc.id) && e.pieces.length >= 2) ? `<small class="pc-eo">🛋️ espace ouvert</small>` : ""}${pc.note ? `<small class="pc-note">« ${esc(pc.note)} »</small>` : ""}
        <span class="pc-bud">${t ? euros(t, 10) : "–"}</span>${(n => (n ? `<small class="pc-photos">📷 ${n}</small>` : ""))(photosDe(m).filter(p => memeNom(p.nomPiece, pc.nom)).length)}</a>
      <button class="x" data-action="suppr-piece" data-id="${pc.id}" aria-label="Supprimer ${esc(pc.nom)}">✕</button></div>`;
  }).join("");

  /* toute la maison : liste fixe des postes (on remplit seulement les quantités) */
  const horsPieces = b.lignes.filter(l => !l.pieceId && l.src !== "chauffage");
  const ligneDe = k => horsPieces.find(l => l.k === k);
  const fixes = R.liste.filter(p => !POSTES_PIECES.test(p.k));
  const rt = calcToiture(m), rf = calcFacades(m);
  const grpNoms = [...new Set(fixes.map(groupe))].sort((x, y) => GROUPES.indexOf(x) - GROUPES.indexOf(y));
  const grpHtml = g => {
    const P = fixes.filter(p => groupe(p) === g), rempli = P.filter(p => ligneDe(p.k)), t = rempli.reduce((s, p) => s + (ligneDe(p.k).fiab ? ligneDe(p.k).total[1] : 0), 0);
    return `<details class="grp fixe" data-ouvert="${m.id}:${esc(g)}" ${ouverts.has(`${m.id}:${g}`) ? "open" : ""}><summary><span>${esc(g)} ${rempli.length ? `<small class="mu">· ${rempli.length} poste${rempli.length > 1 ? "s" : ""}</small>` : ""}</span><span class="r">${t ? euros(t, 10) : ""}</span></summary>
      <table class="fixes">${P.map(p => { const l = ligneDe(p.k); return `<tr>
        <td>${lx(p.n)}${p.moinc ? `<small class="mu bloc">Main-d'œuvre ${esc(p.moinc)} : seul le matériau est compté ici.</small>` : ""}</td>
        <td class="q">${/escalier/.test(p.u)
          ? `<input type="number" min="0" step="1" inputmode="numeric" data-mmarches="${p.k}" value="${esc(l ? (l.marches ?? l.q * MARCHES_PAR_ESCALIER) : "")}" placeholder="0" aria-label="Nombre de marches : ${esc(p.n)}"><small>marches</small><small class="mu bloc">${MARCHES_PAR_ESCALIER} marches = 1 escalier</small>`
          : `<input type="number" min="0" step="any" inputmode="decimal" data-mq="${p.k}" value="${esc(l ? l.q : "")}" placeholder="0" aria-label="Quantité : ${esc(p.n)}"><small>${esc(unitePoste(p.u, p.k))}</small>${(() => { const v = /^i_fa_\d$/.test(p.k) ? rf && rf.surf : rt && (POSTES_TOIT_M2.test(p.k) ? rt.surf : p.k === "i_to_0" ? rt.combles : p.k === "i_zi" ? rt.goutt : 0); return v && (!l || +l.q !== v) ? `<button type="button" class="toit-q" data-action="toit-q" data-k="${p.k}" data-q="${v}" title="Reprendre la mesure calculée">= ${nombre(v)}</button>` : ""; })()}`}</td>
        <td class="c"><label class="mm"><input type="checkbox" data-mme="${p.k}" ${l && l.soiMeme ? "checked" : ""} ${l ? "" : "disabled"}> moi-même</label></td>
        <td class="r">${l && l.fiab ? euros(l.total[1], 10) : ""}</td></tr>`; }).join("")}</table></details>`;
  };
  const ICO_G = { "Menuiseries": "🚪", "Électricité": "⚡", "Sanitaire et chauffage": "🚿", "Gros œuvre": "🧱", "Isolation": "🧤", "Toiture": "🏠", "Extérieurs": "🌳", "Escalier": "🪜", "Cuisine et salle de bain": "🛁", "Finitions intérieures": "🎨" };
  const grpAct = grpNoms.includes(equipG[m.id]) ? equipG[m.id] : grpNoms[0];
  const grpFixes = `<nav class="tech-ico eq-ico" aria-label="Groupes d'équipements">${grpNoms.map(g => { const n = fixes.filter(p => groupe(p) === g && ligneDe(p.k)).length;
      return `<button class="${g === grpAct ? "on" : ""}" data-action="equip-g" data-g="${esc(g)}" aria-pressed="${g === grpAct}"><span class="ti">${ICO_G[g] || "🔧"}</span><small>${esc(g)}</small>${n ? `<i class="tok">${n}</i>` : ""}</button>`; }).join("")}</nav>
    ${grpAct ? grpHtml(grpAct).replace("<details ", "<details open ") : ""}`;


  /* chauffage */
  const chf = travauxChauffage(m.chauffage, m.surface);
  /* la technique : une icône par partie, en haut ; on les ouvre l'une après l'autre */
  const techBloc = (ids, sc) => {
      const D = m.toitDim || {};
      const TOUS = [
        ["dim", "📐", "Dimensions", +D.larg > 0 && +D.prof > 0 && !!+m.facades && m.etages != null && m.etages !== ""],
        ["toit", "🏠", "Toiture", !!m.toiture],
        ["gros", "🔨", "Gros travaux", !(m.aCompleter || []).some(k => !ligneFixe(m, k))],
        ["chauf", "🔥", "Chauffage", !!(m.chauffage || {}).souhaiteOk],
        ["chex", "🔥", "Chauffage", !!(m.chauffage || {}).actuel],
        ["chsh", "🔥", "Futur chauffage", !!(m.chauffage || {}).souhaiteOk],
        ["equip", "🪛", "Équipements", false],
        ["regl", "⚙️", "Réglages", false],
      ];
      const P = ids.map(k => TOUS.find(x => x[0] === k)), cleT = m.id + ":" + sc;
      const act = P.some(x => x[0] === techP[cleT]) ? techP[cleT] : P[0][0], i = P.findIndex(x => x[0] === act), suiv = P[i + 1];
      const corps = act === "dim" ? blocDimensions(m) : act === "toit" ? blocToiture(m) : act === "gros" ? blocGrosTravaux(m)
        : act === "chauf" ? `<section class="carte">
      <h2>Le chauffage${icQ((m.depuisPhoto || {}).chauffage)}</h2>
      ${blocChauffage(m.chauffage, "data-mchf", (m.pieces || []).length > 0)}
      ${chf.notes.map(t => `<p class="mu petit-t">• ${esc(t)}</p>`).join("")}
      ${b.lignes.filter(l => l.src === "chauffage").map(l => `<div class="ligne"><span>${esc(R.postes[l.k].n)} ${l.q > 1 ? `× ${nombre(l.q)}` : ""}</span><b>${l.fiab ? euros(l.total[1], 10) : ""}</b></div>`).join("")}
      ${(m.pieces || []).length ? blocEmetteursPieces(m, chf) : ""}
    </section>`
        : act === "chex" ? `<section class="carte"><div class="champs chauffage"><label>Chauffage existant<select data-mchf="actuel">${CHAUFFAGE_ACTUEL.map(([v, t]) => `<option value="${v}" ${((m.chauffage || {}).actuel || "gaz") === v ? "selected" : ""}>${esc(t)}</option>`).join("")}</select></label></div></section>`
        : act === "chsh" ? `<section class="carte"><div class="champs chauffage"><label>Chauffage souhaité<select data-mchf="souhaite">${CHAUFFAGE_SOUHAITE.map(([v, t]) => `<option value="${v}" ${((m.chauffage || {}).souhaite || "garder") === v ? "selected" : ""}>${esc(t)}</option>`).join("")}</select></label></div>
      ${(m.pieces || []).length ? "" : blocChauffage(m.chauffage, "data-mchf").replace(/<label>Chauffage (existant|souhaité)<select[\s\S]*?<\/select><\/label>/g, "")}
      ${chf.notes.map(t => `<p class="mu petit-t">• ${esc(t)}</p>`).join("")}
      ${b.lignes.filter(l => l.src === "chauffage").map(l => `<div class="ligne"><span>${esc(R.postes[l.k].n)} ${l.q > 1 ? `× ${nombre(l.q)}` : ""}</span><b>${l.fiab ? euros(l.total[1], 10) : ""}</b></div>`).join("")}
      ${(m.pieces || []).length ? blocEmetteursPieces(m, chf) : ""}</section>`
        : act === "equip" ? `<section class="carte">
      <h2>Structure, toiture et équipements</h2>
      
      ${grpFixes}
    </section>`
        : `<section class="carte"><div class="champs">
            <div class="ligne"><span>TVA sur les travaux par un artisan</span><b>${b.rate} %</b></div>
            <small class="mu">${b.rate === 6 ? "6 % : logement de plus de 10 ans, rénovation facturée par l'entrepreneur (conditions à vérifier avec lui)." : "21 % : logement de moins de 10 ans."}</small>
            ${hyp}
          </div></section>`;
      return `<nav class="tech-ico" aria-label="Parties de la technique">${P.map(([k, ic, t, ok]) => `<button class="${k === act ? "on" : ""} ${ok ? "ok" : ""}" data-action="tech-p" data-s="${sc}" data-p="${k}" aria-pressed="${k === act}"><span class="ti">${ic}</span><small>${t}</small>${ok ? `<i class="tok">✓</i>` : ""}</button>`).join("")}</nav>
      <div class="tech-panneau">${corps}</div>
      ${suiv ? `<p class="tech-suiv"><button class="btn sec" data-action="tech-p" data-s="${sc}" data-p="${suiv[0]}">Suivant : ${suiv[1]} ${suiv[2]} →</button></p>` : ""}`;
  };

  return `${entete("maisons")}
  <main>
    <a href="#/" class="retour">← Mes maisons</a>
    <div class="titre-maison">
      <h1>${esc(m.nom || "Maison")}</h1>
      ${pebBadge(m.peb, true)}
      ${m.exemple ? `<span class="badge b-exemple">Fictive</span>` : ""}
      ${m.description ? `<p class="desc">${esc(m.description)}</p>` : ""}
      <p class="mu">${[m.commune, m.annee && `construite en ${m.annee}`, txtFacades(m), txtEtages(m), m.toiture && nomToit(m.toiture).toLowerCase().replace(/^/, "toit : "), m.surface && `${nombre(m.surface)} m² habitables`].filter(Boolean).map(esc).join(" · ")}</p>
    </div>

    ${ongletMaison(m) === "projet" ? "" : `<button class="vc-mini" data-action="onglet-m" data-o="projet"><span>${nonChiffres(m).length ? "Au moins" : reno ? "Budget de la rénovation" : "Vrai coût de cette maison"}</span><b>${euros(c.total[1], 100)}</b><small>${!c.travaux[1] ? `<i class="vc-alerte">⚠️ sans les travaux</i> ` : nonChiffres(m).length ? `<i class="vc-alerte">⚠️ ${nonChiffres(m).length} travaux non chiffrés</i> ` : ""}voir Projet ›</small></button>`}

    <nav class="onglets-m" aria-label="Parties de la fiche">${ongletsDe(m).map(([id, t]) => `<button class="om-i ${ongletMaison(m) === id ? "on" : ""}" data-action="onglet-m" data-o="${id}"${ongletMaison(m) === id ? ' aria-current="true"' : ""}>${t}${id === "travaux" && (m.pieces || []).length ? ` <small>${m.pieces.length}</small>` : ""}</button>`).join("")}</nav>
    ${(() => {
      const o = ongletMaison(m);
      const suivant = (id, t) => `<p class="suite-m"><button class="btn sec" data-action="onglet-m" data-o="${id}">${t} →</button></p>`;
      if (o === "travaux" && !reno) return `
    ${blocModeRemplir(m)}
    ${blocANePasOublier(m)}
    ${remplissageCommence(m) ? `<section class="carte">
      <div class="esp-tete"><h2>Les espaces</h2></div>
      ${zoneEspacesOuverts(m)}
      ${grillePiecesVisite(m)}
    </section>
    <section class="carte">
      <h2 class="titre-tech">🏗️ La technique</h2>
      ${techBloc(["dim", "toit", "gros", "chex"], "v")}
    </section>
      ${suivant("apres", "Suivant : Après la visite")}` : ""}`;
      if (o === "apres") return `
    ${blocApresVisite(m)}
    ${(m.pieces || []).length ? `<section class="carte">
      <h2>Les pièces en détail</h2>
      <p class="mu petit-t">Touchez une pièce : matériaux, type de travaux, équipements, « je le fais moi-même ». Le « ! » orange = matériaux à choisir.</p>
      ${grillePiecesDetail(m, b)}
    </section>` : ""}
    <section class="carte">
      <h2 class="titre-tech">🏗️ La technique</h2>
      ${manques.length ? `<section class="alerte"><b>${manques.length} poste${manques.length > 1 ? "s" : ""} incomplet${manques.length > 1 ? "s" : ""} : un prix manque, il n'est pas compté.</b>
      <ul>${manques.map(p => `<li>${esc(p.n)} : ${p.manques.map(esc).join(" ; ")}</li>`).join("")}</ul></section>` : ""}
      ${techBloc(["chsh", "equip", "regl"], "a")}
    </section>
      <p class="suite-m"><a class="btn sec" href="#/contacts/${m.id}">👷 Contacter un artisan →</a></p>`;
      if (o === "travaux") return `
    ${blocModeRemplir(m)}
    ${remplissageCommence(m) ? `<section class="carte">
      <h2>Les espaces${icQ((m.pieces || []).some(pc => pc.depuisPhoto))}</h2>
      
      ${zoneEspacesOuverts(m)}
      ${grillePiecesVisite(m)}
    </section>

    <details class="carte ap-sec" data-ouvert="tech-${m.id}" ${ouverts.has(`tech-${m.id}`) ? "open" : ""}>
      <summary><h2 class="titre-tech">🏗️ La technique</h2><small class="mu">${manques.length ? `⚠️ ${manques.length} à compléter` : ""}</small></summary>
    ${manques.length ? `<section class="alerte"><b>${manques.length} poste${manques.length > 1 ? "s" : ""} incomplet${manques.length > 1 ? "s" : ""} : un prix manque, il n'est pas compté.</b>
      <ul>${manques.map(p => `<li>${esc(p.n)} : ${p.manques.map(esc).join(" ; ")}</li>`).join("")}</ul></section>` : ""}

    ${techBloc(["dim", "toit", "gros", "chauf", "equip", "regl"], "r")}
    </details>
    ${blocApresVisite(m)}` : ""}
      ${suivant("artisans", "👷 Contacter un artisan")}`;
      if (o === "artisans") { const sa = sousArt[m.id] || "choix", nD = devisRecus(m).length; return `
    <nav class="sous-art" aria-label="Artisans"><button class="${sa === "choix" ? "on" : ""}" data-action="sous-art" data-v="choix">👷 Choisir les artisans</button><button class="${sa === "devis" ? "on" : ""}" data-action="sous-art" data-v="devis">📩 Devis (${nD})</button></nav>
    ${ecranContacts(m.id, sa)}`; }
      if (o === "projet") return (() => {
      /* Projet : 1. simulation d'offre → 2. financement (travaux pièce par pièce) → 3. le vrai coût en camembert, contour rouge = part financée par la banque */
      const ok = m.projetOk || {};
      const tpP = travauxPret(m, b, cO.travaux[1]), fP = m.fin || {}, empruntP = empruntBanque(reno ? c : cO, reno ? 0 : tpP.hors, +fP.apport || 0), mensP = mensualite(empruntP, fP.taux, fP.duree);
      const blocs = reno ? ["fin"] : ["offre", "pret", "fin"];
      const bloc = (id, titre, sous, resume, contenu, sansValider) => { const n = blocs.indexOf(id) + 1, v = !sansValider && !!ok[id], ouvert = pjOuvert[m.id] === id;
        return `<section class="carte pj-bloc ${v ? "ok" : ""} ${ouvert ? "ouvert" : ""}" id="pj-${id}">
          <button class="pj-tete pj-btn" data-action="pj-ouvrir" data-k="${id}" aria-expanded="${ouvert}"><span class="pv-n">${v ? "✓" : n}</span><div><b>${titre}</b><small class="mu">${resume || sous}</small></div><span class="pj-fl">${ouvert ? "▴" : "▾"}</span></button>
          ${ouvert ? `<div class="pj-corps">${contenu}${sansValider ? "" : `<p class="pj-valider"><button class="btn" data-action="pj-ok" data-k="${id}" data-v="1">✓ Valider</button></p>`}</div>` : ""}
        </section>`; };
      return `
    <section class="carte pj-bref">
      <h2>En bref</h2>
      <div class="pj-chiffres">
        ${(() => { /* En bref : toujours au prix de l'annonce (l'offre est dans la conclusion) */
          const empA = empruntBanque(c, reno ? 0 : tpP.hors, +fP.apport || 0), mensA = mensualite(empA, fP.taux, fP.duree);
          const nc = nonChiffres(m).length ? "au moins " : "";
          return `<div><small>${reno ? "Budget de la rénovation" : "Vrai coût au prix annoncé"}</small><b>${nc}${euros(c.total[1], 100)}</b></div>
        ${reno ? "" : `<div><small>dont travaux</small><b>${nc}${euros(c.travaux[1], 100)}</b>${c.travaux[0] !== c.travaux[2] ? `<i class="pj-f">entre ${euros(c.travaux[0], 100)} et ${euros(c.travaux[2], 100)}</i>` : ""}</div>`}
        <div><small>${mensA ? "Mensualité" : "À emprunter"}</small><b>${mensA ? `${euros(mensA)}<i>/mois</i>` : euros(empA, 100)}</b></div>
        <div><small>Apport minimum</small><b>${euros(apportMinimum(c, reno ? 0 : tpP.hors), 100)}</b></div>`; })()}
      </div>
      ${alerteNonChiffres(m)}
      ${!reno && concerneParObligation(m.peb) ? `<p class="nc-alerte peb-alerte">⚡ PEB ${esc(m.peb)} : projet d'obligation de rénovation (pas encore en vigueur) : atteindre le label ${OBLIGATION_PEB.cible} dans les ${OBLIGATION_PEB.delaiAns} ans. Aide possible : ${lx("Rénopack")}.</p>` : ""}
    <details class="pj-plus" data-ouvert="pjt-${m.id}" ${ouverts.has(`pjt-${m.id}`) ? "open" : ""}><summary><span>🔨 Détail des travaux</span><b>${euros(c.travaux[1], 100)}</b></summary>
      ${c.travaux[1] ? `      <section class="carte">
        <h2>Budget travaux</h2>
        <div class="trois"><div><small>Bas</small><b>${euros(b.T[0], 100)}</b></div><div class="moy"><small>Moyen</small><b>${euros(b.T[1], 100)}</b></div><div><small>Haut</small><b>${euros(b.T[2], 100)}</b></div></div>
        <div class="recap">
          <div><span>Matériaux (HTVA)</span><b>${euros(b.MAT[1])}</b></div>
          <div><span>Main-d'œuvre (HTVA)</span><b>${euros(b.MO[1])}</b></div>
          <div><span>${lx("TVA")} (${b.rate} % artisans, 21 % magasin)</span><b>${euros(b.TVA[1])}</b></div>
          ${b.ANN[1] ? `<div><span>Container à gravats</span><b>${euros(b.ANN[1])}</b></div>` : ""}
          <div><span>${lx("Imprévus")} (${b.pi} %)</span><b>${euros(b.IM[1])}</b></div>
        </div>
        ${lignesG || `<p class="mu">Aucun travail encodé.</p>`}
        ${lignesG ? `<details class="legende-d"><summary>Que veulent dire les étiquettes ?</summary><p class="legende-f">${Object.keys(FIABILITE).map(f => `${badge(f)} <small class="mu">${esc(FIABILITE[f].d)}</small>`).join("<br>")}</p></details>` : ""}
      </section>` : `<section class="carte vide-trav"><h2>Budget travaux</h2><p>Pas encore de travaux encodés : remplissez les pièces et la technique (onglet <button class="lien-o" data-action="onglet-m" data-o="travaux">${reno ? "Les travaux" : "La visite"}</button>).</p></section>`}
    </details>
    <details class="pj-plus" data-ouvert="pje-${m.id}" ${ouverts.has(`pje-${m.id}`) ? "open" : ""}><summary><span>⚡ Énergie (PEB)</span><b>${m.peb ? `PEB ${esc(m.peb)}` : "à compléter"}</b></summary>
    ${carteEnergie(m, b)}
    </details>
    </section>

    ${reno ? "" : bloc("offre", "🤝 Combien proposer ?", "Simulez une offre : elle s'affiche à côté du prix demandé", +m.offre > 0 && +m.offre !== +m.prix ? `Offre ${euros(+m.offre)} · total ${euros(cO.total[1], 100)}` : `Au prix demandé · total ${euros(c.total[1], 100)}`, `
        <section class="carte sim-achat">
          <h2>Simulation d'achat</h2>
          <div class="champs">
            <div class="ligne"><span>Prix demandé</span><b>${euros(m.prix)}</b></div>
            <div class="offre-l"><label>Votre offre (€)<input type="number" min="0" step="1000" inputmode="numeric" data-offre-saisie value="${esc(m.offre ?? "")}" placeholder="${esc(m.prix)}"></label><button class="btn petit-btn" data-action="offre-ok">Simuler</button>${+m.offre > 0 ? `<button class="btn lien" data-action="offre-retirer">Retirer</button>` : ""}</div>
            <label class="cb large"><input type="checkbox" data-f="uniqueHabitation" ${m.uniqueHabitation !== false ? "checked" : ""}> Seule habitation, occupée par moi</label>
          </div>
          ${(() => {
            /* comparaison : prix demandé (initial) ↔ offre simulée, ligne par ligne */
            const o = +m.offre > 0 && +m.offre !== +m.prix, nc = x => x.notaireCalcul ? euros(x.notaireCalcul.total) : `<span class="manque">à compléter</span>`;
            const L = (t, a, b2, cl = "") => `<tr class="${cl}"><th>${t}</th><td>${a}</td>${o ? `<td>${b2}</td>` : ""}</tr>`;
            const ec = cO.total[1] - c.total[1];
            return `<div class="sim-cmp-cadre"><table class="sim-cmp sim-recap">
              <thead><tr><th></th><td>Prix demandé</td>${o ? `<td class="sim-o">Votre offre</td>` : ""}</tr></thead>
              <tbody>
                ${L("Prix", euros(c.prix), euros(cO.prix))}
                ${L(`${lx("Droits d'enregistrement")} (${String(c.tauxDroits).replace(".", ",")}&nbsp;%)`, euros(c.droits), euros(cO.droits))}
                ${L("Frais de notaire", nc(c), nc(cO))}
                ${L("Travaux (TVA et imprévus)", euros(c.travaux[1], 100), euros(cO.travaux[1], 100))}
                ${L("Total", `<b>${euros(c.total[1], 100)}</b>`, `<b>${euros(cO.total[1], 100)}</b>`, "sim-tot")}
              </tbody></table></div>
              ${o ? `<p class="sim-ecart">Avec votre offre : <b>${euros(Math.abs(ec), 100)} de ${ec < 0 ? "moins" : "plus"}</b> qu'au prix demandé (droits et notaire recalculés).</p>` : ``}
              ${cO.notaireCalcul ? `<details class="notaire"><summary><span>Détail des frais de notaire${o ? " (avec votre offre)" : ""}</span><b>${euros(cO.notaireCalcul.total)}</b></summary>
              <div class="ligne"><span>Honoraires</span><span>${euros2(cO.notaireCalcul.honoraires)}</span></div>
              <div class="ligne"><span>Frais administratifs</span><span>${euros2(cO.notaireCalcul.detail.administratifs)}</span></div>
              <div class="ligne"><span>Débours</span><span>${euros2(cO.notaireCalcul.detail.debours)}</span></div>
              <div class="ligne"><span>Transcription hypothécaire</span><span>${euros2(cO.notaireCalcul.detail.transcription)}</span></div>
              <div class="ligne"><span>Droit pour les annexes et droit d'écriture</span><span>${euros2(cO.notaireCalcul.detail.annexes + cO.notaireCalcul.detail.ecriture)}</span></div>
              <div class="ligne"><span>TVA 21 %</span><span>${euros2(cO.notaireCalcul.tva)}</span></div>
            </details>` : ""}`;
          })()}
          <small class="mu">Droits : taux légal wallon. Notaire : calcul d'après le ${esc((cO.notaireCalcul || {}).source || "simulateur notaire.be")}. À confirmer par le notaire. L'acte de crédit a ses propres frais (pas encore comptés).</small>
          <details class="corriger"><summary>Corriger le prix demandé</summary><label>Prix demandé (€)<input type="number" min="0" inputmode="numeric" data-f="prix" value="${esc(m.prix)}"></label></details>
        </section>
`, true)}
    ${reno ? "" : (() => { const tp = travauxPret(m, b, cO.travaux[1]), nIn = tp.groupes.filter(x => x.inclus).length;
      return bloc("pret", "🛠️ Travaux dans le prêt", "Choisissez les travaux que la banque finance", `${nIn} sur ${tp.groupes.length} · ${euros(cO.travaux[1] - tp.hors, 100)} dans le prêt`,
        tp.groupes.length ? blocTravauxPret(m, tp, true) : `<p class="mu">Aucun travail encodé.</p><p><button class="btn sec" data-action="onglet-m" data-o="travaux">Remplir la visite →</button></p>`); })()}
    ${bloc("fin", "🏦 Comment financer ?", "Apport, travaux dans le prêt, mensualité et aides", `À emprunter ${euros(empruntP, 100)}${mensP ? ` · ${euros(mensP)} / mois` : ""}`, reno ? (c.travaux[1] ? blocFinancerRenovation(m, b, c, true) : aides()) : `
        ${(() => {
          /* le financement : mêmes valeurs que le dossier pour la banque */
          const tp = travauxPret(m, b, cO.travaux[1]);
          const f = m.fin || {}, apport = +f.apport || 0, emprunt = empruntBanque(cO, tp.hors, apport), mens = mensualite(emprunt, f.taux, f.duree);
          const ch = (k, t, suf, ph) => `<label>${t}<span class="saisie"><input type="number" min="0" step="any" inputmode="decimal" data-fin="${k}" value="${esc(f[k] ?? "")}" placeholder="${ph}"><i>${suf}</i></span></label>`;
          return `<section class="carte">
          <h2>Simulation de financement</h2>
          <div class="champs">
            ${tp.hors ? `<div class="ligne"><span>Travaux payés vous-même</span><b>${euros(tp.hors, 100)}</b></div>` : ""}
            ${ch("apport", `${lx("Apport")} personnel`, "€", "ex. 40000")}
            <div class="ligne"><span>Montant à emprunter</span><b>${euros(emprunt, 100)}</b></div>
            ${alerteQuotite(cO, tp.hors, apport)}
            <small class="mu">Coût total ${m.offre ? "avec votre offre" : "au prix demandé"} ${euros(cO.total[1], 100)}${tp.hors ? ` − travaux hors prêt ${euros(tp.hors, 100)}` : ""} − apport${apport ? "" : " (à compléter)"}.</small>
            ${ch("taux", "Taux annuel du crédit (si vous l'avez)", "%", "taux de la banque")}
            ${ch("duree", "Durée du crédit", "ans", "ex. 25")}
            ${mens ? `<div class="ligne"><span>Mensualité estimée (hors assurance)</span><b>${euros(mens)} / mois</b></div>` : ""}
            <small class="mu">Ces valeurs sont reprises dans le dossier bancaire.</small>
          </div>
        </section>`;
        })()}`)}
    ${reno || !aides() ? "" : `<details class="pj-plus" data-ouvert="pja-${m.id}" ${ouverts.has(`pja-${m.id}`) ? "open" : ""}><summary><span>💶 Aides à la rénovation</span><b>▾</b></summary>${aides()}</details>`}
    <details class="pj-plus pj-graph-d" data-ouvert="pjg-${m.id}" ${ouverts.has(`pjg-${m.id}`) ? "open" : ""}><summary><span>📊 Le vrai coût en graphique</span><b>▾</b></summary>
    <section class="carte pj-graph" id="pj-graph">
      <div class="pj-tete"><span class="pv-n">${blocs.length + 1}</span><div><b>📊 Le vrai coût</b><small class="mu">${reno ? "La rénovation" : +m.offre > 0 && +m.offre !== +m.prix ? "Avec votre offre" : "Au prix demandé"} · en rouge : la part financée par la banque</small></div></div>
      ${(() => {
        const offreOn = !reno && +m.offre > 0 && +m.offre !== +m.prix;
        const partsDe = (x, nomPrix) => reno
          ? [["Matériaux", b.MAT[1], "#C9D3E2"], ["Main-d'œuvre", b.MO[1], "#EC8224"], ["TVA", b.TVA[1], "#F5B57A"], ["Imprévus et container", b.IM[1] + b.ANN[1], "#5B7BB0"]]
          : [["Travaux payés vous-même", tpP.hors, "#B9C9E4", "hachure"], ["Droits d'enregistrement", x.droits, "#EC8224"], ["Notaire", x.notaire || 0, "#F5B57A"], [nomPrix, x.prix, "#C9D3E2"], [tpP.hors ? "Travaux dans le prêt" : "Travaux", x.travaux[1] - tpP.hors, "#5B7BB0"]];
        const propre = (reno ? c : cO).total[1] - empruntP;
        if (!offreOn) return camembert(partsDe(reno ? c : cO, "Prix d'achat"), empruntP, (reno ? c : cO).total[1], propre);
        /* offre simulée : même graphique, la comparaison avec le prix de l'annonce est dans la conclusion */
        return camembert(partsDe(cO, "Votre offre"), empruntP, cO.total[1], propre);
      })()}
    </details>
    <section class="carte vrai-cout pj-conclu">
      <small>${reno ? "Le budget de votre rénovation" : "En conclusion"}</small>
      <div class="gros">${nonChiffres(m).length ? "au moins " : ""}${euros((reno ? c : cO).total[1], 100)}</div>
      ${alerteNonChiffres(m)}
      ${(reno ? c : cO).travaux[1] ? "" : `<p class="sans-trav">⚠️ Travaux pas encore encodés : ce montant ${reno ? "est vide" : "ne compte que le prix, les droits et le notaire"}. Complétez l'onglet Après la visite.</p>`}
      ${(() => {
        const manque = apportMinimum(reno ? c : cO, reno ? 0 : tpP.hors) - (+fP.apport || 0);
        const avert = manque > 0 ? `<p class="alerte-mini">⚠️ La banque finance au maximum ${QUOTITE_MAX} % : prévoyez au moins ${euros(apportMinimum(reno ? c : cO, reno ? 0 : tpP.hors), 100)} d'apport.</p>` : "";
        if (reno) return `<p>La banque financerait <b>${euros(empruntP, 100)}</b>${mensP ? `, soit <b>${euros(mensP)} par mois</b>` : ""}.</p>${avert}`;
        const offreOn = +m.offre > 0 && +m.offre !== +m.prix, d = c.total[1] - cO.total[1];
        const empruntA = empruntBanque(c, tpP.hors, +fP.apport || 0), mensA = mensualite(empruntA, fP.taux, fP.duree);
        return `<p>${offreOn ? `Avec votre offre de <b>${euros(+m.offre)}</b>, la maison vous coûte <b>${euros(Math.abs(d), 100)} ${d >= 0 ? "de moins" : "de plus"}</b> qu'au prix de l'annonce (${euros(c.total[1], 100)}).` : `Au prix de l'annonce, travaux compris, soit <b>${euros(c.total[1] - c.prix, 100)} de plus</b> que le prix affiché.`}</p>
        <p>La banque financerait <b>${euros(empruntP, 100)}</b>${mensP ? `, soit <b>${euros(mensP)} par mois</b>${offreOn && mensA !== mensP ? ` (${euros(Math.abs(mensA - mensP))} de ${mensA > mensP ? "moins" : "plus"} qu'au prix de l'annonce)` : ""}` : ""}.</p>${avert}`;
      })()}
      ${(reno ? c : cO).travaux[0] !== (reno ? c : cO).travaux[2] ? `<p class="mu">Travaux estimés entre ${euros((reno ? c : cO).travaux[0], 100)} et ${euros((reno ? c : cO).travaux[2], 100)}, selon les choix et les devis.</p>` : ""}
      <p><button class="btn sec" data-action="partager-resume">📤 Partager le résumé</button></p>
    </section>
    ${manques.length ? `<section class="alerte"><b>${manques.length} poste${manques.length > 1 ? "s" : ""} incomplet${manques.length > 1 ? "s" : ""} : un prix manque, il n'est pas compté.</b>
      <ul>${manques.map(p => `<li>${esc(p.n)} : ${p.manques.map(esc).join(" ; ")}</li>`).join("")}</ul></section>` : ""}
    </section>

    <div class="actions">
      <span class="actions-g"><a class="btn" href="#/dossier/${m.id}">Dossier pour la banque →</a></span>
      <button class="btn lien" data-action="suppr-demande" data-id="${m.id}">🗑 Supprimer cette maison</button>
    </div>
`;
      })();
      return `
    ${blocParcoursVisite(m)}

      ${suivant("travaux", "Suivant : Après la visite")}`;
    })()}
  </main>`;
}




/* Après la visite : les pièces créées, en icônes, vers leur fiche détaillée */
function grillePiecesDetail(m, b) {
  const P = m.pieces || [];
  const tuile = pc => { const t = b.lignes.filter(l => l.pieceId === pc.id).reduce((s, l) => s + (l.fiab ? l.total[1] : 0), 0), aVoir = (pc.sOn || pc.chOn || pc.pOn) && !pc.vu;
    const eo = (m.espacesOuverts || []).some(e => (e.pieces || []).includes(pc.id) && e.pieces.length >= 2);
    return `<a class="pv-tuile ${aVoir ? "a-voir" : pc.vu ? "ok" : ""}" href="#/maison/${m.id}/piece/${pc.id}/d"><span class="pt-ic">${iconePiece(pc)}</span><b>${esc(pc.nom)}</b><small>${t ? euros(t, 10) : "–"}${eo ? " · 🛋️" : ""}</small>${aVoir ? `<i class="tok voir">!</i>` : pc.vu && t ? `<i class="tok">✓</i>` : ""}</a>`; };
  return `<div class="pv-grille">${P.map(tuile).join("")}</div>`;
}

/* La visite : espace ouvert en premier ; on y glisse les pièces (appui long sur téléphone) */
function zoneEspacesOuverts(m) {
  preparerEspaces(m);
  const P = m.pieces || [], E = m.espacesOuverts || [];
  const carte = e => {
    const L = P.filter(pc => (e.pieces || []).includes(pc.id)), sol = L.reduce((t, pc) => t + (+pc.sol || 0), 0);
    const avant = L.reduce((t, pc) => t + (pc.murs != null && pc.murs !== "" ? +pc.murs : (+pc.sol || 0) * RATIO_MURS), 0);
    return `<div class="eo-carte eo-drop" data-eo-drop="${e.id}">
      <div class="eo-tete"><span>🛋️</span><input data-eonom="${e.id}" value="${esc(e.nom)}" aria-label="Nom de l'espace ouvert"><button class="x" data-action="eo-suppr" data-id="${e.id}" aria-label="Supprimer cet espace ouvert">✕</button></div>
      <div class="pv-grille eo-grille">${L.map(pc => tuileVisite(m, pc)).join("")}</div>
      ${L.length ? `<p class="mu petit-t eo-aide">Pour retirer une pièce : glissez-la vers les autres pièces.</p>` : ""}
      ${L.length >= 2 ? `<div class="eo-res"><div><small>Sol</small><b>${nf(sol)} m²</b></div><div><small>Murs de l'espace</small><b>${nf(mursEspace(sol))} m²</b></div><div><small>Au lieu de</small><b class="eo-barre">${nf(avant)} m²</b></div></div>` : L.length ? `<p class="mu petit-t">Glissez au moins une autre pièce.</p>` : ""}
    </div>`;
  };
  const pleins = E.filter(e => (e.pieces || []).some(id => P.some(pc => pc.id === id)));
  /* aucune : la grande zone pour créer le premier espace ; sinon un bouton ＋ qui ouvre la zone de l'espace suivant */
  const zone = !pleins.length || eoNouveau[m.id] ? `<div class="eo-drop eo-nouveau" data-eo-drop="nouveau"><b>🛋️ ${pleins.length ? `Espace ouvert ${pleins.length + 1}` : "Espace ouvert"}</b><small>Appui long sur une pièce, puis glissez-la ici</small></div>`
    : `<button class="btn sec eo-plus" data-action="eo-nouveau">＋ Espace ouvert ${pleins.length + 1}</button>`;
  return `<div class="eo-zone">${pleins.map(carte).join("")}${zone}</div>`;
}
function deposerDansEspace(m, cible, src) {
  if (cible === "sortir") { if (src.id) { (m.espacesOuverts || []).forEach(e => { e.pieces = (e.pieces || []).filter(i => i !== src.id); }); m.espacesOuverts = (m.espacesOuverts || []).filter(e => e.pieces.length); sauver(); afficher(); } return; }
  if (src.nom && typeDeNom(src.nom) === "exterieur") return;
  if (src.id && ((m.pieces || []).find(x => x.id === src.id) || {}).type === "exterieur") return; // un extérieur ne va pas dans un espace ouvert
  let pid = src.id;
  if (!pid && src.nom) { ajouterPieceNommee(m, src.nom); const x = m.pieces[m.pieces.length - 1]; x.type = typeDeNom(src.nom); pid = x.id; }
  if (!pid) return;
  const E = (m.espacesOuverts = m.espacesOuverts || []);
  E.forEach(e => { e.pieces = (e.pieces || []).filter(i => i !== pid); });
  let e = cible === "nouveau" ? null : E.find(x => x.id === cible);
  if (!e) { e = { id: nouvelId(), nom: E.length ? `Espace ouvert ${E.length + 1}` : "Espace ouvert", pieces: [] }; E.push(e); }
  e.pieces.push(pid);
  if (cible === "nouveau") eoNouveau[m.id] = false;
  m.espacesOuverts = E.filter(x => x.pieces.length);
  sauver(); afficher();
}
/* glisser-déposer : souris (dès qu'on bouge) ou doigt (appui long de 0,35 s) */
let glisse = null, bloquerClic = false;
function finGlisse() { if (!glisse) return; clearTimeout(glisse.timer); if (glisse.fantome) glisse.fantome.remove(); document.querySelectorAll(".eo-drop.survol").forEach(z => z.classList.remove("survol")); if (glisse.t) glisse.t.classList.remove("glisse-src"); glisse = null; }
function commencerGlisse() {
  if (!glisse || glisse.actif) return;
  glisse.actif = true; bloquerClic = true;
  const r = glisse.t.getBoundingClientRect(), f = glisse.t.cloneNode(true);
  f.classList.add("glisse-fantome"); f.style.width = r.width + "px"; f.style.left = glisse.x - r.width / 2 + "px"; f.style.top = glisse.y - r.height / 2 + "px";
  document.body.appendChild(f); glisse.fantome = f; glisse.w = r.width; glisse.h = r.height; glisse.t.classList.add("glisse-src");
  if (navigator.vibrate) navigator.vibrate(20);
}
document.addEventListener("pointerdown", e => {
  const t = e.target.closest("[data-drag],[data-drag-nom]"); if (!t || e.button > 0) return;
  finGlisse();
  glisse = { t, x: e.clientX, y: e.clientY, souris: e.pointerType === "mouse", actif: false };
  if (glisse.souris) e.preventDefault(); // pas de sélection de texte pendant le glisser
  if (!glisse.souris) glisse.timer = setTimeout(commencerGlisse, 350);
});
document.addEventListener("pointermove", e => {
  if (!glisse) return;
  const d = Math.hypot(e.clientX - glisse.x, e.clientY - glisse.y);
  if (!glisse.actif) { if (glisse.souris && d > 8) { glisse.x = e.clientX; glisse.y = e.clientY; commencerGlisse(); } else if (!glisse.souris && d > 10) finGlisse(); return; }
  glisse.fantome.style.left = e.clientX - glisse.w / 2 + "px"; glisse.fantome.style.top = e.clientY - glisse.h / 2 + "px";
  const z = document.elementFromPoint(e.clientX, e.clientY)?.closest(".eo-drop");
  document.querySelectorAll(".eo-drop.survol").forEach(x => x !== z && x.classList.remove("survol")); if (z) z.classList.add("survol");
});
document.addEventListener("touchmove", e => { if (glisse && glisse.actif) e.preventDefault(); }, { passive: false });
/* téléphone : un appui (long) sur une tuile ne doit jamais sélectionner le texte, ouvrir le menu ni lancer une recherche Google */
const surTuile = e => { const t = e.target && (e.target.nodeType === 3 ? e.target.parentElement : e.target); return !!(t && t.closest && t.closest(".pv-tuile, .eo-drop, .tech-ico, .ch-types, .pro-cats")); };
document.addEventListener("contextmenu", e => { if (glisse || surTuile(e)) e.preventDefault(); });
document.addEventListener("selectstart", e => { if (surTuile(e)) e.preventDefault(); });
document.addEventListener("pointerup", e => {
  if (!glisse) return;
  if (!glisse.actif) { finGlisse(); return; }
  const z = document.elementFromPoint(e.clientX, e.clientY)?.closest(".eo-drop"), src = { id: glisse.t.dataset.drag, nom: glisse.t.dataset.dragNom }, m = maisonCourante();
  finGlisse();
  setTimeout(() => { bloquerClic = false; }, 50);
  if (z && m) deposerDansEspace(m, z.dataset.eoDrop, src);
});
document.addEventListener("pointercancel", finGlisse);
document.addEventListener("click", e => { if (bloquerClic) { e.preventDefault(); e.stopPropagation(); bloquerClic = false; } }, true);
/* Après la visite : espaces ouverts (futures pièces réunies) pour des murs justes */
const nf = v => String(Math.round(v * 10) / 10).replace(".", ",");
function blocEspacesOuverts(m) {
  const P = (m.pieces || []).filter(pc => pc.type !== "garage"), E = m.espacesOuverts || [];
  if (P.length < 2) return "";
  preparerEspaces(m);
  const carte = e => {
    const L = P.filter(pc => (e.pieces || []).includes(pc.id)), sol = L.reduce((t, pc) => t + (+pc.sol || 0), 0);
    const avant = L.reduce((t, pc) => t + (pc.murs != null && pc.murs !== "" ? +pc.murs : (+pc.sol || 0) * RATIO_MURS), 0), apres = L.length >= 2 ? mursEspace(sol) : avant;
    const ailleurs = id => E.some(x => x !== e && (x.pieces || []).includes(id));
    return `<div class="eo-carte">
      <div class="eo-tete"><input data-eonom="${e.id}" value="${esc(e.nom)}" aria-label="Nom de l'espace ouvert"><button class="x" data-action="eo-suppr" data-id="${e.id}" aria-label="Supprimer cet espace ouvert">✕</button></div>
      <div class="eo-pieces">${P.map(pc => `<label class="puce ${(e.pieces || []).includes(pc.id) ? "on" : ""} ${ailleurs(pc.id) ? "off" : ""}"><input type="checkbox" data-eo="${e.id}:${pc.id}" ${(e.pieces || []).includes(pc.id) ? "checked" : ""} ${ailleurs(pc.id) ? "disabled" : ""}> ${iconePiece(pc)} ${esc(pc.nom)}</label>`).join("")}</div>
      ${L.length >= 2 ? `<div class="eo-res"><div><small>Sol</small><b>${nf(sol)} m²</b></div><div><small>Murs de l'espace</small><b>${nf(apres)} m²</b></div><div><small>Au lieu de</small><b class="eo-barre">${nf(avant)} m²</b></div></div>
        ${L.some(pc => !(+pc.sol > 0)) ? `<p class="alerte-mini">Surface au sol manquante : ${esc(L.filter(pc => !(+pc.sol > 0)).map(pc => pc.nom).join(", "))}.</p>` : ""}`
        : `<p class="mu petit-t">Cochez au moins deux pièces.</p>`}
    </div>`;
  };
  return `<section class="carte eo">
    <h2>🛋️ Espace ouvert</h2>
    <p class="mu petit-t">Cochez les pièces qui seront réunies (cloisons retirées) : les murs sont calculés pour le grand volume.</p>
    ${E.map(carte).join("")}
    <p><button class="btn sec" data-action="eo-ajout">＋ Créer un espace ouvert</button></p>
  </section>`;
}

/* La visite : la liste « à ne pas oublier », en bloc déroulant, cochée au fil de la visite */
const A_NE_PAS_OUBLIER = [
  ["🎒 À emporter", [["laser", "Apporter un mètre laser"]]],
  ["📄 Documents à demander", [["peb", "Le certificat PEB"], ["elec", "Le contrôle de l'installation électrique"], ["plans", "Les plans de la maison"], ["urba", "Les permis : les transformations sont-elles en règle ?"], ["chaudiere", "Les factures d'entretien de la chaudière"], ["citerne", "L'attestation de la citerne à mazout (si citerne)"], ["precompte", "Le montant du précompte immobilier"]]],
  ["🔍 À vérifier sur place", [["chassis", "Châssis : ouverture, joints, buée entre les vitres"], ["toiture", "Toiture : âge, tuiles, gouttières, charpente au grenier"], ["isolation", "Isolation du grenier ou des combles"], ["humidite", "Humidité : cave, bas des murs, plafonds, odeur"], ["fissures", "Fissures dans les murs et la façade"], ["eau", "Robinets et chasse : pression, évacuation"], ["tableau", "Tableau électrique : âge, état"], ["egout", "Égout, fosse septique, citerne d'eau de pluie"], ["amiante", "Maison d'avant 2001 : ce qui pourrait contenir de l'amiante"]]],
  ["❓ Questions au vendeur", [["pourquoi", "Pourquoi vendez-vous ?"], ["depuis", "Depuis quand la maison est-elle en vente ?"], ["travaux", "Quels travaux ont été faits, et quand ? (factures)"], ["energie", "Combien coûtent le chauffage et l'électricité par an ?"]]],
  ["🏘️ Le quartier", [["lumiere", "Orientation et lumière"], ["bruit", "Bruit et voisinage"], ["acces", "Stationnement, transports, commerces, écoles"]]],
  ["📱 Dans l'appli", [["photos", "Photographier chaque pièce et ce qui pose question"], ["mesures", "Mesurer la largeur et la profondeur de la maison"]]],
];
function blocANePasOublier(m) {
  const C = { ...Object.fromEntries((m.rappels || []).map(k => [k, false])), ...(m.aNePasOublier || {}) };
  const tous = A_NE_PAS_OUBLIER.flatMap(([, L]) => L), fait = tous.filter(([k]) => C[k]).length, id = `anpo-${m.id}`;
  return `<details class="carte anpo" data-ouvert="${id}" ${ouverts.has(id) ? "open" : ""}>
    <summary><span>📋 À ne pas oublier pendant la visite</span><b class="${fait === tous.length ? "ok" : ""}">${fait}/${tous.length}</b></summary>
    ${A_NE_PAS_OUBLIER.map(([t, L]) => `<h3 class="anpo-t">${t}</h3>${L.map(([k, x]) => `<label class="cb anpo-l ${C[k] ? "on" : ""}"><input type="checkbox" data-anpo="${k}" ${C[k] ? "checked" : ""}> ${esc(x)}</label>`).join("")}`).join("")}
  </details>`;
}


/* ---------- lecture de la photo du plan (fonction Supabase lire-plan, même clé que le questionnaire) ---------- */
const planEtat = {}; // par maison : { en: true } pendant la lecture, { erreur } ou { ok, doutes }
/* Beaucoup de photos en un seul envoi = une très longue lecture (Supabase coupe à 150 s).
   À partir de 3 photos, chaque photo est lue à part, toutes en même temps, puis les niveaux sont rassemblés :
   l'attente est celle d'une seule photo. */
async function lirePlanDossier(fichiers, progres, etages = [], ids = []) {
  const F = fichiers.slice(0, 10), E = etages.slice(0, 10), connus = E.some(e => e != null);
  if (F.length <= 2 && !connus) return lirePlan(F);
  let fait = 0;
  /* l'étage choisi sous la photo est imposé : le niveau le plus complet lu sur cette photo devient cet étage */
  /* la vue principale de la photo garde le nom de sa photo et la place de ses coins sur la photo (pour la mettre en fond) */
  const fixer = (lu, e, id) => { if (!lu || !lu.lisible) return lu;
    const L = lu.niveaux || [], n = L.slice().sort((a, b) => (b.pieces || []).length - (a.pieces || []).length)[0];
    const marque = n ? { ...n, photo: id || null, contourPhoto: lu.contour_photo || null } : null;
    if (e == null) return { ...lu, niveaux: L.map(x => (x === n ? marque : x)) };
    return { ...lu, niveaux: marque ? [{ ...marque, etage: e, fixe: true, rue: lu.rue_photo, indice: lu.indice_rue }] : [] }; };
  const une = async (f, i) => { let e1;
    for (let essai = 0; essai < 2; essai++) {
      try { return fixer(await lirePlan([f], [E[i] ?? null]), E[i], ids[i]); }
      catch (e) { e1 = e; if (!/trop de demandes|indisponible/.test(e.message || "")) break; await new Promise(r => setTimeout(r, 4000 + Math.random() * 4000)); }
    }
    throw e1; };
  const R = await Promise.all(F.map((f, i) => une(f, i).then(lu => ({ lu }), erreur => ({ erreur })).finally(() => progres && progres(++fait, F.length))));
  const ok = R.filter(r => r.lu).map(r => r.lu);
  if (!ok.length) throw R[0].erreur;
  const lu = fusionnerLectures(ok);
  const rates = R.length - ok.length;
  if (rates) lu.partiel = `${ok.length} photos lues sur ${R.length} (${rates} sans réponse : réessayez pour les compléter)`;
  return lu;
}
/* rassemble les lectures photo par photo : un niveau par étage (la vue la plus complète), dimensions les plus grandes */
function fusionnerLectures(L) {
  const ok = L.filter(lu => lu && lu.lisible);
  if (!ok.length) return { lisible: false };
  const noms = n => new Set((n.pieces || []).map(p => String(p.nom || "").toLowerCase()));
  const parEtage = {};
  ok.flatMap(lu => lu.niveaux || []).filter(n => (n.pieces || []).length).forEach(n => {
    let e = +n.etage || 0;
    const deja = parEtage[e];
    /* étage choisi par l'utilisateur : il passe avant une devinette ; deux photos du même étage → la plus complète */
    if (deja && (n.fixe || deja.fixe)) { if (n.fixe && (!deja.fixe || (n.pieces || []).length > (deja.pieces || []).length)) parEtage[e] = { ...n, etage: e }; return; }
    if (deja) {
      /* deux vues différentes lues au même étage (titre illisible) : celle avec des chambres monte d'un étage */
      const a = noms(deja), b = noms(n), communs = [...b].filter(x => a.has(x)).length;
      if (communs < Math.min(a.size, b.size) / 2 && e >= 0) {
        const ch = x => (x.pieces || []).some(p => /chambre|sdb|bain/i.test(p.nom + " " + p.type));
        if (ch(n) && !ch(deja) && !parEtage[e + 1]) { parEtage[e + 1] = { ...n, etage: e + 1 }; return; }
        if (ch(deja) && !ch(n) && !parEtage[e + 1]) { parEtage[e + 1] = { ...deja, etage: e + 1 }; parEtage[e] = n; return; }
      }
      if ((n.pieces || []).length <= (deja.pieces || []).length) return;
    }
    parEtage[e] = { ...n, etage: e };
  });
  const max = k => Math.max(0, ...ok.map(l => +l[k] || 0)) || null;
  return { lisible: true, cotes_lues: ok.some(l => l.cotes_lues), largeur: max("largeur"), profondeur: max("profondeur"), niveaux: Object.values(parEtage), doutes: [...new Set(ok.flatMap(l => l.doutes || []))] };
}
async function lirePlan(fichiers, etages) {
  const cfg = await configServeur();
  if (!cfg) throw new Error("serveur non configuré");
  const h = { apikey: cfg.key, "Content-Type": "application/json" };
  if (!/^sb_/.test(cfg.key)) h.Authorization = "Bearer " + cfg.key;
  const photos = await Promise.all(fichiers.slice(0, 10).map(f => photoEnBase64(f, fichiers.length > 4 ? 1700 : 2000, 0.8)));
  const ctl = new AbortController(), minuterie = setTimeout(() => ctl.abort(), 150000), t0 = Date.now();
  try {
    let r;
    try { r = await fetch(cfg.url.replace(/\/$/, "") + "/functions/v1/lire-plan", { method: "POST", headers: h, body: JSON.stringify({ photos, ...(etages && etages.some(e => e != null) ? { etages: etages.map(e => e ?? null) } : {}) }), signal: ctl.signal }); }
    catch (e) { if (e.name === "AbortError") throw new Error("la lecture a pris trop de temps"); const sec = Math.round((Date.now() - t0) / 1000);
      if (navigator.onLine === false) throw new Error("pas de connexion internet");
      /* diagnostic : un petit appel sans photo dit si le code de la fonction tourne */
      let vivant = false;
      try { const t = await fetch(cfg.url.replace(/\/$/, "") + "/functions/v1/lire-plan", { method: "POST", headers: h, body: JSON.stringify({ photos: [] }) }); vivant = /photos/.test((await t.json()).erreur || ""); } catch { /* rien */ }
      throw new Error(vivant ? `la fonction marche, mais elle a coupé après ${sec} s pendant la lecture : réessayez avec moins de photos (les vues en plan d'abord)` : "la fonction ne répond pas : dans Supabase, vérifiez que le déploiement a réussi et que « Verify JWT » est désactivé"); }
    const j = await r.json().catch(() => ({}));
    if (r.status === 404) throw new Error("service de lecture du plan pas encore en ligne");
    if (r.ok && !j.lu && !j.erreur) throw new Error(`la fonction « lire-plan » répond, mais pas avec le code de Valou${j.message ? ` (elle dit : « ${String(j.message).slice(0, 60)} »)` : ""} : dans Supabase, ouvre la fonction lire-plan, remplace tout son code par le fichier index.ts, puis Deploy`);
    const lim = (j.erreur || "").match(/1 à (\d+) photos/);
    if (lim) throw Object.assign(new Error(`la fonction « lire-plan » de Supabase accepte ${lim[1]} photos au maximum`), { maxPhotos: +lim[1] });
    if (!r.ok || !j.lu) throw new Error(j.erreur || `service indisponible (${r.status})`);
    return j.lu;
  } finally { clearTimeout(minuterie); }
}
function appliquerPlan(m, lu) {
  if (!lu.lisible) throw new Error("la photo ne ressemble pas à un plan, ou elle est illisible");
  if (lu.largeur || lu.profondeur) m.toitDim = { ...(m.toitDim || {}), ...(lu.largeur ? { larg: lu.largeur } : {}), ...(lu.profondeur ? { prof: lu.profondeur } : {}) };
  const etages = (lu.niveaux || []).map(n => +n.etage).filter(e => e >= 0);
  if (etages.length) m.etages = Math.max(...etages);
  m.pieces = m.pieces || [];
  delete m.planOrigine; delete m.planMursAjoutes; delete m.planMursOuverts; // nouvelle lecture : on repart de ce plan
  const relus = new Set((lu.niveaux || []).filter(n => (n.pieces || []).length).map(n => +n.etage));
  /* les pièces du sous-sol (caves, chaufferie…) sont dessinées en 3D sans compter dans les travaux */
  m.planSalles = (m.planSalles || []).filter(s => !relus.has(+s.plan.e));
  (lu.niveaux || []).forEach(n => (n.pieces || []).forEach(p => {
    if (+n.etage < 0 && !/cave/i.test(p.nom)) {
      const pts = (p.points || []).filter(q => q && isFinite(q.x) && isFinite(q.y)).map(q => [+q.x, +q.y]);
      m.planSalles.push({ id: nouvelId(), nom: p.nom, type: p.type || "standard", sol: p.sol_m2 || null, plan: { e: +n.etage, x: +p.x || 0, y: +p.y || 0, l: +p.l || 0, p: +p.p || 0, ...(pts.length >= 3 ? { pts } : {}) } });
      return;
    }
    let pc = m.pieces.find(x => memeNom(x.nom, p.nom) && !x.planVu);
    if (!pc) { ajouterPieceNommee(m, p.nom); pc = m.pieces[m.pieces.length - 1]; if (p.type) pc.type = p.type; }
    pc.planVu = true;
    const pts = (p.points || []).filter(q => q && isFinite(q.x) && isFinite(q.y)).map(q => [+q.x, +q.y]);
    pc.plan = { e: +n.etage, x: +p.x || 0, y: +p.y || 0, l: +p.l || 0, p: +p.p || 0, ...(pts.length >= 3 ? { pts } : {}) };
    if (p.sol_m2 && (!pc.sol || pc.solDuPlan)) { pc.sol = p.sol_m2; pc.solDuPlan = true; }
  }));
  /* une pièce d'une lecture précédente, absente de celle-ci, quitte les niveaux relus (sinon elle se superpose) */
  if (!m.planSalles.length) delete m.planSalles;
  m.pieces.forEach(pc => { if (!pc.planVu && pc.plan && relus.has(+pc.plan.e)) delete pc.plan; delete pc.planVu; });
  m.planContours = {};
  (lu.niveaux || []).forEach(n => { const c = (n.contour || []).filter(q => q && isFinite(q.x) && isFinite(q.y)).map(q => [+q.x, +q.y]); if (c.length >= 3) m.planContours[+n.etage] = c; });
  m.planEscaliers = {};
  (lu.niveaux || []).forEach(n => { const es = (n.escaliers || []).map(x => ({ ligne: (x.ligne || []).filter(q => q && isFinite(q.x) && isFinite(q.y)).map(q => [+q.x, +q.y]), larg: +x.largeur || 0.9 })).filter(x => x.ligne.length >= 2); if (es.length) m.planEscaliers[+n.etage] = es; });
  m.planOuvertures = {};
  (lu.niveaux || []).forEach(n => { const o = (n.ouvertures || []).filter(q => q && isFinite(q.x) && isFinite(q.y) && q.largeur > 0.3).map(q => ({ t: q.type, x: +q.x, y: +q.y, l: +q.largeur })); if (o.length) m.planOuvertures[+n.etage] = o; });
  m.planLu = { date: Date.now(), cotes: !!lu.cotes_lues, doutes: lu.doutes || [] };
  /* la photo de chaque étage, calée par les coins de son contour */
  m.planFonds = {};
  (lu.niveaux || []).forEach(n => {
    const c = (n.contour || []).filter(q => q && isFinite(q.x) && isFinite(q.y)), cp = n.contourPhoto || [];
    if (n.photo && c.length >= 3 && cp.length === c.length && cp.every(q => q && isFinite(q.x) && isFinite(q.y)))
      m.planFonds[+n.etage] = { photo: n.photo, paires: c.map((q, i) => [+q.x, +q.y, +cp[i].x, +cp[i].y]) };
  });
  if (!Object.keys(m.planFonds).length) delete m.planFonds;
  delete m.planEchelle;
  const or = orienterParEcritures(m, lu.niveaux || []);
  const cale = [...or.dits, ...calerEtages(m, or.fixes)]; if (cale.length) m.planLu.cale = cale;
  m.planLu.calage = 2;
}
/* ---------- les étages calés l'un sur l'autre par l'escalier ---------- */
/* chaque photo est lue à part : la façade à rue est devinée, un étage peut sortir tourné.
   On essaie les 4 quarts de tour (et un petit décalage) : l'escalier de l'étage doit tomber sur celui du niveau voisin. */
/* le sens écrit sur le plan (« façade à rue », « rue », « alignement »…) : Claude dit de quel côté de la photo est la rue,
   et quelle écriture le prouve. Les photos d'un même dossier sont prises dans le même sens : une photo sans écriture
   prend le sens d'une photo qui en a. */
const COTE_QUARTS = { bas: 0, gauche: 1, haut: 2, droite: 3 };
const QUARTS = ["", "d'un quart de tour", "d'un demi-tour", "de trois quarts de tour"];
function orienterParEcritures(m, niveaux) {
  const choix = m.planPhotoRue || {}, L = niveaux.filter(n => n.fixe && COTE_QUARTS[n.rue] != null);
  /* le vrai côté de la rue sur la photo : choisi sous la photo, sinon prouvé par une écriture */
  const vrai = n => (COTE_QUARTS[choix[n.photo]] != null ? choix[n.photo] : String(n.indice || "").trim() ? n.rue : null);
  const surs = L.filter(vrai), ref = surs.find(n => +n.etage === 0) || surs[0];
  const fixes = new Set(), dits = [];
  if (!ref) return { fixes, dits };
  const deRef = +ref.etage === 0 ? "du rez" : +ref.etage < 0 ? "du sous-sol" : `de l'étage ${ref.etage}`;
  L.forEach(n => {
    const e = +n.etage, T = vrai(n) || vrai(ref), k = ((COTE_QUARTS[n.rue] - COTE_QUARTS[T]) % 4 + 4) % 4;
    fixes.add(e);
    if (!k) return;
    for (let i = 0; i < k; i++) { const b = boiteNiveau(m, e); if (b) transformerNiveau(m, e, quartDeTour(b)); }
    dits.push(COTE_QUARTS[choix[n.photo]] != null ? `${NOM_NIV(e)} a été tourné ${QUARTS[k]} : la rue est du côté choisi sous sa photo`
      : vrai(n) ? `${NOM_NIV(e)} a été tourné ${QUARTS[k]} d'après l'écriture « ${String(n.indice).slice(0, 40)} »`
      : `${NOM_NIV(e)} a été tourné ${QUARTS[k]} : sa photo est prise dans le même sens que celle ${deRef}`);
  });
  return { fixes, dits };
}
/* le côté de la rue changé sous une photo déjà lue : son étage tourne tout de suite (sans relire) */
/* les photos sans choix à elles sont supposées prises dans le même sens (même dossier) */
async function tournerSelonRue(m, id) {
  const choix = m.planPhotoRue || {}, T = choix[id];
  if (COTE_QUARTS[T] == null || !Object.values(m.planFonds || {}).some(f => f.photo === id)) return null;
  const dits = []; let total = 0;
  for (const [cle, f] of Object.entries(m.planFonds || {})) {
    const cible = f.photo === id ? T : COTE_QUARTS[choix[f.photo]] == null ? T : null; if (!cible) continue;
    const e = +cle, ph = photosDe(m).find(p => p.id === f.photo);
    let W = 1, H = 1; try { const b = await createImageBitmap(ph.blob); W = b.width; H = b.height; } catch (err) { /* proportions inconnues */ }
    const S = coteRuePhoto(f.paires, W, H), k = ((COTE_QUARTS[S] - COTE_QUARTS[cible]) % 4 + 4) % 4;
    if (!k) continue;
    for (let i = 0; i < k; i++) { const b = boiteNiveau(m, e); if (b) transformerNiveau(m, e, quartDeTour(b)); }
    total += k;
    dits.push(f.photo === id ? `${NOM_NIV(e)} a été tourné ${QUARTS[k]} : la rue est du côté choisi sous sa photo` : `${NOM_NIV(e)} a été tourné ${QUARTS[k]} : sa photo est prise dans le même sens`);
  }
  if (!total) return 0;
  /* puis les étages sont recalés l'un sur l'autre par l'escalier, sans les tourner */
  const c = calerEtages(m, new Set(Object.keys(m.planFonds || {}).map(Number)));
  m.planLu = m.planLu || { date: Date.now(), cotes: false, doutes: [] };
  m.planLu.cale = [...dits, ...c];
  return total;
}
function posEscalier(m, e) {
  const moy = L => [L.reduce((a, q) => a + q[0], 0) / L.length, L.reduce((a, q) => a + q[1], 0) / L.length];
  const centre = pc => [pc.plan.x + pc.plan.l / 2, pc.plan.y + pc.plan.p / 2], du = re => [...(m.pieces || []), ...(m.planSalles || [])].filter(pc => pc.plan && +pc.plan.e === e && re.test(pc.nom || ""));
  const P = [...((m.planEscaliers || {})[e] || []).filter(x => x.ligne && x.ligne.length).map(x => moy(x.ligne)), ...du(/escalier/i).map(centre)];
  if (P.length) return { p: moy(P), sur: true };
  /* le dernier étage n'a souvent pas d'escalier dessiné : il arrive dans le palier (dégagement, hall…) */
  const C = du(/d[ée]gagement|palier|couloir|corridor|hall|nuit|circulation/i).map(centre);
  return C.length ? { p: moy(C), sur: false } : null;
}
const NOM_NIV = e => (e === 0 ? "Le rez" : e < 0 ? "Le sous-sol" : `L'étage ${e}`);
function calerEtages(m, fixes = new Set()) {
  const dits = [], E = [...new Set([...[...(m.pieces || []), ...(m.planSalles || [])].filter(pc => pc.plan).map(pc => +pc.plan.e), ...Object.keys(m.planContours || {}).map(Number), ...Object.keys(m.planEscaliers || {}).map(Number)])];
  const ordre = [...E.filter(e => e > 0).sort((a, b) => a - b), ...E.filter(e => e < 0).sort((a, b) => b - a)];
  const ecart = (b, B) => Math.abs((b.x1 - b.x0) - (B.x1 - B.x0)) + Math.abs((b.y1 - b.y0) - (B.y1 - B.y0));
  const lim = (v, a, c) => Math.max(Math.min(a, c), Math.min(Math.max(a, c), v));
  ordre.forEach(e => {
    const r = e > 0 ? e - 1 : e + 1; if (!E.includes(r)) return;
    const X0 = posEscalier(m, r), X = posEscalier(m, e), B0 = boiteNiveau(m, r), B = boiteNiveau(m, e);
    if (!X0 || !X || !B0 || !B) return;
    const S0 = X0.p, S = X.p, marge = X0.sur && X.sur ? 1 : 2; // palier au lieu de l'escalier : il faut un écart plus net
    const score0 = Math.hypot(S[0] - S0[0], S[1] - S0[1]) + 0.5 * ecart(B, B0);
    let best = null;
    for (let k = 0; k < (fixes.has(e) ? 1 : 4); k++) { // sens prouvé par une écriture : on ne tourne plus, on peut décaler
      let s = S, b = B;
      for (let i = 0; i < k; i++) { s = quartDeTour(b)(s[0], s[1]); b = { x0: b.x0, y0: b.y0, x1: b.x0 + (b.y1 - b.y0), y1: b.y0 + (b.x1 - b.x0) }; }
      const tx = lim(S0[0] - s[0], B0.x0 - b.x0, B0.x1 - b.x1), ty = lim(S0[1] - s[1], B0.y0 - b.y0, B0.y1 - b.y1);
      const score = Math.hypot(s[0] + tx - S0[0], s[1] + ty - S0[1]) + 0.5 * ecart(b, B0);
      if (!best || score < best.score) best = { k, tx, ty, score };
    }
    if (best.score > score0 - marge) return; // déjà bien placé
    for (let i = 0; i < best.k; i++) transformerNiveau(m, e, quartDeTour(boiteNiveau(m, e)));
    if (Math.abs(best.tx) > 0.01 || Math.abs(best.ty) > 0.01) transformerNiveau(m, e, (x, y) => [x + best.tx, y + best.ty]);
    const ref = r === 0 ? "du rez" : r < 0 ? "du sous-sol" : `de l'étage ${r}`;
    dits.push(best.k ? `${NOM_NIV(e)} a été tourné ${["", "d'un quart de tour", "d'un demi-tour", "de trois quarts de tour"][best.k]} pour que son escalier tombe sur celui ${ref}` : `${NOM_NIV(e)} a été décalé pour que son escalier tombe sur celui ${ref}`);
  });
  return dits;
}
/* ---------- l'échelle corrigée par une mesure connue (prise au mètre laser) ---------- */
function mesuresConnues(m) {
  const L = [], f = v => String(Math.round(v * 100) / 100).replace(".", ",");
  const PP = [...(m.pieces || []), ...(m.planSalles || [])];
  const E = [...new Set(PP.filter(pc => pc.plan).map(pc => +pc.plan.e))].sort((a, b) => (a < 0) - (b < 0) || a - b);
  E.forEach(e => {
    const n = e === 0 ? "Rez" : e < 0 ? "Sous-sol" : `Étage ${e}`, b = boiteNiveau(m, e);
    if (b) { L.push([`${e}|L`, `${n} · largeur de la façade (${f(b.x1 - b.x0)} m)`, b.x1 - b.x0]); L.push([`${e}|P`, `${n} · profondeur de la maison (${f(b.y1 - b.y0)} m)`, b.y1 - b.y0]); }
    PP.filter(pc => pc.plan && +pc.plan.e === e && pc.plan.l > 0.5).forEach(pc => {
      L.push([`${e}|${pc.id}|l`, `${n} · ${pc.nom} : largeur (${f(pc.plan.l)} m)`, pc.plan.l]);
      L.push([`${e}|${pc.id}|p`, `${n} · ${pc.nom} : profondeur (${f(pc.plan.p)} m)`, pc.plan.p]); });
  });
  return L;
}
/* la mesure choisie remet son niveau à l'échelle ; les niveaux sans mesure à eux suivent le même facteur */
function corrigerEchelle(m, cleMesure, vrai) {
  const M = mesuresConnues(m).find(x => x[0] === cleMesure); if (!M || !(vrai > 0) || !(M[2] > 0)) return null;
  const k = vrai / M[2]; if (k < 0.5 || k > 2) return { erreur: true };
  const e = +cleMesure.split("|")[0], faits = m.planEchelle = m.planEchelle || {};
  const E = [...new Set([...(m.pieces || []), ...(m.planSalles || [])].filter(pc => pc.plan).map(pc => +pc.plan.e))].filter(x => x === e || !faits[x]);
  const appliquer = o => E.forEach(x => transformerNiveau(o, x, (u, v) => [u * k, v * k], k));
  appliquer(m);
  /* « RAZ » garde l'échelle corrigée */
  const O = m.planOrigine;
  if (O) { const K = ["planOuvertures", "planEscaliers", "planMursOuverts", "planContours", "planMursAjoutes"], o = { pieces: O.pieces.filter(v => v.plan).map(v => ({ plan: v.plan })) };
    K.forEach((c, i) => { o[c] = O.autres[i]; }); appliquer(o); }
  if (E.includes(0) && m.toitDim) { const b = boiteNiveau(m, 0); if (b) m.toitDim = { ...m.toitDim, larg: +(b.x1 - b.x0).toFixed(2), prof: +(b.y1 - b.y0).toFixed(2) }; }
  faits[e] = true;
  return { k, E };
}
/* ---------- la maison en 3D : le module Plan & travaux (apercu/chantier/) ---------- */
const VERSION_CHANTIER = "202612151200";
function lienPlan3D(id) { return `chantier/?v=${VERSION_CHANTIER}#/maison/${id}`; }
/* les plans du module (même appareil) : chaque maison a le sien (maisonId) */
const CLE_PLANS = cle("valou_chantier_projets");
const lirePlans3D = () => { try { return JSON.parse(localStorage.getItem(CLE_PLANS) || "[]"); } catch (e) { return []; } };
/* plusieurs plans pour une adresse : le plus rempli (murs, puis nombre d'éléments), puis le plus récent */
const poidsPlan = P => ((P.elements || []).some(e => e.type === "mur") ? 1e6 : 0) + (P.elements || []).length;
function planDuProjet(id) { const L = lirePlans3D().filter(P => P.maisonId === id); return L.sort((a, b) => poidsPlan(b) - poidsPlan(a) || (b.modifie || 0) - (a.modifie || 0))[0] || null; }
const resumePlan = P => { const E = P.elements || [], n = E.filter(e => e.type === "piece").length; return `${n} pièce${n > 1 ? "s" : ""} · ${E.length} élément${E.length > 1 ? "s" : ""}${P.modifie ? ` · ${new Date(P.modifie).toLocaleDateString("fr-BE")}` : ""}`; };
const choixPlansOuverts = new Set();
const aDesMurs = P => P && (P.elements || []).some(e => e.type === "mur");
function plansLibres() { const ids = new Set(maisons.map(x => x.id)); return lirePlans3D().filter(P => !P.maisonId || !ids.has(P.maisonId)); }
/* deux formules dans Je rénove : la liste des pièces remplie à la main (gratuite),
   ou l'option payante « Plan & 3D » pour une rénovation complète avec permis d'urbanisme.
   Une adresse qui a déjà un plan avec des murs garde l'option. */
const PRIX_OPTION_3D = "49 €"; // prix donné par Thomas (J'achète et Je rénove)
const option3D = m => !!(m && (m.option3D || aDesMurs(planDuProjet(m.id))));
/* la 3D : juste une petite icône discrète à côté du nom (plus de grande prévisualisation) */
const offre3DOuverte = new Set();
const icone3D = m => option3D(m)
  ? `<a class="ic3d" href="${lienPlan3D(m.id)}" aria-label="Voir la maison en 3D">🧊 <span>3D</span></a>`
  : `<button class="ic3d" data-action="offre-3d" aria-label="Option Plan & 3D">🧊 <span>3D</span></button>`;
function offre3D(m) {
  return `<section class="carte offre3d"><button class="x o3-x" data-action="offre-3d" aria-label="Fermer">✕</button><div class="o3-t"><span class="o3-ic">🧊</span><span><b>Option Plan &amp; 3D</b><small>Rénovation complète avec permis d'urbanisme</small></span></div>
    <ul class="o3-l"><li>📐 <span>Le plan de ta maison lu depuis une photo, ou dessiné au doigt</span></li><li>🧱 <span>Les murs à abattre et les nouvelles cloisons</span></li><li>🔄 <span>L'avant et l'après en 3D, et la visite à l'intérieur</span></li><li>📏 <span>Les pièces, les m² au sol et les m² de murs calculés tout seuls</span></li></ul>
    ${PRIX_OPTION_3D ? `<p class="o3-prix">${esc(PRIX_OPTION_3D)}</p>` : `<p class="o3-prix mu">Option payante</p>`}
    <p><button class="btn" data-action="activer-3d">🧊 <span>Activer l'option 3D</span></button></p>
    <p class="mu petit-t"><span>Petits travaux ? Pas besoin de l'option : remplis tes pièces à la main, plus bas.</span></p>
    <p class="mu petit-t o3-demo"><span>Aperçu : pas de paiement, l'option s'active tout de suite.</span></p></section>`;
}
function blocApercu3D(m) {
  const P = planDuProjet(m.id), libres = plansLibres().filter(x => aDesMurs(x));
  const tous = "";
  if (aDesMurs(P)) return `<section class="carte ap3d"><div class="ap3d-t"><b>🧊 <span>Ma maison en 3D</span></b>${tous}</div>
    <div id="ap3d-hote" class="ap3d-hote" data-m="${esc(m.id)}"><p class="ap3d-att">Chargement de la 3D…</p></div>
    <div class="ap3d-b"><small class="mu">👆 <span>Glisse pour faire pivoter</span></small><a class="btn" href="${lienPlan3D(m.id)}">🧊 <span>Voir la 3D</span> →</a></div>
    ${choixPlans(m, P)}</section>`;
  return `<section class="carte ap3d vide"><div class="ap3d-t"><b>🧊 <span>Ma maison en 3D</span></b>${tous}</div>
    <p class="mu">${P ? "Le plan de cette maison est encore vide : fais lire la photo du plan, ou dessine les murs." : "Pas encore de plan 3D pour cette adresse : crée-le à partir d'une photo du plan, ou dessine les murs."}</p>
    <p><a class="btn" href="${lienPlan3D(m.id)}">${P ? "🧊 Ouvrir le plan" : "🧊 Créer le plan 3D"}</a></p>
    ${choixPlans(m, P, true)}</section>`;
}
/* « Ce n'est pas le bon plan ? » : tous les plans de cet appareil qui ont des murs, pour choisir celui de l'adresse */
function choixPlans(m, P, ouvert = false) {
  const L = lirePlans3D().filter(x => aDesMurs(x) && (!P || x.id !== P.id)).sort((a, b) => (b.modifie || 0) - (a.modifie || 0));
  if (!L.length) return "";
  const nomM = id => { const x = maisons.find(y => y.id === id); return x ? x.nom : ""; };
  const liste = `<div class="ap3d-choix">${L.map(x => `<button class="pl-choix" data-action="relier-plan" data-p="${esc(x.id)}"><b>📐 ${esc(x.nom)}</b><small>${resumePlan(x)}${x.maisonId && nomM(x.maisonId) && x.maisonId !== m.id ? ` · <span>lié à</span> ${esc(nomM(x.maisonId))}` : ""}</small></button>`).join("")}</div>`;
  if (ouvert) return `<p class="mu petit-t"><span>Ou choisis un plan déjà fait pour cette adresse :</span></p>${liste}`;
  return choixPlansOuverts.has(m.id) ? `<p class="mu petit-t ap3d-q"><span>Choisis le bon plan pour cette adresse :</span></p>${liste}` : `<p class="ap3d-q"><button class="lien-o" data-action="choix-plans">🔁 <span>Ce n'est pas le bon plan ?</span></button></p>`;
}
/* la 3D de l'aperçu : un seul canvas gardé d'un affichage à l'autre (on le replace dans la fiche) */
const ap3 = { canvas: null, v: null, app: null, cle: "", charge: null };
async function monterApercu3D() {
  const hote = document.getElementById("ap3d-hote");
  if (!hote) return;
  const P = planDuProjet(hote.dataset.m);
  if (!aDesMurs(P)) return;
  if (!ap3.canvas) { ap3.canvas = document.createElement("canvas"); ap3.canvas.className = "ap3d-c"; ap3.canvas.setAttribute("aria-label", "La maison en 3D : glisse pour la faire pivoter"); }
  try {
    const [Mo, V, T] = await (ap3.charge ||= Promise.all([import(`../chantier/js/modele.js?v=${VERSION_CHANTIER}`), import(`../chantier/js/vue3d.js?v=${VERSION_CHANTIER}`), import(`./vendor/three-valou.min.js?v=${VERSION_CHANTIER}`)]));
    if (!hote.isConnected) return;
    hote.replaceChildren(ap3.canvas);
    const N = [...P.niveaux].sort((x, y) => y.e - x.e)[0]; // le plus haut : toute la maison est montrée
    const etat = { P, mode: "travaux", avantApres: 1, niv: N.id, sel: null, filtre: null, traceV: null, vue: "3d" };
    if (!ap3.v) {
      ap3.app = { etat, choisir() {}, editerCote() {}, info() {}, modifiable: () => false, pointVisite() {}, clavier: false };
      ap3.v = V.vue3D(T, ap3.canvas, ap3.app);
      ap3.v.mode = "orbite";
    }
    const k = P.id + ":" + (P.modifie || 0);
    if (ap3.cle !== k) { ap3.app.etat = etat; ap3.cle = k; ap3.v.tous = true; const haut = Mo.altitude(P, N.id) + (N.h || 2.5); ap3.v.cadrer({ z: haut / 2, recul: 0.8 + haut / 25 }); }
    else ap3.v.demander();
  } catch (e) { hote.innerHTML = `<p class="ap3d-att">La 3D ne peut pas s'afficher sur cet appareil.</p>`; }
}
/* Je rénove : les plans 3D faits à part (sans adresse) deviennent une adresse, avec leurs pièces */
function blocPlansSansAdresse() {
  const L = plansLibres().filter(aDesMurs);
  if (!L.length) return "";
  return `<section class="carte plans-libres"><h2>🧊 <span>Tes plans 3D sans adresse</span></h2><p class="mu petit-t"><span>Crée l'adresse dans Je rénove : la maison en 3D et ses pièces y sont reprises.</span></p>
    ${L.map(P => { const n = (P.elements || []).filter(e => e.type === "piece").length; return `<div class="pl-ligne"><span><b>📐 ${esc(P.nom)}</b><small>${n} pièce${n > 1 ? "s" : ""} · ${P.niveaux.length} niveau${P.niveaux.length > 1 ? "x" : ""}</small></span><button class="btn" data-action="adresse-depuis-plan" data-p="${esc(P.id)}">＋ <span>Créer l'adresse</span></button></div>`; }).join("")}</section>`;
}
const aireP = pts => Math.abs(pts.reduce((s, p, i) => { const q = pts[(i + 1) % pts.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
function adresseDepuisPlan(id, remplacer = false, aller = true) {
  const L = lirePlans3D(), P = L.find(x => x.id === id);
  if (!P) return;
  const m = creerMaison({ projet: "renovation", nom: P.nom || "Ma maison", etat: "renover", etages: Math.max(0, (P.niveaux || []).filter(n => n.e > 0 && n.type !== "combles").length) });
  const ordre = new Map([...(P.niveaux || [])].sort((a, b) => a.e - b.e).map((n, i) => [n.id, i]));
  m.pieces = (P.elements || []).filter(e => e.type === "piece" && e.geo && e.geo.pts && e.geo.pts.length >= 3)
    .sort((a, b) => (ordre.get(a.niveau) ?? 0) - (ordre.get(b.niveau) ?? 0))
    .map((e, i) => ({ id: nouvelId(), nom: e.nom || `Pièce ${i + 1}`, type: e.exterieur ? "exterieur" : typeDeNom(e.nom || ""), sol: Math.round(aireP(e.geo.pts) * 100) / 100, murs: null, wi: [], c: i % COULEURS.length }));
  m.option3D = true;
  appliquerChauffage(m);
  /* le plan venu d'un autre appareil garde son lien : l'adresse reprend le même numéro (pas de va-et-vient en synchro) */
  if (P.maisonId && !trouver(P.maisonId)) m.id = P.maisonId;
  sauver();
  if (P.maisonId !== m.id) {
    L.forEach(x => { if (x.maisonId === m.id && x.id !== P.id) delete x.maisonId; });
    P.maisonId = m.id; P.touche = true; P.modifie = Date.now();
    try { localStorage.setItem(CLE_PLANS, JSON.stringify(L)); } catch (e) {}
  }
  if (aller) { if (remplacer) location.replace(`#/maison/${m.id}`); else location.hash = `#/maison/${m.id}`; }
}
function entreePlan3D(m) {
  return `<a class="carte plan3d-entree" href="${lienPlan3D(m.id)}"><span class="p3-ic">🧊</span><span class="p3-t"><b>Plan &amp; travaux en 3D</b><small>Dessine ta maison, marque les travaux, vois l'avant et l'après</small></span><span class="p3-fl">›</span></a>`;
}
/* (ancienne 3D, plus utilisée : la route #/maison/…/3d mène au module Plan & travaux) */
const RUE_PHOTO = [["", "Rue ?"], ["bas", "Rue en bas"], ["gauche", "Rue à gauche"], ["haut", "Rue en haut"], ["droite", "Rue à droite"]];
const ETAGES_PHOTO = [["", "Étage ?"], ["-1", "Sous-sol"], ["0", "Rez"], ["1", "Étage 1"], ["2", "Étage 2"], ["3", "Étage 3"], ["x", "Façade, coupe"]];
let v3d = null;
function ecran3D(m) {
  /* plan lu avant le calage par le palier : on le cale une fois (sauf s'il a été retouché à la main) */
  if (m.planLu && (m.planLu.calage || 0) < 2) {
    /* sans retouche depuis la lecture, les murs ouverts restants datent d'une lecture précédente */
    if (!m.planOrigine) { delete m.planMursOuverts; const c = calerEtages(m); if (c.length) m.planLu.cale = [...(m.planLu.cale || []), ...c]; }
    m.planLu.calage = 2; sauver();
  }
  const plans = photosDe(m).filter(p => p.nomPiece === "Plan"), mod = modeleMaison(m, { chassisNombre });
  const niv = [["tout", "Tout"], ...mod.niveaux.map(n => [n.e, n.e === 0 ? "Rez" : n.e < 0 ? "Sous-sol" : `Étage ${n.e}`])];
  return `${entete("maisons")}
  <main class="v3d-page">
    <a href="#/maison/${m.id}" class="retour">← ${esc(m.nom || "La maison")}</a>
    <h1>🧊 La maison en 3D</h1>
    <section class="carte v3d-plan">
      <div class="v3d-plan-l">${plans.map(p => `<span class="v3d-ph"><button class="x v3d-x" data-action="plan-suppr" data-id="${p.id}" aria-label="Retirer cette photo du plan">✕</button><a href="${p.url}" target="_blank" rel="noopener" class="v3d-vign"><img src="${p.url}" alt="" onerror="this.replaceWith(Object.assign(document.createElement('span'),{textContent:'📐',className:'v3d-vign-x'}))"></a><select class="v3d-ph-e" data-plan-etage="${p.id}" aria-label="Étage de cette photo">${ETAGES_PHOTO.map(([v, t]) => `<option value="${v}" ${String((m.planPhotoEtage || {})[p.id] ?? "") === v ? "selected" : ""}>${t}</option>`).join("")}</select><select class="v3d-ph-e" data-plan-rue="${p.id}" aria-label="Côté de la rue sur cette photo">${RUE_PHOTO.map(([v, t]) => `<option value="${v}" ${String((m.planPhotoRue || {})[p.id] ?? "") === v ? "selected" : ""}>${t}</option>`).join("")}</select></span>`).join("")}
        <label class="btn ${plans.length ? "sec" : ""} v3d-btn-plan">📷 ${plans.length ? "Autre photo du plan" : "Photo du plan"}<input type="file" accept="image/*" capture="environment" multiple data-plan-photo hidden></label>
        <label class="btn sec v3d-btn-plan">🖼️ Choisir dans la galerie<input type="file" accept="image/*" multiple data-plan-photo hidden></label>
        ${plans.length ? `<button class="btn" data-action="lire-plan" ${(planEtat[m.id] || {}).en ? "disabled" : ""}>${(planEtat[m.id] || {}).en ? `⏳ Lecture du plan…${(planEtat[m.id] || {}).tot ? ` ${planEtat[m.id].fait}/${planEtat[m.id].tot}` : ""}` : (() => { const EP = m.planPhotoEtage || {}, L = plans.slice(-10), a = L.filter(p => String(EP[p.id] ?? "") !== "x").length || L.length; return a > 1 ? (L.some(p => EP[p.id] != null) ? `🔍 Lire les ${a} photos` : `🔍 Lire les ${a} photos ensemble`) : "🔍 Lire le plan"; })()}</button>` : ""}</div>
      ${plans.length ? `<p class="mu petit-t v3d-ph-aide">Sous chaque photo, choisis l'étage et le côté de la rue sur la photo : chaque étage est lu à part, puis tourné dans le bon sens.</p>` : ""}
      ${(() => { const E = planEtat[m.id] || {};
        if (E.erreur) return `<p class="alerte-mini">Lecture impossible : ${esc(E.erreur)}. La 3D reste construite avec les pièces encodées.</p>`;
        if (m.planLu) return `${E.partiel ? `<p class="alerte-mini">${esc(E.partiel)}</p>` : ""}<p class="v3d-ok">✓ Plan lu${m.planLu.cotes ? "" : " · dimensions estimées (pas de cotes lisibles)"}</p>${(m.planLu.cale || []).map(x => `<p class="v3d-ok">🧭 ${esc(x)}</p>`).join("")}${E.echelle ? `<p class="v3d-ok">${esc(E.echelle)}</p>` : ""}${m.planLu.doutes.length ? `<p class="mu petit-t">À vérifier : ${esc(m.planLu.doutes.join(" ; "))}</p>` : ""}`;
        return ""; })()}
      ${(() => { const v = mod.niveaux.flatMap(n => n.salles.filter(r => r.aVerifier)); return v.length ? `<p class="alerte-mini v3d-verif"><b>⚠️ À vérifier (en rouge) :</b> <span>${v.map(r => esc(r.nom)).join(", ")}</span><br><span>La forme lue ne colle pas avec la surface écrite sur le plan : la pièce est remise en rectangle.</span></p>` : ""; })()}
      ${(() => { const L = mesuresConnues(m); if (!L.length) return "";
        return `<details class="v3d-echelle" ${ouverts.has("v3d-ech") ? "open" : ""} data-ouvert="v3d-ech"><summary>📏 Corriger l'échelle avec une mesure connue</summary>
          <p class="mu petit-t">Mesure une longueur au mètre laser (la façade, une pièce…), choisis-la et tape la vraie valeur : tout l'étage est remis à la bonne taille.</p>
          <div class="v3d-ech-l"><select id="v3d-ech-m">${L.map(([k, t]) => `<option value="${esc(k)}">${esc(t)}</option>`).join("")}</select>
          <label>Vraie mesure <input type="text" id="v3d-ech-v" inputmode="decimal" autocomplete="off" placeholder="7,50"> m</label>
          <button class="btn" data-action="v3d-echelle">✓ Appliquer</button></div></details>`; })()}
      <small class="mu">${String(mod.L).replace(".", ",")} × ${String(mod.P).replace(".", ",")} m · ${mod.nbEt ? `rez + ${mod.nbEt}` : "plain-pied"} · ${(m.pieces || []).length} pièces</small>
    </section>
    <section class="carte v3d-boite">
      <div class="v3d-barre">${niv.map(([k, t]) => `<button class="v3d-n ${k === "tout" ? "on" : ""}" data-action="v3d-niveau" data-n="${k}">${t}</button>`).join("")}<button class="v3d-n" data-action="v3d-toit">🏠 Toit</button><button class="v3d-n" data-action="v3d-dessus">📐 Vue de dessus</button>${m.planFonds && Object.keys(m.planFonds).length ? `<button class="v3d-n" data-action="v3d-fond">🖼️ Plan en fond</button>` : ""}<button class="v3d-n" data-action="v3d-promenade">🚶 Se promener</button><button class="v3d-n" data-action="v3d-modifier">✏️ Modifier</button></div>
      <canvas id="c3d" aria-label="Maison en 3D : glissez pour tourner"></canvas>
      <div class="v3d-edit" id="v3d-edit" hidden><div class="v3d-outils" id="v3d-outils" hidden><button class="v3d-n on" data-action="v3d-outil" data-o="deplacer">↔️ Déplacer</button><button class="v3d-n" data-action="v3d-outil" data-o="couper">✂️ Couper</button><button class="v3d-n" data-action="v3d-outil" data-o="pivoter">🔄 Pivoter</button></div><button class="v3d-n" id="v3d-ajout" data-action="v3d-outil" data-o="ajouter">➕ Ajouter un mur</button><button class="v3d-n" id="v3d-porte" data-action="v3d-outil" data-o="porte">🚪 Ajouter une porte</button><button class="v3d-n" id="v3d-fen" data-action="v3d-outil" data-o="fenetre">🪟 Ajouter une fenêtre</button><div class="v3d-mesures" id="v3d-mesures" style="display:none"><label>Longueur <input type="text" id="v3d-long" inputmode="decimal" autocomplete="off"> m</label><label>Hauteur <input type="text" id="v3d-haut" inputmode="decimal" autocomplete="off" placeholder="plafond"> m</label><label>Épaisseur <input type="text" id="v3d-ep" inputmode="decimal" autocomplete="off" placeholder="10"> cm</label><button class="btn" data-action="v3d-creer">✓ Créer</button></div><div class="v3d-mesures" id="v3d-ouvmes" style="display:none"><label>Largeur <input type="text" id="v3d-ol" inputmode="decimal" autocomplete="off"> m</label><label>Hauteur <input type="text" id="v3d-oh" inputmode="decimal" autocomplete="off"> m</label><label id="v3d-ob-l">Allège <input type="text" id="v3d-ob" inputmode="decimal" autocomplete="off"> m</label></div><button class="btn sec" data-action="v3d-inverser" id="v3d-inverser" style="display:none">⇅ Inverser la montée</button><button class="btn sec" data-action="v3d-tourner" id="v3d-tourner">🔄 Tourner l'étage</button><button class="btn sec" data-action="v3d-suppr" disabled>🗑️ Supprimer</button><button class="btn sec" data-action="v3d-annuler" disabled>↩️ Retour</button><button class="btn sec" data-action="v3d-raz" disabled>🧹 RAZ</button><button class="btn" data-action="v3d-fini">✓ Terminé</button></div>
      <p class="v3d-info" id="v3d-info">👆 Glissez pour tourner · molette ou deux doigts pour zoomer · touchez deux fois un endroit pour zoomer dessus</p>
    </section>
  </main>`;
}
/* ce que l'élément choisi en mode « Modifier » s'appelle */
const NOM_ELEMENT_3D = { mur: "Mur", esc: "Escalier", porte: "Porte", porte_entree: "Porte d'entrée", porte_garage: "Porte de garage", fenetre: "Fenêtre", porte_fenetre: "Porte-fenêtre", ajout: "Mur ajouté" };
function info3D(texte, rouge) {
  const i = document.getElementById("v3d-info"); if (!i) return;
  i.textContent = texte;
  if (rouge) { const v = document.createElement("span"); v.className = "v3d-verif-t"; v.textContent = rouge; i.append(" · ", v); }
}
function infoParDefaut3D(et) {
  if (et.mode === "promenade" && et.outil === "ajouter") return info3D(et.profil ? "📐 Touchez les coins en hauteur, autant que vous voulez · touchez deux fois le dernier coin pour finir (ou le bout au sol pour un mur entier)" : "➕ Touchez le sol au début de la cloison, puis à la fin · ou entrez ses mesures");
  if ((et.mode === "promenade" || et.mode === "edition") && et.outil === "porte") return info3D("🚪 Touchez un mur pour y poser la porte");
  if ((et.mode === "promenade" || et.mode === "edition") && et.outil === "fenetre") return info3D("🪟 Touchez un mur pour y poser la fenêtre");
  if (et.mode === "promenade" && !et.sel) return info3D(matchMedia("(pointer: fine)").matches ? "🚶 Flèches du clavier pour marcher · cliquez le sol pour y aller · cliquez un mur, une porte ou une fenêtre pour le modifier" : "🚶 Touchez le sol pour avancer · touchez un mur, une porte ou une fenêtre pour le modifier");
  if (et.mode === "edition" || et.mode === "promenade") {
    if (et.outil === "ajouter") return info3D("➕ Tracez le mur, ou touchez son début puis entrez ses mesures");
    if (!et.sel) return info3D("✏️ Touchez un mur, une porte, une fenêtre ou l'escalier · glissez à côté pour déplacer la vue");
    if (et.sel.k === "mur" && et.outil === "couper") return info3D("✂️ Tirez les carrés bleus pour choisir la partie du mur à enlever, puis 🗑️ Supprimer");
    if (et.sel.k === "mur" && et.outil === "pivoter") return info3D("🔄 Tirez un carré bleu : le mur tourne autour de l'autre bout");
    const i = document.getElementById("v3d-info"); if (!i) return;
    const b = document.createElement("b"); b.textContent = NOM_ELEMENT_3D[et.sel.k === "ouv" ? et.sel.t : et.sel.k] || "Élément";
    i.textContent = ""; i.append(b, " ", Object.assign(document.createElement("span"), { textContent: et.sel.k === "ajout" ? "· tirez les points bleus pour changer sa forme, les arêtes bleues pour l'allonger, glissez-le pour le déplacer, ou supprimez-le" : et.sel.k === "mur" ? "· tirez un bout bleu pour l'allonger ou le raccourcir, glissez-le pour le déplacer, ou supprimez-le" : et.sel.k === "ouv" && et.sel.t === "fenetre" && et.mode === "promenade" ? "· glissez-la pour la déplacer, aussi en hauteur, ou supprimez-la" : "· glissez pour le déplacer, ou supprimez-le" })); return;
  }
  info3D("👆 Glissez pour tourner · molette ou deux doigts pour zoomer · touchez deux fois un endroit pour zoomer dessus");
}
/* les boutons de la 3D suivent l'état de la vue (niveau, toit, dessus, promenade, modifier) */
function majBoutons3D(et) {
  document.querySelectorAll(".v3d-n[data-n]").forEach(b => b.classList.toggle("on", String(et.niveau) === b.dataset.n));
  const on = (a, v) => document.querySelector(`[data-action="${a}"]`)?.classList.toggle("on", !!v);
  on("v3d-toit", et.toit); on("v3d-fond", et.fond); on("v3d-dessus", et.mode === "maquette" && et.pitch > 1.5); on("v3d-promenade", et.mode === "promenade"); on("v3d-modifier", et.mode === "edition");
  const ed = document.getElementById("v3d-edit");
  const ou = document.getElementById("v3d-outils");
  const prom = et.mode === "promenade";
  if (ou) { ou.hidden = prom || !(et.sel && et.sel.k === "mur"); ou.querySelectorAll("[data-o]").forEach(b => b.classList.toggle("on", b.dataset.o === et.outil)); }
  const aj = document.getElementById("v3d-ajout"); if (aj) { aj.classList.toggle("on", et.outil === "ajouter"); }
  /* longueur / hauteur : pour la cloison à construire (vide), ou celle choisie (ses mesures, modifiables) */
  const mes = document.getElementById("v3d-mesures");
  if (mes) {
    const aj = v3d && v3d.ajoutChoisi ? v3d.ajoutChoisi() : null, voir = et.outil === "ajouter" || !!aj;
    mes.style.display = voir ? "" : "none";
    const cle = aj ? JSON.stringify(et.sel) + "#" + (et.tire || 0) : et.outil === "ajouter" ? "nouveau" : "";
    if (voir && mes.dataset.cle !== cle) {
      const ecrire = (id, v) => { const i = document.getElementById(id); if (i) i.value = v == null ? "" : String(Math.round(v * 100) / 100).replace(".", ","); };
      ecrire("v3d-long", aj ? aj.lg : null); ecrire("v3d-haut", aj ? aj.h : null); ecrire("v3d-ep", aj ? aj.ep * 100 : et.epNouv ? et.epNouv * 100 : null);
    }
    mes.dataset.cle = cle;
    const cr = mes.querySelector('[data-action="v3d-creer"]'); if (cr) cr.style.display = aj ? "none" : "";
  }
  /* mesures d'une porte ou fenêtre : celle qu'on va poser, ou celle choisie (remplies une fois, puis on peut taper) */
  const om = document.getElementById("v3d-ouvmes");
  if (om) {
    const choisie = v3d && v3d.ouvertureChoisie ? v3d.ouvertureChoisie() : null, pose = et.outil === "porte" || et.outil === "fenetre";
    const voir = !!(choisie || pose); om.style.display = voir ? "" : "none";
    const cle = choisie ? JSON.stringify(et.sel) + "#" + (et.tire || 0) : pose ? "pose-" + et.outil : "";
    if (voir && om.dataset.cle !== cle) {
      const d = choisie || (et.outil === "porte" ? { t: "porte", l: 0.9, h: 2.1, b: 0 } : { t: "fenetre", l: 1.2, h: 1.2, b: 0.9 });
      const ecrire = (id, v) => { const i = document.getElementById(id); if (i) i.value = String(Math.round(v * 100) / 100).replace(".", ","); };
      ecrire("v3d-ol", d.l); ecrire("v3d-oh", d.h); ecrire("v3d-ob", d.b);
      document.getElementById("v3d-ob-l").style.display = /fenetre/.test(d.t) ? "" : "none";
    }
    om.dataset.cle = cle;
  }
  document.getElementById("v3d-porte")?.classList.toggle("on", et.outil === "porte");
  document.getElementById("v3d-fen")?.classList.toggle("on", et.outil === "fenetre");
  if (ed) { ed.hidden = et.mode !== "edition" && !(prom && v3d && v3d.disponible); ed.querySelector('[data-action="v3d-fini"]').style.display = prom ? "none" : ""; ed.querySelector('[data-action="v3d-suppr"]').disabled = !et.sel; ed.querySelector('[data-action="v3d-annuler"]').disabled = !(v3d && v3d.peutAnnuler); ed.querySelector('[data-action="v3d-raz"]').disabled = !(v3d && v3d.peutRaz); const tn = document.getElementById("v3d-tourner"); if (tn) tn.style.display = prom || et.niveau === "tout" ? "none" : ""; const iv = document.getElementById("v3d-inverser"); if (iv) iv.style.display = et.sel && et.sel.k === "esc" && et.sel.src && !et.sel.src.piece ? "" : "none"; }
  infoParDefaut3D(et);
}
function init3D() {
  const c = document.getElementById("c3d"); if (!c) { v3d = null; return; }
  const m = maisonCourante(); if (!m) return;
  /* les photos du plan, chargées pour être posées en fond */
  const images = new Map();
  photosDe(m).filter(p => p.nomPiece === "Plan" && (m.planFonds ? Object.values(m.planFonds).some(f => f.photo === p.id) : false)).forEach(p => {
    const img = new Image(); img.onload = () => { images.set(p.id, img); if (v3d) v3d.dessiner(); }; img.src = p.url; });
  v3d = vue3D(c, modeleMaison(m, { chassisNombre }), {
    images,
    surChoix: s => { if (!s) return infoParDefaut3D(v3d.etat); info3D(`${v3d.etat.mode === "promenade" ? "📍 " : ""}${s.nom}${s.sol ? ` · ${String(s.sol).replace(".", ",")} m²` : ""}`, s.aVerifier ? "⚠️ À vérifier" : ""); },
    surEtat: et => majBoutons3D(et),
    /* mode « Modifier » : les changements sont enregistrés dans la maison */
    edition: { m, refaire: () => modeleMaison(m, { chassisNombre }), sauver: () => sauver() },
  });
  /* cloison aux mesures : la longueur tapée se voit tout de suite ; Entrée = Créer */
  const lg = document.getElementById("v3d-long"), ht = document.getElementById("v3d-haut"), ep = document.getElementById("v3d-ep");
  /* cloison choisie : ce qu'on tape s'applique tout de suite ; sinon la longueur se voit sur la cloison en construction */
  const surCloison = () => { const t = ht.value.trim(); v3d.mesuresAjout({ lg: nombre3D(lg.value), h: t === "" ? null : nombre3D(t), ep: nombre3D(ep && ep.value) / 100 }); };
  /* épaisseur (cm) : sur la cloison choisie, ou gardée pour les prochaines */
  if (ep) ep.addEventListener("input", () => { if (!v3d) return; if (v3d.ajoutChoisi()) surCloison(); else v3d.epaisseur(nombre3D(ep.value) / 100); });
  if (lg) lg.addEventListener("input", () => { if (!v3d) return; if (v3d.ajoutChoisi()) surCloison(); else v3d.longueur(nombre3D(lg.value)); });
  if (ht) ht.addEventListener("input", () => { if (v3d && v3d.ajoutChoisi()) surCloison(); });
  [lg, ht, ep].forEach(i => i && i.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); if (v3d && v3d.ajoutChoisi()) i.blur(); else creer3D(); } }));
  /* porte / fenêtre : chaque mesure tapée s'applique tout de suite */
  ["v3d-ol", "v3d-oh", "v3d-ob"].forEach(id => document.getElementById(id)?.addEventListener("input", () => {
    if (!v3d) return; const val = k => { const t = document.getElementById(k)?.value; return t === "" || t == null ? null : nombre3D(t); };
    v3d.mesuresOuverture({ l: val("v3d-ol"), h: val("v3d-oh"), b: document.getElementById("v3d-ob-l")?.style.display === "none" ? null : val("v3d-ob") });
  }));
}
const nombre3D = v => { const x = parseFloat(String(v || "").replace(",", ".")); return isFinite(x) ? x : 0; };
function creer3D() {
  if (!v3d) return;
  const res = v3d.creerMesure(nombre3D(document.getElementById("v3d-long")?.value), nombre3D(document.getElementById("v3d-haut")?.value));
  if (res === "depart") info3D("📏 Touchez d'abord le début de la cloison");
  if (res === "longueur") info3D("📏 Entrez une longueur d'au moins 30 cm");
}
/* ---------- La visite (J'achète) : pièces déjà prêtes en icônes, l'essentiel par pièce ---------- */
const PIECES_DEFAUT = ["Hall d'entrée", "Séjour / salon", "Salle à manger", "Cuisine", "WC (rez)", "Salle de bain", "Chambre 1", "Chambre 2", "Chambre 3", "Grenier / combles", "Cave", "Garage", "Terrasse", "Jardin", "Passage extérieur"];
const typeDeNom = nom => { const T = PIECES_QUESTIONNAIRE.find(x => memeNom(x[0], nom)); const n = String(nom).toLowerCase(); return T ? T[1] : /terrasse|jardin|all[ée]e|pavage|passage|ext[ée]rieur/.test(n) ? "exterieur" : /cuisine/.test(n) && !/arri/.test(n) ? "cuisine" : /bain|douche/.test(n) ? "sdb" : /^wc|toilette/.test(n) ? "wc" : /garage/.test(n) ? "garage" : "standard"; };
let ajoutPieceOuvert = false;
const pieceTouchee = pc => !!(pc.sol || pc.sOn || pc.pOn || pc.chOn || MURS.some(([f]) => pc[f]));
/* une tuile de pièce : la même dans la grille et dans un espace ouvert */
function tuileVisite(m, pc) {
  const n = [pc.sOn, MURS.some(([f]) => pc[f]), pc.pOn, pc.chOn, pc.meu && (pc.type === "cuisine" || pc.type === "sdb")].filter(Boolean).length, ph = photosDe(m).filter(p => memeNom(p.nomPiece, pc.nom)).length;
  return `<a class="pv-tuile ${pieceTouchee(pc) ? "ok" : ""}" data-drag="${pc.id}" draggable="false" href="#/maison/${m.id}/piece/${pc.id}"><span class="pt-ic">${iconePiece(pc)}</span><b>${esc(pc.nom)}</b><small>${[pc.sol ? `${String(pc.sol).replace(".", ",")} m²` : "", n ? `${n} à refaire` : "", ph ? `📷 ${ph}` : ""].filter(Boolean).join(" · ") || "à remplir"}</small>${pieceTouchee(pc) ? `<i class="tok">✓</i>` : ""}</a>`;
}
const piecesEnEspace = m => new Set((m.espacesOuverts || []).filter(e => (e.pieces || []).length).flatMap(e => e.pieces));
function grillePiecesVisite(m) {
  const P = m.pieces || [], fantomes = PIECES_DEFAUT.filter(n => !P.some(pc => memeNom(pc.nom, n)));
  const nPh = pc => photosDe(m).filter(p => memeNom(p.nomPiece, pc.nom)).length;
  const tuile = pc => tuileVisite(m, pc);
  const fantome = nom => `<button class="pv-tuile fantome" data-action="piece-auto" data-nom="${esc(nom)}" data-drag-nom="${esc(nom)}"><span class="pt-ic">${iconeNom(nom, typeDeNom(nom))}</span><b>${esc(nom)}</b><small>à remplir</small></button>`;
  const autres = [...nomsPieces(m).types, "Allée / pavage", "Cour"].filter(n => !PIECES_DEFAUT.some(d => memeNom(d, n)) && !(m.pieces || []).some(pc => memeNom(pc.nom, n)));
  /* ordre fixe : les pièces habituelles restent à leur place (créées ou non), les autres pièces ensuite */
  const pris = new Set(), mot1 = t => { const w = String(t).toLowerCase().split(/[\s/(]+/).filter(Boolean); return w[0] === "salle" ? w.slice(0, 3).join(" ") : w[0]; };
  const cherche = n => P.find(x => !pris.has(x.id) && memeNom(x.nom, n)) || (/\d/.test(n) ? null : P.find(x => !pris.has(x.id) && !/\d/.test(x.nom) && mot1(x.nom) === mot1(n)));
  const enEO = piecesEnEspace(m);
  const fixes = PIECES_DEFAUT.map(n => { const pc = cherche(n); if (pc) { pris.add(pc.id); return enEO.has(pc.id) ? "" : tuile(pc); } return fantome(n); }).join("");
  const autresP = P.filter(pc => !pris.has(pc.id) && !enEO.has(pc.id)).map(tuile).join("");
  return `<div class="pv-grille eo-drop eo-sortir" data-eo-drop="sortir">${fixes}${autresP}
      <button class="pv-tuile plus ${ajoutPieceOuvert ? "on" : ""}" data-action="piece-plus" aria-label="Ajouter une pièce"><span class="pt-ic">＋</span><b>Ajouter</b></button></div>
    ${ajoutPieceOuvert ? `<div class="ajout-piece"><select id="pv-np" aria-label="Nom de la pièce">${autres.map(n => `<option>${esc(n)}</option>`).join("")}<option value="__autre">Autre nom…</option></select><button class="btn" data-action="piece-ajout-nom">Ajouter →</button></div>` : ""}`;
}
/* châssis : icônes 1, 2, 3 vantaux, petite fenêtre, panoramique (le type fixe le prix et le projet du menuisier) */
const dessinChassis = k => { const n = { petite: 1, v1: 1, v2: 2, v3: 3, pano: 1 }[k], w = { petite: 22, v1: 22, v2: 34, v3: 46, pano: 56 }[k], h = { petite: 18, v1: 40, v2: 40, v3: 40, pano: 34 }[k], x0 = (60 - w) / 2, y0 = (46 - h) / 2;
  return `<svg viewBox="0 0 60 46" aria-hidden="true"><rect x="${x0}" y="${y0}" width="${w}" height="${h}" rx="2" fill="#DCE9F5" stroke="currentColor" stroke-width="2.2"/>${[...Array(n - 1).keys()].map(i => `<line x1="${x0 + (w * (i + 1)) / n}" y1="${y0}" x2="${x0 + (w * (i + 1)) / n}" y2="${y0 + h}" stroke="currentColor" stroke-width="2"/>`).join("")}</svg>`; };
function choixChassis(pc) {
  const q = pc.chq || (+pc.chN ? { v2: +pc.chN } : {});
  return `<div class="ch-types">${CHASSIS_TYPES.map(([k, t]) => { const n = +q[k] || 0;
    return `<div class="ch-t ${n ? "on" : ""}"><button class="ch-ic" data-action="ch-plus" data-t="${k}" data-d="1" aria-label="Ajouter : ${esc(t)}">${dessinChassis(k)}<small>${esc(t)}</small>${n ? `<i class="ch-n">${n}</i>` : ""}</button>${n ? `<button class="ch-moins" data-action="ch-plus" data-t="${k}" data-d="-1" aria-label="Retirer : ${esc(t)}">−</button>` : ""}</div>`; }).join("")}</div>`;
}
function corpsEssentiel(m, pc) {
  const cb = (attr, on, t) => `<label class="cb ess-cb"><input type="checkbox" ${attr} ${on ? "checked" : ""}> ${t}</label>`;
  if (pc.type === "exterieur") {
    const ext = extDe(pc);
    return `<section class="carte ess">
      <div class="ess-l"><span class="ess-ic">${iconePiece(pc)}</span><b>Surface</b><label class="ess-m2"><input type="number" min="0" step="any" inputmode="decimal" data-pc="sol" value="${esc(pc.sol ?? "")}" placeholder="m²" aria-label="Surface en m²"><i>m²</i></label>${cb('data-pc="sOn"', pc.sOn, "À refaire")}</div>
      <div class="ess-l"><span class="ess-ic">🚧</span><b>Clôture</b><label class="ess-m2"><input type="number" min="0" step="any" inputmode="decimal" data-pc="clM" value="${esc(pc.clM ?? "")}" placeholder="m" aria-label="Longueur de clôture en mètres"><i>m</i></label>${cb('data-pc="clOn"', pc.clOn, "À faire")}</div>
    </section>
    <section class="carte"><p class="ess-ph"><button class="btn btn-photo" data-action="rafale-piece" data-id="${pc.id}">📷 Prendre des photos</button><label class="btn sec btn-photo">🖼️ Galerie<input type="file" accept="image/*" multiple data-photo-input data-nom="${esc(pc.nom)}" hidden></label>${(n => (n ? `<span class="mu">${n} photo${n > 1 ? "s" : ""}</span>` : ""))(photosDe(m).filter(p => memeNom(p.nomPiece, pc.nom)).length)}</p></section>`;
  }
  const sol = +pc.sol || 0, murs = mursPiece(pc), aRef = "À refaire";
  const ligne = (ico, t, m2, check) => `<div class="ess-l"><span class="ess-ic">${ico}</span><b>${t}</b>${m2}${check}</div>`;
  return `<section class="carte ess">
      ${ligne("🟫", "Sol", `<label class="ess-m2"><input type="number" min="0" step="any" inputmode="decimal" data-pc="sol" value="${esc(pc.sol ?? "")}" placeholder="m²" aria-label="Surface au sol en m²"><i>m²</i></label>`, cb('data-pc="sOn"', pc.sOn, aRef))}
      ${ligne("🧱", "Murs", `<span class="ess-auto">${String(Math.round(murs * 10) / 10).replace(".", ",")} m² <small>auto</small></span>`, cb('data-ess="murs"', MURS.some(([f]) => pc[f]), aRef))}
      ${ligne("☁️", "Plafond", `<span class="ess-auto">${String(sol).replace(".", ",")} m² <small>auto</small></span>`, cb('data-pc="pOn"', pc.pOn, aRef))}
      ${pc.type === "garage" ? "" : ligne("🪟", "Châssis", `<span></span>`, cb('data-pc="chOn"', pc.chOn, aRef))}
      ${pc.chOn && pc.type !== "garage" ? choixChassis(pc) : ""}
    </section>
    <section class="carte"><p class="ess-ph"><button class="btn btn-photo" data-action="rafale-piece" data-id="${pc.id}">📷 Prendre des photos</button><label class="btn sec btn-photo">🖼️ Galerie<input type="file" accept="image/*" multiple data-photo-input data-nom="${esc(pc.nom)}" hidden></label>${(n => (n ? `<span class="mu">${n} photo${n > 1 ? "s" : ""}</span>` : ""))(photosDe(m).filter(p => memeNom(p.nomPiece, pc.nom)).length)}</p></section>`;
}
/* ---------- pièces : icône, résumé, écran d'une pièce ---------- */
/* une couleur par pièce : fond doux + bord marqué (gardée quand on supprime une autre pièce) */
const COULEURS = [["#FDEBDC", "#EC8224"], ["#E1F0E7", "#3E8E66"], ["#E4EBF7", "#4C72B0"], ["#F7E1E7", "#C0587A"], ["#ECE4F5", "#7B5EA7"],
  ["#DFF1F0", "#2F8F8A"], ["#FFF4D1", "#C29A0C"], ["#EAEFD9", "#7D8F36"], ["#F3DEDA", "#A8503F"], ["#E2E8EC", "#5C7080"]];
const couleurPiece = (m, pc) => COULEURS[(pc.c ?? Math.max(0, (m.pieces || []).indexOf(pc))) % COULEURS.length];
const stylePiece = (m, pc) => { const [f, a] = couleurPiece(m, pc); return `--pc-fond:${f};--pc-acc:${a}`; };
/* une icône fixe par pièce, d'après son nom (sinon son type) : la même partout */
const ICONES_NOMS = [[/hall|entr[ée]e(?! ext)|couloir|palier/i, "🚪"], [/s[ée]jour|salon|living/i, "🛋️"], [/salle [àa] manger/i, "🍽️"], [/arri[èe]re-cuisine|buanderie/i, "🧺"], [/cuisine/i, "🍳"], [/^wc|toilette/i, "🚽"], [/douche/i, "🚿"], [/bain/i, "🛁"], [/chambre/i, "🛏️"], [/bureau/i, "💻"], [/grenier|comble/i, "📦"], [/cave/i, "🍷"], [/garage/i, "🚗"], [/v[ée]randa/i, "🪴"], [/terrasse/i, "☀️"], [/jardin/i, "🌳"], [/passage/i, "🚶"], [/all[ée]e|pavage|cour/i, "🧱"]];
const iconeNom = (nom, type) => ((ICONES_NOMS.find(([r]) => r.test(nom || "")) || [])[1]) || (TYPES_PIECE.find(t => t[0] === type) || TYPES_PIECE[0])[2];
const iconePiece = pc => iconeNom(pc.nom, pc.type);
function resumePiece(pc) {
  const x = [];
  if (pc.sOn) x.push("Sol");
  if (MURS.some(([f]) => pc[f])) x.push("Murs");
  if (pc.pOn) x.push("Plafond");
  if (pc.chOn && chassisNombre(pc)) x.push(`${chassisNombre(pc)} châssis`);
  if (pc.hc === "ra" && pc.hr && +pc.hn) x.push(`${pc.hn} radiateur${pc.hn > 1 ? "s" : ""}`);
  if (pc.hc === "sol" && pc.hr) x.push("Chauffage au sol");
  if (pc.meu) x.push(pc.type === "sdb" ? "Salle de bain équipée" : "Cuisine équipée");
  if (pc.type === "wc" && (pc.wi || []).length) x.push(`${pc.wi.length} équipement${pc.wi.length > 1 ? "s" : ""} WC`);
  if (pc.type === "garage" && +pc.pg) x.push(`${pc.pg} porte${pc.pg > 1 ? "s" : ""} de garage`);
  return x.join(" · ");
}

function corpsPiece(m, pc) {
  const b = calculerBudget(R, m), L = b.lignes.filter(l => l.pieceId === pc.id);
  const bud = sec => { const t = L.filter(l => l.sec === sec).reduce((s, l) => s + (l.fiab ? l.total[1] : 0), 0); return t ? `<span class="rb-bud">${euros(t, 10)}</span>` : ""; };
  const fiab = sec => { const l = L.find(x => x.sec === sec); return l ? badge(l.fiab) : ""; };
  const cb = (f, t) => `<label class="cb"><input type="checkbox" data-pc="${f}" ${pc[f] ? "checked" : ""}> ${lx(t)}</label>`;
  const sel = (f, L2) => `<select data-pc="${f}">${L2.map(([v, t]) => `<option value="${v}" ${(pc[f] || L2[0][0]) === v ? "selected" : ""}>${esc(t)}</option>`).join("")}</select>`;
  const num = (f, t, ph = "") => `<label>${t}<input type="number" min="0" step="any" inputmode="decimal" data-pc="${f}" value="${esc(pc[f] ?? "")}" placeholder="${esc(ph)}"></label>`;
  const sol = +pc.sol || 0, murs = mursPiece(pc);
  const rub = (ico, t, sec, corps) => `<section class="carte rubrique"><div class="rb-tete"><span class="rb-ico">${ico}</span><h2>${t}</h2>${fiab(sec)}${bud(sec)}</div>${corps}</section>`;
  return `
    <section class="carte"><div class="champs">
      <label>Nom de la pièce<input data-pc="nom" value="${esc(pc.nom)}"></label>
      <label>Type de pièce${sel("type", TYPES_PIECE.map(([v, t]) => [v, t]))}</label>
    </div></section>

    ${rub("🟫", "Sol", "sol", `<div class="champs">${num("sol", "Surface au sol (m²)", "ex. 15")}</div>${cb("sOn", "Sol à refaire")}${pc.sOn ? `<div class="champs">
      <label>Revêtement${sel("sT", SOLS)}</label>
    </div>${cb("sMe", "Je le fais moi-même")}` : ""}`)}

    ${rub("🧱", "Murs", "murs", `<div class="champs">
      <label>Surface des murs (m²)<input type="number" min="0" step="any" inputmode="decimal" data-pc="murs" value="${esc(pc.murs ?? "")}" placeholder="${String(murs).replace(".", ",")}"><small class="mu">${pc.murs != null && pc.murs !== "" ? "surface mesurée" : pc.mursEO != null ? "espace ouvert : cloisons retirées" : `calculée : sol × ${String(RATIO_MURS).replace(".", ",")}`}</small></label>
    </div>
    ${MURS.map(([f, t]) => cb(f, t)).join("")}
    ${pc.mca ? `<div class="champs">${num("mcaM2", "Surface de carrelage mural (m²)", String(murs).replace(".", ","))}</div>` : ""}
    ${MURS.some(([f]) => pc[f]) ? cb("mMe", "Je le fais moi-même") : ""}`)}

    ${rub("☁️", "Plafond", "plafond", `${cb("pOn", "Plafond à refaire")}${pc.pOn ? `<div class="champs">
      <label>Travail${sel("pT", PLAFONDS)}</label>
      <div class="ligne-q"><span>Surface</span><b>${String(sol).replace(".", ",")} m²</b><small class="mu">= sol de la pièce</small></div>
    </div>${cb("pMe", "Je le fais moi-même")}` : ""}`)}

    ${pc.type !== "wc" && pc.type !== "garage" ? rub("🪟", "Châssis", "chassis", `${cb("chOn", "Châssis à remplacer")}${pc.chOn ? `${choixChassis(pc)}<div class="champs"><label>Matériau${sel("chT", CHASSIS)}</label></div>` : ""}`) : ""}

    ${pc.type === "cuisine" ? rub("🍳", "Cuisine équipée", "equipe", cb("meu", "Remplacer la cuisine équipée")) : ""}
    ${pc.type === "sdb" ? rub("🛁", "Salle de bain équipée", "equipe", cb("meu", "Remplacer la salle de bain équipée")) : ""}
    ${pc.type === "wc" ? rub("🚽", "Équipements du WC", "wc", WC.map(([f, t]) => `<label class="cb"><input type="checkbox" data-pcwi="${f}" ${(pc.wi || []).includes(f) ? "checked" : ""}> ${t}</label>`).join("")) : ""}
    ${pc.type === "garage" ? rub("🚪", "Porte de garage", "garage", `<div class="champs">${num("pg", "Nombre de portes de garage", "ex. 1")}</div>`) : ""}

    ${(() => {
      const P = photosDe(m).filter(p => memeNom(p.nomPiece, pc.nom));
      return `<section class="carte rubrique"><div class="rb-tete"><span class="rb-ico">📷</span><h2>Photos</h2><small class="mu">${P.length ? `${P.length} photo${P.length > 1 ? "s" : ""}` : "aucune photo"}</small></div>
        ${P.length ? `<div class="galerie">${P.map(p => vignette(m, p)).join("")}</div>` : ""}
        <p><button class="btn btn-photo" data-action="rafale-piece" data-id="${pc.id}">📷 Prendre des photos</button><label class="btn sec btn-photo">🖼️ Galerie<input type="file" accept="image/*" multiple data-photo-input data-nom="${esc(pc.nom)}" hidden></label></p></section>`;
    })()}

`;
}

function ecranPiece(m, pc) {
  /* J'achète : pendant la visite, l'essentiel ; après la visite (/d), tout le détail */
  const essentiel = projetDe(m) === "achat" && !/\/d$/.test(location.hash);
  ongletsM[m.id] = essentiel || projetDe(m) !== "achat" ? "travaux" : "apres";
  const b = calculerBudget(R, m), L = b.lignes.filter(l => l.pieceId === pc.id);
  const total = L.reduce((s, l) => s + (l.fiab ? l.total[1] : 0), 0);
  if (!essentiel && !pc.vu) { pc.vu = true; sauver(); } // la pièce a été ouverte en détail : ses matériaux ont été vus
  return `${entete("maisons")}
  <main class="etroit piece-ecran" style="${stylePiece(m, pc)}">
    <a href="#/maison/${m.id}" class="retour">← ${esc(m.nom || "La maison")}</a>
    <div class="titre-piece"><span class="pc-ico grand">${iconePiece(pc)}</span><div><h1>${esc(pc.nom)}${icQ(pc.depuisPhoto)}</h1>${pc.note ? `<p class="pc-note">Remarque du questionnaire : « ${esc(pc.note)} »</p>` : ""}<p class="mu">Budget de la pièce : <b>${euros(total, 10)}</b> (TVA comprise, hors imprévus)</p></div></div>
    ${total ? "" : ``}
    ${essentiel || pc.type === "exterieur" ? corpsEssentiel(m, pc) : corpsPiece(m, pc)}
    <p class="piece-fin"><a class="btn sec" href="#/maison/${m.id}">✓ Pièce terminée</a>${essentiel ? `<button class="btn" data-action="piece-suivante" data-id="${pc.id}">Pièce suivante →</button>` : ""}</p>
  </main>`;
}

function detailPoste(p, b) {
  const art = p.articles.map(a => `<tr><td>${esc(a.id)} ${esc(a.n)}${a.promo ? " <small class='mu'>(prix promo)</small>" : ""}${a.defaut ? " <small class='mu'>(prix magasin, à défaut du prix négociant)</small>" : ""}</td>
    <td class="r">${a.nb != null ? `${nombre(a.nb)} × ${esc(a.cond)}` : `${a.besoin.toFixed(2).replace(".", ",")} ${esc(a.unite)}`}</td><td class="r">${euros2(a.tot)}</td></tr>`).join("");
  const mo = p.main && p.QL > 0 ? `<tr><td>${esc(p.main.id)} ${esc(p.main.n)}${p.main.e ? ` <small class='mu'>(${p.main.e === 1 ? "tarif estimé" : "tarif à vérifier"})</small>` : ""}</td><td class="r">${nombre(p.QL)} ${esc(p.u)} × ${euros2(p.main.m)}</td><td class="r">${euros2(p.mo[1])}</td></tr>` : "";
  const fbMo = p.moFourchette && p.QL > 0 ? `<tr><td>Main-d'œuvre (fourchette Valou)</td><td></td><td class="r">${euros2(p.mo[1])}</td></tr>` : "";
  const fbMat = p.matFourchette ? `<tr><td>Matériel (fourchette Valou)</td><td></td><td class="r">${euros2(p.mat[1])}</td></tr>` : "";
  const fb = p.mode === "fourchette" ? `<tr><td>Matériel (fourchette Valou)</td><td></td><td class="r">${euros2(p.mat[1])}</td></tr>${p.QL > 0 ? `<tr><td>Main-d'œuvre (fourchette Valou)</td><td></td><td class="r">${euros2(p.mo[1])}</td></tr>` : ""}` : "";
  return `<div class="det"><table>${art}${fbMat}${mo}${fbMo}${fb}<tr class="tva"><td>TVA</td><td></td><td class="r">${euros2(p.tva[1])}</td></tr></table>
    ${[...p.notes, ...p.manques].map(t => `<small class="mu">• ${esc(t)}</small>`).join("<br>")}</div>`;
}

function aides() {
  const A = R.aides;
  if (!A || !A.aides || !A.aides.length) return "";
  return `<section class="carte">
    <h2>Aides à la rénovation</h2>
    ${A.aides.map(a => `<p><b>${esc(a.nom)}</b><br><small class="mu">${esc(a.conditions)}</small></p>`).join("")}
    <small class="mu">Informations au ${esc(new Date(A.date).toLocaleDateString("fr-BE"))}, montants non confirmés : à vérifier sur <a href="${esc(A.aides[0].source)}" target="_blank" rel="noopener">wallonie.be</a>. Non déduites du budget.</small>
  </section>`;
}

/* ---------- écran : comparer ---------- */
let selection = null; // identifiants des maisons comparées (3 au plus)
let metier = "general"; // métier choisi sur l'écran artisan
let sim = { k: "sol_carrelage", n: 25 }; // simulation des prix locaux (Notre moteur)
let tarifs = (() => { try { return JSON.parse(localStorage.getItem(cle("valou_demo_tarifs")) || "null") || { p: {} }; } catch (e) { return { p: {} }; } })();
let prixNeg = (() => { try { return JSON.parse(localStorage.getItem(cle("valou_demo_prixneg")) || "null") || {}; } catch (e) { return {}; } })();
let negOrigine = null;
/* prix du négociant (démonstration) : utilisés comme prix négociant dans le moteur */
function appliquerPrixNeg() {
  if (!R) return;
  if (!negOrigine) negOrigine = { ...R.px.neg };
  R.px.neg = { ...negOrigine };
  Object.entries(prixNeg).forEach(([id, p]) => { R.px.neg[id] = { ...(negOrigine[id] || {}), p, s: "Votre négoce" }; });
  try { localStorage.setItem(cle("valou_demo_prixneg"), JSON.stringify(prixNeg)); } catch (e) {}
}
let envoiOuvert = null;
/* fiche du négociant et annonce de l'agence (démonstration, gardées sur cet appareil) */
const FICHE_EXEMPLE = { nom: "Brik'O", fictif: true, adresse: "Rue de l'Exemple 1, 4000 Liège", tel: "04 000 00 00", email: "contact@exemple.be", site: "",
  rayons: ["gros", "toiture", "isolation", "bois", "carrelage", "peinture", "outillage", "echafaudage", "conteneur"],
  services: "Livraison sur chantier\nLocation de matériel\nDécoupe sur mesure\nConseil en isolation",
  horaires: { lun: "7h30–17h", mar: "7h30–17h", mer: "7h30–17h", jeu: "7h30–17h", ven: "7h30–17h", sam: "8h–12h", dim: "Fermé" } };
/* autres négociants de la région (fictifs, noms et coordonnées inventés) ; Brik'O reste la fiche modifiable de l'espace négociant */
const SEM = { lun: "7h30–17h", mar: "7h30–17h", mer: "7h30–17h", jeu: "7h30–17h", ven: "7h30–17h", sam: "8h–12h", dim: "Fermé" };
const NEGOCIANTS_EXEMPLE = [
  { nom: "Le Comptoir du Sanitaire", fictif: true, adresse: "Rue de l'Exemple 12, 4100 Seraing", km: 3, tel: "04 000 08 01", email: "comptoirsanitaire@exemple.be",
    rayons: ["sanitaire", "chauffage"], services: "Salle d'exposition salles de bain\nPièces de chauffage en stock\nConseil pompe à chaleur", horaires: SEM },
  { nom: "Volta Matériel Électrique", fictif: true, adresse: "Rue de l'Exemple 5, 4430 Ans", km: 6, tel: "04 000 08 02", email: "volta@exemple.be",
    rayons: ["electricite", "outillage"], services: "Comptoir pour les électriciens\nÉclairage LED\nCâbles à la coupe", horaires: { ...SEM, sam: "Fermé" } },
  { nom: "Céram'Expo", fictif: true, adresse: "Rue de l'Exemple 30, 4460 Grâce-Hollogne", km: 9, tel: "04 000 08 03", email: "ceramexpo@exemple.be",
    rayons: ["carrelage", "sanitaire"], services: "800 m² d'exposition\nCarrelage grand format\nÉchantillons à emporter", horaires: { ...SEM, sam: "9h–17h" } },
  { nom: "La Planche d'Or", fictif: true, adresse: "Rue de l'Exemple 8, 4400 Flémalle", km: 11, tel: "04 000 08 04", email: "laplanchedor@exemple.be",
    rayons: ["bois", "menuiseries", "cuisine", "peinture"], services: "Découpe de panneaux sur mesure\nChâssis et portes sur commande\nCuisines en kit", horaires: SEM },
  { nom: "Loca'Chantier", fictif: true, adresse: "Rue de l'Exemple 21, 4040 Herstal", km: 13, tel: "04 000 08 05", email: "locachantier@exemple.be",
    rayons: ["engins", "echafaudage", "conteneur", "outillage"], services: "Location à la journée ou à la semaine\nLivraison des conteneurs\nMontage d'échafaudages", horaires: { ...SEM, sam: "7h30–12h" } },
];
/* tous les négociants à montrer, ceux qui vendent ce dont la maison a besoin en premier */
function negociantsRegion(b) {
  const M = metiersDe(b), utiles = F => RAYONS_NEG.filter(r => (F.rayons || []).includes(r[0]) && r[3].some(id => M.includes(id))).length;
  return [...(negVisible() ? [{ ...negFiche, km: negFiche.km ?? 4 }] : []), ...NEGOCIANTS_EXEMPLE].sort((x, y) => utiles(y) - utiles(x) || (x.km || 0) - (y.km || 0));
}
/* négociants repliés : une ligne par négociant, à toucher pour ouvrir la fiche */
const listeNegociants = (m, b) => {
  const L = negociantsRegion(b), mt = metiersDe(b);
  if (!L.length) return ficheNegociant(null);
  return `<div class="neg-liste">${L.map((F, i) => {
    const id = `neg-${m.id}-${i}`, utiles = RAYONS_NEG.filter(r => (F.rayons || []).includes(r[0]) && r[3].some(x => mt.includes(x))).length;
    const ville = ((F.adresse || "").match(/\d{4}\s+(.+)$/) || [])[1] || "";
    return `<details class="neg-l" data-ouvert="${id}" ${ouverts.has(id) ? "open" : ""}><summary><span><b>${esc(F.nom)}</b><small class="mu">${esc(ville)}${F.km != null ? ` · ${F.km} km` : ""}</small></span>${utiles ? `<span class="neg-utile">✓ ${utiles} utile${utiles > 1 ? "s" : ""}</span>` : ""}</summary>${ficheNegociant(F, mt, true)}</details>`;
  }).join("")}</div>`;
};
const blocNegociants = b => { const L = negociantsRegion(b); return L.length ? `<div class="negs-grille">${L.map(F => ficheNegociant(F, metiersDe(b), true)).join("")}</div>` : ficheNegociant(null); };
const lire = (k, d) => { try { return JSON.parse(localStorage.getItem(cle(k)) || "null") || d; } catch (e) { return d; } };
const ecrire = (k, v) => { try { localStorage.setItem(cle(k), JSON.stringify(v)); } catch (e) {} };
let negFiche = lire("valou_demo_negfiche", JSON.parse(JSON.stringify(FICHE_EXEMPLE)));
if (negFiche.fictif) negFiche = JSON.parse(JSON.stringify(FICHE_EXEMPLE)); // fiche d'exemple pas encore modifiée : toujours la dernière version (adresse, types de matériaux)
/* la fiche n'apparaît sur les projets que si le négociant a précisé ses types de matériaux */
/* profil artisan : ma fiche, et les demandes passées dans « Mes chantiers » (clé maison:métier) */
let artFiche = lire("valou_demo_artfiche", {});
/* { "maison:métier": { date: "AAAA-MM-JJ" } } ; l'ancienne forme (liste) est reprise */
const chantiersPro = (v => (Array.isArray(v) ? Object.fromEntries(v.map(k => [k, {}])) : v))(lire("valou_demo_chantiers", {}));
const sauverChantiers = () => ecrire("valou_demo_chantiers", chantiersPro);
let tdbSel = null; // demande ouverte au milieu du tableau de bord
const VERSION_3D = "202612151200";
/* le plan 3D d'une maison : lié à elle, ou au même nom (« Rue bois de Mont 277 » = « rue Bois de mont 277 ») */
const nomSimple = t => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "");
const avecMurs = P => (P.elements || []).some(e => e.type === "mur");
const planPourMaison = m => lirePlans3D().filter(P => avecMurs(P) && (P.maisonId === m.id || (nomSimple(P.nom) && nomSimple(P.nom) === nomSimple(m.nom)))).sort((a, b) => poidsPlan(b) - poidsPlan(a) || (b.modifie || 0) - (a.modifie || 0))[0] || null;
const lien3DPro = m => {
  if (m.planId) return `../3d/?v=${VERSION_3D}#/pro-plan/${encodeURIComponent(m.planId)}`;
  const P = planPourMaison(m);
  if (P) return `../3d/?v=${VERSION_3D}#/pro-plan/${encodeURIComponent(P.id)}`;
  return /Vignes/i.test(m.nom || "") ? `../3d/?v=${VERSION_3D}#/pro/${encodeURIComponent(m.id)}/${encodeURIComponent(m.nom || "")}` : "";
};
/* les plans 3D qui ne sont rattachés à aucune maison de Valou : ils arrivent aussi chez le maçon */
const plansSeuls = () => lirePlans3D().filter(P => avecMurs(P) && !maisons.some(m => P.maisonId === m.id || (nomSimple(P.nom) && nomSimple(P.nom) === nomSimple(m.nom))));
const negVisible = () => negFiche && negFiche.nom && (negFiche.rayons || []).length;
const metiersDe = b => METIERS.filter(x => x.id !== "general" && b.postes.some(p => x.f(p.k) && p.QL > 0)).map(x => x.id).concat("general");
let annonce = lire("valou_demo_annonce", { titre: "", prix: "", texte: "", valou: false }); // maison dont le panneau « envoyer aux artisans » est ouvert
const sauverTarifs = () => { try { localStorage.setItem(cle("valou_demo_tarifs"), JSON.stringify(tarifs)); } catch (e) {} };

function resume(m) {
  const b = calculerBudget(R, m), c = coutTotal(m, b);
  const tot = b.postes.reduce((s, p) => s + p.total[1], 0) || 1;
  const part = f => Math.round((b.postes.filter(p => f.includes(p.fiab)).reduce((s, p) => s + p.total[1], 0) / tot) * 100);
  const cO = +m.offre > 0 ? coutTotal({ ...m, prix: +m.offre }, b) : null, X = cO || c;
  const f = m.fin || {}, tp = travauxPret(m, b, X.travaux[1]), emprunt = empruntBanque(X, tp.hors, +f.apport || 0);
  return { m, b, c, cO, mens: mensualite(emprunt, f.taux, f.duree), emprunt, detail: part(["reference", "estimation"]), fourch: part(["fourchette", "incomplet"]) };
}

function ecranComparer() {
  if (!selection) { const miennes = achats().filter(m => !m.demo); selection = (miennes.length ? miennes : achats()).slice(0, 3).map(m => m.id); } // vos maisons d'abord ; les exemples se cochent
  selection = selection.filter(id => trouver(id) && achats().includes(trouver(id)));
  const choix = achats().map(m => `<label class="puce ${selection.includes(m.id) ? "on" : ""}"><input type="checkbox" data-comp="${m.id}" ${selection.includes(m.id) ? "checked" : ""}> ${esc(m.nom || "Maison")}</label>`).join("");
  const L = selection.map(id => resume(trouver(id)));
  if (L.length < 2) {
    return `${entete("comparer")}<main><h1>Comparer</h1><div class="puces">${choix}</div>
      <div class="carte vide"><p>Choisissez au moins deux maisons à comparer.${achats().some(m => m.demo) ? " Ajoutez une autre maison, ou cochez une maison d'exemple ci-dessus pour essayer." : ""}</p><a class="btn" href="#/ajouter">＋ Ajouter une maison</a></div></main>`;
  }
  const best = L.reduce((a, x) => (x.c.total[1] < a.c.total[1] ? x : a));
  const autres = L.filter(x => x !== best);
  /* la phrase qui résume la comparaison */
  const plusCher = autres.find(x => x.c.prix < best.c.prix);
  const phrase = plusCher
    ? `<b>${esc(best.m.nom)}</b> coûte <b>${euros(best.c.prix - plusCher.c.prix)}</b> de plus à l'achat que <b>${esc(plusCher.m.nom)}</b>, mais revient <b class="or">${euros(plusCher.c.total[1] - best.c.total[1], 100)} moins cher</b> au final, travaux compris.`
    : `<b>${esc(best.m.nom)}</b> revient le moins cher au final, travaux compris.`;
  const max = Math.max(...L.map(x => x.c.total[1]));
  const barres = L.map(x => {
    const w = v => (v / max) * 100;
    return `<div class="cmp-barre"><div class="cmp-nom"><b>${esc(x.m.nom)}</b>${x === best ? ` <span class="badge b-reference">Le moins cher au final</span>` : ""}</div>
      <div class="barre clair"><span class="p1" style="width:${w(x.c.prix)}%" title="Prix d'achat"></span><span class="p2" style="width:${w(x.c.droits + (x.c.notaire || 0))}%" title="Droits et notaire"></span><span class="p4" style="width:${w(x.c.travaux[1])}%" title="Travaux"></span></div>
      <div class="cmp-tot">${euros(x.c.total[1], 100)}</div></div>`;
  }).join("");
  const ligne = (t, f, cls = "") => `<tr class="${cls}"><th>${t}</th>${L.map(x => `<td class="${x === best ? "best" : ""}">${f(x)}</td>`).join("")}</tr>`;
  const tableau = `<div class="defile cmp"><table>
    <thead><tr><th></th>${L.map(x => `<th class="${x === best ? "best" : ""}"><a href="#/maison/${x.m.id}">${esc(x.m.nom)}</a><small class="mu">${esc([x.m.annee, x.m.surface && nombre(x.m.surface) + " m²"].filter(Boolean).join(" · "))}</small></th>`).join("")}</tr></thead>
    <tbody>
      ${ligne("Prix demandé", x => euros(x.c.prix))}
      ${ligne("Droits d'enregistrement", x => euros(x.c.droits))}
      ${ligne("Notaire", x => (x.c.notaire == null ? `<span class="manque">à compléter</span>` : euros(x.c.notaire)))}
      ${ligne("Travaux (moyen)", x => `${euros(x.c.travaux[1], 100)}<small class="mu">${fourchette(x.c.travaux)}</small>`)}
      ${ligne("<b>Vrai coût</b>", x => `<b>${euros(x.c.total[1], 100)}</b><small class="mu">${fourchette(x.c.total)}</small>`, "fort")}
      ${L.some(x => x.cO) ? ligne("Votre offre", x => (x.cO ? euros(+x.m.offre) : `<span class="mu">pas d'offre</span>`)) : ""}
      ${L.some(x => x.cO) ? ligne("Vrai coût avec l'offre", x => (x.cO ? `<b>${euros(x.cO.total[1], 100)}</b>` : `<span class="mu">–</span>`)) : ""}
      ${ligne("Mensualité", x => (x.mens ? `${euros(x.mens)} / mois` : `<span class="mu">à simuler (onglet Projet)</span>`))}
      ${ligne("Écart avec le prix affiché", x => `+${euros(x.c.total[1] - x.c.prix, 100)} <small class="mu">(+${x.c.prix ? Math.round(((x.c.total[1] - x.c.prix) / x.c.prix) * 100) : 0} %)</small>`)}
      ${ligne("Label PEB", x => (x.m.peb ? pebBadge(x.m.peb) + (concerneParObligation(x.m.peb) ? ` <small class="mu">projet d'obligation : label ${OBLIGATION_PEB.cible} en ${OBLIGATION_PEB.delaiAns} ans</small>` : "") : `<span class="mu">inconnu</span>`))}
      ${ligne("Travaux énergétiques (moyen)", x => euros(travauxEnergie(x.b).total[1], 100))}
      ${ligne("Toiture", x => esc(nomToit(x.m.toiture) || "–"))}
      ${ligne("Façades", x => (+x.m.facades ? `${x.m.facades} façades` : "–"))}
      ${ligne("Vrai coût par m²", x => (x.m.surface ? euros(x.c.total[1] / x.m.surface, 10) + " /m²" : "–"))}
      ${ligne("Fiabilité du budget travaux", x => `<span class="badge b-reference">${x.detail} % détaillé</span> <span class="badge b-fourchette">${x.fourch} % fourchette</span>`)}
    </tbody></table></div>`;
  return `${entete("comparer")}
  <main>
    <h1>Comparer</h1>
    
    <div class="puces">${choix}</div>
    <section class="carte verdict"><p>${phrase}</p>${barres}
      <ul class="legende sombre"><li><i class="p1"></i>Prix d'achat</li><li><i class="p2"></i>Droits et notaire</li><li><i class="p4"></i>Travaux</li></ul></section>
    <section class="carte">${tableau}</section>
  </main>`;
}

/* ---------- écran : dossier pour la banque (imprimable en PDF) ---------- */
/* ---------- devis reçus des artisans (côté particulier) ---------- */
const devisRecus = m => (m.reponses || []).filter(r => r.type === "devis" && +r.montant > 0);
const devisAUtiliser = () => visibles().reduce((n, m) => n + devisRecus(m).filter(r => ((m.devisChoisi || {})[r.metier] !== r.artisanId)).length, 0);
function ecartBudget(montant, budget) {
  if (!budget) return "";
  const d = (montant - budget) / budget, pc = Math.round(Math.abs(d) * 100);
  return Math.abs(d) <= 0.1 ? `<span class="badge b-reference">Proche de l'estimation (${d >= 0 ? "+" : "−"}${pc} %)</span>`
    : d > 0 ? `<span class="badge b-estimation">Plus cher que l'estimation : +${pc} %</span>`
    : `<span class="badge b-fourchette">Moins cher que l'estimation : −${pc} % · vérifiez ce qui est compris</span>`;
}
function blocDevisRecus(m, b) {
  const D = devisRecus(m);
  if (!D.length) return /#devis$/.test(location.hash) ? `<section class="carte devis-recus"><h2>📩 Devis reçus</h2><p class="mu">Aucun devis reçu pour l'instant. Envoyez votre projet aux artisans ci-dessous : leurs devis arriveront ici.</p></section>` : "";
  return `<section class="carte devis-recus">
    <h2>📩 Devis reçus <span class="pastille">${D.length}</span></h2>
    
    ${D.map(r => {
      const x = METIERS.find(y => y.id === r.metier) || { t: r.metier, f: () => false }, lots = b.postes.filter(p => x.f(p.k) && p.QL > 0), est = lots.reduce((s, p) => s + p.total[1], 0);
      const a = artisansDuMetier(r.metier).find(y => y.id === r.artisanId) || ARTISANS_EXEMPLE[r.metier] || { nom: "Artisan" }, A = ARTISANS_EXEMPLE[r.metier] || ARTISANS_EXEMPLE.general;
      const utilise = (m.devisChoisi || {})[r.metier] === r.artisanId;
      return `<div class="dr-ligne ${utilise ? "utilise" : ""}">
        <div class="dr-g"><small class="mu">${esc(x.t)} · reçu le ${esc(new Date(r.date).toLocaleDateString("fr-BE"))}</small>
          <b><a href="#/artisan/${esc(r.artisanId)}">${esc(a.nom)}</a></b> <span class="badge b-exemple">Exemple fictif</span><span class="mu dr-tel">📞 ${esc(a.tel || A.tel)}</span>
          ${r.note ? `<p class="dr-note">« ${esc(r.note)} »</p>` : ""}</div>
        <div class="dr-d"><b class="dr-m">${euros(r.montant)}</b><small class="mu">TVA comprise · estimation Valou ${euros(est, 10)}</small>${ecartBudget(r.montant, est)}
          ${utilise ? `<span class="dr-ok">✓ Utilisé dans le <a href="#/dossier/${m.id}">dossier pour la banque</a></span>`
            : `<button class="btn petit-btn" data-action="devis-utiliser" data-metier="${esc(r.metier)}" data-maison="${m.id}">✓ Utiliser dans le dossier pour la banque</button>`}</div>
      </div>`; }).join("")}
  </section>`;
}

/* ---------- dossier pour la banque : devis des artisans choisis (ils remplacent l'estimation Valou du métier) ---------- */
function devisRetenus(m, b) {
  const ch = m.devisChoisi || {}, mt = m.devisMontants || {};
  const L = METIERS.filter(x => x.id !== "general").map(x => {
    const recu = id => (devisRecus(m).find(r => r.metier === x.id && r.artisanId === id) || {}).montant;
    const lots = b.postes.filter(p => x.f(p.k) && p.QL > 0), id = ch[x.id], montant = id ? +((mt[x.id] || {})[id] ?? recu(id) ?? 0) : 0;
    if (!lots.length || !(montant > 0)) return null;
    return { x, lots, montant, art: artisansDuMetier(x.id).find(a => a.id === id), est: lots.reduce((s, p) => s + p.total[1], 0) };
  }).filter(Boolean);
  const cles = new Set(L.flatMap(l => l.lots.map(p => p.k)));
  const est = [0, 1, 2].map(i => b.postes.filter(p => cles.has(p.k)).reduce((s, p) => s + p.total[i], 0));
  const f = 1 + b.pi / 100, dev = L.reduce((s, l) => s + l.montant, 0);
  /* les imprévus restent sur la partie estimée ; le devis est repris tel quel */
  const T = b.ST.map((st, i) => Math.max(0, st - est[i]) * f + dev);
  return { L, cles, est, dev, T };
}
function blocDevisDossier(m, b, dv) {
  const metiers = METIERS.filter(x => x.id !== "general").map(x => ({ x, lots: b.postes.filter(p => x.f(p.k) && p.QL > 0) })).filter(o => o.lots.length);
  const ch = m.devisChoisi || {}, mt = m.devisMontants || {};
  const ecran = metiers.map(({ x, lots }) => {
    const R2 = devisRecus(m).filter(r => r.metier === x.id);
    const est = lots.reduce((s, p) => s + p.total[1], 0), A = [...new Set([...((m.artisansChoisis || {})[x.id] || []), ...R2.map(r => r.artisanId)])], liste = artisansDuMetier(x.id);
    return `<div class="dd-metier">
      <div class="dd-tete"><b>${esc(x.t)}</b><span class="mu">Estimation Valou : <b>${euros(est, 10)}</b></span></div>
      ${A.length ? `<label class="cb dd-ligne"><input type="radio" name="dd-${x.id}" data-devis-choix="${x.id}" value="" ${ch[x.id] ? "" : "checked"}> <span>Garder l'estimation Valou</span></label>
        ${A.map(id => { const a = liste.find(y => y.id === id) || { nom: id }; const v = (mt[x.id] || {})[id] ?? (R2.find(r => r.artisanId === id) || {}).montant ?? ""; return `<div class="dd-ligne">
          <label class="cb"><input type="radio" name="dd-${x.id}" data-devis-choix="${x.id}" value="${esc(id)}" ${ch[x.id] === id ? "checked" : ""}> <span><b>${esc(a.nom)}</b> <span class="badge b-exemple">Exemple fictif</span>${R2.some(r => r.artisanId === id) ? ` <span class="badge b-reference">📩 devis reçu</span>` : ""}</span></label>
          <span class="saisie"><input type="number" min="0" step="any" inputmode="decimal" data-devis-montant="${esc(x.id + "|" + id)}" value="${esc(v)}" placeholder="montant du devis" aria-label="Montant du devis de ${esc(a.nom)}"><i>€</i></span></div>`; }).join("")}`
        : `<p class="mu petit-t">Aucun artisan choisi pour ce métier : <a href="#/contacts/${m.id}">choisissez-les dans « Contacter »</a>.</p>`}
    </div>`;
  }).join("");
  const papier = dv.L.length ? `<table class="f-table">
      <tr class="g"><td>Métier</td><td>Artisan</td><td class="r">Estimation Valou</td><td class="r">Devis retenu</td></tr>
      ${dv.L.map(l => `<tr><td>${esc(l.x.t)}</td><td>${esc(l.art ? l.art.nom : "")}</td><td class="r">${euros(l.est, 10)}</td><td class="r"><b>${euros(l.montant)}</b></td></tr>`).join("")}
      <tr class="tot"><td colspan="3">Total des devis retenus (TVA comprise)</td><td class="r">${euros(dv.dev)}</td></tr>
    </table>` : `<p class="mu">Aucun devis retenu pour l'instant : les montants des travaux sont des estimations Valou.</p>`;
  return `<h2>4. Les devis des artisans</h2>
    <div class="no-print dd-ecran">${ecran || `<p class="mu">Aucun travail encodé pour l'instant.</p>`}</div>
    ${papier}`;
}

function ecranDossier(m) {
  const b = calculerBudget(R, m), c0 = coutTotal(projetDe(m) === "achat" && +m.offre > 0 ? { ...m, prix: +m.offre } : m, b), f = m.fin || {};
  /* les devis retenus remplacent les estimations correspondantes */
  const dv = devisRetenus(m, b);
  const c = dv.L.length ? { ...c0, travaux: dv.T, total: c0.total.map((t, i) => t - c0.travaux[i] + dv.T[i]) } : c0;
  const tp = travauxPret(m, b, c.travaux[1]);
  const apport = +f.apport || 0, emprunt = empruntBanque(c, tp.hors, apport);
  const mens = mensualite(emprunt, f.taux, f.duree);
  const champ = (k, t, suffixe, ph) => `<label>${t}<span class="saisie"><input type="number" min="0" step="any" inputmode="decimal" data-fin="${k}" value="${esc(f[k] ?? "")}" placeholder="${ph}"><i>${suffixe}</i></span><b class="imprime">${f[k] != null && f[k] !== "" ? (suffixe === "€" ? euros(+f[k]) : esc(String(f[k]).replace(".", ",")) + " " + suffixe) : "à compléter"}</b></label>`;
  const parG = {};
  b.postes.forEach(p => (parG[groupe(p)] = parG[groupe(p)] || []).push(p));
  const postes = GROUPES.filter(g => parG[g]).map(g => `<tr class="g"><td colspan="3">${esc(g)}</td></tr>${parG[g].map(p => `<tr><td>${esc(p.n)}<small class="mu"> · ${esc(qte(p.Q, p.u))}</small></td><td>${badge(p.fiab)}</td><td class="r">${euros(p.total[1], 10)}</td></tr>`).join("")}`).join("");
  const auj = new Date().toLocaleDateString("fr-BE", { day: "numeric", month: "long", year: "numeric" });
  return `${entete("maisons")}
  <main class="dossier">
    <div class="no-print barre-outils"><a href="#/maison/${m.id}" class="retour">← Retour à la maison</a>
      <span class="actions-g"><button class="btn" data-action="envoyer-banque">Envoyer à la banque</button><button class="btn sec" data-action="imprimer">Télécharger en PDF</button></span></div>
    <div class="no-print" id="envoi"></div>
    <article class="feuille">
      <header class="f-tete"><img src="${img("logo-valou.png")}" alt="Valou"><div><b>Dossier de financement</b><small>${projetDe(m) === "renovation" ? "Rénovation" : "Achat et rénovation"} · ${esc(auj)}</small></div></header>
      ${m.exemple ? `<p class="fictif">Bien fictif, utilisé pour la démonstration.</p>` : ""}
      <h1>${esc(m.nom || "Maison")}</h1>
      <p class="mu">${[m.commune, m.annee && `construite en ${m.annee}`, txtFacades(m), txtEtages(m), m.toiture && nomToit(m.toiture).toLowerCase().replace(/^/, "toit : "), m.surface && `${nombre(m.surface)} m² habitables`].filter(Boolean).map(esc).join(" · ")}</p>
      ${m.description ? `<p>${esc(m.description)}</p>` : ""}
      ${m.peb ? `<p>Performance énergétique : ${pebBadge(m.peb)}${m.pebConso ? ` · ${esc(m.pebConso)} kWh/m²/an` : ""} · travaux énergétiques prévus : ${euros(travauxEnergie(b).total[1], 100)}</p>` : ""}

      ${projetDe(m) === "renovation" ? `
      <h2>1. Le budget de la rénovation</h2>
      <table class="f-table">
        <tr><td>Travaux, TVA et imprévus compris <small class="mu">(fourchette ${fourchette(c.travaux)})</small></td><td class="r">${euros(c.travaux[1], 100)}</td></tr>
        ${dv.L.length ? `<tr class="sous"><td>dont devis d'artisans retenus (${dv.L.length})</td><td class="r">${euros(dv.dev)}</td></tr><tr class="sous"><td>dont estimations Valou (le reste des travaux)</td><td class="r">${euros(c.travaux[1] - dv.dev, 100)}</td></tr>` : ""}
        <tr class="tot"><td>Budget total</td><td class="r">${euros(c.total[1], 100)}</td></tr>
      </table>
      ` : `
      <h2>1. Le coût total du projet</h2>
      <table class="f-table">
        <tr><td>${+m.offre > 0 ? `Prix d'achat <small class="mu">(offre simulée ; prix demandé ${euros(m.prix)})</small>` : "Prix d'achat"}</td><td class="r">${euros(c.prix)}</td></tr>
        <tr><td>Droits d'enregistrement (${String(c.tauxDroits).replace(".", ",")} %, taux légal wallon à confirmer par le notaire)</td><td class="r">${euros(c.droits)}</td></tr>
        <tr><td>Honoraires et frais du notaire, TVA comprise${c.notaireCalcul ? ` <small class="mu">(calcul d'après le ${esc(c.notaireCalcul.source)})</small>` : c.notaireEncode ? ` <small class="mu">(montant du notaire)</small>` : ""}</td><td class="r">${c.notaire == null ? `<span class="manque">à compléter</span>` : euros(c.notaire)}</td></tr>
        <tr><td>Travaux, TVA et imprévus compris <small class="mu">(fourchette ${fourchette(c.travaux)})</small></td><td class="r">${euros(c.travaux[1], 100)}</td></tr>
        ${dv.L.length ? `<tr class="sous"><td>dont devis d'artisans retenus (${dv.L.length})</td><td class="r">${euros(dv.dev)}</td></tr><tr class="sous"><td>dont estimations Valou (le reste des travaux)</td><td class="r">${euros(c.travaux[1] - dv.dev, 100)}</td></tr>` : ""}
        <tr class="tot"><td>Coût total du projet</td><td class="r">${euros(c.total[1], 100)}</td></tr>
      </table>
      `}

      <h2>2. Le financement</h2>
      <div class="champs f-fin">
        ${champ("apport", "Apport personnel", "€", "à compléter")}
        ${champ("taux", "Taux annuel du crédit", "%", "taux proposé par la banque")}
        ${champ("duree", "Durée du crédit", "ans", "ex. 25")}
      </div>
      <div class="no-print">${blocTravauxPret(m, tp)}</div>
      <table class="f-table">
        ${tp.hors ? `<tr><td>Coût total du projet</td><td class="r">${euros(c.total[1], 100)}</td></tr><tr class="sous"><td>Travaux payés hors prêt : ${esc(tp.groupes.filter(x => !x.inclus).map(x => x.g).join(", "))}</td><td class="r">− ${euros(tp.hors, 100)}</td></tr>` : ""}
        ${apport ? `<tr class="sous"><td>Apport personnel</td><td class="r">− ${euros(apport)}</td></tr>` : ""}
        <tr><td>Montant à emprunter <small class="mu">(maximum ${QUOTITE_MAX} %${projetDe(m) === "renovation" ? " des travaux" : " du prix et des travaux"} : ${euros(plafondBanque(c, tp.hors), 100)})</small></td><td class="r">${euros(emprunt, 100)}</td></tr>
        ${apport < apportMinimum(c, tp.hors) ? `<tr class="sous"><td colspan="2"><b>Apport minimum : ${euros(apportMinimum(c, tp.hors), 100)}</b></td></tr>` : ""}
        <tr class="tot"><td>Mensualité estimée (hors assurance)</td><td class="r">${mens ? euros(mens) + " / mois" : `<span class="manque">indiquez le taux et la durée</span>`}</td></tr>
      </table>
      ${R.aides && R.aides.aides && R.aides.aides[0] ? `<p class="mu petit-t">Aide possible : ${esc(R.aides.aides[0].nom)}. Conditions à vérifier, non déduite du budget.</p>` : ""}

      <h2>3. Le budget des travaux, poste par poste</h2>
      <table class="f-table postes">${postes}
        <tr class="sous"><td colspan="2">Matériaux (HTVA)</td><td class="r">${euros(b.MAT[1])}</td></tr>
        <tr class="sous"><td colspan="2">Main-d'œuvre (HTVA)</td><td class="r">${euros(b.MO[1])}</td></tr>
        <tr class="sous"><td colspan="2">TVA</td><td class="r">${euros(b.TVA[1])}</td></tr>
        ${b.ANN[1] ? `<tr class="sous"><td colspan="2">Container à gravats</td><td class="r">${euros(b.ANN[1])}</td></tr>` : ""}
        <tr class="sous"><td colspan="2">Imprévus (${b.pi} %)</td><td class="r">${euros(b.IM[1])}</td></tr>
        <tr class="tot"><td colspan="3">Total des travaux (moyen, estimation Valou)</td><td class="r">${euros(b.T[1], 100)}</td></tr>
        ${dv.L.length ? `<tr class="sous"><td colspan="3">Avec les devis retenus (point 4) à la place des estimations correspondantes</td><td class="r"><b>${euros(dv.T[1], 100)}</b></td></tr>` : ""}
      </table>

      ${blocDevisDossier(m, b, dv)}

      ${blocDocsDossier(m)}

      <footer class="f-pied">Estimation indicative établie avec Valou à partir de prix de référence hors TVA (main-d'œuvre : ${esc(R.sources.mo || "")} ; matériaux : ${esc(R.sources.hubo || "")}). Elle ne remplace pas les devis des entrepreneurs ni la simulation du notaire.</footer>
    </article>
  </main>`;
}

/* ---------- photos de la visite ---------- */
/* crée une pièce à partir d'un nom (type deviné : « Cuisine » → cuisine, « Garage » → garage…) */
function ajouterPieceNommee(m, nom) {
  const T = PIECES_QUESTIONNAIRE.find(x => memeNom(x[0], nom));
  const n = nom.toLowerCase();
  const type = T ? T[1] : /cuisine/.test(n) && !/arri/.test(n) ? "cuisine" : /bain|douche/.test(n) ? "sdb" : /^wc|toilette/.test(n) ? "wc" : /garage/.test(n) ? "garage" : "standard";
  m.pieces = m.pieces || [];
  m.pieces.forEach((x, i) => { if (x.c == null) x.c = i; });
  const prises = new Set(m.pieces.map(x => x.c % COULEURS.length));
  const c = [...Array(COULEURS.length).keys()].find(i => !prises.has(i)) ?? m.pieces.length % COULEURS.length;
  m.pieces.push({ id: nouvelId(), nom, type, sol: null, murs: null, wi: [], c });
}
const photosCache = {}, photosEnCours = {};
let visite = { maisonId: null, nom: "", saisie: true }; // mode visite : pièce en cours de photo
function photosDe(m) {
  if (!photosCache[m.id] && !photosEnCours[m.id] && typeof indexedDB !== "undefined") {
    photosEnCours[m.id] = true;
    listerPhotos(m.id)
      .then(L => { photosCache[m.id] = L.map(p => ({ ...p, url: URL.createObjectURL(p.blob) })); })
      .catch(() => { photosCache[m.id] = []; })
      .finally(() => { delete photosEnCours[m.id]; afficher(); });
  }
  return photosCache[m.id] || [];
}
/* documents du dossier pour la banque (gardés sur l'appareil) */
const docsCache = {}, docsEnCours = {};
let docErreur = "";
function docsDe(m) {
  if (!docsCache[m.id] && !docsEnCours[m.id] && typeof indexedDB !== "undefined") {
    docsEnCours[m.id] = true;
    listerDocs(m.id)
      .then(L => { docsCache[m.id] = L.map(d => ({ ...d, url: URL.createObjectURL(d.blob) })); })
      .catch(() => { docsCache[m.id] = []; })
      .finally(() => { delete docsEnCours[m.id]; afficher(); });
  }
  return docsCache[m.id] || [];
}
const tailleDoc = o => (o > 1048576 ? `${(o / 1048576).toFixed(1).replace(".", ",")} Mo` : `${Math.max(1, Math.round(o / 1024))} ko`);
function blocDocsDossier(m) {
  const D = docsDe(m), types = TYPES_DOCS.filter(t => !t[2] || t[2] === projetDe(m)), n = types.filter(([k]) => D.some(d => d.type === k)).length;
  return `<h2>5. Les documents à joindre</h2>
    <div class="no-print docs-ecran">
      <p class="mu petit-t">Ajoutez une photo ou un PDF pour chaque document : ${n} sur ${types.length} fournis. Les documents restent sur ce téléphone.</p>
      ${docErreur ? `<p class="alerte-mini">${esc(docErreur)}</p>` : ""}
      ${types.map(([k, t]) => { const L = D.filter(d => d.type === k);
        return `<div class="doc-l ${L.length ? "ok" : ""}">
          <div class="doc-t"><span class="doc-ic">${L.length ? "✓" : "📄"}</span><b>${lx(t)}</b><label class="btn sec petit-btn doc-aj">📎 Ajouter<input type="file" accept="image/*,application/pdf" multiple data-doc="${k}" hidden></label></div>
          ${L.length ? `<ul class="doc-f">${L.map(d => `<li><a href="${d.url}" target="_blank" rel="noopener">${d.mime === "application/pdf" ? "📕" : "🖼️"} ${esc(d.nom)}</a><small class="mu">${tailleDoc(d.taille)}</small><button class="x" data-action="doc-suppr" data-id="${d.id}" aria-label="Retirer ${esc(d.nom)}">✕</button></li>`).join("")}</ul>` : ""}
        </div>`; }).join("")}
    </div>
    <table class="f-table imprime-seul">${types.map(([k, t]) => { const L = D.filter(d => d.type === k); return `<tr><td>${esc(t)}</td><td class="r">${L.length ? `✓ ${L.length} fichier${L.length > 1 ? "s" : ""}` : `<span class="manque">à fournir</span>`}</td></tr>`; }).join("")}</table>`;
}
function rechargerPhotos(m) {
  (photosCache[m.id] || []).forEach(p => URL.revokeObjectURL(p.url));
  delete photosCache[m.id];
  photosDe(m);
}
/* noms proposés : les pièces de la maison, puis les pièces courantes d'une maison */
const nomsPieces = m => {
  const deja = (m.pieces || []).map(pc => pc.nom);
  const types = PIECES_QUESTIONNAIRE.map(x => x[0]).filter(n => n !== "Autre :" && !deja.some(d => memeNom(d, n)));
  return { deja, types };
};
const optionsPieces = (m, sel) => {
  const { deja, types } = nomsPieces(m);
  const autres = !sel || sel === "__autre" || deja.concat(types).some(n => memeNom(n, sel)) ? [] : [sel];
  return `${deja.length ? `<optgroup label="Pièces de la maison">${deja.map(n => `<option ${memeNom(n, sel) ? "selected" : ""}>${esc(n)}</option>`).join("")}</optgroup>` : ""}
    <optgroup label="Autres pièces">${autres.concat(types).map(n => `<option ${memeNom(n, sel) ? "selected" : ""}>${esc(n)}</option>`).join("")}</optgroup>
    <option value="__autre" ${sel === "__autre" ? "selected" : ""}>Autre nom…</option>`;
};
const boutonPhoto = (texte, nom) => `<label class="btn btn-photo">${texte}<input type="file" accept="image/*" capture="environment" multiple data-photo-input ${nom ? `data-nom="${esc(nom)}"` : ""} hidden></label>`;
const vignette = (m, p) => `<figure class="vignette"><a href="${p.url}" target="_blank" rel="noopener"><img src="${p.url}" alt="Photo : ${esc(p.nomPiece)}" loading="lazy"></a>
    <figcaption><select data-photo-renommer="${p.id}" aria-label="Pièce de la photo">${optionsPieces(m, p.nomPiece)}</select>
    <button class="x" data-action="suppr-photo" data-id="${p.id}" aria-label="Supprimer la photo">✕</button></figcaption></figure>`;

/* ---------- viseur intégré : photos en rafale, sans valider chaque photo ---------- */
const camera = { flux: null, erreur: "" };
async function ouvrirCamera(id = "viseur") {
  const v = document.getElementById(id);
  if (!v) return;
  try {
    if (!camera.flux) {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error("absent");
      camera.flux = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
    }
    if (v.srcObject !== camera.flux) v.srcObject = camera.flux;
    await v.play().catch(() => {});
  } catch (e) {
    camera.erreur = "La caméra n'est pas accessible dans l'appli (autorisation refusée ou appareil non compatible). Utilisez l'appareil photo du téléphone :";
    if (id === "rf-viseur") dessinerRafale(); else afficher();
  }
}
function fermerCamera() {
  if (camera.flux) camera.flux.getTracks().forEach(t => t.stop());
  camera.flux = null;
}
async function declencher(m) {
  const v = document.getElementById("viseur");
  if (!v || !v.videoWidth || !visite.nom) return;
  const k = Math.min(1, 1600 / Math.max(v.videoWidth, v.videoHeight));
  const c = document.createElement("canvas");
  c.width = Math.round(v.videoWidth * k); c.height = Math.round(v.videoHeight * k);
  c.getContext("2d").drawImage(v, 0, 0, c.width, c.height);
  const f = document.getElementById("flash");
  if (f) { f.classList.remove("on"); void f.offsetWidth; f.classList.add("on"); }
  if (navigator.vibrate) navigator.vibrate(30);
  const blob = await new Promise(ok => c.toBlob(ok, "image/jpeg", 0.82));
  const p = await ajouterPhoto(m.id, visite.nom, blob);
  /* mise à jour sur place (sans redessiner l'écran, pour ne pas couper la caméra) */
  const url = URL.createObjectURL(p.blob);
  (photosCache[m.id] = photosCache[m.id] || []).push({ ...p, url });
  const n = photosCache[m.id].filter(x => memeNom(x.nomPiece, visite.nom)).length;
  const compte = document.getElementById("vis-compte");
  if (compte) compte.textContent = `${n} photo${n > 1 ? "s" : ""}`;
  const mini = document.getElementById("vis-miniatures");
  if (mini) mini.insertAdjacentHTML("afterbegin", `<img src="${url}" alt="">`);
}

/* ---------- appareil photo intégré, en plein écran : 1, 2, 3 photos, puis pièce suivante, sans quitter l'appli ---------- */
const rafale = { cible: null };
const photosCible = c => (photosCache[c.mid] || []).filter(p => (c.exact ? p.nomPiece === c.cle : memeNom(p.nomPiece, c.cle)));
function dessinerRafale(choixNom) {
  let el = document.getElementById("rafale");
  const c = rafale.cible;
  if (!c) { if (el) el.remove(); return; }
  if (!el) { el = document.createElement("div"); el.id = "rafale"; el.setAttribute("role", "dialog"); el.setAttribute("aria-label", "Appareil photo"); document.body.appendChild(el); }
  const P = photosCible(c), noms = choixNom ? c.noms() : [];
  el.innerHTML = `<div class="rf-haut"><div><small>Pièce en cours</small><b>${esc(c.titre)}</b></div><span class="rf-compte" id="rf-compte">${P.length} photo${P.length > 1 ? "s" : ""}</span><button class="rf-x" data-action="rf-fin" aria-label="Fermer">✕</button></div>
    ${choixNom ? `<div class="rf-nom"><label>Nom de la pièce suivante<select id="rf-np">${noms.map(n => `<option>${esc(n)}</option>`).join("")}<option value="__autre">Autre nom…</option></select></label>
        <button class="btn" data-action="rf-creer">Commencer cette pièce →</button><button class="btn lien rf-lien" data-action="rf-annuler-nom">← Revenir à « ${esc(c.titre)} »</button></div>`
      : camera.erreur ? `<div class="rf-nom"><p>${esc(camera.erreur)}</p><label class="btn">📷 Prendre une photo<input type="file" accept="image/*" capture="environment" multiple data-rf-fichier hidden></label></div>`
      : `<div class="rf-viseur"><video id="rf-viseur" playsinline muted autoplay></video><div class="flash" id="rf-flash"></div></div>`}
    <div class="rf-bas">
      <div class="rf-mini" id="rf-mini">${P.slice(-8).reverse().map(p => `<img src="${p.url}" alt="">`).join("")}</div>
      ${choixNom ? "" : `<div class="rf-boutons"><button class="btn sec" data-action="rf-suivante">Pièce suivante →</button>
        ${camera.erreur ? "" : `<button class="declencheur" data-action="rf-declic" aria-label="Prendre la photo"><span></span></button>`}
        <button class="btn" data-action="rf-fin">✓ Terminé</button></div>`}
    </div>`;
  document.documentElement.classList.add("rf-ouvert");
  if (!choixNom && !camera.erreur) ouvrirCamera("rf-viseur");
}
function ouvrirRafale(cible) { photosDe({ id: cible.mid }); camera.erreur = ""; rafale.cible = cible; dessinerRafale(); }
function fermerRafale(sansSuite) {
  const c = rafale.cible; if (!c) return;
  rafale.cible = null; fermerCamera(); camera.erreur = "";
  document.documentElement.classList.remove("rf-ouvert"); dessinerRafale();
  if (!sansSuite && c.fin) c.fin(); else afficher();
}
async function enregistrerRafale(blob) {
  const c = rafale.cible; if (!c) return;
  const p = await ajouterPhoto(c.mid, c.cle, blob), url = URL.createObjectURL(p.blob);
  (photosCache[c.mid] = photosCache[c.mid] || []).push({ ...p, url });
  const n = photosCible(c).length, compte = document.getElementById("rf-compte"), mini = document.getElementById("rf-mini");
  if (compte) compte.textContent = `${n} photo${n > 1 ? "s" : ""}`;
  if (mini) mini.insertAdjacentHTML("afterbegin", `<img src="${url}" alt="">`);
}
async function declicRafale() {
  const v = document.getElementById("rf-viseur");
  if (!v || !v.videoWidth) return;
  const k = Math.min(1, 1600 / Math.max(v.videoWidth, v.videoHeight)), cv = document.createElement("canvas");
  cv.width = Math.round(v.videoWidth * k); cv.height = Math.round(v.videoHeight * k);
  cv.getContext("2d").drawImage(v, 0, 0, cv.width, cv.height);
  const f = document.getElementById("rf-flash");
  if (f) { f.classList.remove("on"); void f.offsetWidth; f.classList.add("on"); }
  if (navigator.vibrate) navigator.vibrate(30);
  enregistrerRafale(await new Promise(ok => cv.toBlob(ok, "image/jpeg", 0.82))).catch(() => alert("La photo n'a pas pu être enregistrée sur cet appareil."));
}
function rafaleSuivante() {
  const c = rafale.cible; if (!c) return;
  const x = c.suivante();
  if (x) { Object.assign(c, x); dessinerRafale(); } else { fermerCamera(); dessinerRafale(true); }
}
/* cibles : une pièce d'une maison, une pièce de « Je vends » */
function ciblePieceMaison(m, pc) {
  return { mid: m.id, cle: pc.nom, titre: pc.nom, pid: pc.id,
    suivante() { const P = m.pieces || [], i = P.findIndex(x => x.id === this.pid), x = P[i + 1]; return x ? { cle: x.nom, titre: x.nom, pid: x.id } : null; },
    noms: () => nomsPieces(m).types,
    creer(nom) { ajouterPieceNommee(m, nom); sauver(); const x = m.pieces[m.pieces.length - 1]; return { cle: x.nom, titre: x.nom, pid: x.id }; },
    fin() { const h = `#/maison/${m.id}/piece/${this.pid}`; if (location.hash !== h) location.hash = h; else afficher(); } };
}
function ciblePieceVente(x) {
  return { mid: VM.id, cle: x.id, titre: x.nom, pid: x.id, exact: true,
    suivante() { const P = vente.pieces || [], i = P.findIndex(y => y.id === this.pid), y = P[i + 1]; return y ? { cle: y.id, titre: y.nom, pid: y.id } : null; },
    noms: () => PIECES_QUESTIONNAIRE.map(y => y[0]).filter(n => n !== "Autre :" && !(vente.pieces || []).some(y => memeNom(y.nom, n))),
    creer(nom) { const y = { id: nouvelId(), nom, m2: null, sol: "", murs: "", plafond: "", chassis: "", note: "" }; vente.pieces = [...(vente.pieces || []), y]; ecrire("valou_vente", vente); return { cle: y.id, titre: y.nom, pid: y.id }; },
    fin() { vtEdit = this.pid; afficher(); } };
}
function ecranPhotos(m) {
  const P = photosDe(m);
  if (visite.maisonId !== m.id) visite = { maisonId: m.id, nom: "", saisie: true };
  const { deja, types } = nomsPieces(m);
  const enCours = visite.nom ? P.filter(p => memeNom(p.nomPiece, visite.nom)) : [];
  const groupes = [...new Set(P.map(p => p.nomPiece))];
  const carteVisite = visite.saisie
    ? `<form class="carte prise" id="f-visite">
        <label>${visite.nom ? "Nom de la pièce suivante" : "Nom de la première pièce"}<input id="visite-nom" list="noms-pieces" autocomplete="off" placeholder="ex. Hall d'entrée" required></label>
        <datalist id="noms-pieces">${deja.concat(types).map(n => `<option value="${esc(n)}">`).join("")}</datalist>
        <button class="btn btn-photo" type="submit">${visite.nom ? "Commencer cette pièce →" : "Commencer la visite →"}</button>
        ${visite.nom ? `<button class="btn lien" type="button" data-action="visite-annuler">← Revenir à « ${esc(visite.nom)} »</button>` : ""}
        <small class="mu">Tapez le nom de la pièce, puis photographiez-la. Les photos restent sur cet appareil.</small>
      </form>`
    : `<section class="carte prise en-cours">
        <small class="mu">Pièce en cours</small>
        <div class="vis-nom"><b>${esc(visite.nom)}</b><span class="badge b-reference" id="vis-compte">${enCours.length} photo${enCours.length > 1 ? "s" : ""}</span></div>
        ${camera.erreur
          ? `<p class="mu petit-t">${esc(camera.erreur)}</p>${boutonPhoto("📷 Prendre une photo (appareil du téléphone)", visite.nom)}`
          : `<div class="viseur"><video id="viseur" playsinline muted autoplay></video><div class="flash" id="flash"></div>
             <button class="declencheur" data-action="declencher" aria-label="Prendre la photo"><span></span></button></div>`}
        <div class="vis-miniatures" id="vis-miniatures">${enCours.slice(-12).reverse().map(p => `<img src="${p.url}" alt="">`).join("")}</div>
        <div class="vis-suite"><button class="btn sec" data-action="visite-suivante">Pièce suivante →</button><button class="btn" data-action="visite-fin">✓ Terminer la visite</button></div>
      </section>`;
  return `${entete("maisons")}
  <main>
    <a href="#/maison/${m.id}" class="retour">← ${esc(m.nom || "La maison")}</a>
    <h1>📷 Photos de la visite</h1>
    ${carteVisite}
    <p class="fin-visite"><button class="btn" data-action="visite-fin">✓ Terminer la visite</button></p>
    ${P.length ? `<h2 class="sous-titre">Pièces photographiées</h2>` + groupes.map(g => {
      const L = P.filter(p => p.nomPiece === g), pc = pieceDePhoto(m, L[0]);
      return `<section class="carte groupe-photos" ${pc ? `style="${stylePiece(m, pc)}"` : ""}>
        <div class="gp-tete"><h2>${esc(g)} <small class="mu">${L.length} photo${L.length > 1 ? "s" : ""}</small></h2>
          ${pc ? `<a class="btn sec petit-btn" href="#/maison/${m.id}/piece/${pc.id}">Ouvrir la pièce →</a>` : `<span class="badge b-estimation">Pas encore de pièce</span><button class="btn sec petit-btn" data-action="creer-piece-photo" data-nom="${esc(g)}">＋ Créer la pièce « ${esc(g)} »</button>`}</div>
        <div class="galerie">${L.map(p => vignette(m, p)).join("")}</div>
      </section>`;
    }).join("") + (groupes.some(g => !pieceDePhoto(m, { nomPiece: g })) ? `<p><button class="btn" data-action="creer-pieces-photos">＋ Créer toutes les pièces manquantes</button></p>` : "") : ""}
  </main>`;
}

/* ---------- mode présentation : tout remettre comme au départ ----------
   maisons de démonstration neuves (et leurs photos effacées), simulations par défaut, retour à l'accueil.
   Les maisons personnelles ne sont pas touchées. Raccourci : hoono.be/demo/#/presentation */
function preparerPresentation(direct) {
  if (direct) changerMode(false);
  if (!direct && !confirm("Remettre la démonstration à zéro ? Vos maisons personnelles ne sont pas touchées.")) return;
  maisons.filter(m => m.demo).forEach(m => { supprimerPhotosMaison(m.id).catch(() => {}); delete photosCache[m.id]; });
  chargerDemo();
  tarifs = { p: {} }; sauverTarifs();
  prixNeg = {}; appliquerPrixNeg(); envoiOuvert = null;
  negFiche = JSON.parse(JSON.stringify(FICHE_EXEMPLE)); ecrire("valou_demo_negfiche", negFiche);
  annonce = { titre: "", prix: "", texte: "", valou: false }; ecrire("valou_demo_annonce", annonce);
  maisons.forEach(m => { if (m.demo) { delete m.envoi; delete m.reponses; } });
  sim = { k: "sol_carrelage", n: 25 }; metier = "general"; selection = null;
  fermerCamera(); visite = { maisonId: null, nom: "", saisie: true };
  location.hash = "#/bienvenue";
  afficher();
}

/* ---------- écran : contacter un professionnel ---------- */
/* artisans de démonstration par métier (fictifs) : le premier est celui qui répond dans la démo */
/* les artisans fictifs d'un métier (3 profils) ; identifiant : « métier-numéro » */
function artisansDuMetier(id) {
  return (ARTISANS[id] || ARTISANS.general).map((a, i) => ({ ...a, id: `${id}-${i + 1}`, metier: id }));
}
const artisanParId = id => { const [met] = String(id).split("-"); return artisansDuMetier(met).find(a => a.id === id); };
const ctOuvert = {};
/* propositions de matériaux (texte libre : le client peut écrire ce qu'il veut ; aucun prix) */
const MATERIAUX = [
  [/carrelage/, ["Grès cérame 60×60", "Grès cérame 30×60", "Grès cérame imitation bois 20×120", "Grès cérame 120×60 grand format", "Carreaux de ciment", "Faïence murale 30×60", "Mosaïque", "Pierre naturelle"]],
  [/parquet/, ["Parquet chêne massif", "Parquet contrecollé chêne", "Sol stratifié", "Sol vinyle (PVC) clipsable"]],
  [/peinture/, ["Peinture mate blanche", "Peinture velours", "Peinture satinée (pièces humides)", "Peinture de couleur (référence à fournir)"]],
  [/plafonnage/, ["Plâtre projeté", "Plaques de plâtre (Gyproc)", "Enduit lissé"]],
  [/^i_ch|chassis|ch_/, ["PVC blanc", "PVC anthracite", "Aluminium", "Bois", "Double vitrage", "Triple vitrage"]],
  [/^i_(pe)$/, ["Porte PVC", "Porte aluminium", "Porte bois", "Porte avec vitrage"]],
  [/^i_(pi)$/, ["Porte tubulaire blanche", "Porte pleine", "Porte vitrée", "Porte coulissante"]],
  [/meu_cuisine/, ["Cuisine en kit (montage seulement)", "Cuisine sur mesure", "Plan de travail stratifié", "Plan de travail en pierre"]],
  [/meu_sdb/, ["Douche à l'italienne", "Baignoire", "Meuble double vasque", "Paroi de douche vitrée"]],
  [/^wc_/, ["WC suspendu", "WC au sol", "Lave-mains"]],
  [/i_rad|^rad/, ["Radiateur acier à panneaux", "Radiateur design", "Sèche-serviettes"]],
  [/i_(cv|to)_/, ["Tuiles terre cuite", "Tuiles béton", "Ardoises naturelles", "Ardoises artificielles", "EPDM"]],
  [/i_st|isol/, ["Laine de roche", "Laine de verre", "Fibre de bois", "PIR / PUR"]],
];
const suggestionsMateriau = k => (MATERIAUX.find(([re]) => re.test(k)) || [, []])[1];
/* les parties du projet d'un métier : chaque poste, pièce par pièce (sans ce que l'on fait soi-même) */
function partiesMetier(m, b, x) {
  const P = {};
  b.lignes.filter(l => x.f(l.k) && !l.soiMeme && R.postes[l.k] && Number(String(l.q).replace(",", ".")) > 0).forEach(l => {
    const cle = cleLigne(l), pc = l.pieceId && (m.pieces || []).find(y => y.id === l.pieceId);
    const o = (P[cle] = P[cle] || { cle, k: l.k, n: R.postes[l.k].n, u: unitePoste(R.postes[l.k].u, l.k), piece: pc ? pc.nom : "Toute la maison", q: 0, total: 0, fiab: l.fiab, det: l.det || "" });
    o.q += Number(String(l.q).replace(",", ".")); o.total += l.fiab ? l.total[1] : 0;
  });
  return Object.values(P).sort((u, v) => (u.piece === "Toute la maison") - (v.piece === "Toute la maison") || u.piece.localeCompare(v.piece, "fr"));
}


/* ---------- Contacter : toutes les maisons (couleur = J'achète, Je rénove, Je vends), puis les catégories de pros ---------- */
const CATS_PRO = { art: ["👷", "Artisans"], neg: ["🧱", "Négociants"], cour: ["🏦", "Courtiers et banques"], agence: ["🏠", "Agences"], inv: ["💼", "Investisseurs"] };
const proCat = {}; // catégorie de pros ouverte, par maison
const eoNouveau = {}; // zone d'un nouvel espace ouvert affichée, par maison
const choixCategoriesPros = (ordre, act) => `<nav class="tech-ico pro-cats" aria-label="Catégories de professionnels">${ordre.map(k => `<button class="${k === act ? "on" : ""}" data-action="pro-cat" data-k="${k}" aria-pressed="${k === act}"><span class="ti">${CATS_PRO[k][0]}</span><small>${CATS_PRO[k][1]}</small></button>`).join("")}</nav>`;
function listePros(L, contacts, cible, titre) {
  return `<section class="carte"><h2>${esc(titre)}</h2><div class="choix-liste">${L.map(p => { const d = contacts[p.k];
    return `<div class="cb vt-pro pro-l ${p.ici ? "pro-ici" : ""}"><span class="an-ag"><i style="background:${p.c}">${esc(p.i)}</i></span><span><b>${esc(p.n)}</b><small class="mu">${esc(p.d)}${p.ici ? " · agence de cette annonce" : ""}</small>${p.tel && /^\d/.test(p.tel) ? `<small><a href="tel:${esc(p.tel.replace(/\s/g, ""))}">📞 ${esc(p.tel)}</a></small>` : ""}</span>
      ${d ? `<span class="dr-ok">✓ Demande envoyée</span>` : `<button class="btn sec petit-btn" data-action="pro-contact" data-k="${p.k}" data-cible="${cible}">📨 Contacter</button>`}</div>`; }).join("")}</div></section>`;
}
const COULEUR_PROJET = { achat: ["🏠", "J'achète"], renovation: ["🔨", "Je rénove"], vente: ["🏷️", "Je vends"] };
function ecranContactsListe() {
  if (!vente) vente = lire("valou_vente", venteVide());
  const carte = (href, proj, nom, sous, chiffre) => `<a class="carte maison ct-m ct-${proj}" href="${href}"><span class="ct-cat">${COULEUR_PROJET[proj][0]} ${COULEUR_PROJET[proj][1]}</span>
      <div class="m-tete"><b>${esc(nom)}</b></div><div class="mu">${esc(sous)}</div>${chiffre}</a>`;
  const L = visibles().map(x => { const b = calculerBudget(R, x), c = coutTotal(x, b), p = projetDe(x) === "renovation" ? "renovation" : "achat";
    return carte(`#/contacts/${x.id}`, p, x.nom || "Maison", x.commune || "", `<div class="m-chiffres"><div><small>${p === "renovation" ? "Budget rénovation" : "Vrai coût"}</small><b>${euros(c.total[1], 100)}</b></div></div>`); });
  if (vente.nom) L.push(carte("#/contacts/vente", "vente", vente.nom, vente.commune || "", `<div class="m-chiffres"><div><small>Prix souhaité</small><b>${vente.prix ? euros(+vente.prix) : "–"}</b></div></div>`));
  return `${entete("contacts")}<main>
    <h1>Contacter un professionnel</h1>
    <p class="ct-legende">${Object.values(COULEUR_PROJET).map(([i, t], n) => `<span class="ct-cat ct-${Object.keys(COULEUR_PROJET)[n]}">${i} ${t}</span>`).join("")}</p>
    ${L.length ? `<div class="grille">${L.join("")}</div>` : `<div class="carte vide"><p>Aucune maison pour l'instant.</p><a class="btn" href="#/ajouter">＋ Ajouter une maison</a></div>`}
  </main>`;
}
function ecranContactsVente() {
  if (!vente) vente = lire("valou_vente", venteVide());
  if (!vente.nom) return ecranContactsListe();
  const act = ["agence", "inv"].includes(proCat.vente) ? proCat.vente : "agence", C = { ...(vente.contacts || {}) };
  (vente.envoi ? vente.envoi.pros : []).forEach(k => { if (!C[k]) C[k] = vente.envoi.date; });
  return `${entete("contacts")}<main>
    <a href="#/contacts" class="retour">← Mes maisons</a>
    <div class="titre-maison"><span class="ct-cat ct-vente">🏷️ Je vends</span><h1>${esc(vente.nom)}</h1><p class="mu">${[vente.commune, vente.surface && `${nombre(+vente.surface)} m²`, vente.prix && `prix souhaité ${euros(+vente.prix)}`].filter(Boolean).map(esc).join(" · ")}</p></div>
    ${choixCategoriesPros(["agence", "inv"], act)}
    ${act === "agence" ? listePros(Object.entries(AGENCES).map(([k, g]) => ({ k, n: g.n, d: `Agence immobilière · ${g.v}`, c: g.c, i: g.i, tel: g.tel })), C, "vente", "Agences immobilières") : listePros(INVESTISSEURS, C, "vente", "Investisseurs")}
  </main>`;
}
function ecranContacts(id, partie) {
  const m = id && trouver(id);
  if (!m && id === "vente") return ecranContactsVente();
  if (!m) return ecranContactsListe();
  const b = calculerBudget(R, m), c = coutTotal(m, b), P = photosDe(m);
  const metiers = METIERS.filter(x => x.id !== "general").map(x => ({ x, lots: b.postes.filter(p => x.f(p.k) && p.QL > 0) })).filter(o => o.lots.length);
  const ligneMetier = ({ x, lots }) => {
    const t = lots.reduce((s, p) => s + p.total[1], 0);
    const envoye = m.envoi && m.envoi.metiers.includes(x.id), r = (m.reponses || []).find(y => y.metier === x.id), A = ARTISANS_EXEMPLE[x.id] || ARTISANS_EXEMPLE.general;
    const choisis = (m.artisansChoisis || {})[x.id] || [], liste = artisansDuMetier(x.id);
    const nomsChoisis = choisis.map(id => (liste.find(a => a.id === id) || {}).nom).filter(Boolean);
    /* les parties du projet de ce métier : un poste dans une pièce (ou pour toute la maison) */
    const parts = partiesMetier(m, b, x);
    const exclues = new Set((m.partiesExclues || {})[x.id] || []);
    const envoi = (m.envoiMetier || {})[x.id];
    const incluse = q => (envoye && envoi && envoi.parts ? envoi.parts.includes(q.cle) : !exclues.has(q.cle));
    const tSel = parts.filter(incluse).reduce((s, q) => s + q.total, 0), nSel = parts.filter(incluse).length;
    const etat = !envoye ? `<span class="badge b-fourchette">Pas encore envoyé</span>`
      : !r ? `<span class="badge b-estimation">Envoyé${nomsChoisis.length ? ` à ${nomsChoisis.length} artisan${nomsChoisis.length > 1 ? "s" : ""}` : ""} · en attente</span>`
      : r.type === "non" ? `<span class="badge b-fourchette">Artisan pas disponible</span>`
      : `<span class="badge b-reference">${r.type === "visite" ? "Visite proposée" : "Devis envoyé"}</span>`;
    const ouvert = ctOuvert[m.id + ":" + x.id];
    const projet = `<div class="ct-panneau">
      <div class="ct-projet-boite"><table class="ct-projet"><thead><tr><th></th><th>Pièce</th><th>Poste</th><th class="ct-mat">Matériau souhaité <small>(facultatif)</small></th><th class="r">Quantité</th><th class="r">Budget</th></tr></thead><tbody>
      ${parts.map(q => { const mat = (m.materiaux || {})[q.cle] || "", sug = suggestionsMateriau(q.k);
        const champ = `<input class="ct-mat-in" data-mat="${esc(q.cle)}" value="${esc(mat)}" ${sug.length ? `list="sug-${esc(q.k)}"` : ""} placeholder="${esc(sug[0] ? `ex. ${sug[0]}` : "ex. marque, couleur, format")}" ${envoye ? "readonly" : ""} aria-label="Matériau souhaité : ${esc(q.piece)}, ${esc(q.n)}">`;
        return `<tr class="${incluse(q) ? "" : "exclu"}"><td><input type="checkbox" data-part="${esc(q.cle)}" ${incluse(q) ? "checked" : ""} ${envoye ? "disabled" : ""} aria-label="Envoyer : ${esc(q.piece)}, ${esc(q.n)}"></td>
        <td><b>${esc(q.piece)}</b></td><td>${esc(q.n)}${q.det ? ` <small class="mu">(${esc(q.det)})</small>` : ""} ${badge(q.fiab)}<div class="ct-mat-tel">${champ}</div></td><td class="ct-mat">${champ}</td><td class="r">${esc(qte(q.q, q.u))}</td><td class="r">${q.total ? euros(q.total, 10) : "–"}</td></tr>`; }).join("")}
      <tr class="tot"><td colspan="5">À envoyer : ${nSel} partie${nSel > 1 ? "s" : ""} sur ${parts.length} (TVA ${b.rate} % comprise)</td><td class="r"><b>${euros(tSel, 10)}</b></td></tr></tbody></table></div>
      ${[...new Set(parts.map(q => q.k))].map(k => suggestionsMateriau(k).length ? `<datalist id="sug-${esc(k)}">${suggestionsMateriau(k).map(v => `<option value="${esc(v)}">`).join("")}</datalist>` : "").join("")}
      <label class="ct-note">Remarque pour l'artisan <small class="mu">(facultatif)</small>
        <textarea data-note-metier="${x.id}" rows="2" ${envoye ? "readonly" : ""} placeholder="ex. Carrelage déjà acheté, à poser seulement. Joints gris anthracite.">${esc((m.notesMetier || {})[x.id] || "")}</textarea></label>
      </div>`;
    const choix = `<div class="ct-panneau ct-choix" data-metier-choix="${x.id}">
      <p class="mu petit-t">Cochez jusqu'à <b>3 artisans</b>, puis envoyez.</p>
      ${liste.map(a => { const on = choisis.includes(a.id); return `<label class="cb ct-art"><input type="checkbox" data-art="${a.id}" ${on ? "checked" : ""} ${envoye || (!on && choisis.length >= 3) ? "disabled" : ""}>
        <span><b>${esc(a.nom)}</b> <span class="badge b-exemple">Exemple fictif</span><small class="mu">${esc(a.lieu)} · à ${a.km} km${a.tarifs ? " · tarifs partagés avec Valou" : ""} · <a href="#/artisan/${a.id}">Voir le profil</a></small></span></label>`; }).join("")}
      ${envoye ? `<p class="envoye">📨 Projet envoyé${nomsChoisis.length ? ` à ${esc(nomsChoisis.join(", "))}` : ""} le ${esc(new Date((envoi || m.envoi).date).toLocaleDateString("fr-BE"))}.</p>`
        : `<button class="btn petit-btn" data-action="envoi-metier" data-metier="${x.id}" ${choisis.length && nSel ? "" : "disabled"}>📨 Envoyer ${nSel} partie${nSel > 1 ? "s" : ""}${choisis.length ? ` à ${choisis.length} artisan${choisis.length > 1 ? "s" : ""}` : ""}</button>
          ${!nSel ? `<small class="mu"> Aucune partie cochée dans le projet.</small>` : ""}`}
    </div>`;
    return `<div class="contact-ligne">
      <div><b>${esc(x.t)}</b><small class="mu">${lots.map(p => esc(p.n)).join(", ")}</small></div>
      <div class="r"><small class="mu">${nSel < parts.length ? "À envoyer" : "Budget moyen"}</small><b>${euros(tSel, 10)}</b></div>
      <div class="ct-etat">${etat}${r && r.type !== "non" ? `<div class="ct-coord"><b>${esc(A.nom)}</b> <span class="badge b-exemple">Exemple fictif</span><span>📞 ${esc(A.tel)}</span></div>` : ""}</div>
      <div class="ct-boutons">
        <button class="ct-btn ${ouvert === "p" ? "on" : ""}" data-action="ct-ouvrir" data-metier="${x.id}" data-v="p">📋 Projet${nSel < parts.length ? ` (${nSel}/${parts.length})` : ""} <span>▾</span></button>
        <button class="ct-btn ${ouvert === "a" ? "on" : ""}" data-action="ct-ouvrir" data-metier="${x.id}" data-v="a">👷 Artisans${choisis.length ? ` (${choisis.length}/3)` : ""} <span>▾</span></button>
      </div>
      ${ouvert === "p" ? projet : ouvert === "a" ? choix : ""}
    </div>`;
  };
  const carteMetiers = `<section class="carte">
      <div class="gp-tete"><h2>Artisans</h2><small class="mu">Pour chaque métier : consultez le projet, cochez jusqu'à 3 artisans, envoyez.</small></div>
      ${metiers.length ? metiers.map(ligneMetier).join("") : `<p class="mu">Aucun travail encodé pour l'instant.</p>`}
    </section>`;
  if (partie === "choix") return carteMetiers;
  if (partie === "devis") return devisRecus(m).length ? blocDevisRecus(m, b) : `<section class="carte devis-recus"><h2>📩 Devis reçus</h2><p class="mu">Aucun devis reçu pour l'instant.</p><p><button class="btn sec" data-action="sous-art" data-v="choix">👷 Choisir les artisans</button></p></section>`;
  return `${entete("contacts")}<main>
    <a href="#/contacts" class="retour">← Mes maisons</a>
    <div class="titre-maison"><span class="ct-cat ct-${projetDe(m) === "renovation" ? "renovation" : "achat"}">${projetDe(m) === "renovation" ? "🔨 Je rénove" : "🏠 J'achète"}</span><h1>${esc(m.nom || "Maison")}</h1>${pebBadge(m.peb, true)}${m.exemple ? `<span class="badge b-exemple">Fictive</span>` : ""}
      <p class="mu">${[m.commune, m.annee && `construite en ${m.annee}`, txtFacades(m), txtEtages(m), m.surface && `${nombre(m.surface)} m²`].filter(Boolean).map(esc).join(" · ")}</p></div>
    <section class="carte resume">
      <h2>Résumé du projet</h2>
      <div class="res-chiffres">
        <div><small>${projetDe(m) === "renovation" ? "Budget rénovation" : "Vrai coût"}</small><b>${euros(c.total[1], 100)}</b></div>
        <div><small>Travaux (moyen)</small><b>${euros(b.T[1], 100)}</b></div>
        <div><small>Pièces</small><b>${(m.pieces || []).length}</b></div>
        <div><small>Photos de la visite</small><b>${P.length}</b></div>
      </div>
      <p><a class="btn sec petit-btn" href="#/maison/${m.id}">Voir la fiche complète →</a></p>
    </section>
    ${(() => {
      const reno = projetDe(m) === "renovation", ordre = reno ? ["art", "neg", "cour", "agence", "inv"] : ["art", "cour", "neg", "agence", "inv"];
      const act = ordre.includes(proCat[m.id]) ? proCat[m.id] : "art";
      let corps = "";
      if (act === "art") { const sa = sousArt[m.id] || (/#devis$/.test(location.hash) ? "devis" : "choix"), nD = devisRecus(m).length;
        corps = `<nav class="sous-art" aria-label="Artisans"><button class="${sa === "choix" ? "on" : ""}" data-action="sous-art" data-v="choix">👷 Choisir les artisans</button><button class="${sa === "devis" ? "on" : ""}" data-action="sous-art" data-v="devis">📩 Devis (${nD})</button></nav>${ecranContacts(m.id, sa)}`; }
      else if (act === "neg") corps = `<section class="carte negs"><h2>Négociants de votre région</h2>${listeNegociants(m, b)}</section>`;
      else if (act === "cour") corps = blocCourtier(m, !reno && +m.offre > 0 ? coutTotal({ ...m, prix: +m.offre }, b) : c);
      else if (act === "agence") corps = listePros(Object.entries(AGENCES).map(([k, g]) => ({ k, n: g.n, d: `Agence immobilière · ${g.v}`, c: g.c, i: g.i, tel: g.tel, ici: m.agence === g.n })).sort((x, y) => y.ici - x.ici), m.contactsPros || {}, m.id, "Agences immobilières");
      else corps = listePros(INVESTISSEURS, m.contactsPros || {}, m.id, "Investisseurs");
      return `${choixCategoriesPros(ordre, act)}${corps}`;
    })()}
  </main>`;
}

/* ---------- page d'intro ---------- */
/* texte de la page d'intro selon la version (tuile) ouverte */
const INTRO = {
  complete: { h: `Le vrai coût d'une maison à rénover, <span>avant de faire une offre.</span>`, p: "Prix, notaire, travaux pièce par pièce : Valou chiffre tout, puis envoie votre projet aux bons artisans.", lien: "#/" },
  artisan: { h: `Des chantiers déjà chiffrés, <span>avec les photos.</span>`, p: "Le client a visité, chiffré et photographié sa maison. Vous recevez son projet et vous choisissez : visite, devis ou pas disponible.", lien: "#/demo-artisan" },
  negociant: { h: `Soyez vu sur les chantiers <span>de votre région.</span>`, p: "Chaque maison chiffrée dans Valou, ce sont des matériaux à acheter. Votre fiche montre ce que vous vendez, vos services et vos horaires.", lien: "#/demo-negociant" },
};
/* la méthode, en 4 étapes (page d'intro et accueil de l'essai) */
const METHODE = `<ol class="essai-etapes methode">
        <li><b>Avant la visite</b><span>ajoutez l'adresse et imprimez le questionnaire</span></li>
        <li><b>Pendant la visite</b><span>prenez les photos, remplissez la feuille au stylo, puis photographiez-la : Valou remplit la maison</span></li>
        <li><b>Après la visite</b><span>complétez les pièces et la technique</span></li>
        <li><b>Projet</b><span>le vrai coût, votre offre et votre financement</span></li>
      </ol>`;
function ecranIntro() {
  const I = INTRO[VERSION] || INTRO.complete;
  return `<main class="intro-page">
    <div class="intro-boite">
      <img class="intro-logo" src="${img("logo-valou.png")}" alt="Valou">
      <h1>${I.h}</h1>
      <p class="intro-sous">${esc(I.p)}</p>
      ${VERSION === "complete" ? `<h2 class="methode-t">Comment ça marche</h2>${METHODE}` : ""}
      <a class="btn intro-btn" href="${I.lien}">Commencer la démo →</a>
      <ul class="intro-pour">
        <li><b>🏠 Acheteurs</b><span>le vrai budget, gratuit</span></li>
        <li><b>🔨 Artisans</b><span>des projets déjà chiffrés</span></li>
        <li><b>🧱 Négociants</b><span>visibles sur les chantiers</span></li>
        <li><b>🏦 Courtiers et agences</b><span>des dossiers complets</span></li>
      </ul>
      ${VERSION === "complete" ? `<p class="intro-fin">Avec Valou, c'est un acheteur <b>confiant</b>, un artisan <b>gagnant</b>, un négociant <b>content</b>… et une Wallonie qui va <b>de l'avant</b>.</p>` : ""} <!-- phrase de fin : seulement la version pour les investisseurs (Wallonie Entreprendre) -->
      <p class="intro-note">Version de démonstration · maisons et professionnels fictifs</p>
    </div>
  </main>`;
}

/* ---------- version d'essai : accueil ---------- */
function ecranEssai() {
  const n = visibles().length;
  return `<main class="intro-page essai-page">
    <div class="intro-boite">
      <img class="intro-logo" src="${img("logo-valou.png")}" alt="Valou">
      <h1>Bienvenue dans la <span>version d'essai</span></h1>
      <p class="intro-sous">Vous visitez une maison à acheter, ou vous voulez rénover la vôtre ? Valou calcule ce que ça va vraiment vous coûter, travaux compris.</p>
      ${METHODE}
      <section class="avantages av-particulier intro-av"><b>Pour vous, c'est gratuit</b><ul>${["Le vrai coût avant de faire une offre : prix, droits, notaire et travaux", "Le budget de votre rénovation, pièce par pièce", "Vos maisons comparées sur leur vrai coût, PEB compris", "Un dossier complet pour la banque", "Votre projet envoyé aux artisans, qui le comprennent sans se déplacer"].map(x => `<li>${esc(x)}</li>`).join("")}</ul></section>
      <span class="actions-g centre"><a class="btn intro-btn" href="#/ajouter">＋ Ajouter une maison à acheter</a><button class="btn intro-btn sec" data-action="essai-reno">🔨 Ajouter ma maison à rénover</button></span>
      ${n ? `<p class="centre"><a class="btn lien" href="#/">👀 Voir ${maisons.some(m => m.demo) ? "les maisons d'exemple et les vôtres" : `mes maisons (${n})`} →</a></p>` : ""}
      <p class="intro-note">Version d'essai gratuite · vos maisons restent sur ce téléphone, rien n'est envoyé · l'envoi aux artisans et à la banque est simulé.<br>Après l'essai, un clic sur « 💬 Mon avis » nous aide beaucoup.</p>
    </div>
  </main>`;
}

/* ---------- version d'essai : avis du testeur (gardé sur le téléphone, envoyé par le testeur lui-même) ---------- */
const AVIS_Q = [
  ["aime", "Qu'avez-vous le plus apprécié ?", "texte"],
  ["difficile", "Qu'est-ce qui était difficile ou pas clair ?", "texte"],
  ["realiste", "Le vrai coût calculé vous paraît-il réaliste ?", ["Oui", "Plutôt oui", "Plutôt non", "Non", "Je ne sais pas"]],
  ["utiliser", "Utiliseriez-vous Valou pour votre prochain achat ?", ["Oui", "Peut-être", "Non"]],
  ["note", "Votre note globale", ["1", "2", "3", "4", "5"]],
  ["autre", "Autre chose à nous dire ?", "texte"],
];
let avis = {};
try { avis = JSON.parse(localStorage.getItem(cle("valou_avis")) || "{}") || {}; } catch (e) {}
const texteAvis = () => ["Mon avis sur la version d'essai de Valou", "", ...AVIS_Q.filter(([k]) => avis[k]).map(([k, q]) => `${q}\n${avis[k]}`), "", `Maisons encodées : ${visibles().length}`].join("\n");
let avisMessage = "";
function ecranAvis() {
  return `${entete("avis")}<main class="etroit">
    <h1>Votre avis</h1>
    <p class="intro mu">Merci d'avoir essayé Valou. Vos réponses restent sur ce téléphone jusqu'à ce que vous les envoyiez vous-même.</p>
    <section class="carte avis">
      ${AVIS_Q.map(([k, q, t]) => t === "texte"
        ? `<label class="avis-q">${esc(q)}<textarea id="avis-${k}" data-avis="${k}" rows="3">${esc(avis[k] || "")}</textarea></label>`
        : `<fieldset class="avis-q"><legend>${esc(q)}</legend><div class="avis-choix">${t.map(v => `<label class="${avis[k] === v ? "on" : ""}"><input type="radio" name="avis-${k}" data-avis="${k}" value="${esc(v)}" ${avis[k] === v ? "checked" : ""}> ${esc(v)}</label>`).join("")}</div></fieldset>`).join("")}
      <span class="actions-g"><button class="btn" data-action="avis-envoyer">📤 Envoyer mon avis</button></span>
      ${avisMessage ? `<p class="envoye">${esc(avisMessage)}</p>` : ""}
      
    </section>
  </main>`;
}

/* ---------- photo du questionnaire de visite → remplissage de la maison ----------
   La photo est lue par Claude via la fonction Supabase « lire-questionnaire » (supabase/functions/lire-questionnaire) :
   la clé Anthropic reste un secret du serveur. Si le serveur ne répond pas, les réponses viennent du questionnaire d'exemple. */
const QUESTIONNAIRE_EXEMPLE = {
  maison: { annee: 1972, surface: 118, etat: "rafraichir", peb: "E" },
  chauffage: { actuel: "mazout", souhaite: "pac" },
  pieces: [
    { nom: "Séjour / salon", type: "standard", sol: 28, sol_refaire: "parquet", murs: ["peinture"], plafond: "peinture", chassis: 2, chassis_type: "pvc", radiateurs: 2 },
    { nom: "Cuisine", type: "cuisine", sol: 11, sol_refaire: "carrelage", murs: ["peinture"], plafond: "peinture", chassis: 1, chassis_type: "pvc", radiateurs: 1, cuisine: true },
    { nom: "Salle de bain", type: "sdb", sol: 6, sol_refaire: "carrelage", murs: ["carrelage"], carrelage_m2: 18, plafond: "peinture", radiateurs: 1, sdb: true },
    { nom: "WC (rez)", type: "wc", sol: 2, wc: ["sp"] },
    { nom: "Chambre 1", type: "standard", sol: 14, murs: ["peinture"], murs_moi: true, chassis: 1, chassis_type: "pvc", radiateurs: 1 },
    { nom: "Chambre 2", type: "standard", sol: 11, murs: ["peinture"], murs_moi: true, chassis: 1, chassis_type: "pvc", radiateurs: 1 },
  ],
  structure: { i_to_1: 62, i_zi: 16, i_co: 1, i_pe: 1 },
};
let qPhoto = { maisonId: null, photos: [], fichiers: [], etape: "photos", lu: null, exemple: false, raison: "" };
/* photo réduite (2000 px au plus, JPEG) puis envoyée au serveur Valou, qui la fait lire par Claude ; la clé reste sur le serveur */
/* photo → JPEG réduit (2000 px) ; plusieurs méthodes, car certains téléphones (photos très grandes, format HEIF) en refusent une */
const lireBlob = b => new Promise((ok, ko) => { const fr = new FileReader(); fr.onload = () => ok(String(fr.result).split(",")[1]); fr.onerror = () => ko(fr.error); fr.readAsDataURL(b); });
async function imageDe(f) {
  try { return await createImageBitmap(f, { imageOrientation: "from-image" }); } catch (e) { /* on essaie autrement */ }
  const u = URL.createObjectURL(f);
  try { const im = new Image(); im.decoding = "async"; im.src = u; await im.decode(); return im; } finally { setTimeout(() => URL.revokeObjectURL(u), 1000); }
}
/* photos HEIF/HEIC (Samsung, iPhone) : le navigateur ne sait pas les lire → conversion en JPEG sur le téléphone, bibliothèque chargée seulement si besoin */
let heicPret = null;
function chargerHeic() {
  if (!heicPret) heicPret = new Promise((ok, ko) => { const sc = document.createElement("script"); sc.src = DEMO_DIR + "js/vendor/heic2any.min.js"; sc.onload = () => ok(window.heic2any); sc.onerror = () => { heicPret = null; ko(new Error("convertisseur HEIF non chargé")); }; document.head.appendChild(sc); });
  return heicPret;
}
async function heicEnJpeg(f) {
  const conv = await chargerHeic();
  const r = await conv({ blob: f, toType: "image/jpeg", quality: 0.9 });
  return Array.isArray(r) ? r[0] : r;
}
async function photoEnBase64(f, max = 2000, q = 0.85) {
  let img = null;
  try { img = await imageDe(f); } catch (e) { img = null; }
  if (!(img && (img.width || img.naturalWidth))) { // illisible tel quel : peut-être une photo HEIF
    try { img = await imageDe(await heicEnJpeg(f)); } catch (e) { img = null; }
  }
  if (img && (img.width || img.naturalWidth)) {
    const w = img.width || img.naturalWidth, h = img.height || img.naturalHeight, k = Math.min(1, max / Math.max(w, h));
    const c = document.createElement("canvas"); c.width = Math.round(w * k); c.height = Math.round(h * k);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    if (img.close) img.close();
    const b = await new Promise(r => c.toBlob(r, "image/jpeg", q));
    if (b && b.size) return { type: "image/jpeg", data: await lireBlob(b) };
  }
  /* dernier recours : la photo telle quelle, si son format et sa taille passent */
  if (/^image\/(jpeg|png|webp)$/.test(f.type) && f.size < 3300000) return { type: f.type, data: await lireBlob(f) };
  throw Object.assign(new Error(/hei[cf]/i.test(f.type + f.name)
    ? "photo au format HEIF/HEIC non lisible : réglez l'appareil photo en JPEG, ou faites une capture d'écran de la photo"
    : "la photo n'a pas pu être préparée (trop grande ?) : reprenez-la avec le bouton « Prendre une photo »"), { photo: true });
}
async function lireQuestionnaire(fichiers) {
  const cfg = await configServeur();
  if (!cfg) throw new Error("serveur non configuré");
  const h = { apikey: cfg.key, "Content-Type": "application/json" };
  if (!/^sb_/.test(cfg.key)) h.Authorization = "Bearer " + cfg.key;
  const photos = await Promise.all(fichiers.slice(0, 2).map(photoEnBase64));
  const ctl = new AbortController(), minuterie = setTimeout(() => ctl.abort(), 120000);
  try {
    const envoyer = () => fetch(cfg.url.replace(/\/$/, "") + "/functions/v1/lire-questionnaire", { method: "POST", headers: h, body: JSON.stringify({ photos }), signal: ctl.signal });
    let r;
    try { r = await envoyer(); } catch (e) {
      if (e.name === "AbortError") throw e;
      try { r = await envoyer(); } catch (e2) { // un second essai si la connexion a sauté
        if (e2.name === "AbortError") throw e2;
        throw new Error(navigator.onLine === false ? "pas de connexion internet" : "connexion au service de lecture coupée : vérifiez le réseau et réessayez");
      }
    }
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.lu) throw Object.assign(new Error(j.erreur || `service indisponible (${r.status})`), { serveur: true });
    return j.lu;
  } finally { clearTimeout(minuterie); }
}
/* réponses lues par le serveur → format de maisonDepuisQuestionnaire */
const TYPES_PAR_NOM = Object.fromEntries(PIECES_QUESTIONNAIRE.map(([n, t]) => [n.toLowerCase(), t]));
function depuisLecture(lu) {
  const M = lu.maison || {};
  const typeDe = nom => TYPES_PAR_NOM[(nom || "").toLowerCase()] || (/cuisine/i.test(nom) ? "cuisine" : /bain|douche/i.test(nom) ? "sdb" : /^wc/i.test(nom) ? "wc" : /garage/i.test(nom) ? "garage" : "standard");
  let pieces = (lu.pieces || []).map(p => ({ nom: p.nom, type: typeDe(p.nom), sol: p.sol_m2, sol_refaire: p.sol_a_refaire, murs: p.murs_a_refaire ? ["peinture"] : [], chassis: p.chassis, remarque: p.remarques || "" }));
  /* remarques courantes → travaux cochés (à vérifier) */
  const interp = [];
  pieces.forEach(p => {
    const r = (p.remarque || "").toLowerCase(), refaire = /(remplac|refaire|à refaire|neuve?|vétuste|vetuste|abîm|abim|vieill)/.test(r);
    if (p.type === "cuisine" && refaire && !/ouvert/.test(r)) { p.cuisine = true; interp.push(`${p.nom} : cuisine équipée à remplacer (cochée)`); }
    if (p.type === "sdb" && refaire) { p.sdb = true; interp.push(`${p.nom} : salle de bain à refaire (cochée)`); }
    if (/plafond/.test(r) && refaire) { p.plafond = "peinture"; interp.push(`${p.nom} : plafond à refaire (coché)`); }
    if (/(humid|moisi|salpêtre|salpetre|infiltr|champignon)/.test(r)) interp.push(`${p.nom} : humidité signalée, à faire vérifier (traitement non chiffré)`);
  });
  /* pièce « ouverte sur la cuisine » (remarque) : ses m² et ses travaux sont totalisés dans la cuisine */
  const cuis = pieces.find(p => p.type === "cuisine");
  if (cuis) {
    const ouvertes = pieces.filter(p => p !== cuis && /ouvert\w*\s+(sur|vers|avec)\s+(la\s+)?cuisine/i.test(p.remarque || ""));
    ouvertes.forEach(p => {
      cuis.sol = (+cuis.sol || 0) + (+p.sol || 0) || null;
      cuis.sol_refaire = cuis.sol_refaire || p.sol_refaire;
      cuis.murs = [...new Set([...(cuis.murs || []), ...(p.murs || [])])];
      cuis.chassis = (+cuis.chassis || 0) + (+p.chassis || 0) || null;
      cuis.remarque = [cuis.remarque, `${p.nom} ouvert sur la cuisine (${String(p.sol || 0).replace(".", ",")} m² ajoutés)`].filter(Boolean).join(" · ");
    });
    pieces = pieces.filter(p => !ouvertes.includes(p));
  }
  return {
    maison: { nom: M.adresse, commune: M.commune, prix: M.prix, annee: M.annee, surface: M.surface, etat: M.etat, unique: M.seule_habitation !== false, peb: M.peb, peb_conso: M.peb_conso, etages: M.etages, facades: M.facades, largeur: M.largeur, profondeur: M.profondeur },
    chauffage: { actuel: M.chauffage || "gaz", souhaite: "garder" }, chauffageLu: !!M.chauffage,
    pieces,
    structure: {},
    notes: "", // les remarques vont dans leur pièce (plus dans l'en-tête de la fiche)
    gros: lu.gros || [], rappels: lu.rappels || [], doutes: [...(lu.doutes || []), ...interp.map(t => "Interprété : " + t)],
  };
}
function ecranQuestionnairePhoto(m) {
  const nouvelle = false;
  if (qPhoto.maisonId !== m.id) qPhoto = { maisonId: m.id, photos: [], fichiers: [], etape: "photos", lu: null, exemple: false, raison: "" };
  const Q = qPhoto;
  let corps;
  if (Q.etape === "lecture") corps = `<section class="carte q-lecture"><div class="q-roue" aria-hidden="true"></div><b>Lecture du questionnaire…</b></section>`;
  else if (Q.etape === "resultat" && Q.lu) {
    const L = Q.lu, M = L;
    corps = `<section class="carte q-resultat">
      ${Q.exemple ? `<p class="alerte-mini">La lecture de votre photo n'a pas pu se faire${Q.raison ? ` (${esc(Q.raison)})` : ""}. Ces réponses viennent d'un <b>questionnaire d'exemple</b>.</p><p><button class="btn sec" data-action="q-lire">↻ Réessayer la lecture</button></p>` : `<p class="envoye">✓ Lu sur votre photo. Vérifiez avant de remplir la maison.</p>`}
      ${(L.doutes || []).length ? `<p class="alerte-mini">À vérifier : ${L.doutes.map(esc).join(" ; ")}</p>` : ""}
      <h2>Ce que Valou a lu</h2>
      <div class="recap">
        ${!Q.exemple && M.nom ? `<div><span>Adresse</span><b>${esc(M.nom)}${M.commune ? `, ${esc(M.commune)}` : ""}</b></div>` : ""}
        ${M.prix ? `<div><span>Prix</span><b>${euros(M.prix)}</b></div>` : ""}
        ${M.annee ? `<div><span>Année de construction</span><b>${M.annee}</b></div>` : ""}
        ${M.etages != null ? `<div><span>Étages</span><b>${M.etages ? `rez + ${M.etages}` : "plain-pied"}</b></div>` : ""}
        ${M.facades ? `<div><span>Façades</span><b>${M.facades}</b></div>` : ""}
        ${M.surface ? `<div><span>Surface habitable</span><b>${nombre(M.surface)} m²</b></div>` : ""}
        ${M.peb ? `<div><span>Label PEB</span><b>${pebBadge(M.peb)}</b></div>` : ""}
        <div><span>Chauffage existant</span><b>${esc((CHAUFFAGE_ACTUEL.find(c => c[0] === L.chauffage.actuel) || [, ""])[1])}</b></div>
      </div>
      <h3>${L.pieces.length} pièces</h3>
      <ul class="q-pieces">${L.pieces.map(pc => `<li><b>${esc(pc.nom)}</b> <span class="mu">${pc.sol ? `${String(pc.sol).replace(".", ",")} m² · ` : ""}${esc(resumePiece(pc) || "rien de prévu")}</span></li>`).join("")}</ul>
      ${L.travaux.length ? `<h3>Structure, toiture et équipements</h3>
      <ul class="q-pieces">${L.travaux.map(t => `<li><b>${esc(R.postes[t.k] ? R.postes[t.k].n : t.k)}</b> <span class="mu">${nombre(t.q ?? t.marches)} ${esc(R.postes[t.k] ? unitePoste(R.postes[t.k].u, t.k) : "")}</span></li>`).join("")}</ul>` : ""}
      ${(L.gros || []).length ? `<h3>Gros travaux cochés</h3><ul class="q-pieces">${L.gros.map(k => `<li><b>${esc(R.postes[k] ? R.postes[k].n : k)}</b> <span class="mu">quantité à compléter dans Technique</span></li>`).join("")}</ul>` : ""}
      ${L.description ? `<h3>Remarques</h3><p class="mu" style="white-space:pre-line">${esc(L.description)}</p>` : ""}
      
      <span class="actions-g"><button class="btn" data-action="q-appliquer">${nouvelle ? "✓ Créer la maison avec ces réponses" : "✓ Remplir la maison avec ces réponses"}</button><button class="btn lien" data-action="q-recommencer">Reprendre les photos</button></span>
    </section>`;
  } else corps = `<section class="carte q-photos">
      <h2>Photographiez la feuille</h2>
      <p class="mu">Feuille bien à plat et éclairée, une seule photo.</p>
      <div class="q-choix">
        <label class="btn ${Q.photos.length ? "sec" : ""} q-prendre">📷 ${Q.photos.length ? "Reprendre une photo" : "Prendre une photo"}<input type="file" accept="image/*" capture="environment" data-qphoto="camera" hidden></label>
        <label class="btn sec q-prendre">🖼️ Choisir dans la galerie<input type="file" accept="image/*" multiple data-qphoto="galerie" hidden></label>
      </div>
      <small class="mu">Déjà photographié ? Choisissez la photo dans la galerie de votre téléphone.</small>
      ${Q.photos.length ? `<div class="galerie mini">${Q.photos.map((u, i) => `<figure class="vignette"><img src="${u}" alt="Photo ${i + 1} du questionnaire"><figcaption><small>Photo ${i + 1}</small></figcaption></figure>`).join("")}</div>` : ""}
      <p><button class="btn" data-action="q-lire" ${Q.photos.length ? "" : "disabled"}>Lire le questionnaire →</button></p>
      <p class="mu petit-t">Pas encore de questionnaire ? <a href="#/questionnaire">📝 Le télécharger et l'imprimer</a> (une page A4).</p>
    </section>`;
  return `${entete("maisons")}<main class="etroit">
    ${nouvelle ? `<a href="#/" class="retour">← Mes maisons</a>` : `<a href="#/maison/${m.id}" class="retour">← ${esc(m.nom || "La maison")}</a>`}
    <h1>📝 ${nouvelle ? "Nouvelle maison depuis le questionnaire" : "Photo du questionnaire"}</h1>
    ${nouvelle && Q.etape === "photos" ? `` : ""}
    ${corps}
  </main>`;
}
/* fusionne les réponses lues dans la maison (sans rien effacer d'autre) */
/* ---------- partager (téléphone) ou copier (ordinateur) ---------- */
function bulleInfo(txt) {
  document.querySelector(".lex-bulle")?.remove();
  const d = document.createElement("div"); d.className = "lex-bulle"; d.setAttribute("role", "status"); d.textContent = txt;
  document.body.appendChild(d); setTimeout(() => d.remove(), 5000);
}
function partager(donnees, copie) {
  const texte = [donnees.text, donnees.url].filter(Boolean).join("\n");
  if (navigator.share) return navigator.share(donnees).catch(() => {});
  if (navigator.clipboard) return navigator.clipboard.writeText(texte).then(() => bulleInfo(copie), () => bulleInfo("Copie impossible ici : " + texte));
  bulleInfo("Copie impossible ici : " + texte);
}
const URL_QUESTIONNAIRE = () => new URL(DEMO_DIR + "questionnaire-visite.pdf", location.href).href;
function partagerQuestionnaire() {
  partager({ title: "Questionnaire de visite Valou", text: "Le questionnaire à imprimer et remplir pendant la visite :", url: URL_QUESTIONNAIRE() }, "Le lien du questionnaire est copié : envoyez-le-vous par message ou par e-mail.");
}
const boutonPartagerQ = (cls = "btn sec") => `<button type="button" class="${cls}" data-action="partager-q">📩 M'envoyer le questionnaire</button>`;
/* ---------- lexique : un mot technique touché → une explication en une phrase ---------- */
const LEXIQUE = [
  [/rampants?/i, "Les pans inclinés du toit, vus de l'intérieur : on isole sous la toiture, entre les chevrons."],
  [/sarking/i, "Isolation posée par l'extérieur, au-dessus de la charpente, quand on refait la couverture."],
  [/sous-toiture/i, "La membrane posée sous les tuiles : elle protège de l'eau et du vent."],
  [/zinguerie/i, "Les gouttières, descentes d'eau et pièces en zinc du toit."],
  [/plafonnage/i, "L'enduit au plâtre des murs ou du plafond, posé avant la peinture."],
  [/imprévus/i, "Une réserve de 10 à 15 % pour les mauvaises surprises découvertes pendant les travaux."],
  [/TVA/, "6 % pour la rénovation d'un logement de plus de 10 ans par un entrepreneur ; 21 % pour le matériel acheté soi-même."],
  [/droits d'enregistrement/i, "L'impôt payé à l'achat : 3 % en Wallonie pour votre seule habitation, sinon 12,5 %."],
  [/extrait de rôle/i, "Le document des impôts qui montre vos revenus de l'année : la banque le demande."],
  [/\bPEB\b/, "Le certificat de performance énergétique : de A++ (très économe) à G (très énergivore)."],
  [/Rénopack/, "Le prêt à taux zéro de la Wallonie pour rénover, avec une partie remboursée sous conditions."],
  [/\bapport\b/i, "L'argent que vous mettez vous-même : il paie d'abord les droits et le notaire."],
  [/\(ITE\)/, "Isolation thermique par l'extérieur des façades."],
];
function lx(texte) {
  let h = esc(texte);
  LEXIQUE.forEach(([re], i) => { h = h.replace(new RegExp(re.source, re.flags.includes("i") ? "i" : ""), m => `<span class="lex" data-lex="${i}" tabindex="0">${m}</span>`); });
  return h;
}
/* petit badge : ce bloc a été prérempli grâce à la photo du questionnaire */
const icQ = on => (on ? ` <span class="ic-q" title="Prérempli grâce à la photo du questionnaire">📝 questionnaire</span>` : "");
/* travaux cochés (questionnaire) dont la quantité n'est pas encore connue : pas comptés dans le vrai coût */
const nonChiffres = m => [...new Set(m.aCompleter || [])].filter(k => !ligneFixe(m, k)).map(k => (R.postes[k] ? R.postes[k].n : k));
function alerteNonChiffres(m) {
  const N = nonChiffres(m);
  return N.length ? `<p class="nc-alerte">⚠️ ${N.length} travau${N.length > 1 ? "x cochés" : " coché"} pas encore compté${N.length > 1 ? "s" : ""} (${esc(N.join(", "))}) : le vrai coût sera plus élevé. <button class="lien-o" data-action="onglet-m" data-o="travaux" data-ouvrir="tech-${m.id}">Les compléter ›</button></p>` : "";
}
function appliquerQuestionnaire(m, L) {
  const D = L.toitDim || {};
  m.depuisPhoto = { ...(m.depuisPhoto || {}), infos: true, dims: !!(D.larg || D.prof || L.facades || L.etages != null), chauffage: L.chauffageLu !== false, gros: !!(L.gros || []).length, rappels: !!(L.rappels || []).length };
  for (const k of ["annee", "surface", "peb", "pebConso", "etages", "facades", "commune"]) if ((m[k] == null || m[k] === "" || m[k] === 0) && L[k] != null && L[k] !== "") m[k] = L[k];
  if (!m.prix && L.prix && projetDe(m) === "achat") m.prix = L.prix;
  if (L.toitDim && (L.toitDim.larg || L.toitDim.prof)) m.toitDim = { ...L.toitDim, ...Object.fromEntries(Object.entries(m.toitDim || {}).filter(([, v]) => v)) };
  if (L.description) m.description = [m.description, L.description].filter(Boolean).join("\n");
  if ((L.rappels || []).length) m.rappels = { ...(m.rappels || {}), ...Object.fromEntries(L.rappels.map(k => [k, true])) };
  m.pieces = m.pieces || [];
  m.pieces.forEach((x, i) => { if (x.c == null) x.c = i; });
  L.pieces.forEach(p => {
    const ex = m.pieces.find(x => memeNom(x.nom, p.nom));
    if (ex) Object.assign(ex, { ...p, id: ex.id, c: ex.c, nom: ex.nom, depuisPhoto: true });
    else {
      const prises = new Set(m.pieces.map(x => x.c % COULEURS.length));
      const c = [...Array(COULEURS.length).keys()].find(i => !prises.has(i)) ?? m.pieces.length % COULEURS.length;
      m.pieces.push({ ...p, id: nouvelId(), c, depuisPhoto: true });
    }
  });
  m.travaux = m.travaux || [];
  L.travaux.forEach(t => {
    const ex = m.travaux.find(l => !l.pieceId && l.src !== "chauffage" && l.k === t.k);
    if (ex) Object.assign(ex, { q: t.q, marches: t.marches }); else m.travaux.push({ ...t, id: nouvelId() });
  });
  m.chauffage = { ...(m.chauffage || {}), ...(L.chauffageLu === false ? {} : { actuel: L.chauffage.actuel }), souhaite: (m.chauffage || {}).souhaite || L.chauffage.souhaite };
  appliquerChauffage(m);
  /* gros travaux cochés : remplis tout de suite quand la quantité est connue (dimensions), sinon à compléter dans Technique */
  const VERS_GROS = { i_cv_1: "couv", i_to_1: "isoT", i_fa_3: "isoF", i_fa_1: "crepi", i_pe: "porte" };
  m.aCompleter = [...new Set([...(m.aCompleter || []), ...(L.gros || [])])];
  /* tableau électrique coché : rangé dans Équipements > Électricité */
  if ((L.gros || []).includes("i_co")) { if (!ligneFixe(m, "i_co")) setFixe(m, "i_co", 1); m.aCompleter = m.aCompleter.filter(x => x !== "i_co"); }
  (L.gros || []).forEach(k => {
    const G = VERS_GROS[k] && grosTravaux(m).find(x => x[0] === VERS_GROS[k]);
    if (G && G[3]) { G[3].filter(([, q]) => q > 0).forEach(([kk, q]) => { if (!ligneFixe(m, kk)) setFixe(m, kk, q); }); m.aCompleter = m.aCompleter.filter(x => x !== k); }
  });
}


/* ---------- LE parcours d'une maison, en 5 étapes (une seule façon d'utiliser l'appli) ----------
   1. les infos connues avant la visite · 2. le questionnaire (imprimé, ou rempli dans l'appli) · 3. les photos pendant la visite
   4. la photo du questionnaire papier après la visite · 5. les données manquantes */
const vide = v => v == null || v === "" || v === 0;
function infosManquantes(m) {
  const achat = projetDe(m) === "achat";
  return [achat && vide(m.prix) && "prix", vide(m.commune) && "commune", vide(m.annee) && "année", vide(m.surface) && "surface", vide(m.etages) && m.etages !== 0 && "étages", vide(m.facades) && "façades", !m.peb && "label PEB"].filter(Boolean);
}
function donneesManquantes(m) {
  const L = [], P = m.pieces || [], D = m.toitDim || {};
  const im = infosManquantes(m);
  if (im.length) L.push(["Infos de la maison : " + im.join(", "), `data-action="etape-infos"`]);
  if (!P.length) L.push(["Aucune pièce : ajoutez les espaces", `data-action="onglet-m" data-o="travaux"`]);
  const sansSurf = P.filter(p => !p.sol && p.type !== "wc");
  if (sansSurf.length) L.push(["Surface au sol : " + sansSurf.map(p => p.nom).join(", "), `href="#/maison/${m.id}/piece/${sansSurf[0].id}"`]);
  const aChoisir = P.filter(p => (p.sOn || p.chOn || p.pOn) && !p.vu), dt = projetDe(m) === "achat" ? "/d" : "";
  if (aChoisir.length) L.push(["Choisir les matériaux (carrelage ou parquet, type de châssis…)", `href="#/maison/${m.id}/piece/${aChoisir[0].id}${dt}"`, aChoisir.map(p => `<a class="puce pv-puce" href="#/maison/${m.id}/piece/${p.id}${dt}">${esc(p.nom)} ›</a>`).join("")]);
  if (!(+D.larg > 0) || !(+D.prof > 0)) L.push(["Largeur et profondeur de la maison (pour le toit et les façades)", `data-action="onglet-m" data-o="travaux" data-ouvrir="tech-${m.id}" data-tp="dim"`]);
  if (!m.toiture) L.push(["Type de toiture", `data-action="onglet-m" data-o="travaux" data-ouvrir="tech-${m.id}" data-tp="toit"`]);
  const ac = (m.aCompleter || []).filter(k => !ligneFixe(m, k));
  if (ac.length) L.push(["Quantités des gros travaux cochés : " + ac.map(k => (R.postes[k] ? R.postes[k].n : k)).join(", "), `data-action="onglet-m" data-o="travaux" data-ouvrir="tech-${m.id}" data-tp="gros"`]);
  if (!(m.chauffage || {}).souhaiteOk && ((m.chauffage || {}).souhaite || "garder") === "garder") L.push(["Futur chauffage (garder l'actuel, gaz ou pompe à chaleur)", (projetDe(m) === "achat" ? `data-action="onglet-m" data-o="apres" data-tp="chsh"` : `data-action="onglet-m" data-o="travaux" data-ouvrir="tech-${m.id}" data-tp="chauf"`)]);
  return L;
}
function blocParcoursVisite(m, partie = "pendant") {
  /* onglet « Pendant la visite » : 1. les photos de la visite ; 2. la photo du questionnaire, qui devient « les infos connues à valider » */
  const im = infosManquantes(m), nPh = photosDe(m).length;
  const fait = [nPh > 0 && !!m.visiteFinie, !!m.questLu && !!m.infosOk];
  const courant = partie === "apres" ? (fait[1] ? -1 : 1) : (fait[0] ? -1 : 0);
  const idI = `infos-${m.id}`;
  const champ = (f, t, ph, txt) => `<label>${t}<input ${txt ? `data-ft="${f}" type="text"` : `data-f="${f}" type="number" inputmode="decimal" min="0"`} value="${esc(m[f] ?? "")}" placeholder="${ph}"></label>`;
  const etape = (i, titre, sous, corps) => `<li class="pv-e ${fait[i] ? "ok" : ""} ${i === courant ? "en-cours" : ""}" id="pv-${i + 1}">
      <div class="pv-tete"><span class="pv-n">${fait[i] ? "✓" : partie === "apres" ? 1 : i + 1}</span><div><b>${titre}</b><small class="mu">${sous}</small></div></div>
      <div class="pv-corps">${corps}</div></li>`;
  const infos = `<details class="pv-infos" data-ouvert="${idI}" ${ouverts.has(idI) || !m.infosOk ? "open" : ""}><summary>${m.infosOk ? "Voir ou modifier" : "Vérifier les infos lues sur la feuille"}</summary>
        <div class="champs pv-grille">
          ${projetDe(m) === "achat" ? champ("prix", "Prix demandé (€)", "ex. 245000") : ""}
          ${champ("commune", "Commune", "ex. Seraing", true)}
          ${champ("annee", "Année de construction", "ex. 1965")}
          ${champ("surface", "Surface habitable (m²)", "ex. 120")}
          <label>Nombre d'étages<select data-f="etages"><option value="" ${vide(m.etages) && m.etages !== 0 ? "selected" : ""}>À choisir</option>${ETAGES.map(([v]) => `<option value="${v}" ${!vide(m.etages) || m.etages === 0 ? (+m.etages === v ? "selected" : "") : ""}>${v ? `Rez + ${v}` : "Plain-pied"}</option>`).join("")}</select></label>
          <label>Nombre de façades<select data-f="facades"><option value="">?</option>${FACADES.map(([v]) => `<option value="${v}" ${+m.facades === v ? "selected" : ""}>${v} façades</option>`).join("")}</select></label>
          <label>Label PEB<select data-ft="peb"><option value="">Je ne sais pas</option>${LABELS_PEB.map(l => `<option ${m.peb === l ? "selected" : ""}>${l}</option>`).join("")}</select></label>
          <label>Chauffage existant<select data-mchf="actuel">${CHAUFFAGE_ACTUEL.map(([v, t]) => `<option value="${v}" ${(m.chauffage || {}).actuel === v ? "selected" : ""}>${esc(t)}</option>`).join("")}</select></label>
        </div>
        ${m.infosOk ? `<button class="btn lien" data-action="infos-ok" data-v="0">Modifier</button>` : `<button class="btn" data-action="infos-ok" data-v="1">✓ Valider les infos</button>`}</details>
        <p class="pv-refaire"><a class="btn lien" href="#/maison/${m.id}/questionnaire">📝 Reprendre la photo du questionnaire</a></p>`;
  const photoQ = `${nPh ? `<p class="pv-rappel">📷 ${nPh} photo${nPh > 1 ? "s" : ""} prise${nPh > 1 ? "s" : ""} : il reste la photo de la feuille du questionnaire.</p>` : ""}
        <p><a class="btn" href="#/maison/${m.id}/questionnaire">📝 Photo du questionnaire</a> ${boutonPartagerQ("btn lien")}</p>`;
  if (partie === "apres") return `<section class="carte parcours-v">
    <h2>${m.questLu ? "Le questionnaire" : "La photo du questionnaire"}</h2>
    <ol class="pv-liste">
      ${m.questLu
        ? etape(1, `Les infos connues à valider${icQ((m.depuisPhoto || {}).infos)}`, m.infosOk ? `Validé${im.length ? ` · à compléter plus tard : ${esc(im.join(", "))}` : ""}` : `Lues sur la photo du questionnaire${im.length ? ` · à compléter : ${esc(im.join(", "))}` : ""}`, infos)
        : etape(1, "Photographiez la feuille remplie", "Valou lit les infos, les pièces et les travaux. Vous avez tout rempli dans l'appli ? Passez directement aux espaces ci-dessous.", photoQ)}
    </ol>
  </section>`;
  return `<section class="carte parcours-v">
    <h2>Pendant la visite</h2>
    <ol class="pv-liste">
      ${etape(0, "Les photos de la visite", nPh ? `${nPh} photo${nPh > 1 ? "s" : ""}, rangées par pièce${m.visiteFinie ? " · visite terminée" : ""}` : "Pièce par pièce, avec le questionnaire au stylo ou directement dans l'appli", `<p>${boutonPhotosMaison(m)}</p>`)}
    </ol>
  </section>`;
}
/* onglet « Après la visite » : ce qui manque encore */
function blocApresVisite(m) {
  const DM = donneesManquantes(m);
  return `<section class="carte parcours-v apres-v ${DM.length ? "" : "ok"}">
    <h2>${DM.length ? `À compléter (${DM.length})` : "✓ Tout est complet"}</h2>
    ${DM.length ? `<ul class="pv-manque">${DM.map(([t, attr, puces]) => puces ? `<li><span class="pv-lien pv-sans">${esc(t)} :</span><span class="pv-puces">${puces}</span></li>` : `<li><${/^href/.test(attr) ? "a" : "button"} class="pv-lien" ${attr}>${esc(t)} ›</${/^href/.test(attr) ? "a" : "button"}></li>`).join("")}</ul>` : `<button class="btn" data-action="onglet-m" data-o="projet">Voir le Projet →</button>`}
  </section>`;
}
/* ---------- didacticiel bulle par bulle : à la première ouverture de chaque page, et avec le bouton « ❔ » ---------- */
const TUTOS = {
  accueil: [
    [".parcours", "Choisissez votre projet : acheter une maison, ou rénover la vôtre."],
    [".hero .btn", "Ajoutez la maison que vous visitez : son vrai coût s'affiche tout de suite."],
    [".grille", "Vos maisons. Touchez une carte pour l'ouvrir, ou 🗑 pour la supprimer."],
    [".barre-bas, .nav-haut", "Le menu : vos maisons, la comparaison, les artisans à contacter, et le reste dans « Plus »."],
  ],
  maison: [
    [".vc-mini", "Le chiffre clé : ce que la maison va vraiment vous coûter."],
    [".onglets-m", "3 onglets, dans l'ordre : Les travaux, Les artisans, Projet."],
    [".parcours-v", "Suivez les étapes : l'étape en cours est en orange, elle passe en vert une fois faite."],
    [".aide-btn", "Ce bouton relance ces explications quand vous voulez."],
  ],
  piece: [
    [".titre-piece", "La pièce et son budget, qui se met à jour à chaque case cochée."],
    ['[data-pc="sol"]', "Tapez la surface au sol : les murs (sol × 2,7) et le plafond sont calculés tout seuls."],
    [".poste, .carte-piece", "Cochez ce qui est à refaire : sol, murs, plafond, châssis. « Moi-même » enlève la main-d'œuvre."],
    [".piece-ecran .btn[href]", "Quand c'est fini, revenez à la maison."],
  ],
  technique: [
    ['section.carte:has(.toit-dim [data-tdim="larg"])', "Les mesures de la maison : largeur de la façade, profondeur, façades et étages. Valou calcule la surface des façades (3 m par étage)."],
    [".toits", "Touchez le schéma qui ressemble au toit : avec la pente, Valou calcule la surface du toit."],
    [".gros-t", "Le plus simple : touchez ce qui est à refaire. Valou remplit les postes avec les bonnes surfaces."],
    [".grp.fixe", "Le détail poste par poste, si vous voulez ajuster une quantité."],
  ],
  "contacts-liste": [
    [".grille, main .carte", "Choisissez la maison dont vous voulez envoyer le projet aux artisans."],
  ],
  contacts: [
    [".ct-panneau, .ct-projet", "Le projet de cette maison, métier par métier."],
    [".contact-ligne", "Une ligne par métier : « Projet » pour choisir ce que vous envoyez, « Artisans » pour en choisir jusqu'à 3."],
    [".negs", "Les négociants de la région, avec ce qu'ils vendent et leurs horaires."],
  ],
  dossier: [
    [".feuille", "Votre dossier complet pour la banque : coût total, financement, travaux poste par poste et devis."],
    [".dd-ecran, .feuille h2:last-of-type", "Point 4 : tapez le montant d'un devis reçu, il remplace l'estimation de son métier."],
    ['[data-action="envoyer-banque"]', "Envoyez le dossier à la banque, ou téléchargez-le en PDF."],
  ],
};
let tuto = null;
const pageTuto = () => {
  const h = location.hash;
  if (/^#\/maison\/\w+\/piece\//.test(h)) return "piece";
  if (/^#\/maison\/\w+$/.test(h)) return document.querySelector(".gros-t") ? "technique" : "maison";
  if (/^#\/contacts\/\w+/.test(h)) return "contacts";
  if (h === "#/contacts") return "contacts-liste";
  if (/^#\/dossier\//.test(h)) return "dossier";
  if (h === "" || h === "#/" || h === "#") return document.querySelector(".parcours") ? "accueil" : null;
  return null;
};
const tutosVus = () => { try { return JSON.parse(localStorage.getItem(cle("valou_tuto_vus")) || "{}"); } catch (e) { return {}; } };
function lancerTuto(page) {
  const etapes = (TUTOS[page] || []).filter(([sel]) => { const e = document.querySelector(sel); return e && e.getClientRects().length; });
  if (!etapes.length) return;
  try { localStorage.setItem(cle("valou_tuto_vus"), JSON.stringify({ ...tutosVus(), [page]: 1 })); } catch (e) {}
  tuto = { page, etapes, i: 0 };
  dessinerTuto(true);
}
function fermerTuto() { tuto = null; document.getElementById("tuto")?.remove(); }
function dessinerTuto(defiler) {
  document.getElementById("tuto")?.remove();
  if (!tuto) return;
  const [sel, texte] = tuto.etapes[tuto.i], e = document.querySelector(sel);
  if (!e) { fermerTuto(); return; }
  if (defiler) e.scrollIntoView({ block: "center" });
  const r = e.getBoundingClientRect(), m = 6, W = innerWidth, Hh = innerHeight;
  const d = document.createElement("div");
  d.id = "tuto";
  const dernier = tuto.i === tuto.etapes.length - 1;
  d.innerHTML = `<div class="tuto-trou" style="left:${Math.max(4, r.left - m)}px;top:${r.top - m}px;width:${Math.min(W - 8, r.width + 2 * m)}px;height:${r.height + 2 * m}px"></div>
    <div class="tuto-bulle" role="dialog" aria-live="polite"><p>${esc(texte)}</p>
      <div class="tuto-pied"><small>${tuto.i + 1} / ${tuto.etapes.length}</small><span><button class="btn lien" data-tuto="passer">Passer</button><button class="btn petit-btn" data-tuto="suivant">${dernier ? "Terminer" : "Suivant →"}</button></span></div></div>`;
  document.body.appendChild(d);
  const bulle = d.querySelector(".tuto-bulle"), bh = bulle.offsetHeight, bw = bulle.offsetWidth;
  const enBas = r.bottom + m + 12 + bh < Hh - 70 || r.top - m - 12 - bh < 60;
  bulle.style.top = `${enBas ? Math.min(Hh - bh - 8, r.bottom + m + 12) : Math.max(8, r.top - m - 12 - bh)}px`;
  bulle.style.left = `${Math.min(Math.max(8, r.left + r.width / 2 - bw / 2), W - bw - 8)}px`;
  bulle.classList.add(enBas ? "dessous" : "dessus");
  d.querySelector('[data-tuto="suivant"]').focus();
}
document.addEventListener("click", e => {
  const t = e.target.closest("[data-tuto]");
  if (!t || !tuto) return;
  if (t.dataset.tuto === "passer" || tuto.i >= tuto.etapes.length - 1) fermerTuto();
  else { tuto.i++; dessinerTuto(true); }
});
addEventListener("resize", () => tuto && dessinerTuto(false));
addEventListener("scroll", () => tuto && dessinerTuto(false), { passive: true });
document.addEventListener("keydown", e => { if (e.key === "Escape" && tuto) fermerTuto(); });
/* lexique : toucher un mot souligné affiche son explication */
document.addEventListener("click", e => {
  const x = e.target.closest && e.target.closest("[data-lex]");
  if (!x) return;
  e.preventDefault(); e.stopPropagation();
  document.querySelector(".lex-bulle")?.remove();
  const d = document.createElement("div"); d.className = "lex-bulle"; d.setAttribute("role", "status");
  d.innerHTML = `<b>${esc(x.textContent)}</b> : ${esc(LEXIQUE[+x.dataset.lex][1])}`;
  document.body.appendChild(d); setTimeout(() => d.remove(), 6000);
}, true);
document.addEventListener("keydown", e => { if (e.key === "Enter" && e.target.matches && e.target.matches("[data-offre-saisie]")) { e.preventDefault(); document.querySelector('[data-action="offre-ok"]')?.click(); } });
/* après chaque écran : première visite de la page → didacticiel (pas pendant les tests automatiques) */
function chargerLeaflet() {
  if (window.L) return Promise.resolve(window.L);
  if (chargerLeaflet.p) return chargerLeaflet.p;
  const css = document.createElement("link"); css.rel = "stylesheet"; css.href = "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css"; document.head.append(css);
  return (chargerLeaflet.p = new Promise((ok, ko) => { const sc = document.createElement("script"); sc.src = "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js"; sc.onload = () => ok(window.L); sc.onerror = ko; document.head.append(sc); }));
}
function initCarte() {
  const el = document.getElementById("an-map"); if (!el || el.dataset.ok) return;
  el.dataset.ok = "1";
  chargerLeaflet().then(L => {
    if (!document.body.contains(el)) return;
    el.innerHTML = "";
    /* sur téléphone, un doigt fait défiler la page (pas la carte) ; deux doigts pour zoomer */
    const map = L.map(el, { scrollWheelZoom: false, dragging: !L.Browser.mobile, tap: !L.Browser.mobile });
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 18, attribution: "© OpenStreetMap" }).addTo(map);
    const pts = [];
    annoncesFiltrees().filter(a => a.pos).forEach(a => {
      const ic = L.divIcon({ className: "", html: `<span class="an-pin ${a.boost ? "or" : ""}">${nombre(Math.round(a.p / 1000))} k€</span>`, iconSize: null });
      L.marker(a.pos, { icon: ic }).addTo(map).bindPopup(`<a class="an-pop" href="#/annonce/${a.id}"><img src="${a.photo}" alt=""><b>${euros(a.p)}</b><span>${esc(a.t)}</span><small>${esc(a.co)} · ${a.m2} m² · ${a.ch} ch.</small><u>Voir l'annonce</u></a>`);
      pts.push(a.pos);
    });
    if (pts.length > 1) map.fitBounds(pts, { padding: [30, 30] }); else map.setView(pts[0] || [50.6, 5.55], pts.length ? 14 : 10);
  }).catch(() => { el.innerHTML = `<p class="mu">La carte n'a pas pu se charger. Vérifiez votre connexion, ou choisissez « En liste ».</p>`; });
}
let carT = null;
function initCarrousel() {
  const c = document.getElementById("an-car"); clearInterval(carT);
  if (!c) return;
  let pause = false;
  ["pointerenter", "pointerdown", "focusin"].forEach(ev => c.addEventListener(ev, () => (pause = true)));
  c.addEventListener("pointerleave", () => (pause = false));
  carT = setInterval(() => { if (pause || document.hidden || !document.body.contains(c)) return; const fin = c.scrollLeft + c.clientWidth >= c.scrollWidth - 5; c.scrollTo({ left: fin ? 0 : c.scrollLeft + c.clientWidth, behavior: "smooth" }); }, 4500);
}
function apresAffichage() {
  initCarte(); initCarrousel(); init3D();
  const p = pageTuto();
  if (tuto && tuto.page !== p) fermerTuto();
  else if (tuto) dessinerTuto(false);
  if (!tuto && p && !tutosVus()[p] && !navigator.webdriver) setTimeout(() => { if (!tuto && pageTuto() === p) lancerTuto(p); }, 500);
}

/* ---------- confirmation avant de supprimer une maison ---------- */
let aSupprimer = null;
function fenetreSuppression() {
  const x = aSupprimer && trouver(aSupprimer);
  if (!x) return "";
  const nP = (x.pieces || []).length, nF = photosDe(x).length;
  return `<div class="conf-fond" data-action="suppr-annuler"></div>
  <div class="conf" role="alertdialog" aria-modal="true" aria-labelledby="conf-t">
    <h2 id="conf-t">Supprimer « ${esc(x.nom || "cette maison")} » ?</h2>
    <p class="mu">${nP || nF ? `Ses ${[nP && `${nP} pièce${nP > 1 ? "s" : ""}`, nF && `${nF} photo${nF > 1 ? "s" : ""}`].filter(Boolean).join(" et ")} et tout son budget seront effacés de ce téléphone.` : "Toutes ses informations seront effacées de ce téléphone."} On ne peut pas revenir en arrière.</p>
    
    <div class="conf-boutons"><button class="btn sec" data-action="suppr-annuler">Annuler</button><button class="btn conf-ok" data-action="suppr-ok">🗑 Supprimer</button></div>
  </div>`;
}

/* ---------- profil d'un artisan (fictif) ---------- */
function ecranArtisan(id) {
  const a = artisanParId(id), x = a && METIERS.find(y => y.id === a.metier);
  if (!a) return `${entete("contacts")}<main class="etroit"><a href="#/contacts" class="retour">← Contacter</a><div class="carte vide"><p>Artisan introuvable.</p></div></main>`;
  const retour = history.length > 1 ? `<a href="javascript:history.back()" class="retour">← Retour</a>` : `<a href="#/contacts" class="retour">← Contacter</a>`;
  return `${entete("contacts")}<main class="etroit">
    ${retour}
    <article class="carte profil-art">
      <div class="pa-tete"><span class="pa-ico">${{ macon: "🧱", carreleur: "◼️", peintre: "🎨", plafonneur: "📐", electricien: "💡", chauffagiste: "🔥", menuisier: "🪚", couvreur: "🏠" }[a.metier] || "🔨"}</span>
        <div><h1>${esc(a.nom)}</h1><p class="mu">${esc(x ? x.t : "Entreprise générale")} · ${esc(a.lieu)}, à ${a.km} km</p><span class="badge b-exemple">Exemple fictif</span>${a.tarifs ? ` <span class="badge b-reference">Tarifs partagés avec Valou</span>` : ""}</div></div>
      <p>${esc(a.desc)}</p>
      <h2>Spécialités</h2>
      <ul class="pa-spe">${a.spe.map(t => `<li>${esc(t)}</li>`).join("")}</ul>
      <h2>Contact</h2>
      <div class="recap">
        <div><span>Téléphone</span><b>${esc(a.tel)}</b></div>
        <div><span>E-mail</span><b>${esc(a.email)}</b></div>
        <div><span>Horaires</span><b>${esc(a.horaires)}</b></div>
        <div><span>Zone</span><b>${esc(a.lieu)} et environs (20 km)</b></div>
      </div>
      <p class="mu petit-t">Pour lui envoyer votre projet, passez par « Contacter », métier « ${esc(x ? x.t : "Entreprise générale")} ».</p>
    </article>
  </main>`;
}

/* ---------- routeur ---------- */
function afficher() {
  let brut = location.hash.replace(/^#/, "");
  if (brut === "essai") brut = "/essai"; // lien court hoono.be/demo/#essai
  if (brut === "/essai") changerMode(true);
  /* liens du présentateur : ils quittent la version d'essai sur ce téléphone (#/demo = démo complète, sans remise à zéro) */
  if (brut === "demo" || brut === "/demo" || brut === "/demo-artisan" || brut === "/demo-negociant") changerMode(false);
  if (brut === "demo" || brut === "/demo") brut = "/bienvenue";
  let h = brut === "" ? "/" : brut;
  if (h === "/annonces") { choisirParcours("achat"); h = "/"; allerA = "annonces"; } // première ouverture : la page d'intro (ou l'accueil de l'essai)
  /* version d'essai : les pages pour les professionnels et l'intro de la présentation ramènent à l'accueil de l'essai */
  if (essai && /^\/(pro|moteur|feuille-de-route|demo-|bienvenue|plus)/.test(h)) h = "/essai";
  if (h === "/presentation" && R) { preparerPresentation(true); return; }
  /* garder ouverts les groupes et réglages ouverts à l'écran (même si l'événement « toggle » n'est pas encore arrivé) */
  document.querySelectorAll("details[data-ouvert]").forEach(d => (d.open ? ouverts.add(d.dataset.ouvert) : ouverts.delete(d.dataset.ouvert)));
  const y = window.scrollY, meme = afficher.dernier === h;
  let html;
  const m3 = h.match(/^\/maison\/(\w+)\/3d/), mm = h.match(/^\/maison\/(\w+)/), md = h.match(/^\/dossier\/(\w+)/), mp = h.match(/^\/maison\/(\w+)\/piece\/(\w+)/), mph = h.match(/^\/maison\/(\w+)\/photos/), mqp = h.match(/^\/maison\/(\w+)\/questionnaire/);
  const ma = h.match(/^\/annonce\/(\d+)/), an = ma && ANNONCES.find(x => x.id === +ma[1]);
  if (!VIS) VIS = lire("valou_visites", {});
  if (!PI) PI = lire("valou_pasinteresse", {});
  /* l'ancienne 3D est remplacée par le module Plan & travaux */
  /* Valou reste simple : plus de plan ni de 3D (la 3D vit à part, sur hoono.be/3d/) */
  if (m3 && trouver(m3[1])) { location.replace(`#/maison/${m3[1]}`); return; }
  /* retour du module Plan & travaux : chaque plan a son adresse dans Je rénove (créée au besoin) */
  if (/^\/plan\//.test(h)) { location.replace("#/"); return; }
  if (h === "/renover") { choisirParcours("renovation"); location.replace("#/"); return; }
  if (an) html = ecranAnnonce(an);
  else if (h === "/bienvenue") html = ecranIntro();
  else if (h === "/essai") html = ecranEssai();
  else if (h === "/plus") html = ecranPlus();
  else if (h.startsWith("/artisan/")) html = ecranArtisan(h.split("/")[2]);
  else if (h === "/avis") html = ecranAvis();
  else if (h === "/ajouter") html = ecranAjouter();
  else if (h === "/comparer") html = ecranComparer();
  else if (h === "/contacts" || h.startsWith("/contacts/")) html = ecranContacts((h.split("/")[2] || "").split("#")[0]);
  else if (h === "/questionnaire") html = ecranQuestionnaire({ R, entete });
  else if (h.startsWith("/pro")) html = ecranPro({ R, maisons, entete, tarifs, prixNeg, negFiche, annonce, artFiche, chantiers: chantiersPro, tdbSel, lien3D: lien3DPro, avecPlan: m => !!planPourMaison(m), plansSeuls, photos: m => photosDe(m), retours: retoursAgence }, h.split("/")[2] || "", h.includes("/tarifs") && metier === "general" ? "carreleur" : metier);
  else if (h === "/demo-artisan" || h === "/demo-negociant") html = ecranDemoPro({ entete, maisonDemo: maisons.find(m => m.demo) }, h === "/demo-negociant" ? "negociant" : "artisan");
  else if (h === "/moteur") html = ecranMoteur({ R, entete, sim, tarifs });
  else if (h === "/feuille-de-route") html = ecranFeuille({ entete });
  else if (md && trouver(md[1])) html = ecranDossier(trouver(md[1]));
  else if (mph && trouver(mph[1])) html = ecranPhotos(trouver(mph[1]));
  else if (m3 && trouver(m3[1])) html = ecran3D(trouver(m3[1]));
  else if (mqp && trouver(mqp[1])) html = ecranQuestionnairePhoto(trouver(mqp[1]));
  else if (mp && trouver(mp[1]) && (trouver(mp[1]).pieces || []).some(p => p.id === mp[2])) html = ecranPiece(trouver(mp[1]), trouver(mp[1]).pieces.find(p => p.id === mp[2]));
  else if (mm && trouver(mm[1])) html = ecranMaison(trouver(mm[1]));
  else html = ecranAccueil();
  if (!mph && camera.flux && !rafale.cible) fermerCamera(); // on quitte l'écran photos : la caméra s'éteint
  $app.innerHTML = html + fenetreSuppression();
  if (document.getElementById("viseur")) ouvrirCamera();
  afficher.dernier = h;
  window.scrollTo(0, meme ? y : 0);
  if (allerA) { const cible = document.getElementById(allerA); allerA = null; if (cible) cible.scrollIntoView({ block: "start" }); }
  apresAffichage();
  if (/\/contacts\/\w+#devis$/.test(location.hash)) document.querySelector(".devis-recus, .contact-ligne")?.scrollIntoView({ block: "start" });
}

/* ---------- interactions ---------- */

const maisonCourante = () => {
  const mm = location.hash.match(/^#\/(?:maison|dossier|contacts)\/(\w+)/);
  return mm && trouver(mm[1]);
};

document.addEventListener("click", e => {
  const el = e.target.closest("[data-action]");
  if (!el) return;
  const a = el.dataset.action, m = maisonCourante();
  if (a === "choix-plans" && m) { choixPlansOuverts.add(m.id); afficher(); return; }
  if (a === "adresse-depuis-plan") { adresseDepuisPlan(el.dataset.p); return; }
  if (a === "relier-plan" && m) {
    const L = lirePlans3D(), P = L.find(x => x.id === el.dataset.p);
    if (!P) return;
    /* le plan choisi devient celui de cette maison ; un plan vide créé avant pour elle est détaché (pas supprimé) */
    L.forEach(x => { if (x.maisonId === m.id && x.id !== P.id) delete x.maisonId; });
    P.maisonId = m.id; P.touche = true; P.modifie = Date.now();
    try { localStorage.setItem(CLE_PLANS, JSON.stringify(L)); } catch (e) {}
    choixPlansOuverts.delete(m.id);
    afficher(); return;
  }
  if (a === "imprimer") {
    /* le questionnaire s'imprime en A4 à l'horizontale, sans réduction (le dossier pour la banque reste en portrait) */
    let st = null;
    if (document.querySelector(".questionnaire")) { st = document.createElement("style"); st.textContent = "@page { size: A4 landscape; margin: 8mm; }"; document.head.appendChild(st); }
    window.print();
    if (st) setTimeout(() => st.remove(), 1000);
  }
  if (a === "envoi-ouvrir" && m) { envoiOuvert = m.id; afficher(); }
  if (a === "ct-ouvrir" && m) { const c = m.id + ":" + el.dataset.metier; ctOuvert[c] = ctOuvert[c] === el.dataset.v ? null : el.dataset.v; afficher(); }
  if (a === "envoi-metier" && m) {
    const id = el.dataset.metier, choisis = (m.artisansChoisis || {})[id] || [], x = METIERS.find(y => y.id === id);
    const exclues = new Set((m.partiesExclues || {})[id] || []), parts = partiesMetier(m, calculerBudget(R, m), x).map(q => q.cle).filter(c => !exclues.has(c));
    if (!choisis.length || !parts.length) return;
    m.envoi = m.envoi || { date: Date.now(), metiers: [] };
    if (!m.envoi.metiers.includes(id)) m.envoi.metiers.push(id);
    m.envoiMetier = { ...(m.envoiMetier || {}), [id]: { date: Date.now(), artisans: choisis, parts } };
    sauver(); afficher();
  }
  if (a === "envoi-annuler") { envoiOuvert = null; afficher(); }
  if (a === "envoi-ok" && m) {
    const ids = [...document.querySelectorAll("[data-envoi-metier]")].filter(x => x.checked).map(x => x.dataset.envoiMetier);
    if (!ids.length) return;
    m.envoi = { date: Date.now(), metiers: ids }; envoiOuvert = null; sauver(); afficher();
  }
  if (a === "envoyer-banque") {
    const nD = m ? docsDe(m).length : 0;
    document.getElementById("envoi").innerHTML = `<p class="alerte ok">✓ Dossier envoyé à votre banque${nD ? `, avec ${nD} document${nD > 1 ? "s" : ""}` : ""}.</p>`;
  }
  if (el.dataset.simN != null) { sim.n = +el.dataset.simN; afficher(); }
  if (a === "chantier-ajouter" || a === "chantier-retirer") {
    const c = el.closest(".demande").dataset.cle;
    if (a === "chantier-ajouter") chantiersPro[c] = chantiersPro[c] || {}; else delete chantiersPro[c];
    tdbSel = c; sauverChantiers();
    afficher(); return;
  }
  if (a === "tdb-voir") {
    tdbSel = el.dataset.cle; afficher();
    const d = document.getElementById("tdb-detail");
    if (d && innerWidth < 900) d.scrollIntoView({ behavior: "smooth", block: "start" });
    return;
  }
  if (a === "pro-ok") {
    el.closest(".d-act").outerHTML = `<span class="d-act d-devis"><label>Montant de votre devis, TVA comprise<span class="saisie"><input type="number" min="0" step="any" inputmode="decimal" class="d-devis-m" placeholder="ex. 4800"><i>€</i></span></label>
      <label>Délai ou remarque <small class="mu">(facultatif)</small><input class="d-devis-n" placeholder="ex. disponible en mars, carrelage fourni"></label>
      <span class="actions-g"><button class="btn" data-action="pro-devis-envoyer">📩 Envoyer le devis</button><button class="btn lien" data-action="pro-devis-annuler">Annuler</button></span></span>`;
    document.querySelector(".d-devis-m")?.focus();
    return;
  }
  if (a === "pro-devis-annuler") { afficher(); return; }
  if (a === "pro-devis-envoyer") {
    const carte = el.closest(".demande"), mm = trouver(carte.dataset.maison || ""), met = carte.dataset.metier;
    const champ = carte.querySelector(".d-devis-m"), montant = +(champ.value || 0), note = (carte.querySelector(".d-devis-n").value || "").trim();
    if (!(montant > 0)) { champ.focus(); return; }
    if (mm && met) {
      mm.reponses = (mm.reponses || []).filter(r => r.metier !== met);
      mm.reponses.push({ metier: met, type: "devis", montant: Math.round(montant * 100) / 100, note, artisanId: `${met}-1`, date: Date.now() });
      sauver();
    }
    carte.querySelector(".d-act").outerHTML = `<span class="d-act ok">✓ Devis de ${euros(montant)} envoyé : le client le reçoit dans « Contacter » (📩 Devis reçus).</span>`;
    if (carte.classList.contains("tdb-detail")) setTimeout(afficher, 1500); // la demande prend la couleur « Devis envoyé »
    return;
  }
  if (a === "pro-non" || a === "pro-visite") {
    const carte = el.closest(".demande");
    const mm = trouver(carte.dataset.maison || "");
    if (mm && carte.dataset.metier) {
      mm.reponses = (mm.reponses || []).filter(r => r.metier !== carte.dataset.metier);
      mm.reponses.push({ metier: carte.dataset.metier, type: a === "pro-visite" ? "visite" : "non", artisanId: `${carte.dataset.metier}-1`, date: Date.now() });
      sauver();
    }
    carte.querySelector(".d-act").outerHTML = a === "pro-visite"
        ? `<span class="d-act ok">✓ Le client est prévenu : il recevra votre proposition de visite et choisira un moment.</span>`
        : `<span class="d-act mu">Demande transmise à un autre artisan.</span>`;
    if (carte.classList.contains("tdb-detail")) setTimeout(afficher, 1500); // la demande prend la couleur de son statut
  }
  if (a === "exemple") { const x = chargerDemo(); if (x) location.hash = `#/maison/${x.id}`; }
  if (a === "presentation") preparerPresentation();
  if (a === "q-lire" && qPhoto.photos.length) {
    qPhoto.etape = "lecture"; afficher();
    const fin = (lu, exemple, raison = "") => { qPhoto.lu = lu; qPhoto.exemple = exemple; qPhoto.raison = raison; qPhoto.etape = "resultat"; afficher(); };
    lireQuestionnaire(qPhoto.fichiers)
      .then(lu => { if (lu.lisible === false) throw new Error("la photo ne ressemble pas au questionnaire Valou, ou est illisible"); const r = depuisLecture(lu); const mq = maisonDepuisQuestionnaire(r, nouvelId); fin({ ...mq, chauffageLu: r.chauffageLu, gros: r.gros, rappels: r.rappels, doutes: r.doutes }, false); })
      .catch(e => fin(maisonDepuisQuestionnaire(QUESTIONNAIRE_EXEMPLE, nouvelId), true,
        e && e.serveur ? e.message : e && e.name === "AbortError" ? "la lecture a pris trop de temps" : e && (e.photo || /configuré|ressemble|connexion/.test(e.message)) ? e.message : `erreur inattendue : ${(e && e.message) || "inconnue"}`));
    return;
  }
  if (a === "q-recommencer") { qPhoto.photos.forEach(u => URL.revokeObjectURL(u)); qPhoto = { maisonId: qPhoto.maisonId, photos: [], fichiers: [], etape: "photos", lu: null, exemple: false, raison: "" }; afficher(); }
  if (a === "q-appliquer") {
    const mq = trouver(qPhoto.maisonId);
    if (mq && qPhoto.lu) { appliquerQuestionnaire(mq, qPhoto.lu); mq.questFait = true; mq.questLu = true; mq.infosOk = false; sauver(); ongletsM[mq.id] = "travaux"; ouverts.add("infos-" + mq.id); allerA = "pv-2"; qPhoto.photos.forEach(u => URL.revokeObjectURL(u)); qPhoto = { maisonId: null, photos: [], fichiers: [], etape: "photos", lu: null, exemple: false, raison: "" }; location.hash = `#/maison/${mq.id}`; }
  }
  if (a === "parcours") { choisirParcours(el.dataset.p); afficher(); }
  if (a === "tuto") { const p = pageTuto(); if (p) lancerTuto(p); else { const b = document.createElement("div"); b.className = "tuto-rien"; b.textContent = "Pas de didacticiel pour cette page."; document.body.appendChild(b); setTimeout(() => b.remove(), 2200); } }
  if (a === "toit-q") { const i = document.querySelector(`[data-mq="${el.dataset.k}"]`); if (i) { i.value = el.dataset.q; i.dispatchEvent(new Event("change", { bubbles: true })); } }
  if (a === "doc-suppr" && m) { supprimerDoc(el.dataset.id).catch(() => {}); const L = docsCache[m.id] || [], d = L.find(x => x.id === el.dataset.id); if (d) URL.revokeObjectURL(d.url); docsCache[m.id] = L.filter(x => x.id !== el.dataset.id); afficher(); }
  if (a === "offre-ok" && m) { const i = document.querySelector("[data-offre-saisie]"), v = i ? +i.value : 0; m.offre = v > 0 ? v : null; sauver(); afficher(); document.querySelector(".sim-cmp")?.scrollIntoView({ block: "center" }); }
  if (a === "offre-retirer" && m) { m.offre = null; sauver(); afficher(); }
  if (a === "pro-cat") { const mm = location.hash.match(/^#\/contacts\/(\w+)/); if (mm) proCat[mm[1]] = el.dataset.k; afficher(); return; }
  if (a === "pro-contact") {
    const cb = el.dataset.cible;
    if (cb === "vente") { vente.contacts = { ...(vente.contacts || {}), [el.dataset.k]: Date.now() }; ecrire("valou_vente", vente); }
    else { const x = trouver(cb); if (!x) return; x.contactsPros = { ...(x.contactsPros || {}), [el.dataset.k]: Date.now() }; sauver(); }
    afficher(); return;
  }
  if (a === "equip-g" && m) { equipG[m.id] = el.dataset.g; afficher(); return; }
  if (a === "pj-ouvrir" && m) { pjOuvert[m.id] = pjOuvert[m.id] === el.dataset.k ? null : el.dataset.k; afficher(); document.getElementById("pj-" + el.dataset.k)?.scrollIntoView({ block: "start", behavior: "smooth" }); return; }
  if (a === "pj-ok" && m) { if (el.dataset.v === "1") pjOuvert[m.id] = null; m.projetOk = { ...(m.projetOk || {}), [el.dataset.k]: el.dataset.v === "1" }; sauver(); afficher(); const nx = document.querySelector(".pj-bloc:not(.ok)"); if (el.dataset.v === "1" && nx) nx.scrollIntoView({ block: "start" }); else document.getElementById("pj-" + el.dataset.k)?.scrollIntoView({ block: "start" }); }
  if (a === "infos-ok" && m) { m.infosOk = el.dataset.v === "1"; if (m.infosOk) ouverts.delete("infos-" + m.id); else ouverts.add("infos-" + m.id); sauver(); afficher(); }
  if (a === "etape-infos" && m) { ouverts.add("infos-" + m.id); ongletsM[m.id] = "travaux"; afficher(); document.getElementById("pv-2")?.scrollIntoView({ block: "start" }); }
  if (a === "quest-papier" && m) { m.questImprime = true; sauver(); }
  if (a === "rafale-piece" && m) { const pc = (m.pieces || []).find(x => x.id === el.dataset.id); if (pc) ouvrirRafale(ciblePieceMaison(m, pc)); return; }
  if (a === "rafale-vente") { capterVente(); ecrire("valou_vente", vente); const x = (vente.pieces || []).find(y => y.id === el.dataset.id); if (x) ouvrirRafale(ciblePieceVente(x)); return; }
  if (a === "rf-declic") { declicRafale(); return; }
  if (a === "rf-suivante") { rafaleSuivante(); return; }
  if (a === "rf-fin") { fermerRafale(); return; }
  if (a === "rf-annuler-nom") { dessinerRafale(); return; }
  if (a === "rf-creer") {
    let nom = (document.getElementById("rf-np") || {}).value;
    if (nom === "__autre") nom = (prompt("Nom de la pièce") || "").trim();
    if (!nom || !rafale.cible) return;
    Object.assign(rafale.cible, rafale.cible.creer(nom)); dessinerRafale(); return;
  }
  if (a === "vente-nom-piece") { capterVente(); vtEdit = "__nom"; afficher(); return; }
  if (a === "vente-annuler-nom") { capterVente(); vtEdit = null; afficher(); return; }
  if (a === "vente-ajout-piece") {
    capterVente();
    let nom = (document.getElementById("vt-np") || {}).value;
    if (nom === "__autre") nom = (prompt("Nom de la pièce") || "").trim();
    if (!nom) return;
    const x = { id: nouvelId(), nom, m2: null, sol: "", murs: "", plafond: "", chassis: "", note: "" };
    vente.pieces = [...(vente.pieces || []), x]; vtEdit = x.id;
    if (vente.pieces.length === 1) vente.joindre = "on";
    ecrire("valou_vente", vente); afficher(); return;
  }
  if (a === "vente-valider-piece") { capterVente(); vtEdit = null; ecrire("valou_vente", vente); afficher(); return; }
  if (a === "vente-ouvrir-piece") { capterVente(); vtEdit = el.dataset.id; afficher(); return; }
  if (a === "vente-suppr-piece") {
    if (!confirm("Supprimer cette pièce ?")) return;
    capterVente(); const id = el.dataset.id;
    vente.pieces = (vente.pieces || []).filter(x => x.id !== id); if (vtEdit === id) vtEdit = null;
    photosDe(VM).filter(ph => ph.nomPiece === id).forEach(ph => supprimerPhoto(ph.id));
    ecrire("valou_vente", vente); setTimeout(() => rechargerPhotos(VM), 200); afficher(); return;
  }
  if (a === "vente-suppr-photo") { if (confirm("Supprimer cette photo ?")) { capterVente(); supprimerPhoto(el.dataset.id).then(() => rechargerPhotos(VM)); } return; }
  if (a === "vente-modifier") { vente.envoi = null; ecrire("valou_vente", vente); afficher(); return; }
  if (a === "vente-vrai-cout") {
    const v = vente, exist = maisons.find(x => x.venteId === "vente");
    if (exist) { choisirParcours("achat"); location.hash = `#/maison/${exist.id}`; return; }
    choisirParcours("achat");
    const nm = creerMaison({ ...brouillonVide(), projet: "achat", nom: v.nom, commune: v.commune, prix: +v.prix || 0, annee: +v.annee || null, surface: +v.surface || 0, etages: v.type === "appartement" ? 0 : 1, etat: v.etat, peb: v.peb || null, uniqueHabitation: true });
    nm.venteId = "vente"; sauver(); location.hash = `#/maison/${nm.id}`; return;
  }
  if (a === "annonce-calc" || a === "annonce-visite") { ouvrirAnnonce(+el.dataset.annonce); return; }
  if (a === "tech-p" && m) { techP[m.id + ":" + (el.dataset.s || "r")] = el.dataset.p; afficher(); document.querySelector(".tech-ico")?.scrollIntoView({ block: "start", behavior: "smooth" }); return; }
  if (a === "langue") { changerLangue(langue === "it" ? "fr" : "it"); return; }
  if (a === "eo-ajout" && m) { const E = (m.espacesOuverts = m.espacesOuverts || []); E.push({ id: nouvelId(), nom: E.length ? `Espace ouvert ${E.length + 1}` : "Espace ouvert", pieces: [] }); sauver(); afficher(); return; }
  if (a === "ext-type" && m) { const mp = location.hash.match(/\/piece\/(\w+)/), pc = mp && (m.pieces || []).find(x => x.id === mp[1]); if (pc) { pc.ext = el.dataset.k; sauver(); afficher(); } return; }
  if (a === "plan-suppr" && m) { supprimerPhoto(el.dataset.id).then(() => rechargerPhotos(m)); return; }
  if (a === "lire-plan" && m) {
    const EP = m.planPhotoEtage || {};
    let P = photosDe(m).filter(p => p.nomPiece === "Plan").slice(-10).map(p => ({ id: p.id, blob: p.blob, e: String(EP[p.id] ?? "") }));
    /* façades et coupes ne sont pas relues quand des vues en plan sont là */
    if (P.some(x => x.e !== "x")) P = P.filter(x => x.e !== "x");
    const F = P.map(x => x.blob), ET = P.map(x => (x.e === "" || x.e === "x" ? null : +x.e));
    if (!F.length) return;
    planEtat[m.id] = { en: true }; afficher();
    const progres = (fait, tot) => { if (!(planEtat[m.id] || {}).en) return; planEtat[m.id] = { ...planEtat[m.id], fait, tot }; const b = document.querySelector('[data-action="lire-plan"]'); if (b) b.textContent = `⏳ Lecture du plan… ${fait}/${tot}`; };
    lirePlanDossier(F, progres, ET, P.map(x => x.id)).catch(e => { if (e.maxPhotos && F.length > e.maxPhotos) { planEtat[m.id] = { en: true, partiel: `${e.maxPhotos} photos lues sur ${F.length} (Supabase en accepte ${e.maxPhotos} : recolle le dernier index.ts pour toutes les envoyer)` }; return lirePlan(F.slice(-e.maxPhotos)); } throw e; })
      .then(lu => { appliquerPlan(m, lu); sauver(); planEtat[m.id] = { ok: true, partiel: lu.partiel || (planEtat[m.id] || {}).partiel }; })
      .catch(e => { planEtat[m.id] = { erreur: e.message || "erreur" }; })
      .finally(() => afficher());
    return;
  }
  if (a === "v3d-niveau" && v3d) { const n = el.dataset.n === "tout" ? "tout" : +el.dataset.n; v3d.niveau(n); document.querySelectorAll(".v3d-n[data-n]").forEach(b => b.classList.toggle("on", b === el)); return; }
  if (a === "v3d-dessus" && v3d) { const on = !el.classList.contains("on"); el.classList.toggle("on", on);
    if (on && v3d.etat.toit) { v3d.toit(false); document.querySelector('[data-action="v3d-toit"]')?.classList.remove("on"); }
    if (on && v3d.etat.niveau === "tout") { const b = document.querySelector('.v3d-n[data-n="0"]'); v3d.niveau(0); document.querySelectorAll(".v3d-n[data-n]").forEach(x => x.classList.toggle("on", x === b)); }
    v3d.dessus(on); return; }
  if ((a === "v3d-promenade" || a === "v3d-modifier") && v3d) {
    const nom = a === "v3d-promenade" ? "promenade" : "edition";
    if (!v3d.mode(v3d.etat.mode === nom ? "maquette" : nom)) info3D("Ce mode n'est pas disponible sur cet appareil (3D simplifiée).");
    return; }
  if (a === "v3d-outil" && v3d) { v3d.outil(el.dataset.o); return; }
  if (a === "v3d-suppr" && v3d) { v3d.supprimer(); return; }
  if (a === "v3d-tourner" && v3d) { v3d.tourner(); return; }
  if (a === "v3d-inverser" && v3d) { v3d.inverserEscalier(); return; }
  if (a === "v3d-echelle" && m) {
    const k = document.getElementById("v3d-ech-m")?.value, v = parseFloat(String(document.getElementById("v3d-ech-v")?.value || "").replace(",", "."));
    const it = document.documentElement.lang === "it";
    if (!(v > 0)) { alert(it ? "Inserisci la misura reale, in metri (es. 7,50)." : "Tape la vraie mesure, en mètres (par ex. 7,50)."); return; }
    const r = corrigerEchelle(m, k, v);
    if (!r) return;
    if (r.erreur) { alert(it ? "Misura troppo diversa da quella letta: verifica la misura o la riga scelta." : "Mesure trop différente de celle lue : vérifie la mesure ou la ligne choisie."); return; }
    sauver(); planEtat[m.id] = { ...(planEtat[m.id] || {}), echelle: `📏 Échelle corrigée : × ${String(Math.round(r.k * 1000) / 1000).replace(".", ",")}` }; afficher(); return;
  }
  if (a === "v3d-annuler" && v3d) { v3d.annuler(); return; }
  if (a === "v3d-raz" && v3d) { if (confirm(document.documentElement.lang === "it" ? "Cancellare tutte le modifiche e tornare alla pianta letta?" : "Effacer toutes les modifications et revenir au plan lu ?")) v3d.raz(); return; }
  if (a === "v3d-creer") { creer3D(); return; }
  if (a === "v3d-fini" && v3d) { v3d.mode("maquette"); afficher(); return; }
  if (a === "v3d-fond" && v3d && m) {
    const on = !v3d.etat.fond; v3d.fond(on);
    if (on) {
      /* un seul étage, vu de dessus */
      if (v3d.etat.toit) { v3d.toit(false); document.querySelector('[data-action="v3d-toit"]')?.classList.remove("on"); }
      if (v3d.etat.niveau === "tout" || !(m.planFonds || {})[v3d.etat.niveau]) { const e = (m.planFonds || {})[0] ? 0 : +Object.keys(m.planFonds || {})[0]; v3d.niveau(e); document.querySelectorAll(".v3d-n[data-n]").forEach(x => x.classList.toggle("on", x.dataset.n === String(e))); }
      const d = document.querySelector('[data-action="v3d-dessus"]'); if (d && !d.classList.contains("on")) { d.classList.add("on"); v3d.dessus(true); }
    }
    return;
  }
  if (a === "v3d-toit" && v3d) { const on = !v3d.etat.toit; const d = document.querySelector('[data-action="v3d-dessus"].on'); if (on && d) { d.classList.remove("on"); v3d.dessus(false); } v3d.toit(on); document.querySelectorAll(".v3d-n").forEach(b => b.classList.toggle("on", b.dataset.action === "v3d-toit" ? on : b.dataset.n === "tout")); return; }
  if (a === "eo-nouveau" && m) { eoNouveau[m.id] = true; afficher(); return; }
  if (a === "eo-retirer" && m) { const e = (m.espacesOuverts || []).find(x => x.id === el.dataset.e); if (e) e.pieces = (e.pieces || []).filter(i => i !== el.dataset.p); sauver(); afficher(); return; }
  if (a === "eo-suppr" && m) { m.espacesOuverts = (m.espacesOuverts || []).filter(e => e.id !== el.dataset.id); sauver(); afficher(); return; }
  if (a === "piece-auto" && m) { ajouterPieceNommee(m, el.dataset.nom); const x = m.pieces[m.pieces.length - 1]; x.type = typeDeNom(el.dataset.nom); sauver(); location.hash = `#/maison/${m.id}/piece/${x.id}`; return; }
  if (a === "piece-plus") { ajoutPieceOuvert = !ajoutPieceOuvert; afficher(); return; }
  if (a === "piece-ajout-nom" && m) {
    let nom = (document.getElementById("pv-np") || {}).value;
    if (nom === "__autre") nom = (prompt("Nom de la pièce") || "").trim();
    if (!nom) return;
    ajoutPieceOuvert = false; ajouterPieceNommee(m, nom); const x = m.pieces[m.pieces.length - 1]; sauver(); location.hash = `#/maison/${m.id}/piece/${x.id}`; return;
  }
  if (a === "piece-suivante" && m) {
    const P = m.pieces || [], i = P.findIndex(x => x.id === el.dataset.id);
    if (P[i + 1]) { location.hash = `#/maison/${m.id}/piece/${P[i + 1].id}`; return; }
    const j = PIECES_DEFAUT.findIndex(n => memeNom(n, (P[i] || {}).nom)), libre = n => !P.some(pc => memeNom(pc.nom, n));
    const nom = PIECES_DEFAUT.slice(j + 1).find(libre) || PIECES_DEFAUT.find(libre);
    if (!nom) { location.hash = `#/maison/${m.id}`; return; }
    ajouterPieceNommee(m, nom); const x = m.pieces[m.pieces.length - 1]; x.type = typeDeNom(nom); sauver(); location.hash = `#/maison/${m.id}/piece/${x.id}`; return;
  }
  if (a === "ch-plus" && m) {
    const mp = location.hash.match(/\/piece\/(\w+)/), pc = mp && (m.pieces || []).find(x => x.id === mp[1]); if (!pc) return;
    const q = { ...(pc.chq || (+pc.chN ? { v2: +pc.chN } : {})) }; q[el.dataset.t] = Math.max(0, (+q[el.dataset.t] || 0) + +el.dataset.d);
    pc.chq = q; pc.chN = chassisNombre(pc); sauver(); afficher(); return;
  }
  if (a === "photo-formulaire") { const x = trouver(el.dataset.id); if (!x) return; x.mode = "papier"; sauver(); location.hash = `#/maison/${x.id}/questionnaire`; return; }
  if (a === "mode-remplir" && m) { m.mode = el.dataset.mode || null; sauver(); afficher(); return; }
  if (a === "sous-art" && m) { sousArt[m.id] = el.dataset.v; afficher(); return; }
  if (a === "ouvrir-piece-q") {
    const m = maisonCourante(); if (!m) return;
    let nom = (document.getElementById("np-choix") || {}).value;
    if (nom === "__autre") nom = (prompt("Nom de la pièce") || "").trim();
    if (!nom) return;
    let pc = (m.pieces || []).find(x => memeNom(x.nom, nom));
    if (!pc) { ajouterPieceNommee(m, nom); pc = m.pieces[m.pieces.length - 1]; sauver(); }
    location.hash = `#/maison/${m.id}/piece/${pc.id}`; return;
  }
  if (a === "pret-tous" && m) {
    const b = calculerBudget(R, m), X = +m.offre > 0 ? coutTotal({ ...m, prix: +m.offre }, b) : coutTotal(m, b);
    m.fin = { ...(m.fin || {}), horsPret: el.dataset.v === "1" ? [] : travauxPret(m, b, X.travaux[1]).groupes.map(x => x.k) };
    sauver(); afficher(); return;
  }
  if (a === "filtres-annonces") { filtresOuverts = !filtresOuverts; afficher(); return; }
  if (a === "filtres-vider") { Object.keys(FA).forEach(k => (FA[k] = "")); afficher(); return; }
  if (a === "annonce-favori") { creerFavori(+el.dataset.annonce); afficher(); return; }
  if (a === "pi-ouvrir") { piOuvert = +el.dataset.annonce; afficher(); return; }
  if (a === "pi-fermer") { piOuvert = null; afficher(); return; }
  if (a === "pi-annuler") { delete PI[+el.dataset.annonce]; ecrire("valou_pasinteresse", PI); afficher(); return; }
  if (a === "annonce-remplir") { ouvrirAnnonce(+el.dataset.annonce, el.dataset.mode); return; }
  if (a === "visite-annuler") { delete VIS[+el.dataset.annonce]; ecrire("valou_visites", VIS); afficher(); return; }
  if (a === "annonce-filtre") { filtreA = el.dataset.f; afficher(); return; }
  if (a === "vue-annonces") { vueA = el.dataset.v; try { localStorage.setItem(cle("valou_vue_annonces"), vueA); } catch (e) {} afficher(); return; }
  if (a === "car") { const c = document.getElementById("an-car"); if (c) c.scrollBy({ left: +el.dataset.d * c.clientWidth, behavior: "smooth" }); return; }
  if (a === "essai-reno") { choisirParcours("renovation"); brouillon = null; location.hash = "#/ajouter"; }
  if (a === "gros" && m) { basculerGros(m, el.dataset.g); sauver(); afficher(); }
  if (a === "toit" && m) { m.toiture = m.toiture === el.dataset.t ? null : el.dataset.t; sauver(); afficher(); }
  if (a === "courtier-envoyer" && m) { m.envoiCourtier = { ...(m.envoiCourtier || {}), [el.dataset.id]: Date.now() }; sauver(); afficher(); }
  if (a === "devis-utiliser") {
    const mq = trouver(el.dataset.maison), r = mq && devisRecus(mq).find(y => y.metier === el.dataset.metier);
    if (r) {
      const M = { ...(mq.devisMontants || {}) }; M[r.metier] = { ...(M[r.metier] || {}), [r.artisanId]: r.montant }; mq.devisMontants = M;
      mq.devisChoisi = { ...(mq.devisChoisi || {}), [r.metier]: r.artisanId }; sauver(); afficher();
    }
  }
  if (a === "tarif-mode") { tarifs.mode = { ...(tarifs.mode || {}), [el.dataset.m]: el.dataset.mode }; sauverTarifs(); afficher(); return; }
  if (a === "onglet-m" && m) {
    ongletsM[m.id] = el.dataset.o;
    if (el.dataset.tp && m) ["v", "a", "r"].forEach(z => (techP[m.id + ":" + z] = el.dataset.tp));
    if (el.dataset.ouvrir) { ouverts.add(el.dataset.ouvrir); document.querySelectorAll(`details[data-ouvert="${el.dataset.ouvrir}"]`).forEach(d => { d.open = true; }); } // lien vers une partie repliée : on l'ouvre
    afficher();
    const cible = el.dataset.ouvrir && document.querySelector(`[data-ouvert="${el.dataset.ouvrir}"]`);
    if (cible) cible.scrollIntoView({ block: "start" }); else window.scrollTo(0, 0); // sinon un onglet s'ouvre en haut
  }
  if (a === "partager-q") partagerQuestionnaire();
  if (a === "partager-resume") {
    const z = document.querySelector(".pj-conclu"), txt = `${(m && m.nom) || "Maison"} : ${z ? z.innerText.replace(/📤.*$/s, "").replace(/\n{2,}/g, "\n").trim() : ""}\n(estimation Valou, à confirmer)`;
    partager({ title: "Vrai coût de la maison", text: txt }, "Le résumé est copié : collez-le dans un message.");
  }
  if (a === "avis-envoyer") {
    const txt = texteAvis();
    const fin = msg => { avisMessage = msg; afficher(); };
    if (navigator.share) navigator.share({ title: "Mon avis sur Valou", text: txt }).then(() => fin("Merci ! Votre avis est parti."), () => {});
    else if (navigator.clipboard) navigator.clipboard.writeText(txt).then(() => fin("Votre avis est copié : collez-le dans un message à la personne qui vous a proposé l'essai."), () => fin("Copiez votre avis à la main : la copie automatique n'est pas possible ici."));
    else fin("Copiez votre avis à la main : la copie automatique n'est pas possible ici.");
  }
  if (a === "suppr-ligne" && m) { m.travaux = m.travaux.filter(l => l.id !== el.dataset.id); sauver(); afficher(); }
  if (a === "ajout-piece" && m) {
    const nom = (document.getElementById("np-nom").value || "").trim(), type = document.getElementById("np-type").value;
    const T = TYPES_PIECE.find(t => t[0] === type);
    m.pieces = m.pieces || [];
    const prises = new Set(m.pieces.map((x, i) => (x.c ?? i) % COULEURS.length));
    const c = [...Array(COULEURS.length).keys()].find(i => !prises.has(i)) ?? m.pieces.length % COULEURS.length;
    m.pieces.forEach((x, i) => { if (x.c == null) x.c = i; }); // fige les couleurs existantes
    const pc = { id: nouvelId(), nom: nom || (type === "standard" ? `Pièce ${m.pieces.length + 1}` : T[1]), type, sol: null, murs: null, wi: [], c };
    m.pieces.push(pc);
    appliquerChauffage(m);
    sauver();
    ongletsM[m.id] = "travaux";
    location.hash = `#/maison/${m.id}/piece/${pc.id}`;
  }
  if (a === "suppr-piece" && m && confirm("Supprimer cette pièce et ses travaux ?")) {
    m.pieces.forEach((x, i) => { if (x.c == null) x.c = i; }); // chaque pièce garde sa couleur
    m.pieces = m.pieces.filter(p => p.id !== el.dataset.id);
    appliquerChauffage(m);
    sauver(); afficher();
  }
  /* supprimer une maison : confirmation dans l'appli (les fenêtres du navigateur sont bloquées sur certains téléphones) */
  if (a === "suppr-demande") { aSupprimer = el.dataset.id; afficher(); document.querySelector(".conf-ok")?.focus(); }
  if (a === "suppr-annuler") { aSupprimer = null; afficher(); }
  if (a === "suppr-ok") {
    const x = trouver(aSupprimer); aSupprimer = null;
    if (x) {
      supprimerPhotosMaison(x.id).catch(() => {}); delete photosCache[x.id]; supprimerDocsMaison(x.id).catch(() => {}); delete docsCache[x.id];
      maisons = maisons.filter(y => y !== x); if (selection) selection = selection.filter(id => id !== x.id); sauver();
      if (location.hash.includes(x.id)) { location.hash = "#/"; return; }
    }
    afficher();
  }
  if (a === "suppr-photo" && m && confirm("Supprimer cette photo ?")) { supprimerPhoto(el.dataset.id).then(() => rechargerPhotos(m)); }
  if (a === "visite-suivante") { visite.saisie = true; afficher(); setTimeout(() => { const i = document.getElementById("visite-nom"); if (i) i.focus(); }, 0); }
  if (a === "visite-annuler") { visite.saisie = false; afficher(); }
  if (a === "declencher" && m) { declencher(m); return; }
  if (a === "visite-fin" && m) { fermerCamera(); visite = { maisonId: m.id, nom: "", saisie: true }; m.visiteFinie = true; sauver(); ongletsM[m.id] = "travaux"; allerA = "pv-2"; location.hash = `#/maison/${m.id}`; }
  if (a === "creer-pieces-photos" && m) {
    [...new Set(photosDe(m).map(p => p.nomPiece))].filter(g => !pieceDePhoto(m, { nomPiece: g })).forEach(g => ajouterPieceNommee(m, g));
    appliquerChauffage(m); sauver(); afficher();
  }
  if (a === "creer-piece-photo" && m) {
    ajouterPieceNommee(m, el.dataset.nom);
    appliquerChauffage(m);
    sauver(); afficher();
  }
});

document.addEventListener("change", e => {
  const t = e.target, m = maisonCourante();
  /* dossier pour la banque : montant et choix des devis */
  if (t.dataset.devisMontant != null && m) {
    const [met, id] = t.dataset.devisMontant.split("|"), v = t.value === "" ? null : +t.value;
    const M = { ...(m.devisMontants || {}) }; M[met] = { ...(M[met] || {}) }; if (v > 0) M[met][id] = v; else delete M[met][id];
    m.devisMontants = M;
    if (v > 0 && !(m.devisChoisi || {})[met]) m.devisChoisi = { ...(m.devisChoisi || {}), [met]: id };
    sauver(); afficher(); return;
  }
  if (t.dataset.devisChoix != null && m) { const C = { ...(m.devisChoisi || {}) }; if (t.value) C[t.dataset.devisChoix] = t.value; else delete C[t.dataset.devisChoix]; m.devisChoisi = C; sauver(); afficher(); return; }
  /* version d'essai : réponses de l'avis */
  if (t.dataset.avis) { avis[t.dataset.avis] = t.value; try { localStorage.setItem(cle("valou_avis"), JSON.stringify(avis)); } catch (e) {} if (t.type === "radio") afficher(); return; }
  /* contacter : matériau souhaité et remarque pour l'artisan */
  if (t.dataset.mat != null && m) { m.materiaux = { ...(m.materiaux || {}), [t.dataset.mat]: t.value.trim() }; sauver(); afficher(); return; }
  if (t.dataset.noteMetier && m) { m.notesMetier = { ...(m.notesMetier || {}), [t.dataset.noteMetier]: t.value.trim() }; sauver(); return; }
  /* contacter : parties du projet à envoyer */
  if (t.dataset.part && m) {
    const id = t.closest(".contact-ligne").querySelector("[data-action=ct-ouvrir]").dataset.metier, X = new Set((m.partiesExclues || {})[id] || []);
    if (t.checked) X.delete(t.dataset.part); else X.add(t.dataset.part);
    m.partiesExclues = { ...(m.partiesExclues || {}), [id]: [...X] };
    sauver(); afficher(); return;
  }
  /* contacter : choix de 3 artisans au maximum par métier */
  if (t.dataset.art && m) {
    const id = t.closest("[data-metier-choix]").dataset.metierChoix, L = new Set((m.artisansChoisis || {})[id] || []);
    if (t.checked) { if (L.size >= 3) { t.checked = false; return; } L.add(t.dataset.art); } else L.delete(t.dataset.art);
    m.artisansChoisis = { ...(m.artisansChoisis || {}), [id]: [...L] };
    sauver(); afficher(); return;
  }
  /* photo du questionnaire : les pages choisies restent sur l'appareil (aperçu seulement) */
  if (t.dataset.doc && m) {
    docErreur = "";
    const fichiers = [...(t.files || [])], type = t.dataset.doc;
    Promise.all(fichiers.map(f => ajouterDoc(m.id, type, f).then(d => { (docsCache[m.id] = docsCache[m.id] || []).push({ ...d, url: URL.createObjectURL(d.blob) }); }).catch(e => { docErreur = `${f.name} : ${e.message}`; })))
      .then(() => afficher());
    return;
  }
  if (t.dataset.qphoto != null) { [...(t.files || [])].forEach(f => { qPhoto.photos.push(URL.createObjectURL(f)); qPhoto.fichiers.push(f); }); afficher(); return; }
  /* photos de la visite */
  if (t.dataset.photoInput != null && m) {
    const nom = t.dataset.nom;
    const fichiers = [...(t.files || [])];
    if (!nom || !fichiers.length) return;
    Promise.all(fichiers.map(f => ajouterPhoto(m.id, nom, f))).then(() => rechargerPhotos(m)).catch(() => alert("La photo n'a pas pu être enregistrée sur cet appareil."));
    return;
  }
  if (t.dataset.photoRenommer && m) {
    let nom = t.value;
    if (nom === "__autre") nom = (prompt("Nom de la pièce") || "").trim();
    if (nom) renommerPhoto(t.dataset.photoRenommer, nom).then(() => rechargerPhotos(m)); else afficher();
    return;
  }
  if (t.dataset.peb && m) { m[t.dataset.peb] = t.dataset.peb === "peb" ? t.value || null : t.value === "" ? null : +t.value; sauver(); afficher(); return; }
  if (t.dataset.negfiche || t.dataset.negrayon || t.dataset.neghor || t.dataset.annonce || t.dataset.artfiche) { majProFormulaire(t); afficher(); return; }
  if (t.dataset.negprix) { const v = t.value === "" ? null : +t.value; if (v > 0) prixNeg[t.dataset.negprix] = v; else delete prixNeg[t.dataset.negprix]; appliquerPrixNeg(); afficher(); return; }
  if (t.dataset.metier != null) { metier = t.value; afficher(); return; }
  if (t.dataset.chdate && chantiersPro[t.dataset.chdate]) { chantiersPro[t.dataset.chdate].date = t.value; sauverChantiers(); afficher(); return; }
  if (t.dataset.simK != null) { sim.k = t.value; afficher(); return; }
  if (t.dataset.tarif) { tarifs.p[t.dataset.tarif] = t.value === "" ? null : +t.value; sauverTarifs(); afficher(); return; }
  if (t.dataset.tarifOk != null) { tarifs.ok = t.checked; sauverTarifs(); afficher(); return; }
  if (t.dataset.ct) { /* chantier type : on garde les réponses et on en déduit le prix repris par le moteur */
    const c = Object.values(CHANTIERS_TYPES).flat().find(x => x.id === t.dataset.ct);
    if (c) {
      const v = [...((tarifs.ct || {})[c.id] || [])]; v[+t.dataset.ctI] = t.value === "" ? null : +t.value;
      tarifs.ct = { ...(tarifs.ct || {}), [c.id]: v };
      const r = prixChantierType(c, v);
      tarifs.p[c.k] = r && !r.err ? (r.forfait ?? r.unit) : null;
      tarifs.fixe = { ...(tarifs.fixe || {}), [c.k]: r && !r.err && r.fixe != null ? r.fixe : null };
      sauverTarifs(); afficher();
    }
    return;
  }
  if (t.dataset.ctNon) {
    tarifs.ctNon = { ...(tarifs.ctNon || {}), [t.dataset.ctNon]: t.checked };
    const c = Object.values(CHANTIERS_TYPES).flat().find(x => x.id === t.dataset.ctNon);
    if (c && t.checked) { tarifs.p[c.k] = null; tarifs.ct = { ...(tarifs.ct || {}), [c.id]: [] }; } // pas ce travail : pas de prix
    sauverTarifs(); afficher(); return;
  }
  /* comparer */
  if (t.dataset.comp) {
    const id = t.dataset.comp;
    selection = t.checked ? [...selection.filter(x => x !== id), id].slice(-3) : selection.filter(x => x !== id);
    afficher();
    return;
  }
  if (t.dataset.ft && m) { m[t.dataset.ft] = t.value || null; if (t.dataset.ft === "etat") m.rep = { ...(m.rep || {}), etat: t.value === "renover" ? "oui" : "non" }; sauver(); afficher(); return; }
  /* rappels pendant la visite */
  if (t.dataset.rappel && m) { m.rappels = { ...(m.rappels || {}), [t.dataset.rappel]: t.checked }; ouverts.add("rappels-" + m.id); sauver(); afficher(); return; }
  /* dimensions du toit */
  if (t.dataset.tdim && m) {
    m.toitDim = { ...(m.toitDim || {}), [t.dataset.tdim]: t.value === "" ? null : +t.value };
    sauver();
    afficher();
    return;
  }
  /* travaux inclus ou non dans le prêt */
  if (t.dataset.pret != null && m) {
    const H = new Set((m.fin || {}).horsPret || []);
    t.checked ? H.delete(t.dataset.pret) : H.add(t.dataset.pret);
    m.fin = { ...(m.fin || {}), horsPret: [...H] };
    ouverts.add("pret-" + m.id);
    sauver();
    afficher();
    return;
  }
  /* dossier : financement */
  if (t.dataset.fin && m) {
    m.fin = { ...(m.fin || {}), [t.dataset.fin]: t.value === "" ? null : +t.value };
    sauver();
    afficher();
    return;
  }
  /* formulaire d'ajout */
  if (t.form && t.form.id === "f-ajout" && t.name) { brouillon[t.name] = t.type === "checkbox" ? t.checked : t.value; return; }
  if (!m) return;
  /* écran maison */
  if (t.dataset.f) {
    const f = t.dataset.f;
    m[f] = t.type === "checkbox" ? t.checked : t.value === "" ? null : +t.value;
  } else if (t.dataset.h) {
    m.rep = { ...(m.rep || {}), [t.dataset.h]: t.value };
  } else if (t.dataset.l) {
    const [id, f] = t.dataset.l.split(":"), l = m.travaux.find(x => x.id === id);
    if (!l) return;
    l[f] = t.type === "checkbox" ? t.checked : t.value;
    if (f === "q") delete l.auto;
  } else if (t.dataset.mq) {
    /* liste fixe « toute la maison » : une ligne par poste, supprimée si la quantité est vide */
    const k = t.dataset.mq, l = m.travaux.find(x => !x.pieceId && x.src !== "chauffage" && x.k === k), q = t.value === "" ? 0 : +t.value;
    if (q > 0) { if (l) { l.q = q; delete l.auto; } else m.travaux.push({ id: nouvelId(), piece: "Toute la maison", k, q }); }
    else m.travaux = m.travaux.filter(x => x !== l);
  } else if (t.dataset.mmarches) {
    /* escalier : on encode les marches, l'appli compte 16 marches = 1 escalier */
    const k = t.dataset.mmarches, l = m.travaux.find(x => !x.pieceId && x.src !== "chauffage" && x.k === k), n = t.value === "" ? 0 : +t.value;
    if (n > 0) { if (l) { l.marches = n; delete l.q; } else m.travaux.push({ id: nouvelId(), piece: "Toute la maison", k, marches: n }); }
    else m.travaux = m.travaux.filter(x => x !== l);
  } else if (t.dataset.mme) {
    const l = m.travaux.find(x => !x.pieceId && x.src !== "chauffage" && x.k === t.dataset.mme);
    if (l) l.soiMeme = t.checked;
  } else if (t.dataset.anpo) {
    m.aNePasOublier = { ...(m.aNePasOublier || {}), [t.dataset.anpo]: t.checked };
  } else if (t.dataset.eo) {
    const [eid, pid] = t.dataset.eo.split(":"), e = (m.espacesOuverts || []).find(x => x.id === eid);
    if (!e) return;
    const S = new Set(e.pieces || []); t.checked ? S.add(pid) : S.delete(pid); e.pieces = [...S];
  } else if (t.dataset.eonom) {
    const e = (m.espacesOuverts || []).find(x => x.id === t.dataset.eonom); if (e) e.nom = t.value;
  } else if (t.dataset.ess === "murs") {
    const mp = location.hash.match(/\/piece\/(\w+)/), pc = mp && (m.pieces || []).find(x => x.id === mp[1]);
    if (!pc) return;
    if (t.checked) { if (!MURS.some(([f]) => pc[f])) pc.mpe = true; } else MURS.forEach(([f]) => { pc[f] = false; });
  } else if (t.dataset.pc || t.dataset.pcwi) {
    const mp = location.hash.match(/\/piece\/(\w+)/), pc = mp && (m.pieces || []).find(x => x.id === mp[1]);
    if (!pc) return;
    if (t.dataset.pcwi) { const w = new Set(pc.wi || []); t.checked ? w.add(t.dataset.pcwi) : w.delete(t.dataset.pcwi); pc.wi = [...w]; }
    else { const f = t.dataset.pc; pc[f] = t.type === "checkbox" ? t.checked : t.type === "number" ? (t.value === "" ? null : +t.value) : t.value; }
  } else if (t.dataset.hpc) {
    const [id, mode] = t.dataset.hpc.split(":"), pc = (m.pieces || []).find(x => x.id === id);
    if (!pc) return;
    if (t.checked) { pc.hc = mode; pc.hr = true; } else if (pc.hc === mode) { pc.hr = false; pc.hc = ""; }
  } else if (t.dataset.hpn) {
    const pc = (m.pieces || []).find(x => x.id === t.dataset.hpn);
    if (!pc) return;
    pc.hn = t.value === "" ? null : +t.value;
  } else if (t.dataset.mchf) {
    m.chauffage = { ...(m.chauffage || {}), [t.dataset.mchf]: t.value, ...(t.dataset.mchf === "souhaite" ? { souhaiteOk: true } : {}) };
    appliquerChauffage(m);
  } else return;
  sauver();
  afficher();
});

function majProFormulaire(t) {
  if (t.dataset.artfiche) { artFiche[t.dataset.artfiche] = t.value; ecrire("valou_demo_artfiche", artFiche); }
  if (t.dataset.negfiche) { negFiche[t.dataset.negfiche] = t.value; delete negFiche.fictif; ecrire("valou_demo_negfiche", negFiche); }
  if (t.dataset.negrayon) {
    const S = new Set(negFiche.rayons || []); t.checked ? S.add(t.dataset.negrayon) : S.delete(t.dataset.negrayon);
    negFiche.rayons = [...S]; delete negFiche.fictif; ecrire("valou_demo_negfiche", negFiche);
  }
  if (t.dataset.neghor) { negFiche.horaires = { ...(negFiche.horaires || {}), [t.dataset.neghor]: t.value }; delete negFiche.fictif; ecrire("valou_demo_negfiche", negFiche); }
  if (t.dataset.annonce) { annonce[t.dataset.annonce] = t.type === "checkbox" ? t.checked : t.value; ecrire("valou_demo_annonce", annonce); }
}
document.addEventListener("input", e => {
  const t = e.target;
  if (t.dataset.negfiche || t.dataset.neghor || t.dataset.annonce || t.dataset.artfiche) { majProFormulaire(t); return; }
  if (t.form && t.form.id === "f-ajout" && t.name && t.type !== "checkbox") brouillon[t.name] = t.value;
});

document.addEventListener("submit", e => {
  if (e.target.id === "f-visite") {
    e.preventDefault();
    const nom = document.getElementById("visite-nom").value.trim();
    if (nom) { visite.nom = nom; visite.saisie = false; afficher(); }
    return;
  }
  if (e.target.id === "f-pi") {
    e.preventDefault();
    const fd = new FormData(e.target);
    PI[+e.target.dataset.annonce] = { date: Date.now(), raisons: fd.getAll("r"), msg: (fd.get("msg") || "").trim() };
    piOuvert = null; ecrire("valou_pasinteresse", PI); afficher(); return;
  }
  if (e.target.id === "f-visite-an") {
    e.preventDefault();
    const fd = new FormData(e.target);
    VIS[+e.target.dataset.annonce] = { date: Date.now(), creneau: fd.get("creneau"), tel: fd.get("tel"), msg: fd.get("msg") };
    ecrire("valou_visites", VIS); afficher(); return;
  }
  if (e.target.id === "f-vente") {
    e.preventDefault();
    const fd = new FormData(e.target), pros = fd.getAll("pro");
    if (!pros.length) { alert("Cochez au moins un professionnel."); return; }
    vtEdit = null;
    vente = { ...venteVide(), ...Object.fromEntries([...fd.entries()].filter(([k]) => k !== "pro")), pros, pieces: (vente.pieces || []).filter(x => (x.nom || "").trim()), joindre: fd.get("joindre") || "", envoi: { date: Date.now(), pros } };
    ecrire("valou_vente", vente); afficher(); window.scrollTo(0, 0); return;
  }
  if (e.target.id !== "f-ajout") return;
  e.preventDefault();
  const m = creerMaison(brouillon);
  brouillon = null;
  location.hash = `#/maison/${m.id}`;
});

window.addEventListener("hashchange", () => { aSupprimer = null; if (rafale.cible) { rafale.cible = null; fermerCamera(); document.documentElement.classList.remove("rf-ouvert"); dessinerRafale(); } afficher(); });
document.addEventListener("keydown", e => { if (e.key === "Escape" && aSupprimer) { aSupprimer = null; afficher(); } });

Promise.all([chargerReferences(), fetch(DEMO_DIR + "maison-demo.json", { cache: "no-cache" }).then(r => (r.ok ? r.json() : null)).catch(() => null)])
  .then(([r, d]) => {
    R = r;
    DEMO = d;
    appliquerPrixNeg();
    /* première visite : la maison de démonstration est déjà là */
    let vu = false;
    try { vu = !!localStorage.getItem(cle("valou_demo_vu")); localStorage.setItem(cle("valou_demo_vu"), "1"); } catch (e) {}
    if (!vu && DEMO && !maisons.some(m => m.demo)) chargerDemo();
    /* maisons de démonstration d'une ancienne version (enregistrées sur l'appareil) : remplacées par la version actuelle */
    else if (DEMO && maisons.some(m => m.demo && m.demoVersion !== DEMO.version)) chargerDemo();
    /* nouvelle version des modèles de présentation : ils reviennent une fois, même s'ils avaient été retirés */
    else if (DEMO && !maisons.some(m => m.demo)) { let v = null; try { v = localStorage.getItem(cle("valou_demo_version")); } catch (e) {} if (String(v) !== String(DEMO.version)) chargerDemo(); }
    try { if (DEMO) localStorage.setItem(cle("valou_demo_version"), String(DEMO.version)); } catch (e) {}
    afficher();
  })
  .catch(() => { $app.innerHTML = `<main><div class="alerte">Impossible de charger les prix de référence. Vérifiez la connexion et rechargez la page.</div></main>`; });

document.addEventListener("change", e => { const k = e.target.dataset && e.target.dataset.af; if (!k) return; FA[k] = e.target.value; afficher(); });
/* Je vends : champs des pièces, enregistrés sans redessiner */
document.addEventListener("change", e => {
  const ph = e.target.dataset && e.target.dataset.vtphoto;
  if (ph && vente) {
    const F = [...(e.target.files || [])]; if (!F.length) return;
    capterVente(); ecrire("valou_vente", vente);
    Promise.all(F.map(f => ajouterPhoto(VM.id, ph, f))).then(() => rechargerPhotos(VM)).catch(() => alert("La photo n'a pas pu être enregistrée sur cet appareil."));
    return;
  }
  const d = e.target.dataset && e.target.dataset.vp; if (!d || !vente) return;
  const [id, f] = d.split(":"), x = (vente.pieces || []).find(y => y.id === id); if (!x) return;
  x[f] = f === "m2" ? (e.target.value === "" ? null : +e.target.value) : e.target.value;
  capterVente(); ecrire("valou_vente", vente);
});
/* appareil photo intégré : repli sur l'appareil du téléphone */
document.addEventListener("change", e => {
  if (!e.target.matches || !e.target.matches("[data-rf-fichier]") || !rafale.cible) return;
  Promise.all([...(e.target.files || [])].map(f => enregistrerRafale(f))).catch(() => alert("La photo n'a pas pu être enregistrée sur cet appareil."));
});
/* étage d'une photo du plan */
document.addEventListener("change", e => {
  if (!e.target.matches || !e.target.matches("[data-plan-etage]")) return;
  const m = maisonCourante(); if (!m) return;
  const P = m.planPhotoEtage = m.planPhotoEtage || {};
  if (e.target.value === "") delete P[e.target.dataset.planEtage]; else P[e.target.dataset.planEtage] = e.target.value;
  sauver(); afficher();
});
/* côté de la rue sur une photo du plan */
document.addEventListener("change", e => {
  if (!e.target.matches || !e.target.matches("[data-plan-rue]")) return;
  const m = maisonCourante(); if (!m) return;
  const P = m.planPhotoRue = m.planPhotoRue || {}, id = e.target.dataset.planRue;
  if (e.target.value === "") delete P[id]; else P[id] = e.target.value;
  sauver();
  tournerSelonRue(m, id).then(k => { if (k) sauver(); afficher(); });
});
/* photo du plan (écran 3D) */
document.addEventListener("change", e => {
  if (!e.target.matches || !e.target.matches("[data-plan-photo]")) return;
  const m = maisonCourante(), F = [...(e.target.files || [])]; if (!m || !F.length) return;
  const prep = async f => { try { await createImageBitmap(f); return f; } catch (e) { try { return await heicEnJpeg(f); } catch (e2) { return f; } } };
  Promise.all(F.map(async f => ajouterPhoto(m.id, "Plan", await prep(f)))).then(() => rechargerPhotos(m)).catch(() => alert("La photo n'a pas pu être enregistrée sur cet appareil."));
});

/* « Demandes reçues » : faire glisser une demande vers la droite la passe dans « Mes chantiers » */
(() => {
  let g = null;
  document.addEventListener("pointerdown", e => {
    const c = e.target.closest && e.target.closest(".demande.glissable");
    if (!c || e.target.closest("button, a, input, select, textarea, label")) return;
    g = { c, x: e.clientX, y: e.clientY, dx: 0, actif: false };
  });
  document.addEventListener("pointermove", e => {
    if (!g) return;
    const dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (!g.actif) { if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) { g = null; return; } if (dx > 12) { g.actif = true; g.c.classList.add("glisse"); } else return; }
    g.dx = Math.max(0, dx);
    g.c.style.transform = `translateX(${g.dx}px)`;
    g.c.classList.toggle("glisse-ok", g.dx > 110);
  });
  const fin = () => {
    if (!g) return;
    const { c, dx, actif } = g; g = null;
    if (!actif) return;
    c.classList.remove("glisse", "glisse-ok");
    if (dx > 110) {
      c.style.transition = "transform .2s, opacity .2s"; c.style.transform = "translateX(110%)"; c.style.opacity = "0";
      chantiersPro[c.dataset.cle] = chantiersPro[c.dataset.cle] || {}; tdbSel = c.dataset.cle; sauverChantiers();
      setTimeout(afficher, 220);
    } else { c.style.transition = "transform .2s"; c.style.transform = ""; setTimeout(() => { c.style.transition = ""; }, 220); }
    /* le glissement ne doit pas ouvrir ni fermer la demande */
    const stop = ev => { ev.stopPropagation(); ev.preventDefault(); };
    document.addEventListener("click", stop, { capture: true, once: true }); setTimeout(() => document.removeEventListener("click", stop, true), 50);
  };
  document.addEventListener("pointerup", fin);
  document.addEventListener("pointercancel", fin);
})();
