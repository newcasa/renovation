/* Valou — moteur de calcul du budget (version démo).
   Aucun affichage ici : uniquement des calculs, testés dans demo/tests/moteur.test.mjs.

   Règles (identiques à l'appli Valou v51) :
   - Matériaux = quantité × consommation moyenne × (1 + chutes), arrondie au conditionnement, × prix HTVA.
     · poste fait soi-même  → prix magasin + TVA 21 %
     · poste fait par un artisan → prix négociant (à défaut : prix magasin, signalé) + TVA du projet
   - Main-d'œuvre = quantité × tarif M (bas / moyen / haut, HTVA), seulement si un artisan le fait.
   - TVA du projet : 6 % (logement de plus de 10 ans) ou 21 %.
   - Frais annexes : container M02 si démolition ou dépose de toiture.
   - Imprévus : 10 % (15 % si maison ancienne ou support abîmé).
   - Un poste sans référence détaillée garde la fourchette Valou (signalée).
   - Aucun prix n'est inventé : un prix absent est « à compléter ». */

export const TVA_MAGASIN = 21;
const num = v => (v === "" || v == null || isNaN(+v) ? null : +v);
const moy = (a, b) => (a + b) / 2;
const T0 = () => [0, 0, 0];
const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k];

/* Unité d'affichage d'un poste à partir de son unité de prix */
export function unitePoste(u, k) {
  if (k === "i_re") return "m²";
  if (u.includes("m²")) return "m²";
  if (u.includes("/ml")) return "m";
  if (u.includes("escalier")) return "escalier";
  if (u.includes("unité") || u === "€") return "pièce";
  return "forfait";
}

/* Prépare les données de référence.
   ref = tarifs-reference.json, mo = main-oeuvre.json, hubo = prix-hubo.json,
   pub = table Supabase valou_tarifs (prix publiés depuis le tableau de bord), facultatif. */
/* Postes « plafond » ajoutés par le prototype, construits à partir des références existantes
   (ils ne sont ajoutés que s'ils n'existent pas encore dans tarifs-reference.json). */
export function postesPlafond(ref) {
  const P = Object.fromEntries(ref.postes.map(p => [p.k, p]));
  const out = [];
  if (P.mur_plafonnage) out.push({ ...P.mur_plafonnage, k: "pl_plafonnage", n: "Plafond – plafonnage", mo: "M13", lm: undefined, l: undefined, note: "Articles du plafonnage des murs, tarif M13 « Plafonnage plafond »." });
  if (P.mur_peinture) out.push({ ...P.mur_peinture, k: "pl_peinture", n: "Plafond – peinture", c: P.mur_peinture.c.map(x => ({ ...x })), moTemp: true, note: "Tarif de la peinture des murs (M16), pas encore de tarif propre aux plafonds." });
  return out;
}

export function indexer({ ref, mo, hubo, pub }) {
  const ajoutes = postesPlafond(ref).filter(p => !ref.postes.some(x => x.k === p.k));
  const liste = [...ref.postes];
  ajoutes.forEach(p => { const i = liste.findIndex(x => x.k === "pl"); liste.splice(i + 1, 0, p); });
  const R = { postes: {}, mos: {}, art: {}, pub: {}, px: { mag: {}, neg: {} }, liste };
  liste.forEach(p => (R.postes[p.k] = p));
  mo.postes.forEach(m => (R.mos[m.id] = m));
  (hubo.articles || []).forEach(a => (R.art[a.id] = a));
  if (pub && pub.p) R.pub = pub.p;
  if (pub && pub.mag) R.px.mag = pub.mag;
  if (pub && pub.neg) R.px.neg = pub.neg;
  return R;
}

/* Prix magasin HTVA d'un article R : prix publié, sinon prix Hubo TVAC ÷ 1,21 */
export function prixMagasin(R, id) {
  const o = R.px.mag[id], a = R.art[id];
  if (o && num(o.p) != null) return { pu: +o.p, src: o.s || "magasin", qte: (a && a.qte) || 1, cond: (a && a.cond) || "" };
  if (a && a.prix != null) return { pu: Math.round((a.prix / 1.21) * 100) / 100, src: "Hubo", qte: a.qte || 1, cond: a.cond || "", promo: !!a.promo, ver: !!a.verifier };
  return null;
}

/* Prix négociant HTVA ; à défaut le prix magasin, signalé par defaut = true */
export function prixNegociant(R, id) {
  const o = R.px.neg[id], a = R.art[id];
  if (o && num(o.p) != null) return { pu: +o.p, src: o.s || "négociant", qte: num(o.q) || (a && a.qte) || 1, cond: o.c || (a && a.cond) || "" };
  const m = prixMagasin(R, id);
  return m ? { ...m, defaut: true } : null;
}

const articlesDe = (R, k) => {
  const pb = R.pub[k];
  return (pb && pb.c && pb.c.length ? pb.c : R.postes[k].c) || [];
};

const chiffrable = (R, x) => (x.r ? !!prixMagasin(R, x.r) : num(x.p0) != null) && (x.mode === "ep" ? x.e0 != null && x.d != null : (x.q0 ?? x.q) != null);

/* Un poste est « détaillé » s'il a une main-d'œuvre de référence, ou si tous ses articles sont chiffrables.
   Sinon, il garde la fourchette Valou (un poste à moitié chiffré serait faussement bas). */
export function estDetaille(R, k) {
  const p = R.postes[k];
  if (!p) return false;
  if (p.mo) return true;
  const c = articlesDe(R, k);
  return c.length > 0 && c.every(x => chiffrable(R, x));
}

/* Hypothèses par défaut, affichées et modifiables dans l'appli */
export const HYPOTHESES = {
  pose: { t: "Pose du carrelage", o: [["droite", "Droite (+10 % de chutes)"], ["diag", "Diagonale (+15 %)"]], d: "droite" },
  anc: { t: "Carrelage posé sur un ancien carrelage", o: [["non", "Non"], ["oui", "Oui (primaire d'accrochage)"]], d: "non" },
  fen: { t: "Pose des châssis", o: [["reno", "En rénovation"], ["depose", "Dépose totale"]], d: "reno" },
  rad: { t: "Radiateurs", o: [["rempl", "Remplacement"], ["nouv", "Nouveau raccordement"]], d: "rempl" },
  cont: { t: "Container à gravats 6 m³", o: [["oui", "Oui"], ["non", "Non"]], d: "oui" },
  etat: { t: "Maison ancienne ou support abîmé", o: [["non", "Non (imprévus 10 %)"], ["oui", "Oui (imprévus 15 %)"]], d: "non" },
};

/* Taux de TVA du projet : 6 % si le logement a plus de 10 ans */
export function tauxProjet(maison, annee = new Date().getFullYear()) {
  const r = maison.rep || {};
  if (r.age === "plus") return 6;
  if (r.age === "moins") return 21;
  const a = num(maison.annee);
  return a != null && annee - a > 10 ? 6 : 21;
}

/* Calcul d'un poste (toutes les pièces confondues : l'arrondi au conditionnement se fait sur le total) */
function calculerPoste(R, k, Q, QL, rep, rate) {
  const p = R.postes[k], u = unitePoste(p.u, k), QD = Q - QL;
  const o = { k, n: p.n, g: p.g, u, Q, QL, mode: "detaille", matD: T0(), matA: T0(), mo: T0(), articles: [], main: null, notes: [], manques: [], hypo: [] };

  if (!estDetaille(R, k)) {
    const m = p.m || [0, 0], l = p.l || [0, 0];
    o.mode = "fourchette";
    o.matD = [QD * m[0], QD * moy(m[0], m[1]), QD * m[1]];
    o.matA = [QL * m[0], QL * moy(m[0], m[1]), QL * m[1]];
    o.mo = [QL * l[0], QL * moy(l[0], l[1]), QL * l[1]];
    o.notes.push("Pas encore de référence détaillée : fourchette Valou (matériel + main-d'œuvre).");
  } else {
    articlesDe(R, k).forEach(x => {
      if (x.opt === "ancien") { o.hypo.push("anc"); if (rep.anc !== "oui") return; }
      let ch = num(x.pe) || 0;
      if (x.pose) { o.hypo.push("pose"); ch = rep.pose === "diag" ? 15 : 10; }
      const ep = x.mode === "ep";
      const a0 = ep ? x.e0 : x.q0 ?? x.q, a1 = ep ? x.e1 ?? x.e0 : x.q1 ?? x.q0 ?? x.q;
      if (a0 == null || (ep && x.d == null)) { o.manques.push(`${x.n} : consommation à compléter`); return; }
      const conso = ep ? num(x.d) * moy(+a0, +a1) : moy(+a0, +a1);
      const indicatif = /indicatif/i.test(x.n);
      [["mag", QD], ["neg", QL]].forEach(([sc, QQ]) => {
        if (!(QQ > 0)) return;
        const besoin = QQ * conso * (1 + ch / 100);
        if (x.r) {
          const px = sc === "mag" ? prixMagasin(R, x.r) : prixNegociant(R, x.r);
          if (!px) { o.manques.push(`${x.r} ${x.n} : prix à compléter`); return; }
          const nb = Math.ceil(besoin / px.qte - 1e-9), tot = nb * px.pu;
          o.articles.push({ sc, id: x.r, n: x.n, besoin, unite: x.u || "", nb, cond: px.cond, pu: px.pu, tot, src: px.src, defaut: !!px.defaut, promo: !!px.promo, ver: !!px.ver, indicatif });
          if (sc === "mag") o.matD = add3(o.matD, [tot, tot, tot]); else o.matA = add3(o.matA, [tot, tot, tot]);
        } else if (num(x.p0) != null) {
          const pu = moy(+x.p0, num(x.p1) ?? +x.p0), tot = besoin * pu;
          o.articles.push({ sc, id: "", n: x.n, besoin, unite: x.u || "", nb: null, cond: "", pu, tot, src: "tableau de bord", indicatif });
          if (sc === "mag") o.matD = add3(o.matD, [tot, tot, tot]); else o.matA = add3(o.matA, [tot, tot, tot]);
        } else o.manques.push(`${x.n} : prix à compléter`);
      });
    });

    /* un article sans prix : le matériel du poste reprend la fourchette Valou (signalé), pour ne pas sous-estimer */
    if (o.manques.length && p.m) {
      const m = p.m;
      o.notes.push(`Matériel : fourchette Valou, car ${o.manques.join(" ; ")}.`);
      o.manquesMat = o.manques;
      o.manques = [];
      o.articles = [];
      o.matD = [QD * m[0], QD * moy(m[0], m[1]), QD * m[1]];
      o.matA = [QL * m[0], QL * moy(m[0], m[1]), QL * m[1]];
      o.matFourchette = true;
    }

    let moId = p.mo;
    if (Array.isArray(moId)) {
      const f = k === "i_ch" ? "fen" : "rad";
      o.hypo.push(f);
      moId = moId[rep[f] === "depose" || rep[f] === "nouv" ? 1 : 0];
    }
    if (moId && R.mos[moId]) {
      const m = R.mos[moId], pb = R.pub[k] || {};
      const publie = pb.l && !(pb.l[0] == m.b && pb.l[1] == m.h && (pb.lm ?? m.m) == m.m);
      const b = publie ? +pb.l[0] : m.b, h = publie ? +pb.l[1] : m.h, mm = publie ? (pb.lm != null ? +pb.lm : moy(b, h)) : m.m;
      o.mo = [QL * b, QL * mm, QL * h];
      o.main = { id: moId, n: m.n, b, m: mm, h, u: m.u, e: m.e, publie };
      if (p.moTemp) { o.moTemp = true; o.notes.push(p.note); }
      if (QD > 0) o.notes.push(`Fait vous-même sur ${QD} ${u} : pas de main-d'œuvre comptée.`);
    } else if (QL > 0) {
      if (p.moinc) o.notes.push(`Main-d'œuvre ${p.moinc}.`);
      else if (p.l) {
        /* pas de tarif de référence : la main-d'œuvre reprend la fourchette Valou (signalé) */
        o.mo = [QL * p.l[0], QL * moy(p.l[0], p.l[1]), QL * p.l[1]];
        o.moFourchette = true;
        o.notes.push("Main-d'œuvre : fourchette Valou, pas encore de tarif de référence.");
      } else o.manques.push("Main-d'œuvre à compléter");
    }
  }

  const tva = add3(mul3(add3(o.matA, o.mo), rate / 100), mul3(o.matD, TVA_MAGASIN / 100));
  o.mat = add3(o.matD, o.matA);
  o.tva = tva;
  o.total = add3(add3(o.mat, o.mo), tva);
  o.fiab = fiabilite(o);
  return o;
}

/* Niveau de fiabilité affiché à côté de chaque chiffre */
export function fiabilite(o) {
  if (o.manques.length) return "incomplet";
  if (o.mode === "fourchette") return "fourchette";
  if (o.matFourchette || o.moFourchette || o.moTemp || (o.main && o.main.e > 0) || o.articles.some(a => a.promo || a.ver || a.indicatif || a.defaut)) return "estimation";
  return "reference";
}

export const FIABILITE = {
  reference: { t: "Référence détaillée", d: "Calcul article par article avec un tarif de main-d'œuvre de référence." },
  estimation: { t: "Estimation", d: "Calcul détaillé, mais un tarif ou un ratio est encore indicatif." },
  fourchette: { t: "Fourchette", d: "Pas encore de référence détaillée : fourchette Valou." },
  incomplet: { t: "À compléter", d: "Un prix manque : il n'est pas compté." },
};

/* Budget complet d'une maison.
   maison.travaux = [{ id, piece, k, q, soiMeme }] */
export function calculerBudget(R, maison, annee) {
  const rep = { ...Object.fromEntries(Object.entries(HYPOTHESES).map(([k, v]) => [k, v.d])), ...(maison.rep || {}) };
  const rate = tauxProjet(maison, annee);
  const parPoste = {};
  travauxEffectifs(maison).forEach(l => {
    const q = num(l.q);
    if (!R.postes[l.k] || !(q > 0)) return;
    const g = (parPoste[l.k] = parPoste[l.k] || { Q: 0, QL: 0 });
    g.Q += q;
    if (!l.soiMeme) g.QL += q;
  });

  const postes = Object.entries(parPoste).map(([k, g]) => calculerPoste(R, k, g.Q, g.QL, rep, rate));
  const somme = f => postes.reduce((s, p) => add3(s, f(p)), T0());
  const MAT = somme(p => p.mat), MO = somme(p => p.mo), TVA = somme(p => p.tva);

  let ann = 0;
  const besoinContainer = postes.some(p => p.k === "i_dem" || p.k === "i_dp");
  if (besoinContainer && rep.cont === "oui" && R.mos.M02) ann = R.mos.M02.m;
  const ANN = [ann, ann, ann];

  const pi = rep.etat === "oui" ? 15 : 10;
  const ST = add3(add3(add3(MAT, MO), TVA), ANN);
  const IM = mul3(ST, pi / 100);
  const T = add3(ST, IM);

  /* part de chaque ligne (pièce) dans son poste, pour l'affichage pièce par pièce */
  const idx = Object.fromEntries(postes.map(p => [p.k, p]));
  const lignes = travauxEffectifs(maison).map(l => {
    const p = idx[l.k], q = num(l.q);
    if (!p || !(q > 0)) return { ...l, total: T0(), fiab: null };
    return { ...l, total: mul3(p.total, q / p.Q), fiab: p.fiab };
  });

  const hypo = [...new Set(postes.flatMap(p => p.hypo))];
  if (besoinContainer) hypo.push("cont");
  hypo.push("etat");

  return { rate, pi, rep, postes, lignes, MAT, MO, TVA, ANN, ST, IM, T, hypo };
}

/* ---------- Frais de notaire pour l'acte d'achat ----------
   Relevés sur le simulateur officiel notaire.be (novembre 2026, Wallonie, maison, droits d'enregistrement),
   vérifiés au centime près pour 150 000 €, 245 000 € et 400 000 € :
   - honoraires : 1 269,92 € à 64 095 €, puis + 0,485 % jusqu'à 250 095 €, puis + 0,30 % au-delà ;
   - frais fixes : droit pour les annexes 100 €, frais administratifs 855 €, débours 309 €,
     transcription hypothécaire 285 €, droit d'écriture 100 € ;
   - TVA 21 % sur les honoraires, les frais administratifs, les débours et le droit pour les annexes.
   En dessous de 64 095 €, aucun relevé : « à compléter ». */
export const NOTAIRE = {
  source: "simulateur notaire.be, novembre 2026",
  seuil: 64095, base: 1269.92, tranches: [[250095, 0.00485], [Infinity, 0.003]],
  fixes: { annexes: 100, administratifs: 855, debours: 309, transcription: 285, ecriture: 100 },
  tva: 21,
};
const arr2 = v => Math.round((v + 1e-9) * 100) / 100;

export function honorairesNotaire(prix) {
  if (!(prix >= NOTAIRE.seuil)) return null;
  let h = NOTAIRE.base, bas = NOTAIRE.seuil;
  for (const [haut, taux] of NOTAIRE.tranches) {
    if (prix <= bas) break;
    h += (Math.min(prix, haut) - bas) * taux;
    bas = haut;
  }
  return arr2(h);
}

export function fraisNotaireAchat(prix) {
  const honoraires = honorairesNotaire(prix);
  if (honoraires == null) return null;
  const F = NOTAIRE.fixes;
  const tva = arr2((honoraires + F.administratifs + F.debours + F.annexes) * NOTAIRE.tva / 100);
  const fixes = Object.values(F).reduce((s, v) => s + v, 0);
  return { honoraires, fixes, detail: F, tva, total: arr2(honoraires + fixes + tva), source: NOTAIRE.source };
}

/* Coût total d'achat + rénovation.
   Droits d'enregistrement en Wallonie : 3 % pour l'habitation propre et unique, sinon 12,5 % (taux légaux, à confirmer par le notaire).
   Frais de notaire : montant encodé (devis du notaire) s'il existe, sinon calcul d'après le simulateur notaire.be. */
export function coutTotal(maison, budget) {
  /* « Je rénove ma maison » : pas d'achat, donc ni prix, ni droits d'enregistrement, ni notaire : le coût est celui des travaux */
  if (maison.projet === "renovation") {
    const travaux = budget.T;
    return { renovation: true, prix: 0, tauxDroits: 0, droits: 0, notaire: 0, notaireCalcul: null, notaireEncode: false, travaux, total: [...travaux] };
  }
  const prix = num(maison.prix) || 0;
  const tauxDroits = maison.uniqueHabitation === false ? 12.5 : 3;
  const droits = (prix * tauxDroits) / 100;
  const encode = num(maison.fraisNotaire);
  const calcul = fraisNotaireAchat(prix);
  const notaire = encode != null ? encode : calcul ? calcul.total : null;
  const travaux = budget.T;
  const fixe = prix + droits + (notaire || 0);
  return { prix, tauxDroits, droits, notaire, notaireCalcul: encode == null ? calcul : null, notaireEncode: encode != null, travaux, total: travaux.map(t => fixe + t) };
}

/* Mensualité d'un crédit (taux annuel en %, durée en années) */
export function mensualite(montant, tauxAnnuel, ans) {
  const N = Math.round(num(ans) * 12), r = num(tauxAnnuel) / 1200;
  if (!(montant > 0) || !(N > 0) || num(tauxAnnuel) == null) return null;
  return r ? (montant * r) / (1 - Math.pow(1 + r, -N)) : montant / N;
}

/* ---------- Prix locaux : moyenne des tarifs déclarés par les artisans autour du chantier ----------
   tarifs = [{ d: distance au chantier en km, p: prix HTVA }]
   On prend le plus petit rayon qui contient au moins MIN artisans (confidentialité : jamais de moyenne avec moins de 5 prix).
   Les prix anormaux sont écartés, puis : bas = 1er quartile, moyen = médiane, haut = 3e quartile. */
export const RAYONS = [5, 10, 15, 20];
export const MIN_ARTISANS = 5;

export function quantile(trie, q) {
  if (!trie.length) return null;
  const i = (trie.length - 1) * q, a = Math.floor(i), b = Math.ceil(i);
  return trie[a] + (trie[b] - trie[a]) * (i - a);
}

export function sansExtremes(valeurs) {
  const t = [...valeurs].sort((x, y) => x - y);
  if (t.length < 4) return t;
  const q1 = quantile(t, 0.25), q3 = quantile(t, 0.75), e = 1.5 * (q3 - q1);
  return t.filter(v => v >= q1 - e && v <= q3 + e);
}

export function prixLocaux(tarifs, rayons = RAYONS, min = MIN_ARTISANS) {
  for (const r of rayons) {
    const dedans = tarifs.filter(t => t.d <= r && t.p > 0).map(t => t.p);
    if (dedans.length >= min) {
      const t = sansExtremes(dedans);
      return { rayon: r, n: dedans.length, ecartes: dedans.length - t.length, b: quantile(t, 0.25), m: quantile(t, 0.5), h: quantile(t, 0.75) };
    }
  }
  return null; // pas assez d'artisans : on garde la grille de référence
}

/* ---------- Pièces : murs et plafond calculés à partir du sol (même règle que l'appli Valou) ----------
   murs = sol × 2,7 (modifiable pièce par pièce), plafond = sol. */
export const RATIO_MURS = 2.7;
/* escalier : on encode le nombre de marches, 16 marches = 1 escalier */
export const MARCHES_PAR_ESCALIER = 16;
export const mursPiece = pc => (pc.murs != null && pc.murs !== "" ? +pc.murs : pc.mursEO != null ? pc.mursEO : Math.round((+pc.sol || 0) * RATIO_MURS * 10) / 10);
/* espace ouvert (pièces réunies, cloisons retirées) : les murs sont ceux du grand volume.
   Une pièce seule : sol × 2,7 (≈ périmètre d'une pièce carrée de 15 m² × 2,6 m de haut).
   Un espace ouvert : périmètre d'un carré de même surface × 2,6 m de haut, partagé entre les pièces au prorata du sol. */
export const HAUTEUR_MURS = 2.6;
export const mursEspace = solTotal => Math.round(4 * Math.sqrt(Math.max(0, solTotal)) * HAUTEUR_MURS * 10) / 10;
export function preparerEspaces(maison) {
  const P = maison.pieces || [];
  P.forEach(pc => { delete pc.mursEO; });
  (maison.espacesOuverts || []).forEach(e => {
    const L = P.filter(pc => (e.pieces || []).includes(pc.id));
    if (L.length < 2) return;
    const tot = L.reduce((t, pc) => t + (+pc.sol || 0), 0), W = mursEspace(tot);
    if (tot > 0) L.forEach(pc => { pc.mursEO = Math.round((W * (+pc.sol || 0) / tot) * 10) / 10; });
  });
}

/* Types de pièces et postes imposés par l'appli (comme dans l'appli Valou) :
   chaque pièce a ses rubriques fixes ; on ne choisit pas les postes, on remplit leurs valeurs. */
export const TYPES_PIECE = [["standard", "Pièce standard", "🏠"], ["cuisine", "Cuisine", "🍳"], ["sdb", "Salle de bain", "🛁"], ["wc", "WC séparé", "🚽"], ["garage", "Garage", "🚗"], ["exterieur", "Extérieur", "🌳"]];
/* espaces extérieurs : terrasse, jardin, allée */
export const EXTERIEURS = [["te", "Terrasse", "i_te"], ["ja", "Jardin", "i_ja"], ["al", "Allée / pavage", "i_al"]];
export const extDe = pc => pc.ext || (/jardin|pelouse/i.test(pc.nom || "") ? "ja" : /all[ée]e|pavage|passage|cour|entr[ée]e ext/i.test(pc.nom || "") ? "al" : "te");
export const SOLS = [["carrelage", "Carrelage", "sol_carrelage"], ["parquet", "Parquet", "sol_parquet"]];
export const MURS = [["mpf", "Plafonnage", "mur_plafonnage"], ["mpe", "Peinture", "mur_peinture"], ["mca", "Carrelage mural", "mur_carrelage"]];
export const PLAFONDS = [["peinture", "Peinture", "pl_peinture"], ["plafonnage", "Plafonnage", "pl_plafonnage"], ["plaques", "Plaques de plâtre", "pl"]];
export const CHASSIS = [["pvc", "PVC"], ["alu", "Aluminium"]];
/* types de châssis : coefficient de prix par rapport à une fenêtre standard 2 vantaux (120 × 140) */
export const CHASSIS_TYPES = [["petite", "Petite fenêtre (WC)", 0.5], ["v1", "1 vantail", 0.75], ["v2", "2 vantaux", 1], ["v3", "3 vantaux", 1.4], ["pano", "Panoramique", 2.2]];
export const chassisDetail = pc => CHASSIS_TYPES.filter(([k]) => +((pc.chq || {})[k]) > 0).map(([k, t]) => `${pc.chq[k]} × ${t.toLowerCase()}`).join(", ");
export const chassisNombre = pc => (pc.chq && CHASSIS_TYPES.some(([k]) => +pc.chq[k] > 0) ? CHASSIS_TYPES.reduce((t, [k]) => t + (+pc.chq[k] || 0), 0) : +pc.chN || 0);
export const WC = [["sp", "WC suspendu", "wc_sp"], ["cl", "WC classique (sur pied)", "wc_cl"], ["ev", "Évier / lave-mains", "wc_ev"], ["mb", "Meuble sous lavabo", "wc_mb"], ["rb", "Robinetterie", "wc_rb"]];
/* postes gérés dans les pièces (ils n'apparaissent pas dans la liste « toute la maison ») */
export const POSTES_PIECES = /^(sol_.+|mur_.+|pl|pl_.+|meu_.+|wc_.+|i_ch|i_ca|i_rad|i_chs|i_pg|i_cha|i_pac)$/;

/* lignes de travaux d'une pièce, à partir de ses valeurs */
export function travauxPiece(pc) {
  const out = [], sol = +pc.sol || 0, murs = mursPiece(pc);
  if (pc.type === "exterieur") {
    if (pc.sOn && sol > 0) out.push({ pieceId: pc.id, piece: pc.nom, sec: "sol", k: (EXTERIEURS.find(x => x[0] === extDe(pc)) || EXTERIEURS[0])[2], q: sol, soiMeme: !!pc.sMe });
    if (pc.clOn && +pc.clM > 0) out.push({ pieceId: pc.id, piece: pc.nom, sec: "cloture", k: "i_cl", q: +pc.clM, soiMeme: !!pc.sMe });
    return out;
  }
  const L = (sec, k, q, soiMeme) => { if (q > 0) out.push({ pieceId: pc.id, piece: pc.nom, sec, k, q, soiMeme: !!soiMeme }); };
  if (pc.sOn) L("sol", (SOLS.find(x => x[0] === pc.sT) || SOLS[0])[2], sol, pc.sMe);
  MURS.forEach(([f, , k]) => { if (pc[f]) L("murs", k, f === "mca" && +pc.mcaM2 > 0 ? +pc.mcaM2 : murs, pc.mMe); });
  if (pc.pOn) L("plafond", (PLAFONDS.find(x => x[0] === pc.pT) || PLAFONDS[0])[2], sol, pc.pMe);
  if (pc.chOn) {
    const parType = pc.chq && CHASSIS_TYPES.some(([k]) => +pc.chq[k] > 0);
    const q = parType ? Math.round(CHASSIS_TYPES.reduce((t, [k, , f]) => t + (+pc.chq[k] || 0) * f, 0) * 100) / 100 : +pc.chN || 0;
    if (q > 0) out.push({ pieceId: pc.id, piece: pc.nom, sec: "chassis", k: pc.chT === "alu" ? "i_ca" : "i_ch", q, soiMeme: false, det: parType ? chassisDetail(pc) : "" });
  }
  if (pc.hc === "ra" && pc.hr) L("chauffage", "i_rad", +pc.hn || 0);
  if (pc.hc === "sol" && pc.hr) L("chauffage", "i_chs", sol);
  if (pc.type === "cuisine" && pc.meu) L("equipe", "meu_cuisine", 1);
  if (pc.type === "sdb" && pc.meu) L("equipe", "meu_sdb", 1);
  if (pc.type === "wc") WC.forEach(([f, , k]) => { if ((pc.wi || []).includes(f)) L("wc", k, 1); });
  if (pc.type === "garage") L("garage", "i_pg", +pc.pg || 0);
  return out;
}

/* toutes les lignes : celles des pièces + celles de « toute la maison » */
export function travauxEffectifs(maison) {
  preparerEspaces(maison);
  const esc = l => (l.marches != null ? { ...l, q: +l.marches / MARCHES_PAR_ESCALIER } : l);
  return [...(maison.pieces || []).flatMap(travauxPiece), ...(maison.travaux || []).filter(l => !l.pieceId).map(esc)];
}

/* ---------- Chauffage ---------- */
export const CHAUFFAGE_ACTUEL = [["aucun", "Aucun / à créer"], ["gaz", "Gaz"], ["mazout", "Mazout"], ["electrique", "Électrique"], ["pac", "Pompe à chaleur"], ["pellets", "Pellets"], ["autre", "Autre"]];
export const CHAUFFAGE_SOUHAITE = [["garder", "Garder le chauffage actuel"], ["gaz", "Chaudière gaz à condensation", "i_cha"], ["pac", "Pompe à chaleur", "i_pac"]];
export const EMETTEURS = [["garder", "Garder les radiateurs existants"], ["rad", "Radiateurs à poser"], ["sol", "Chauffage au sol"]];

/* lignes de travaux du chauffage + hypothèse radiateurs (remplacement si un chauffage existe, sinon nouveau raccordement) */
export function travauxChauffage(ch, surface) {
  const c = { actuel: "gaz", souhaite: "garder", emetteurs: "garder", ...(ch || {}) };
  const out = [], notes = [];
  const prod = CHAUFFAGE_SOUHAITE.find(x => x[0] === c.souhaite);
  if (prod && prod[2] && c.souhaite !== c.actuel) out.push({ piece: "Chauffage", k: prod[2], q: 1, src: "chauffage" });
  if (prod && prod[2] && c.souhaite === c.actuel) notes.push("Le chauffage souhaité est déjà en place : pas de remplacement compté.");
  if (c.emetteurs === "rad" && +c.nbRad > 0) out.push({ piece: "Chauffage", k: "i_rad", q: +c.nbRad, src: "chauffage" });
  if (c.emetteurs === "sol" && +(c.solM2 || surface) > 0) out.push({ piece: "Chauffage", k: "i_chs", q: +(c.solM2 || surface), src: "chauffage" });
  if (c.actuel === "mazout" && c.souhaite !== "garder") notes.push("Démontage et évacuation de la cuve à mazout : à compléter (pas encore de prix de référence).");
  if (c.actuel === "aucun" && c.souhaite === "garder") notes.push("Aucun chauffage existant : choisissez le chauffage à installer.");
  const rad = c.actuel === "aucun" ? "nouv" : "rempl";
  return { lignes: out, notes, rad, c };
}

/* ---------- Performance énergétique (PEB) ----------
   Valou ne calcule PAS de label PEB : seul un certificateur ou un auditeur agréé peut le faire.
   On encode le label du certificat (obligatoire dans les annonces de vente en Wallonie),
   on signale l'obligation annoncée, et on isole les travaux qui améliorent la performance énergétique. */
export const LABELS_PEB = ["A++", "A+", "A", "B", "C", "D", "E", "F", "G"];
export const COULEURS_PEB = { "A++": "#00843D", "A+": "#1E9B3E", A: "#4CB848", B: "#B5D334", C: "#FFDD00", D: "#FBB900", E: "#F07D00", F: "#E2401C", G: "#C8102E" };
/* projet d'obligation (pas encore en vigueur en Wallonie) : achat à partir de 2028 d'un logement E, F ou G → label D dans les 5 ans */
export const OBLIGATION_PEB = {
  labels: ["E", "F", "G"], cible: "D", delaiAns: 5, aPartirDe: 2028,
  statut: "Projet de la Région wallonne, pas encore en vigueur (à suivre). Date et délai à vérifier auprès du SPW Énergie ou de votre notaire.",
};
export const concerneParObligation = label => OBLIGATION_PEB.labels.includes(label);
/* travaux qui améliorent la performance énergétique */
export const POSTES_ENERGIE = [
  [/^i_to_\d$/, "Isolation de la toiture"], [/^i_fa_(2|3)$/, "Isolation des façades"],
  [/^i_(ch|ca|bv)$/, "Châssis et vitrages"], [/^i_pe$/, "Porte d'entrée"], [/^i_(cha|pac)$/, "Production de chauffage"],
];
export function travauxEnergie(budget) {
  const L = budget.postes.map(p => { const g = POSTES_ENERGIE.find(([re]) => re.test(p.k)); return g ? { k: p.k, n: p.n, groupe: g[1], total: p.total } : null; }).filter(Boolean);
  const t = L.reduce((s, p) => [s[0] + p.total[0], s[1] + p.total[1], s[2] + p.total[2]], [0, 0, 0]);
  return { postes: L, total: t };
}
