/* Valou — Chantier : le modèle de données du plan (sans écran, testable avec node).
   Repère du plan : x vers la droite (le long de la façade à rue), y vers l'arrière, en mètres.
   Un projet = des niveaux + des éléments. Chaque élément a un type, un niveau, un statut, une note, des photos.
   Aucun prix ici : l'outil décrit les travaux (quantités, m², statuts), il ne chiffre pas. */

export const VERSION_DONNEES = 1;

/* ---------- statuts (couleur + icône, pour qu'on les reconnaisse aussi sans la couleur) ---------- */
export const STATUTS = [
  { id: "existant", nom: "Existant", court: "Existe", c: "#9AA3AE", ico: "●" },
  { id: "a_refaire", nom: "À refaire", court: "Refaire", c: "#F08C00", ico: "↻" },
  { id: "a_remplacer", nom: "À remplacer", court: "Remplacer", c: "#2F6FE0", ico: "⇄" },
  { id: "a_creer", nom: "À créer", court: "Créer", c: "#2E9E4F", ico: "＋" },
  { id: "a_supprimer", nom: "À supprimer", court: "Enlever", c: "#D93A3A", ico: "✕" },
];
export const statut = id => STATUTS.find(s => s.id === id) || STATUTS[0];

/* ---------- métiers ---------- */
export const METIERS = [
  { id: "electricite", nom: "Électricité", ico: "⚡" },
  { id: "plomberie", nom: "Plomberie / chauffage", ico: "🔧" },
  { id: "gros_oeuvre", nom: "Gros œuvre", ico: "🧱" },
  { id: "plafonnage", nom: "Plafonnage", ico: "🖌️" },
  { id: "menuiserie", nom: "Menuiserie", ico: "🚪" },
];
export const metier = id => METIERS.find(m => m.id === id);

/* ---------- types d'éléments ----------
   forme : mur (segment a→b), piece (polygone), escalier (ligne de foulée a→…via…→b : les coudes sont les quarts tournants),
           ouverture (posée dans un mur : porte, fenêtre), velux (rectangle au plafond), point (équipement).
   d : dimensions du bloc en 3D [largeur, profondeur, hauteur] ; z : hauteur du centre au-dessus du sol
   (« plafond » = collé au plafond) ; mural : se colle au mur le plus proche. */
export const TYPES = {
  mur: { nom: "Mur", forme: "mur", metier: "gros_oeuvre", ico: "▬" },
  piece: { nom: "Pièce", forme: "piece", ico: "⬚" },
  escalier: { nom: "Escalier", forme: "escalier", metier: "menuiserie", ico: "🪜" },
  porte: { nom: "Porte", forme: "ouverture", metier: "menuiserie", ico: "🚪", l: 0.83, h: 2.1, b: 0 },
  porte_entree: { nom: "Porte d'entrée", forme: "ouverture", metier: "menuiserie", ico: "🚪", l: 1, h: 2.15, b: 0 },
  porte_garage: { nom: "Porte de garage", forme: "ouverture", metier: "menuiserie", ico: "🚗", l: 2.4, h: 2.1, b: 0 },
  fenetre: { nom: "Fenêtre", forme: "ouverture", metier: "menuiserie", ico: "🪟", l: 1.2, h: 1.25, b: 0.9 },
  porte_fenetre: { nom: "Porte-fenêtre", forme: "ouverture", metier: "menuiserie", ico: "🪟", l: 1.6, h: 2.15, b: 0 },
  baie: { nom: "Ouverture sans porte", forme: "ouverture", metier: "gros_oeuvre", ico: "🕳️", l: 0.9, h: 2.1, b: 0 },
  velux: { nom: "Velux", forme: "velux", metier: "menuiserie", ico: "🔲", l: 0.78, p: 1.18 },
  compteur_elec: { nom: "Compteur électrique", forme: "point", metier: "electricite", ico: "⚡", d: [0.35, 0.2, 0.55], z: 1.4, mural: true, existant: true },
  tableau: { nom: "Tableau électrique", forme: "point", metier: "electricite", ico: "🗄️", d: [0.5, 0.12, 0.7], z: 1.5, mural: true, existant: true },
  prise: { nom: "Prise", forme: "point", metier: "electricite", ico: "🔌", d: [0.08, 0.04, 0.08], z: 0.3, mural: true },
  interrupteur: { nom: "Interrupteur", forme: "point", metier: "electricite", ico: "🎚️", d: [0.08, 0.04, 0.08], z: 1.1, mural: true },
  point_lumineux: { nom: "Point lumineux", forme: "point", metier: "electricite", ico: "💡", d: [0.22, 0.22, 0.08], z: "plafond" },
  compteur_eau: { nom: "Compteur d'eau", forme: "point", metier: "plomberie", ico: "💧", d: [0.3, 0.15, 0.25], z: 0.5, mural: true, existant: true },
  chaudiere: { nom: "Chaudière", forme: "point", metier: "plomberie", ico: "🔥", d: [0.45, 0.35, 0.75], z: 1.25, mural: true, existant: true },
  radiateur: { nom: "Radiateur", forme: "point", metier: "plomberie", ico: "♨️", d: [1, 0.1, 0.6], z: 0.45, mural: true },
  evacuation: { nom: "Évacuation", forme: "point", metier: "plomberie", ico: "⬇️", d: [0.12, 0.12, 0.05], z: 0.03 },
};
export const nomType = el => (el && el.nom) || (TYPES[el && el.type] || {}).nom || "Élément";

/* la bibliothèque par corps de métier : ce qu'on peut ajouter (k = type, ou une action sur les murs) */
export const BIBLIOTHEQUE = [
  { metier: "electricite", items: [{ k: "compteur_elec" }, { k: "tableau" }, { k: "prise" }, { k: "interrupteur" }, { k: "point_lumineux" }] },
  { metier: "plomberie", items: [{ k: "compteur_eau" }, { k: "chaudiere" }, { k: "radiateur" }, { k: "evacuation" }] },
  {
    metier: "gros_oeuvre", items: [
      { k: "action:abattre", nom: "Mur à abattre", ico: "🔨" },
      { k: "action:creer", nom: "Mur à créer", ico: "🧱" },
      { k: "action:piece", nom: "Pièce", ico: "⬚" },
      { k: "action:piece-ext", nom: "Pièce extérieure", ico: "🌳" },
      { k: "action:etage", nom: "Étage", ico: "🏢" },
      { k: "action:rehausse", nom: "Rehausser le grenier", ico: "⬆️" },
      { k: "escalier", nom: "Escalier" },
      { k: "baie", nom: "Ouverture sans porte" },
    ],
  },
  { metier: "plafonnage", items: [{ k: "action:replafonner", nom: "Mur à replafonner", ico: "🖌️" }, { k: "action:plafond", nom: "Plafond à refaire", ico: "⬜" }] },
  { metier: "menuiserie", items: [{ k: "porte" }, { k: "porte_entree" }, { k: "porte_garage" }, { k: "fenetre" }, { k: "porte_fenetre" }, { k: "velux" }] },
];

/* ---------- petits outils ---------- */
export const nouvelId = () => Math.random().toString(36).slice(2, 9);
export const arrondi = (v, p = 0.01) => Math.round(v / p) * p;
export const r2 = v => Math.round(v * 100) / 100;
export const clone = o => JSON.parse(JSON.stringify(o));
export const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
export function projeter(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1e-9, ux = dx / L, uy = dy / L;
  const t = (p[0] - a[0]) * ux + (p[1] - a[1]) * uy, tc = Math.max(0, Math.min(L, t));
  const q = [a[0] + ux * tc, a[1] + uy * tc];
  /* s > 0 : à gauche du mur (côté A) */
  return { t, tc, L, ux, uy, q, d: Math.hypot(p[0] - q[0], p[1] - q[1]), s: (p[0] - a[0]) * -uy + (p[1] - a[1]) * ux };
}
export const distSeg = (p, a, b) => projeter(p, a, b).d;
export function aire(pts) {
  let s = 0;
  for (let i = 0; i < pts.length; i++) { const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length]; s += x1 * y2 - x2 * y1; }
  return Math.abs(s) / 2;
}
export function centre(pts) {
  const n = pts.length || 1;
  return [pts.reduce((t, p) => t + p[0], 0) / n, pts.reduce((t, p) => t + p[1], 0) / n];
}
export function dedans(p, pts) {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > p[1]) !== (yj > p[1]) && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
export const tourner = (p, c, deg) => {
  const r = (deg * Math.PI) / 180, cs = Math.cos(r), sn = Math.sin(r), x = p[0] - c[0], y = p[1] - c[1];
  return [c[0] + x * cs - y * sn, c[1] + x * sn + y * cs];
};

/* ---------- projet ---------- */
export function nouveauProjet(nom = "Mon plan") {
  return {
    version: VERSION_DONNEES, id: nouvelId(), nom, cree: Date.now(), modifie: Date.now(),
    niveaux: [{ id: "n0", e: 0, nom: "Rez-de-chaussée", h: 2.5 }],
    fonds: {}, // niveau → { photo, x, y, w, h, op } (image du plan, en mètres)
    elements: [],
  };
}
export const niveauDe = (P, id) => P.niveaux.find(n => n.id === id) || P.niveaux[0];
export const niveauxTries = P => [...P.niveaux].sort((a, b) => a.e - b.e);
/* altitude du sol d'un niveau (le rez à 0 ; dalle de 20 cm entre deux niveaux) */
export function altitude(P, id) {
  const L = niveauxTries(P), i = L.findIndex(n => n.id === id), i0 = L.findIndex(n => n.e === 0);
  let z = 0;
  if (i >= i0) for (let k = i0; k < i; k++) z += L[k].h + 0.2;
  else for (let k = i; k < i0; k++) z -= L[k].h + 0.2;
  return z;
}
export function ajouterNiveau(P, dessous = false, type = null, refId = null) {
  const L = niveauxTries(P), ref = L.find(n => n.id === refId);
  let e;
  if (dessous) e = L[0].e - 1;
  else if (type === "combles" || !ref) e = L[L.length - 1].e + 1;
  /* un étage se glisse juste au-dessus du niveau choisi (sous le grenier si c'est le grenier) : ceux du dessus montent d'un cran */
  else e = typeNiveau(ref) === "combles" ? ref.e : ref.e + 1;
  if (!dessous) P.niveaux.forEach(n => { if (n.e >= e) n.e += 1; });
  P.niveaux.forEach(n => { if (n.e > 0 && /^[ÉE]tage \d+$/.test(n.nom)) n.nom = `Étage ${n.e}`; });
  const n = { id: "n" + nouvelId(), e, nom: e < 0 ? (e === -1 ? "Sous-sol" : `Sous-sol ${-e}`) : `Étage ${e}`, h: 2.5 };
  if (type === "combles") Object.assign(n, { type, nom: "Grenier", muret: 1, faite: "x" });
  P.niveaux.push(n);
  return n;
}
/* les murs d'un niveau remis « propres » pour en suivre le tour : coins rapprochés recollés, murs trop courts ou trop longs
   prolongés jusqu'au mur voisin, et murs coupés là où un autre mur les touche ou les croise */
function mursRecolles(murs) {
  const S = murs.map(w => ({ a: [...w.geo.a], b: [...w.geo.b], ep: w.geo.ep || 0.1, w }));
  const inter = (p, q, r, t) => { const d1 = [q[0] - p[0], q[1] - p[1]], d2 = [t[0] - r[0], t[1] - r[1]], den = d1[0] * d2[1] - d1[1] * d2[0]; if (Math.abs(den) < 1e-9) return null; const u = ((r[0] - p[0]) * d2[1] - (r[1] - p[1]) * d2[0]) / den, v = ((r[0] - p[0]) * d1[1] - (r[1] - p[1]) * d1[0]) / den; return { x: [p[0] + d1[0] * u, p[1] + d1[1] * u], u, v }; };
  const sin = (s1, s2) => { const L1 = dist(s1.a, s1.b), L2 = dist(s2.a, s2.b); return Math.abs(((s1.b[0] - s1.a[0]) * (s2.b[1] - s2.a[1]) - (s1.b[1] - s1.a[1]) * (s2.b[0] - s2.a[0])) / (L1 * L2 || 1)); };
  /* 1. un bout de mur qui s'arrête près d'un autre mur (trop court ou qui dépasse) est amené pile dessus */
  for (let pas = 0; pas < 2; pas++) S.forEach((s1, i) => ["a", "b"].forEach(k => {
    const P0 = s1[k], autre = k === "a" ? s1.b : s1.a; let best = null;
    S.forEach((s2, j) => {
      if (i === j || sin(s1, s2) < 0.34) return;
      const I = inter(autre, P0, s2.a, s2.b); if (!I) return;
      const L2 = dist(s2.a, s2.b), marge = Math.min(0.35, Math.max(0.12, (s2.ep + s1.ep) / 2 + 0.05)) / (L2 || 1);
      const d = dist(P0, I.x);
      if (d > Math.min(0.35, Math.max(0.12, (s2.ep + s1.ep) / 2 + 0.05)) || I.v < -marge || I.v > 1 + marge || I.u < 0.3) return;
      if (!best || d < best.d) best = { d, I, s2 };
    });
    if (best && best.d > 1e-4) {
      s1[k] = best.I.x;
      if (best.I.v < 0) best.s2.a = [...best.I.x]; else if (best.I.v > 1) best.s2.b = [...best.I.x];
    }
  }));
  /* 2. chaque mur est coupé là où un autre mur le touche ou le croise */
  const morceaux = [];
  S.forEach((s1, i) => {
    const ts = [0, 1];
    S.forEach((s2, j) => {
      if (i === j) return;
      const I = inter(s1.a, s1.b, s2.a, s2.b);
      if (I && I.u > 1e-6 && I.u < 1 - 1e-6 && I.v > -1e-3 && I.v < 1 + 1e-3) ts.push(I.u);
      if (!I) [s2.a, s2.b].forEach(q => { const pr = projeter(q, s1.a, s1.b); const t = pr.t / pr.L; if (pr.d < 0.02 && t > 1e-6 && t < 1 - 1e-6) ts.push(t); });
    });
    ts.sort((x, y) => x - y);
    for (let k = 0; k + 1 < ts.length; k++) {
      if (ts[k + 1] - ts[k] < 1e-6) continue;
      const pt = t => [s1.a[0] + (s1.b[0] - s1.a[0]) * t, s1.a[1] + (s1.b[1] - s1.a[1]) * t];
      morceaux.push({ a: pt(ts[k]), b: pt(ts[k + 1]), ep: s1.ep, w: s1.w });
    }
  });
  return morceaux.filter(m => dist(m.a, m.b) > 0.01);
}
const aireS = pts => pts.reduce((s_, p, i) => { const q = pts[(i + 1) % pts.length]; return s_ + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
function enveloppe(pts) {
  const P = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const bas = [], haut = [];
  P.forEach(p => { while (bas.length > 1 && cr(bas[bas.length - 2], bas[bas.length - 1], p) <= 1e-9) bas.pop(); bas.push(p); });
  [...P].reverse().forEach(p => { while (haut.length > 1 && cr(haut[haut.length - 2], haut[haut.length - 1], p) <= 1e-9) haut.pop(); haut.push(p); });
  return bas.slice(0, -1).concat(haut.slice(0, -1));
}
/* le tour extérieur des murs d'un niveau (axes des murs, sens inverse des aiguilles) ; null s'il n'y a pas assez de murs */
export function contourExterieur(P, nid) {
  const murs = P.elements.filter(e => e.type === "mur" && e.niveau === nid && e.statut !== "a_supprimer" && dist(e.geo.a, e.geo.b) > 0.05);
  if (murs.length < 3) return null;
  const M_ = mursRecolles(murs);
  const S = [], idx = p => { let i = S.findIndex(q => dist(q, p) < 0.03); if (i < 0) { S.push([...p]); i = S.length - 1; } return i; };
  const A = new Map(), lier = (i, j, m) => { if (!A.has(i)) A.set(i, []); if (!A.get(i).some(x => x.j === j)) A.get(i).push({ j, m }); };
  M_.forEach(m => { const i = idx(m.a), j = idx(m.b); if (i !== j) { lier(i, j, m); lier(j, i, m); } });
  let s0 = 0; S.forEach((p, i) => { if (p[1] < S[s0][1] - 1e-6 || (Math.abs(p[1] - S[s0][1]) < 1e-6 && p[0] < S[s0][0])) s0 = i; });
  /* on longe le bord : à chaque coin, on prend le mur qui tourne le plus à droite (l'extérieur reste à droite) */
  const ang = (i, j) => Math.atan2(S[j][1] - S[i][1], S[j][0] - S[i][0]);
  let prec = null, v = s0, dir = 0, ferme = false; const tour = [], ms = [];
  for (let n = 0; n < 4 * S.length + 8; n++) {
    const tous = A.get(v) || [], voisins = tous.filter(x => prec === null || x.j !== prec || tous.length === 1);
    if (!voisins.length) break;
    const retour = dir + Math.PI;
    let best = null, bd = Infinity;
    voisins.forEach(x => { let d = (ang(v, x.j) - retour) % (2 * Math.PI); if (d < 0) d += 2 * Math.PI; if (d <= 1e-9) d += 2 * Math.PI; if (d < bd) { bd = d; best = x; } });
    tour.push(v); ms.push(best.m);
    dir = ang(v, best.j); prec = v; v = best.j;
    if (v === s0) { ferme = true; break; }
  }
  let pts = tour.map(i => S[i]), eps = ms.map(m => m.ep);
  /* coins alignés : un seul côté */
  for (let k = 0; pts.length > 3 && k < pts.length; ) {
    const o = pts[(k + pts.length - 1) % pts.length], p = pts[k], q = pts[(k + 1) % pts.length];
    if (Math.abs((p[0] - o[0]) * (q[1] - p[1]) - (p[1] - o[1]) * (q[0] - p[0])) < 1e-4 * (dist(o, p) + dist(p, q))) { pts.splice(k, 1); eps.splice(k, 1); } else k++;
  }
  /* un tour qui ne se ferme pas, qui revient sur lui-même, ou bien plus petit que la maison : on prend le tour qui enveloppe tous les murs */
  const tousPts = M_.flatMap(m => [m.a, m.b]), env = enveloppe(tousPts), aEnv = Math.abs(aireS(env));
  const passeDeuxFois = new Set(tour).size < tour.length;
  if (!ferme || passeDeuxFois || pts.length < 3 || Math.abs(aireS(pts)) < 0.6 * aEnv) {
    pts = env.map(p => [r2(p[0]), r2(p[1])]);
    const epM = murs.map(w => w.geo.ep || 0.1).sort((x, y) => y - x)[0];
    eps = pts.map((p, k) => { const q = pts[(k + 1) % pts.length], m = M_.find(m => distSeg(m.a, p, q) < 0.05 && distSeg(m.b, p, q) < 0.05); return m ? m.ep : epM; });
  }
  pts = pts.map(p => [Math.round(p[0] * 1000) / 1000, Math.round(p[1] * 1000) / 1000]);
  if (aireS(pts) < 0) { pts = pts.reverse(); eps = eps.reverse(); eps.push(eps.shift()); }
  return { pts, eps };
}
/* l'intérieur d'un tour de murs : chaque côté rentre de la demi-épaisseur de son mur */
export function interieurContour(pts, eps) {
  const n = pts.length, lignes = pts.map((p, i) => {
    const q = pts[(i + 1) % n], L = dist(p, q) || 1, u = [(q[0] - p[0]) / L, (q[1] - p[1]) / L], g = [-u[1], u[0]], e = (eps[i] || 0.1) / 2;
    return { p: [p[0] + g[0] * e, p[1] + g[1] * e], u };
  });
  return lignes.map((l, i) => {
    const m = lignes[(i + n - 1) % n], den = m.u[0] * l.u[1] - m.u[1] * l.u[0];
    if (Math.abs(den) < 1e-9) return [r2(l.p[0]), r2(l.p[1])];
    const t = ((l.p[0] - m.p[0]) * l.u[1] - (l.p[1] - m.p[1]) * l.u[0]) / den;
    return [r2(m.p[0] + m.u[0] * t), r2(m.p[1] + m.u[1] * t)];
  });
}
/* un niveau tout neuf : les murs extérieurs du niveau voisin (celui du dessous, ou du dessus pour un sous-sol), et une pièce qui remplit l'intérieur */
export function niveauSource(P, nid, memeRempli = false) {
  if (!memeRempli && P.elements.some(e => e.niveau === nid)) return null;
  const L = niveauxTries(P), i = L.findIndex(n => n.id === nid), aMurs = n => contourExterieur(P, n.id);
  return L.slice(0, i).reverse().find(aMurs) || L.slice(i + 1).find(aMurs) || null;
}
/* refaire le tour : on retire les murs extérieurs et la pièce créés automatiquement, puis on les recrée */
export function murerNiveau(P, nid, statut = "existant", refaire = false) {
  const src = niveauSource(P, nid, refaire);
  if (!src) return false;
  const c = contourExterieur(P, src.id), N = niveauDe(P, nid), nomAuto = typeNiveau(N) === "combles" ? "Grenier" : (N && N.nom) || "Pièce";
  const retire = e => e.niveau === nid && ((e.type === "mur" && e.exterieur) || (e.type === "piece" && (e.auto || e.nom === nomAuto)));
  /* les portes et fenêtres des murs refaits gardent leur place : on les recolle au nouveau mur le plus proche */
  const aRecoller = refaire ? P.elements.filter(o => TYPES[o.type] && TYPES[o.type].forme === "ouverture" && o.niveau === nid).map(o => ({ o, pos: posOuverture(P, o) })).filter(x => x.pos && retire(x.pos.mur)) : [];
  if (refaire) P.elements = P.elements.filter(e => !retire(e));
  c.pts.forEach((p, k) => { const q = c.pts[(k + 1) % c.pts.length], w = creer("mur", nid, { a: [...p], b: [...q], ep: c.eps[k] }, statut); w.exterieur = true; P.elements.push(w); });
  const pc = creer("piece", nid, { pts: interieurContour(c.pts, c.eps) }, statut);
  pc.nom = nomAuto;
  pc.auto = true;
  if (!refaire || !P.elements.some(e => e.niveau === nid && e.type === "piece")) P.elements.push(pc);
  aRecoller.forEach(({ o, pos }) => {
    let best = null;
    P.elements.forEach(m => { if (m.type !== "mur" || m.niveau !== nid) return; const r = projeter([pos.x, pos.y], m.geo.a, m.geo.b); if (!best || r.d < best.r.d) best = { m, r }; });
    if (best) { o.geo.mur = best.m.id; o.geo.t = r2(best.r.tc); }
  });
  return true;
}
export const remplirGrenier = murerNiveau;
export const parId = (P, id) => P.elements.find(x => x.id === id);
export const duNiveau = (P, nid) => P.elements.filter(x => x.niveau === nid);
/* hauteur d'un mur : la sienne, ou celle du niveau ; un mur peut avoir une hauteur à chaque bout (ha, hb : sous une pente) */
const hauteurBase = (P, el) => (el.geo.h > 0 ? el.geo.h : niveauDe(P, el.niveau).h);
/* types d'étage ; « combles » = grenier mansardé : le plafond descend du faîte jusqu'aux murets, au-dessus des murs extérieurs */
export const TYPES_NIVEAU = [["sous_sol", "Cave / sous-sol"], ["rez", "Rez-de-chaussée"], ["etage", "Étage"], ["combles", "Grenier / combles mansardés"]];
export const typeNiveau = N => N.type || (N.e < 0 ? "sous_sol" : N.e === 0 ? "rez" : "etage");
export function toitNiveau(P, nid) {
  const N = niveauDe(P, nid);
  if (!N || N.type !== "combles") return null;
  const murs = P.elements.filter(e => e.type === "mur" && e.niveau === nid);
  if (!murs.length) return null;
  const xs = murs.flatMap(m => [m.geo.a[0], m.geo.b[0]]), ys = murs.flatMap(m => [m.geo.a[1], m.geo.b[1]]);
  const parX = N.faite !== "y"; // faîte parallèle à la rue (le long de x) : la pente descend vers l'avant et l'arrière
  const lo = parX ? Math.min(...ys) : Math.min(...xs), hi = parX ? Math.max(...ys) : Math.max(...xs);
  const H = N.h, mu = Math.min(N.muret > 0 ? N.muret : 1, H), demi = (hi - lo) / 2 || 1, mid = (lo + hi) / 2;
  const h = (x, y) => { const v = parX ? y : x; return mu + (H - mu) * Math.max(0, Math.min(1, Math.min(v - lo, hi - v) / demi)); };
  return { h, parX, mid, H, muret: mu };
}
export const hauteursMur = (P, el) => {
  const toit = !(el.geo.h > 0) && toitNiveau(P, el.niveau), h = hauteurBase(P, el);
  return [el.geo.ha > 0 ? el.geo.ha : toit ? toit.h(...el.geo.a) : h, el.geo.hb > 0 ? el.geo.hb : toit ? toit.h(...el.geo.b) : h];
};
/* le haut d'un mur le long de sa longueur : [t, hauteur]… (un pignon de grenier monte en pointe sous le faîte) */
export function profilMur(P, el) {
  const [hA, hB] = hauteursMur(P, el), L = dist(el.geo.a, el.geo.b), pr = [[0, hA], [L, hB]];
  /* pignon choisi à la main : la pointe au milieu du mur */
  if (el.geo.hp > 0 && L > 0.01) { pr.splice(1, 0, [L / 2, el.geo.hp]); return pr; }
  const toit = !(el.geo.h > 0) && !(el.geo.ha > 0) && !(el.geo.hb > 0) && toitNiveau(P, el.niveau);
  if (toit && L > 0.01) {
    const k = toit.parX ? 1 : 0, va = el.geo.a[k], vb = el.geo.b[k];
    if ((va - toit.mid) * (vb - toit.mid) < -1e-6) { const t = L * (toit.mid - va) / (vb - va); pr.splice(1, 0, [t, toit.H]); }
  }
  return pr;
}
export const hauteurMur = (P, el) => Math.max(...profilMur(P, el).map(q => q[1]));
/* une pièce coupée en deux par la ligne du faîte (pour un plafond en pente : chaque moitié est plane) */
export function moitiesSousFaite(pts, toit) {
  if (!toit) return [pts];
  const k = toit.parX ? 1 : 0, m = toit.mid;
  const couper = garder => {
    const out = [];
    pts.forEach((p, i) => {
      const q = pts[(i + 1) % pts.length], dp = (p[k] - m) * garder, dq = (q[k] - m) * garder;
      if (dp >= 0) out.push(p);
      if (dp * dq < 0) { const t = (m - p[k]) / (q[k] - p[k]); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
    });
    return out;
  };
  return [couper(1), couper(-1)].filter(q => q.length >= 3 && aire(q) > 1e-4);
}
/* hauteur d'un coin : tous les murs du niveau qui ont un bout sur ce point */
export function changerHauteurCoin(P, nid, p, v) {
  P.elements.forEach(w => {
    if (w.type !== "mur" || w.niveau !== nid) return;
    if (dist(w.geo.a, p) < 0.03) w.geo.ha = r2(v);
    if (dist(w.geo.b, p) < 0.03) w.geo.hb = r2(v);
  });
}
/* murs extérieurs : ce qu'on change sur un niveau se fait aussi aux autres niveaux.
   avant : Map id → { a, b, niveau } des murs extérieurs avant la modification. Renvoie le nombre de niveaux ajustés. */
export const photoExterieurs = P => new Map(P.elements.filter(w => w.type === "mur" && w.exterieur).map(w => [w.id, { a: [...w.geo.a], b: [...w.geo.b], niveau: w.niveau }]));
export function propagerExterieurs(P, avant) {
  const cibles = new Map(), cle = (nid, p) => `${nid}|${p[0].toFixed(3)}|${p[1].toFixed(3)}`;
  avant.forEach((o, id) => {
    const w = parId(P, id);
    if (!w || w.type !== "mur" || w.niveau !== o.niveau) return;
    const da = [w.geo.a[0] - o.a[0], w.geo.a[1] - o.a[1]], db = [w.geo.b[0] - o.b[0], w.geo.b[1] - o.b[1]];
    if (Math.hypot(...da) < 0.005 && Math.hypot(...db) < 0.005) return;
    const L = dist(o.a, o.b) || 1, u = [(o.b[0] - o.a[0]) / L, (o.b[1] - o.a[1]) / L], nr = [-u[1], u[0]];
    const dn = (da[0] * nr[0] + da[1] * nr[1] + db[0] * nr[0] + db[1] * nr[1]) / 2;
    P.elements.forEach(x => {
      if (x.type !== "mur" || !x.exterieur || x.niveau === o.niveau) return;
      const L2 = dist(x.geo.a, x.geo.b);
      if (L2 < 0.05) return;
      const u2 = [(x.geo.b[0] - x.geo.a[0]) / L2, (x.geo.b[1] - x.geo.a[1]) / L2];
      if (Math.abs(u[0] * u2[1] - u[1] * u2[0]) > 0.06) return; /* pas parallèle */
      const ra = projeter(x.geo.a, o.a, o.b), rb = projeter(x.geo.b, o.a, o.b);
      if (Math.abs(ra.s) > 0.25 || Math.abs(rb.s) > 0.25) return; /* pas sur la même ligne */
      if (Math.max(ra.t, rb.t) < -0.2 || Math.min(ra.t, rb.t) > L + 0.2) return; /* pas en face */
      [[x.geo.a, ra], [x.geo.b, rb]].forEach(([p, r]) => {
        const d = Math.abs(r.t) < 0.25 ? da : Math.abs(r.t - L) < 0.25 ? db : [nr[0] * dn, nr[1] * dn];
        cibles.set(cle(x.niveau, p), { nid: x.niveau, p: [...p], q: [r2(p[0] + d[0]), r2(p[1] + d[1])] });
      });
    });
  });
  if (!cibles.size) return 0;
  /* tous les bouts de murs posés sur ces points suivent (les murs voisins restent attachés) */
  const niveaux = new Set(), aFaire = [];
  cibles.forEach(c => {
    P.elements.forEach(w => { if (w.type === "mur" && w.niveau === c.nid) ["a", "b"].forEach(k => { if (dist(w.geo[k], c.p) < 0.03) aFaire.push([w, k, c.q]); }); });
  });
  aFaire.forEach(([w, k, q]) => { w.geo[k] = [...q]; niveaux.add(w.niveau); });
  return niveaux.size;
}
/* les murs qui suivent un mur bout à bout, sans embranchement et sans revenir au départ (sinon null) */
export function chaineApres(P, el) {
  const murs = P.elements.filter(w => w.type === "mur" && w.niveau === el.niveau && w.id !== el.id), pres = (u, v) => dist(u, v) < 0.03;
  const out = [];
  let bout = el.geo.b;
  for (let n = 0; n < 200; n++) {
    const suiv = murs.filter(w => !out.includes(w) && (pres(w.geo.a, bout) || pres(w.geo.b, bout)));
    if (!suiv.length) return out.length ? out : null;
    if (suiv.length > 1) return null;
    const w = suiv[0];
    out.push(w);
    bout = pres(w.geo.a, bout) ? w.geo.b : w.geo.a;
    if (pres(bout, el.geo.a)) return null; /* pièce fermée */
  }
  return null;
}
/* nouvelle longueur d'un mur : le début reste, le bout bouge.
   Pendant un tracé (pts, murs) ou pour une suite ouverte de cloisons, la suite se décale en gardant ses longueurs ; sinon le voisin suit le coin. */
export function allongerMur(P, el, v, trace = null) {
  const { a, b } = el.geo, l0 = dist(a, b) || 1, q = [r2(a[0] + ((b[0] - a[0]) * v) / l0), r2(a[1] + ((b[1] - a[1]) * v) / l0)];
  const d = [q[0] - b[0], q[1] - b[1]], dec = p => [r2(p[0] + d[0]), r2(p[1] + d[1])];
  const s = trace && trace.murs ? trace.murs.indexOf(el.id) : -1;
  if (s >= 0 && trace.pts[s + 1] && dist(trace.pts[s + 1], b) < 0.01) {
    for (let i = s + 1; i < trace.pts.length; i++) trace.pts[i] = dec(trace.pts[i]);
    trace.murs.slice(s + 1).forEach(wid => { const w = parId(P, wid); if (w) { w.geo.a = dec(w.geo.a); w.geo.b = dec(w.geo.b); } });
    el.geo.b = q;
    return;
  }
  const chaine = chaineApres(P, el);
  if (chaine) { chaine.forEach(w => { w.geo.a = dec(w.geo.a); w.geo.b = dec(w.geo.b); }); el.geo.b = q; }
  else deplacerBout(P, el, "b", q);
}
export const hauteurNiveau = (P, nid) => niveauDe(P, nid).h;

/* crée un élément d'un type, avec les valeurs par défaut */
/* noms qui font d'une pièce une pièce extérieure (pas de plafond, pas dans la surface habitable) */
export const PIECES_EXT = ["Terrasse", "Jardin", "Balcon", "Cour", "Allée", "Carport", "Pergola"];
export function creer(type, niveau, geo, statutId) {
  const T = TYPES[type] || {};
  const el = { id: nouvelId(), type, niveau, statut: statutId || (T.existant ? "existant" : "a_creer"), note: "", photos: [], geo: { ...geo } };
  if (T.forme === "mur") { el.geo.ep = el.geo.ep || 0.1; el.faces = { A: { statut: "existant" }, B: { statut: "existant" } }; }
  if (T.forme === "piece") { el.nom = el.nom || "Pièce"; el.faces = { sol: { statut: "existant" }, plafond: { statut: "existant" } }; }
  if (T.forme === "ouverture") { el.geo.l = el.geo.l || T.l; el.geo.h = el.geo.h || T.h; if (el.geo.b == null) el.geo.b = T.b; }
  if (T.forme === "velux") { el.geo.l = el.geo.l || T.l; el.geo.p = el.geo.p || T.p; el.geo.rot = el.geo.rot || 0; }
  if (T.forme === "point") { el.geo.rot = el.geo.rot || 0; el.quantite = 1; }
  if (T.forme === "escalier") { el.geo.larg = el.geo.larg || 0.9; }
  return el;
}

/* ---------- murs et ouvertures ---------- */
export const ouverturesDuMur = (P, mur) => P.elements.filter(o => TYPES[o.type] && TYPES[o.type].forme === "ouverture" && o.geo.mur === mur.id);
export const longueur = el => dist(el.geo.a, el.geo.b);
/* la ligne de foulée d'un escalier (avec ses coudes) et sa longueur */
export const ligneEscalier = el => [el.geo.a, ...(el.geo.via || []), el.geo.b];
export const longueurLigne = L => L.slice(1).reduce((s, q, i) => s + dist(L[i], q), 0);
/* retire les points inutiles d'une ligne (doublons, points alignés) */
export function simplifierLigne(L) {
  const out = [];
  L.forEach(q => { if (!out.length || dist(out[out.length - 1], q) > 0.05) out.push(q); });
  for (let i = out.length - 2; i >= 1; i--) {
    const a = out[i - 1], b = out[i], c = out[i + 1], u = [b[0] - a[0], b[1] - a[1]], v = [c[0] - b[0], c[1] - b[1]];
    if (Math.abs(u[0] * v[1] - u[1] * v[0]) < 0.08 * Math.hypot(...u) * Math.hypot(...v)) out.splice(i, 1);
  }
  return out;
}
/* ajouter un quart tournant : un coude au milieu du plus long tronçon, décalé d'un côté (on le tire ensuite au bon endroit) */
export function ajouterTournant(el) {
  const L = ligneEscalier(el);
  let k = 0;
  for (let i = 1; i < L.length - 1; i++) if (dist(L[i], L[i + 1]) > dist(L[k], L[k + 1])) k = i;
  const a = L[k], b = L[k + 1];
  el.geo.via = [...(el.geo.via || [])];
  el.geo.via.splice(k, 0, [r2((a[0] + b[0]) / 2), r2((a[1] + b[1]) / 2)]);
  /* le coude devient un angle droit : le bout suivant pivote d'un quart de tour autour du coude */
  const c = el.geo.via[k], fin = k + 1 < el.geo.via.length ? el.geo.via[k + 1] : el.geo.b, d = [fin[0] - c[0], fin[1] - c[1]];
  const q = [r2(c[0] - d[1]), r2(c[1] + d[0])];
  if (k + 1 < el.geo.via.length) el.geo.via[k + 1] = q; else el.geo.b = q;
}
/* ---------- marches, palier et matériaux d'un escalier ----------
   geo.marches : nombre total de marches (sinon calculé, environ 19 cm chacune)
   geo.palier : le quart tournant (0 = le 1er) qui est un palier plat ; geo.marchesPalier : marches pour y monter
   geo.mat / geo.matPalier : matériau des marches / du palier */
export const MATERIAUX = [["bois", "Bois"], ["carrelage", "Carrelage"], ["beton", "Béton"], ["pierre", "Pierre"], ["metal", "Métal"], ["moquette", "Moquette"]];
export const COUL_MAT = { bois: "#C9A27A", carrelage: "#DCD8CF", beton: "#B9B8B2", pierre: "#CBC2B1", metal: "#9AA3AD", moquette: "#A99C8C" };
export const nomMat = k => (MATERIAUX.find(m => m[0] === k) || MATERIAUX[0])[1];
export function profilEscalier(P, el) {
  const H = hauteurNiveau(P, el.niveau) + 0.2, Lg = ligneEscalier(el), Ltot = longueurLigne(Lg), h = el.geo.larg / 2, nv = (el.geo.via || []).length;
  const n = Math.max(2, Math.round(+el.geo.marches) || Math.max(3, Math.round(H / 0.19))), mont = H / n;
  const pi = el.geo.palier, ok = Number.isInteger(pi) && pi >= 0 && pi < nv;
  let palier = null, bornes = [];
  if (ok) {
    let sV = 0;
    for (let k = 0; k <= pi; k++) sV += dist(Lg[k], Lg[k + 1]);
    const nP = Math.max(1, Math.min(n - 1, Math.round(+el.geo.marchesPalier) || Math.round(n / 2)));
    const s0 = Math.max(0.05, sV - h), s1 = Math.min(Ltot - 0.05, sV + h), p1 = s0 / nP, p2 = Math.max(0.01, Ltot - s1) / (n - nP);
    palier = { i: pi, nP, z: nP * mont, s0, s1, centre: Lg[pi + 1], mat: el.geo.matPalier || "carrelage" };
    for (let k = 1; k < nP; k++) bornes.push(k * p1);
    bornes.push(s0, s1);
    for (let k = 1; k < n - nP; k++) bornes.push(s1 + k * p2);
    const hauteur = s => (s < s0 ? Math.min(nP, Math.floor(s / p1) + 1) : s <= s1 ? nP : Math.min(n, nP + Math.floor((s - s1) / p2) + 1)) * mont;
    return { n, mont, H, Ltot, palier, bornes, hauteur, mat: el.geo.mat || "bois" };
  }
  const pas = Ltot / n;
  for (let k = 1; k < n; k++) bornes.push(k * pas);
  return { n, mont, H, Ltot, palier, bornes, hauteur: s => Math.min(n, Math.floor(s / pas) + 1) * mont, mat: el.geo.mat || "bois" };
}
/* le sol d'une pièce : 0, ou la hauteur du palier sur lequel elle est posée */
export function solPiece(P, pc) {
  const id = pc.geo && pc.geo.surPalier;
  if (!id) return 0;
  const e = parId(P, id);
  if (!e || e.type !== "escalier") return 0;
  const pr = profilEscalier(P, e);
  return pr.palier ? pr.palier.z : 0;
}
/* les paliers d'un niveau (pour y poser une pièce) */
export const paliersDu = (P, nid) => P.elements.filter(e => e.type === "escalier" && e.niveau === nid && profilEscalier(P, e).palier);
/* hauteur du sol sous un point (visite) : sur les marches, sur un palier, dans une pièce posée sur un palier */
export function hauteurSol(P, nid, p) {
  let z = null;
  P.elements.forEach(e => {
    if (e.niveau !== nid || e.type !== "escalier" || z !== null) return;
    const Lg = ligneEscalier(e), pr = profilEscalier(P, e), h = e.geo.larg / 2;
    let s = 0;
    for (let k = 0; k + 1 < Lg.length; k++) {
      const r = projeter(p, Lg[k], Lg[k + 1]);
      if (r.d <= h + 0.02 && r.t >= -h && r.t <= r.L + h) { z = pr.hauteur(Math.max(0, Math.min(pr.Ltot - 1e-6, s + r.tc))); break; }
      s += r.L;
    }
  });
  if (z !== null) return z;
  const pc = pieceEn(P, nid, p);
  return pc ? solPiece(P, pc) : 0;
}
export function detailEscalier(P, el) {
  const pr = profilEscalier(P, el), nv = (el.geo.via || []).length;
  let t = `largeur ${Math.round(el.geo.larg * 100)} cm · ${pr.n} marches en ${nomMat(pr.mat).toLowerCase()}`;
  if (nv) t += ` · ${nv} quart${nv > 1 ? "s" : ""} tournant${nv > 1 ? "s" : ""}`;
  if (pr.palier) t += ` · palier en ${nomMat(pr.palier.mat).toLowerCase()} après ${pr.palier.nP} marche${pr.palier.nP > 1 ? "s" : ""} (${String(Math.round(pr.palier.z * 100) / 100).replace(".", ",")} m)`;
  return t;
}
export function retirerTournant(el) { if (el.geo.via && el.geo.via.length) { el.geo.via.pop(); if (!el.geo.via.length) delete el.geo.via; if (el.geo.palier != null && el.geo.palier >= (el.geo.via || []).length) delete el.geo.palier; } }
/* position (x, y) et direction d'une ouverture dans son mur */
export function posOuverture(P, o) {
  const m = parId(P, o.geo.mur);
  if (!m) return null;
  const L = longueur(m) || 1e-9, ux = (m.geo.b[0] - m.geo.a[0]) / L, uy = (m.geo.b[1] - m.geo.a[1]) / L;
  const t = Math.max(o.geo.l / 2, Math.min(L - o.geo.l / 2, o.geo.t));
  return { mur: m, t, ux, uy, x: m.geo.a[0] + ux * t, y: m.geo.a[1] + uy * t, a: [m.geo.a[0] + ux * (t - o.geo.l / 2), m.geo.a[1] + uy * (t - o.geo.l / 2)], b: [m.geo.a[0] + ux * (t + o.geo.l / 2), m.geo.a[1] + uy * (t + o.geo.l / 2)] };
}
/* un rectangle (le long du mur t0→t1, en hauteur z0→z1) moins les ouvertures : liste de rectangles pleins.
   Sert à construire les murs en 3D et à calculer les m² d'une face. */
export function rectsSansOuvertures(t0, t1, z0, z1, trous) {
  const T = trous.map(o => ({ t0: Math.max(t0, o.t0), t1: Math.min(t1, o.t1), z0: Math.max(z0, o.z0), z1: Math.min(z1, o.z1) })).filter(o => o.t1 > o.t0 + 1e-6 && o.z1 > o.z0 + 1e-6);
  const xs = [...new Set([t0, t1, ...T.flatMap(o => [o.t0, o.t1])])].sort((a, b) => a - b), out = [];
  for (let i = 0; i < xs.length - 1; i++) {
    const a = xs[i], b = xs[i + 1];
    if (b - a < 1e-6) continue;
    const m = (a + b) / 2, coupes = T.filter(o => o.t0 <= m && o.t1 >= m).sort((p, q) => p.z0 - q.z0);
    let z = z0;
    coupes.forEach(o => { if (o.z0 > z + 1e-6) out.push({ t0: a, t1: b, z0: z, z1: o.z0 }); z = Math.max(z, o.z1); });
    if (z1 > z + 1e-6) out.push({ t0: a, t1: b, z0: z, z1 });
  }
  return out;
}
export function trousDuMur(P, mur) {
  return ouverturesDuMur(P, mur).map(o => { const p = posOuverture(P, o); if (!p) return null; const z = baseOuverture(P, o); return { t0: p.t - o.geo.l / 2, t1: p.t + o.geo.l / 2, z0: z, z1: z + o.geo.h, o }; }).filter(Boolean);
}
/* une porte ou une fenêtre d'une pièce posée sur un palier monte avec elle (le plus haut des deux côtés du mur) */
export function surelevation(P, o) {
  const p = posOuverture(P, o);
  if (!p) return 0;
  const d = (p.mur.geo.ep || 0.1) / 2 + 0.15, n = [-p.uy, p.ux];
  return Math.max(0, ...[1, -1].map(k => { const pc = pieceEn(P, p.mur.niveau, [p.x + n[0] * d * k, p.y + n[1] * d * k]); return pc ? solPiece(P, pc) : 0; }));
}
export const baseOuverture = (P, o) => (o.geo.b || 0) + surelevation(P, o);
/* la zone d'une face (toute la face par défaut, ou une partie : de / à en longueur et en hauteur) */
export function zoneFace(P, mur, f) {
  const L = longueur(mur), H = hauteurMur(P, mur), z = (mur.faces || {})[f] || {};
  const lim = (v, d, max) => (v === "" || v == null || !isFinite(+v) ? d : Math.max(0, Math.min(max, +v)));
  return { t0: lim(z.t0, 0, L), t1: lim(z.t1, L, L), z0: lim(z.h0, 0, H), z1: lim(z.h1, H, H) };
}
/* m² d'une face de mur (ouvertures déduites) */
export function surfaceFace(P, mur, f) {
  const z = zoneFace(P, mur, f), Z = (mur.faces || {})[f] || {};
  /* sans zone choisie à la main : on compte les morceaux de face visibles (entre les murs qui la touchent) */
  if ((Z.t0 === "" || Z.t0 == null) && (Z.t1 === "" || Z.t1 == null) && mur.statut !== "a_supprimer" && mursActifs(P, mur.niveau).includes(mur)) {
    const F = facesVisibles(P, mur)[f] || [], trous = trousDuMur(P, mur);
    return F.reduce((s, [t0, t1]) => s + rectsSansOuvertures(t0, t1, z.z0, z.z1, trous).reduce((u, r) => u + (r.t1 - r.t0) * (r.z1 - r.z0), 0), 0);
  }
  return rectsSansOuvertures(z.t0, z.t1, z.z0, z.z1, trousDuMur(P, mur)).reduce((s, r) => s + (r.t1 - r.t0) * (r.z1 - r.z0), 0);
}
/* la pièce qui contient un point (pour dire « face côté Cuisine ») */
/* où écrire le nom d'une pièce : au centre, sauf si d'autres pièces sont dessinées dedans (le grand espace d'un étage) : alors dans la partie libre la plus large */
export function posNom(P, el) {
  const c = centre(el.geo.pts), dedansMoi = P.elements.filter(x => x !== el && x.type === "piece" && x.niveau === el.niveau && x.geo.pts && x.geo.pts.length >= 3 && dedans(centre(x.geo.pts), el.geo.pts));
  if (!dedansMoi.length) return c;
  const xs = el.geo.pts.map(p => p[0]), ys = el.geo.pts.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const pas = Math.max(0.2, Math.max(x1 - x0, y1 - y0) / 40), bords = pts => pts.map((p, i) => [p, pts[(i + 1) % pts.length]]);
  const segs = bords(el.geo.pts).concat(...dedansMoi.map(x => bords(x.geo.pts)));
  let best = c, bd = -1;
  for (let x = x0 + pas / 2; x < x1; x += pas) for (let y = y0 + pas / 2; y < y1; y += pas) {
    const q = [x, y];
    if (!dedans(q, el.geo.pts) || dedansMoi.some(o => dedans(q, o.geo.pts))) continue;
    const d = Math.min(...segs.map(([a, b]) => distSeg(q, a, b)));
    if (d > bd + 1e-6) { bd = d; best = q; }
  }
  return best;
}
/* reprendre les cloisons d'un autre niveau (les murs qui ne sont pas au bord de la maison), sauf celles déjà là */
export function copierCloisons(P, nid, srcId, statut = "existant") {
  const c = contourExterieur(P, srcId), surBord = w => c && c.pts.some((p, k) => { const q = c.pts[(k + 1) % c.pts.length]; return distSeg(w.geo.a, p, q) < 0.15 && distSeg(w.geo.b, p, q) < 0.15; });
  const ici = P.elements.filter(e => e.type === "mur" && e.niveau === nid);
  let n = 0;
  P.elements.filter(e => e.type === "mur" && e.niveau === srcId && e.statut !== "a_supprimer" && !e.exterieur && !surBord(e)).forEach(w => {
    if (ici.some(x => (dist(x.geo.a, w.geo.a) < 0.05 && dist(x.geo.b, w.geo.b) < 0.05) || (dist(x.geo.a, w.geo.b) < 0.05 && dist(x.geo.b, w.geo.a) < 0.05))) return;
    P.elements.push(creer("mur", nid, { a: [...w.geo.a], b: [...w.geo.b], ep: w.geo.ep }, statut)); n++;
  });
  return n;
}
export function pieceEn(P, nid, p) {
  return P.elements.find(x => x.type === "piece" && x.niveau === nid && x.geo.pts && x.geo.pts.length >= 3 && dedans(p, x.geo.pts));
}
export function coteFace(P, mur, f) {
  const { a, b, ep } = mur.geo, L = longueur(mur) || 1, ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L, s = f === "A" ? 1 : -1, d = ep / 2 + 0.25;
  const cote = k => [(a[0] + b[0]) / 2 - uy * d * k, (a[1] + b[1]) / 2 + ux * d * k];
  const pc = pieceEn(P, mur.niveau, cote(s));
  if (pc) return pc.nom;
  if (pieceEn(P, mur.niveau, cote(-s))) return "extérieur";
  /* pas de pièce dessinée : on dit de quel côté du plan */
  const nx = -uy * s, ny = ux * s;
  return Math.abs(nx) > Math.abs(ny) ? (nx > 0 ? "droit du plan" : "gauche du plan") : ny > 0 ? "haut du plan" : "bas du plan";
}
/* déplacer un bout de mur : les murs qui partaient du même point suivent */
export function deplacerBout(P, mur, k, q) {
  const avant = mur.geo[k];
  P.elements.forEach(w => { if (w.type === "mur" && w.id !== mur.id && w.niveau === mur.niveau) ["a", "b"].forEach(kk => { if (dist(w.geo[kk], avant) < 0.03) w.geo[kk] = [...q]; }); });
  mur.geo[k] = [...q];
}
/* le mur le plus proche d'un point (distance au trait du mur) */
export function murProche(P, nid, p, max = 0.6, sauf) {
  let best = null;
  P.elements.forEach(m => {
    if (m.type !== "mur" || m.niveau !== nid || m.id === sauf) return;
    const r = projeter(p, m.geo.a, m.geo.b);
    if (r.L < 0.2 || r.d > max) return;
    if (!best || r.d < best.r.d) best = { m, r };
  });
  return best;
}
/* place un équipement mural contre la face du mur la plus proche (et le tourne vers la pièce) */
export function collerAuMur(P, el, p) {
  const T = TYPES[el.type];
  const mp = T && T.mural ? murProche(P, el.niveau, p, 0.6) : null;
  if (!mp) { el.geo.x = r2(p[0]); el.geo.y = r2(p[1]); delete el.geo.mur; return false; }
  const { m, r } = mp, s = r.s >= 0 ? 1 : -1, off = m.geo.ep / 2 + T.d[1] / 2 + 0.005;
  const tc = Math.max(T.d[0] / 2, Math.min(r.L - T.d[0] / 2, r.tc));
  el.geo.x = r2(m.geo.a[0] + r.ux * tc - r.uy * off * s);
  el.geo.y = r2(m.geo.a[1] + r.uy * tc + r.ux * off * s);
  /* rot : direction de la face avant de l'équipement (vers la pièce) */
  el.geo.rot = Math.round((Math.atan2(r.ux * s, -r.uy * s) * 180) / Math.PI);
  el.geo.mur = m.id;
  return true;
}

/* ---------- ce qui concerne chaque métier ---------- */
const faitQqch = s => s && s !== "existant";
export function travauxDe(el) {
  return faitQqch(el.statut) || Object.values(el.faces || {}).some(f => faitQqch(f && f.statut));
}
export function metiersDe(el) {
  const T = TYPES[el.type] || {}, M = new Set();
  if (T.forme === "mur") {
    if (faitQqch(el.statut)) M.add("gros_oeuvre");
    if (Object.values(el.faces || {}).some(f => faitQqch(f && f.statut))) M.add("plafonnage");
  } else if (T.forme === "piece") {
    if (faitQqch(el.faces && el.faces.plafond && el.faces.plafond.statut)) M.add("plafonnage");
    if (faitQqch(el.faces && el.faces.sol && el.faces.sol.statut)) M.add("gros_oeuvre");
  } else if (T.metier) M.add(T.metier);
  return [...M];
}
/* visible avec un filtre métier : les murs et les pièces restent toujours (pour se repérer), en gris s'ils ne le concernent pas */
export const concerne = (el, filtre) => !filtre || metiersDe(el).includes(filtre);
export const toujoursVisible = el => ["mur", "piece", "escalier"].includes(el.type);

/* ---------- supprimer, dupliquer, déplacer, tourner ---------- */
export function supprimer(P, id) {
  const el = parId(P, id);
  if (!el) return;
  const enlever = new Set([id]);
  if (el.type === "mur") ouverturesDuMur(P, el).forEach(o => enlever.add(o.id));
  P.elements = P.elements.filter(x => !enlever.has(x.id));
}
/* couper un mur en deux à la distance t du bout A ; les portes et fenêtres vont sur le bon morceau */
export function couperMur(P, id, t) {
  const m = parId(P, id);
  if (!m || m.type !== "mur") return null;
  const L = longueur(m);
  t = Math.round(t * 20) / 20;
  if (t < 0.1 || t > L - 0.1) return null;
  const ux = (m.geo.b[0] - m.geo.a[0]) / L, uy = (m.geo.b[1] - m.geo.a[1]) / L, c = [r2(m.geo.a[0] + ux * t), r2(m.geo.a[1] + uy * t)];
  const n = clone(m); n.id = nouvelId(); n.photos = [];
  n.geo.a = [...c]; m.geo.b = [...c];
  /* une zone partielle de face ne suit pas la coupe : on la retire */
  [m, n].forEach(w => Object.values(w.faces || {}).forEach(F => ["t0", "t1"].forEach(k => delete F[k])));
  P.elements.filter(o => TYPES[o.type].forme === "ouverture" && o.geo.mur === m.id && o.geo.t > t).forEach(o => { o.geo.mur = n.id; o.geo.t = r2(Math.max(o.geo.l / 2, Math.min(L - t - o.geo.l / 2, o.geo.t - t))); });
  P.elements.filter(o => TYPES[o.type].forme === "ouverture" && o.geo.mur === m.id).forEach(o => { o.geo.t = r2(Math.max(o.geo.l / 2, Math.min(t - o.geo.l / 2, o.geo.t))); });
  P.elements.push(n);
  return n;
}
/* ---------- deux modes : « Ma maison » (la maison telle qu'elle est) et « Travaux » ----------
   Les éléments créés en mode Travaux portent travaux: true (ils n'existent pas encore).
   En mode Ma maison, on voit la maison seule : sans ces éléments, tout « Existant », sans faces à refaire. */
/* le nom d'une pièce selon le curseur : une pièce existante peut changer de nom après travaux (cuisine → salle à manger) */
export function nomVu(el, travaux, v = 1) {
  const ap = travaux && el.nomApres && el.nomApres !== el.nom;
  if (!ap) return { nom: el.nom, autre: null, apres: false };
  return v >= 0.5 ? { nom: el.nomApres, autre: el.nom, apres: true } : { nom: el.nom, autre: el.nomApres, apres: false };
}
export function vueMaison(P) {
  const Q = clone(P);
  const caches = new Set(Q.elements.filter(e => e.travaux).map(e => e.id));
  Q.elements = Q.elements.filter(e => !caches.has(e.id) && !(TYPES[e.type].forme === "ouverture" && caches.has(e.geo.mur)));
  Q.elements.forEach(e => { e.statut = "existant"; e.faces = {}; delete e.nomApres; });
  Q.niveaux.forEach(n => delete n.rehausse);
  return Q;
}
/* remplacer une ouverture (fenêtre → porte…) : la nouvelle se pose au même endroit, à faire en travaux, et garde le lien */
export function remplacerOuverture(P, ancien, type) {
  const T = TYPES[type], mur = parId(P, ancien.geo.mur);
  if (!T || T.forme !== "ouverture" || !mur) return null;
  const L = longueur(mur), l = Math.min(T.l, L);
  const el = creer(type, ancien.niveau, { mur: mur.id, t: r2(Math.max(l / 2, Math.min(L - l / 2, ancien.geo.t))), l }, "a_remplacer");
  el.travaux = true; el.remplace = ancien.id;
  P.elements.push(el);
  return el;
}
/* l'ouverture d'avant, quand une autre la remplace */
/* l'ouverture d'avant, quand une autre la remplace : par le bouton « Remplacer », ou parce qu'une ouverture nouvelle est posée au même endroit du même mur */
export function remplacees(P) {
  const r = new Set(P.elements.filter(e => e.remplace).map(e => e.remplace));
  const ouv = P.elements.filter(e => TYPES[e.type] && TYPES[e.type].forme === "ouverture" && e.geo.mur != null);
  const neuves = ouv.filter(e => e.travaux && e.statut !== "a_supprimer");
  if (neuves.length) ouv.forEach(o => {
    if (o.travaux || r.has(o.id)) return;
    if (neuves.some(n => n.geo.mur === o.geo.mur && Math.abs((n.geo.t || 0) - (o.geo.t || 0)) < ((n.geo.l || 0) + (o.geo.l || 0)) / 2 - 0.05)) r.add(o.id);
  });
  return r;
}
/* la maison après travaux, en 3D : les ouvertures remplacées disparaissent */
export function sansRemplacees(P) {
  const r = remplacees(P);
  if (!r.size) return P;
  return { ...P, elements: P.elements.filter(e => !r.has(e.id)) };
}
/* curseur Avant ↔ Après (0 = la maison d'avant, 0,5 = tout, 1 = la maison d'après) :
   l'opacité des éléments nouveaux (travaux) et de ceux qui disparaissent (à supprimer, remplacés) ; id → opacité (absent = 1) */
export function opAvantApres(P, v) {
  const r = remplacees(P), m = new Map();
  if (v == null || Math.abs(v - 0.5) < 0.01) return m;
  const base = e => e.travaux ? Math.min(1, 2 * v) : (e.statut === "a_supprimer" || r.has(e.id)) ? Math.min(1, 2 * (1 - v)) : 1;
  P.elements.forEach(e => {
    let o = base(e);
    if (TYPES[e.type] && TYPES[e.type].forme === "ouverture") { const w = parId(P, e.geo.mur); if (w) o = Math.min(o, base(w)); }
    if (o < 1) m.set(e.id, Math.max(0, r2(o)));
  });
  return m;
}
/* la maison montrée selon le curseur : seul ce qui est devenu invisible est retiré (le reste se fond en transparence) */
export function vueAvantApres(P, v) {
  const op = opAvantApres(P, v), rh = P.niveaux.some(n => n.rehausse);
  if (!op.size && !rh) return P;
  return { ...P, elements: op.size ? P.elements.filter(e => (op.get(e.id) ?? 1) > 0.02) : P.elements, niveaux: rh ? niveauxApres(P, v) : P.niveaux };
}
/* grenier rehaussé après travaux : le faîte et les murets montent avec le curseur Avant → Après */
export function niveauxApres(P, v = 1) {
  const t = Math.max(0, Math.min(1, v));
  return P.niveaux.map(n => {
    const R = n.rehausse;
    if (!R) return n;
    const m0 = n.muret > 0 ? n.muret : 1;
    return { ...n, h: r2(n.h + ((R.h > 0 ? R.h : n.h) - n.h) * t), muret: r2(m0 + ((R.muret > 0 ? R.muret : m0) - m0) * t) };
  });
}
export const modeDe = P => P.mode || (P.elements.some(e => e.statut !== "existant" || Object.values(e.faces || {}).some(F => F && F.statut && F.statut !== "existant")) ? "travaux" : "maison");
export function dupliquer(P, id) {
  const el = parId(P, id);
  if (!el) return null;
  const c = clone(el); c.id = nouvelId(); c.photos = [];
  const D = 0.5, g = c.geo;
  if (g.a) { g.a = [r2(g.a[0] + D), r2(g.a[1] - D)]; g.b = [r2(g.b[0] + D), r2(g.b[1] - D)]; }
  if (g.via) g.via = g.via.map(([x, y]) => [r2(x + D), r2(y - D)]);
  if (g.pts) g.pts = g.pts.map(([x, y]) => [r2(x + D), r2(y - D)]);
  if (g.x != null) { g.x = r2(g.x + D); g.y = r2(g.y - D); delete g.mur; }
  if (TYPES[c.type].forme === "ouverture") { const m = parId(P, g.mur); g.t = Math.min(longueur(m) - g.l / 2, g.t + g.l + 0.2); }
  if (c.type === "piece") c.nom = c.nom + " (copie)";
  P.elements.push(c);
  /* un mur copié emporte ses portes et fenêtres */
  if (el.type === "mur") ouverturesDuMur(P, el).forEach(o => { const co = clone(o); co.id = nouvelId(); co.photos = []; co.geo.mur = c.id; P.elements.push(co); });
  return c;
}
/* copier plusieurs éléments sur un autre niveau, au même endroit ; un mur emporte ses portes et fenêtres,
   une ouverture seule se pose sur le mur le plus proche du niveau visé (sinon elle est laissée) */
export function copierVersNiveau(P, ids, nid, statut = null) {
  const S = new Set(ids);
  P.elements.forEach(e => { if (S.has(e.id) && e.type === "mur") ouverturesDuMur(P, e).forEach(o => S.add(o.id)); });
  const tous = P.elements.filter(e => S.has(e.id) && e.niveau !== nid && TYPES[e.type]), map = {}, faits = [];
  let rates = 0;
  const copie = e => {
    const c = clone(e); c.id = nouvelId(); c.niveau = nid; c.photos = [];
    delete c.verrou; delete c.remplace; delete c.auto;
    if (statut && TYPES[c.type].forme !== "piece") c.statut = statut;
    map[e.id] = c.id; return c;
  };
  tous.filter(e => TYPES[e.type].forme !== "ouverture").forEach(e => { const c = copie(e); P.elements.push(c); faits.push(c); });
  /* un équipement collé à un mur suit la copie du mur, sinon il reste libre */
  faits.forEach(c => { if (c.geo.mur != null) { if (map[c.geo.mur]) c.geo.mur = map[c.geo.mur]; else delete c.geo.mur; } });
  tous.filter(e => TYPES[e.type].forme === "ouverture").forEach(o => {
    let c;
    if (map[o.geo.mur]) { c = copie(o); c.geo.mur = map[o.geo.mur]; }
    else {
      const p = posOuverture(P, o), mp = p && murProche(P, nid, [p.x, p.y], 0.4);
      if (!mp) { rates++; return; }
      c = copie(o); c.geo.mur = mp.m.id; c.geo.t = r2(Math.max(o.geo.l / 2, Math.min(mp.r.L - o.geo.l / 2, mp.r.tc)));
    }
    P.elements.push(c); faits.push(c);
  });
  return { faits, rates };
}
export function centreDe(P, el) {
  const g = el.geo, f = (TYPES[el.type] || {}).forme;
  if (g.via) return centre(ligneEscalier(el));
  if (g.a) return [(g.a[0] + g.b[0]) / 2, (g.a[1] + g.b[1]) / 2];
  if (g.pts) return centre(g.pts);
  if (f === "ouverture") { const p = posOuverture(P, el); return p ? [p.x, p.y] : [0, 0]; }
  return [g.x, g.y];
}
export function deplacer(el, dx, dy) {
  const g = el.geo;
  if (g.a) { g.a = [r2(g.a[0] + dx), r2(g.a[1] + dy)]; g.b = [r2(g.b[0] + dx), r2(g.b[1] + dy)]; }
  if (g.via) g.via = g.via.map(([x, y]) => [r2(x + dx), r2(y + dy)]);
  if (g.pts) g.pts = g.pts.map(([x, y]) => [r2(x + dx), r2(y + dy)]);
  if (g.x != null) { g.x = r2(g.x + dx); g.y = r2(g.y + dy); }
}
export function pivoter(P, el, deg) {
  const g = el.geo, c = centreDe(P, el), f = TYPES[el.type].forme;
  if (f === "ouverture") { el.geo.inv = !el.geo.inv; return; } // une porte : on inverse le sens d'ouverture
  if (g.a) { g.a = tourner(g.a, c, deg).map(r2); g.b = tourner(g.b, c, deg).map(r2); }
  if (g.via) g.via = g.via.map(p => tourner(p, c, deg).map(r2));
  if (g.pts) g.pts = g.pts.map(p => tourner(p, c, deg).map(r2));
  if (g.rot != null) g.rot = (((g.rot + deg) % 360) + 360) % 360;
}
/* changer la longueur d'un mur (depuis le début a ; le bout b bouge) */
export function changerLongueur(el, L, P) {
  const { a, b } = el.geo, l0 = dist(a, b) || 1, k = L / l0, q = [r2(a[0] + (b[0] - a[0]) * k), r2(a[1] + (b[1] - a[1]) * k)];
  if (P) deplacerBout(P, el, "b", q); else el.geo.b = q;
}
/* mettre tout un niveau à l'échelle autour de l'origine (après une cote connue) */
export function mettreAEchelle(P, nid, k) {
  duNiveau(P, nid).forEach(el => {
    const g = el.geo;
    if (g.a) { g.a = g.a.map(v => r2(v * k)); g.b = g.b.map(v => r2(v * k)); }
    if (g.via) g.via = g.via.map(p => p.map(v => r2(v * k)));
    if (g.pts) g.pts = g.pts.map(p => p.map(v => r2(v * k)));
    if (g.x != null) { g.x = r2(g.x * k); g.y = r2(g.y * k); }
    if (TYPES[el.type].forme === "ouverture") g.t = r2(g.t * k);
  });
  const F = P.fonds[nid];
  if (F) { F.x *= k; F.y *= k; F.w *= k; F.h *= k; }
}

/* ---------- la liste des travaux (pour l'artisan et pour le budget de Valou) ----------
   Une ligne = un poste : métier, libellé, statut, quantité + unité, niveau, pièce. Jamais de prix. */
export function listeTravaux(P, { tout = false } = {}) {
  const L = [], nomNiv = id => niveauDe(P, id).nom, ordreN = n => niveauxTries(P).findIndex(x => x.nom === n);
  const piece = (el, p) => {
    let pc = p && pieceEn(P, el.niveau, p);
    /* une porte ou une fenêtre est sur le mur : on regarde de chaque côté */
    if (!pc && TYPES[el.type].forme === "ouverture") { const o = posOuverture(P, el); if (o) { const d = o.mur.geo.ep / 2 + 0.2; pc = pieceEn(P, el.niveau, [o.x - o.uy * d, o.y + o.ux * d]) || pieceEn(P, el.niveau, [o.x + o.uy * d, o.y - o.ux * d]); } }
    return pc ? pc.nom : "";
  };
  P.elements.forEach(el => {
    const T = TYPES[el.type] || {}, base = { id: el.id, type: el.type, niveau: nomNiv(el.niveau), note: el.note || "", photos: (el.photos || []).length };
    if (T.forme === "mur") {
      const lg = longueur(el), H = hauteurMur(P, el);
      if (faitQqch(el.statut) || tout) L.push({ ...base, metier: "gros_oeuvre", libelle: el.statut === "a_supprimer" ? "Mur à abattre" : el.statut === "a_creer" ? "Mur à créer" : "Mur", statut: el.statut, quantite: r2(lg * H), unite: "m²", detail: `${r2(lg)} m × ${r2(H)} m, ép. ${Math.round(el.geo.ep * 100)} cm`, piece: [coteFace(P, el, "A"), coteFace(P, el, "B")].filter(x => x !== "extérieur").join(" / ") });
      ["A", "B"].forEach(f => {
        const F = (el.faces || {})[f];
        if (F && faitQqch(F.statut)) L.push({ ...base, metier: "plafonnage", libelle: "Mur à replafonner", statut: F.statut, quantite: r2(surfaceFace(P, el, f)), unite: "m²", detail: `Face ${f}`, piece: coteFace(P, el, f), face: f, note: [el.note, F.note].filter(Boolean).join(" — ") });
      });
    } else if (T.forme === "piece") {
      const s = r2(aire(el.geo.pts || []));
      const F = el.faces || {};
      if (F.plafond && faitQqch(F.plafond.statut)) L.push({ ...base, metier: "plafonnage", libelle: "Plafond", statut: F.plafond.statut, quantite: s, unite: "m²", detail: el.nom, piece: el.nom });
      if (F.sol && faitQqch(F.sol.statut)) L.push({ ...base, metier: "gros_oeuvre", libelle: "Sol", statut: F.sol.statut, quantite: s, unite: "m²", detail: el.nom, piece: el.nom });
    } else if (faitQqch(el.statut) || tout) {
      const c = centreDe(P, el);
      const detail = T.forme === "ouverture" ? `${Math.round(el.geo.l * 100)} × ${Math.round(el.geo.h * 100)} cm` : T.forme === "velux" ? `${Math.round(el.geo.l * 100)} × ${Math.round(el.geo.p * 100)} cm` : T.forme === "escalier" ? detailEscalier(P, el) : "";
      const av = el.remplace && parId(P, el.remplace);
      L.push({ ...base, metier: T.metier || "gros_oeuvre", libelle: av ? `${nomType(el)} à la place de : ${nomType(av).toLowerCase()}` : nomType(el), statut: el.statut, quantite: T.forme === "point" ? +el.quantite || 1 : 1, unite: "pièce", detail, piece: piece(el, c) });
    }
  });
  P.niveaux.forEach(n => {
    const R = n.rehausse;
    if (!R || n.type !== "combles") return;
    const f = x => String(r2(x)).replace(".", ","), m0 = n.muret > 0 ? n.muret : 1, d = [];
    if (R.muret > 0 && R.muret !== m0) d.push(`murets ${f(m0)} → ${f(R.muret)} m`);
    if (R.h > 0 && R.h !== n.h) d.push(`faîte ${f(n.h)} → ${f(R.h)} m`);
    if (!d.length) return;
    const murs = P.elements.filter(e => e.type === "mur" && e.niveau === n.id), xs = murs.flatMap(m => [m.geo.a[0], m.geo.b[0]]), ys = murs.flatMap(m => [m.geo.a[1], m.geo.b[1]]);
    const s = murs.length ? r2((Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys))) : 0;
    L.push({ id: "rehausse-" + n.id, type: "rehausse", niveau: n.nom, note: R.note || "", photos: 0, metier: "gros_oeuvre", libelle: "Rehausse de la toiture", statut: "a_creer", quantite: s || 1, unite: s ? "m²" : "pièce", detail: d.join(", "), piece: n.nom });
  });
  const ordreM = METIERS.map(m => m.id);
  return L.sort((a, b) => ordreM.indexOf(a.metier) - ordreM.indexOf(b.metier) || ordreN(a.niveau) - ordreN(b.niveau) || a.libelle.localeCompare(b.libelle));
}
/* le format propre pour Valou : le projet + la liste des postes (le budget se calcule ailleurs) */
export function exportJSON(P) {
  return { format: "valou-chantier", version: VERSION_DONNEES, exporte: new Date().toISOString(), projet: clone(P), postes: listeTravaux(P) };
}

/* ---------- historique : annuler / rétablir (des copies du projet) ---------- */
export function historique(max = 80) {
  const avant = [], apres = [];
  return {
    noter(P) { avant.push(JSON.stringify(P)); if (avant.length > max) avant.shift(); apres.length = 0; },
    annuler(P) { if (!avant.length) return null; apres.push(JSON.stringify(P)); return JSON.parse(avant.pop()); },
    retablir(P) { if (!apres.length) return null; avant.push(JSON.stringify(P)); return JSON.parse(apres.pop()); },
    get peutAnnuler() { return avant.length > 0; },
    get peutRetablir() { return apres.length > 0; },
    vider() { avant.length = 0; apres.length = 0; },
  };
}

/* ---------- reprendre une maison de Valou (plan déjà lu dans la 3D actuelle) ----------
   Les côtés des pièces deviennent des murs (un seul mur là où deux pièces se touchent),
   le contour donne les murs extérieurs (30 cm), les portes et fenêtres se posent sur le mur le plus proche. */
export function depuisMaison(m) {
  const P = nouveauProjet(m.adresse || m.nom || "Maison");
  P.maisonId = m.id;
  const pieces = [...(m.pieces || []), ...(m.planSalles || [])].filter(pc => pc.plan && pc.type !== "exterieur" && ((pc.plan.pts && pc.plan.pts.length >= 3) || (pc.plan.l > 0 && pc.plan.p > 0)));
  const es = new Set([...pieces.map(pc => +pc.plan.e || 0), ...Object.keys(m.planContours || {}).map(Number).filter(isFinite)]);
  if (!es.size) es.add(0);
  const nomNiv = e => (e === 0 ? "Rez-de-chaussée" : e < 0 ? (e === -1 ? "Sous-sol" : `Sous-sol ${-e}`) : `Étage ${e}`);
  P.niveaux = [...es].sort((a, b) => a - b).map(e => ({ id: "n" + (e < 0 ? "m" + -e : e), e, nom: nomNiv(e), h: 2.5 }));
  const idNiv = e => P.niveaux.find(n => n.e === e).id;
  P.niveaux.forEach(N => {
    const e = N.e;
    remplirNiveau(P, N, {
      contour: ((m.planContours || {})[e] || []).map(([x, y]) => [+x, +y]),
      pieces: pieces.filter(pc => (+pc.plan.e || 0) === e).map(pc => ({ nom: pc.nom, pts: pc.plan.pts && pc.plan.pts.length >= 3 ? pc.plan.pts : null, x: pc.plan.x, y: pc.plan.y, l: pc.plan.l, p: pc.plan.p })),
      ouverts: (m.planMursOuverts || {})[e], ajoutes: (m.planMursAjoutes || {})[e],
      ouvertures: ((m.planOuvertures || {})[e] || []).map(o => ({ t: o.t, x: o.x, y: o.y, l: o.l, h: o.h, b: o.b })),
      escaliers: (m.planEscaliers || {})[e],
    });
  });
  return P;
}
/* remplit un niveau à partir d'un plan lu : pièces (coins, ou rectangle x y l p), contour, portes et fenêtres, escaliers */
export function remplirNiveau(P, N, { contour = [], pieces = [], ouverts = [], ajoutes = [], ouvertures = [], escaliers = [] }) {
  const polys = pieces.map(pc => {
    const pts = pc.pts && pc.pts.length >= 3 ? pc.pts.map(([x, y]) => [+x, +y]) : [[+pc.x || 0, +pc.y || 0], [(+pc.x || 0) + +pc.l, +pc.y || 0], [(+pc.x || 0) + +pc.l, (+pc.y || 0) + +pc.p], [+pc.x || 0, (+pc.y || 0) + +pc.p]];
    return { ...pc, pts };
  }).filter(p => aire(p.pts) > 0.2);
  polys.forEach(p => { const el = creer("piece", N.id, { pts: p.pts.map(q => q.map(r2)) }, "existant"); el.nom = p.nom || "Pièce"; if (p.sol > 0) el.solPlan = +p.sol; P.elements.push(el); });
  /* segments → murs (fusion des côtés alignés qui se recouvrent) */
  const segs = [];
  const bord = (pts, ext) => pts.forEach((a, i) => { const b = pts[(i + 1) % pts.length]; if (dist(a, b) > 0.05) segs.push({ a, b, ext }); });
  if (contour.length >= 3) bord(contour, true);
  polys.forEach(p => bord(p.pts, false));
  const ouv = (ouverts || []).filter(s => s && s.length === 4).map(s => s.map(Number));
  fusionnerSegments(segs, ouv).forEach(s => {
    if (!s.ext || contour.length < 3) { P.elements.push(creer("mur", N.id, { a: s.a.map(r2), b: s.b.map(r2), ep: s.ext ? 0.3 : 0.1 }, "existant")); return; }
    /* mur extérieur : sa face extérieure suit le contour, le mur est dedans */
    const L = dist(s.a, s.b) || 1, nx = -(s.b[1] - s.a[1]) / L, ny = (s.b[0] - s.a[0]) / L, m = [(s.a[0] + s.b[0]) / 2, (s.a[1] + s.b[1]) / 2];
    const k = dedans([m[0] + nx * 0.05, m[1] + ny * 0.05], contour) ? 0.15 : -0.15;
    const el = creer("mur", N.id, { a: [r2(s.a[0] + nx * k), r2(s.a[1] + ny * k)], b: [r2(s.b[0] + nx * k), r2(s.b[1] + ny * k)], ep: 0.3 }, "existant");
    el.exterieur = true;
    P.elements.push(el);
  });
  (ajoutes || []).filter(s => s && s.length >= 4).forEach(s => P.elements.push(creer("mur", N.id, { a: [r2(+s[0]), r2(+s[1])], b: [r2(+s[2]), r2(+s[3])], ep: +s[5] >= 0.02 ? +s[5] : 0.1 }, "existant")));
  /* deux pièces côte à côte : une seule cloison au lieu de deux murs */
  fusionnerMursDoubles(P, N.id, { seul: "*" });
  (ouvertures || []).forEach(o => {
    const type = { porte: "porte", porte_entree: "porte_entree", porte_garage: "porte_garage", fenetre: "fenetre", porte_fenetre: "porte_fenetre" }[o.t] || "porte";
    if (!isFinite(+o.x) || !isFinite(+o.y)) return;
    const mp = murProche(P, N.id, [+o.x, +o.y], 0.6);
    if (!mp) return;
    const T = TYPES[type], l = Math.max(0.4, Math.min(5, +o.l || T.l));
    P.elements.push(creer(type, N.id, { mur: mp.m.id, t: r2(Math.max(l / 2, Math.min(mp.r.L - l / 2, mp.r.tc))), l, h: +o.h > 0 ? +o.h : T.h, b: +o.b >= 0 && o.b !== null && o.b !== "" ? +o.b : T.b }, "existant"));
  });
  (escaliers || []).filter(x => x.ligne && x.ligne.length >= 2).forEach(x => {
    const q = simplifierLigne(x.ligne.map(p => p.map(v => r2(+v))).filter(p => p.every(isFinite)));
    if (q.length < 2) return;
    const g = { a: q[0], b: q[q.length - 1], larg: Math.max(0.6, Math.min(1.6, +x.larg || 0.9)) };
    if (q.length > 2) g.via = q.slice(1, -1);
    P.elements.push(creer("escalier", N.id, g, "existant"));
  });
  verifierPieces(P, N.id);
}
/* contrôle des pièces lues : forme qui ne colle pas avec la surface écrite (> 20 %) ou qui chevauche une autre pièce */
export function verifierPieces(P, nid) {
  const L = P.elements.filter(e => e.type === "piece" && e.niveau === nid && e.geo.pts && e.geo.pts.length >= 3);
  L.forEach(el => {
    delete el.aVerifier;
    const a = aire(el.geo.pts);
    if (el.solPlan > 0 && Math.abs(a - el.solPlan) / el.solPlan > 0.2) el.aVerifier = `surface dessinée ${r2(a)} m², écrite sur le plan ${r2(el.solPlan)} m²`;
  });
  /* chevauchement : on pique des points dans chaque pièce et on regarde s'ils tombent dans une autre */
  L.forEach(A => {
    const xs = A.geo.pts.map(p => p[0]), ys = A.geo.pts.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    let dans = 0, com = 0;
    for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) {
      const p = [x0 + ((i + 0.5) / 12) * (x1 - x0), y0 + ((j + 0.5) / 12) * (y1 - y0)];
      if (!dedans(p, A.geo.pts)) continue;
      dans++;
      if (L.some(B => B !== A && dedans(p, B.geo.pts))) com++;
    }
    if (dans && com / dans > 0.15 && !A.aVerifier) A.aVerifier = "elle chevauche une autre pièce";
  });
  return L.filter(e => e.aVerifier).length;
}

/* ---------- la lecture automatique du plan (fonction lire-plan) devient des éléments ----------
   lectures : [{ lu, photo, etage }] ; etage = le niveau imposé (une seule photo) ou null (Claude devine).
   Renvoie le résumé : niveaux remplis, nombre de pièces, murs, ouvertures, pièces à vérifier, doutes. */
export function depuisLecture(P, lectures) {
  const parEtage = {};
  lectures.filter(x => x.lu && x.lu.lisible).forEach(({ lu, photo, etage }) => {
    const L = (lu.niveaux || []).filter(n => (n.pieces || []).length || (n.contour || []).length >= 3);
    const principal = L.slice().sort((a, b) => (b.pieces || []).length - (a.pieces || []).length)[0];
    const pris = etage != null ? (principal ? [{ ...principal, etage }] : []) : L;
    pris.forEach(n => {
      const e = +n.etage || 0, x = { n, photo: n === principal || etage != null ? photo : null, contourPhoto: n === principal || etage != null ? lu.contour_photo : null };
      if (!parEtage[e] || (n.pieces || []).length > (parEtage[e].n.pieces || []).length) parEtage[e] = x;
    });
  });
  const pts = L => (L || []).filter(q => q && isFinite(q.x) && isFinite(q.y)).map(q => [+q.x, +q.y]);
  const res = { niveaux: [], pieces: 0, murs: 0, ouvertures: 0, aVerifier: 0, fonds: [] };
  Object.keys(parEtage).map(Number).sort((a, b) => a - b).forEach(e => {
    const { n, photo, contourPhoto } = parEtage[e];
    let N = P.niveaux.find(x => x.e === e);
    if (!N) { N = { id: "n" + nouvelId(), e, nom: e === 0 ? "Rez-de-chaussée" : e < 0 ? (e === -1 ? "Sous-sol" : `Sous-sol ${-e}`) : `Étage ${e}`, h: 2.5 }; P.niveaux.push(N); }
    /* le niveau relu repart de zéro */
    P.elements = P.elements.filter(x => x.niveau !== N.id);
    remplirNiveau(P, N, {
      contour: pts(n.contour),
      pieces: (n.pieces || []).filter(p => p.type !== "exterieur").map(p => ({ nom: p.nom, pts: pts(p.points).length >= 3 ? pts(p.points) : null, x: p.x, y: p.y, l: p.l, p: p.p, sol: p.sol_m2 })),
      ouvertures: (n.ouvertures || []).filter(o => o && o.largeur > 0.3).map(o => ({ t: o.type, x: o.x, y: o.y, l: o.largeur })),
      escaliers: (n.escaliers || []).map(x => ({ ligne: pts(x.ligne), larg: +x.largeur || 0.9 })),
    });
    const E = duNiveau(P, N.id);
    res.niveaux.push(N.id);
    res.pieces += E.filter(x => x.type === "piece").length;
    res.murs += E.filter(x => x.type === "mur").length;
    res.ouvertures += E.filter(x => (TYPES[x.type] || {}).forme === "ouverture").length;
    res.aVerifier += E.filter(x => x.aVerifier).length;
    if (photo) res.fonds.push({ niveau: N.id, photo, contour: pts(n.contour), contourPhoto: pts(contourPhoto) });
  });
  const ok = lectures.filter(x => x.lu && x.lu.lisible);
  res.cotes = ok.some(x => x.lu.cotes_lues);
  res.doutes = [...new Set(ok.flatMap(x => x.lu.doutes || []))];
  res.illisibles = lectures.length - ok.length;
  return res;
}
/* caler la photo du plan sous le dessin : les coins du contour (en m) ↔ les mêmes coins sur la photo (fractions).
   On essaie les 4 quarts de tour de la photo ; rendu : { tour (0 à 3, quarts de tour dans le sens inverse des aiguilles), x, y, w, h } ou null. */
export const TOURS = [f => f, ([x, y]) => [y, 1 - x], ([x, y]) => [1 - x, 1 - y], ([x, y]) => [1 - y, x]];
export function calerFond(contour, contourPhoto) {
  if (!contour || contour.length < 3 || !contourPhoto || contourPhoto.length !== contour.length) return null;
  const droite = (X, Y) => {
    const n = X.length, mx = X.reduce((a, b) => a + b, 0) / n, my = Y.reduce((a, b) => a + b, 0) / n;
    const sxx = X.reduce((a, x) => a + (x - mx) ** 2, 0);
    if (sxx < 1e-9) return null;
    const a = X.reduce((s, x, i) => s + (x - mx) * (Y[i] - my), 0) / sxx, b = my - a * mx;
    return { a, b, err: Math.sqrt(X.reduce((s, x, i) => s + (a * x + b - Y[i]) ** 2, 0) / n) };
  };
  let best = null;
  TOURS.forEach((f, tour) => {
    const F = contourPhoto.map(f);
    const fx = droite(contour.map(p => p[0]), F.map(q => q[0])), fy = droite(contour.map(p => p[1]), F.map(q => q[1]));
    if (!fx || !fy || fx.a <= 0 || fy.a >= 0) return;
    const err = fx.err + fy.err;
    if (!best || err < best.err) best = { tour, err, fx, fy };
  });
  if (!best || best.err > 0.08) return null;
  const w = 1 / best.fx.a, x = -best.fx.b * w, h = -1 / best.fy.a, haut = best.fy.b * h;
  return { tour: best.tour, x: r2(x), y: r2(haut - h), w: r2(w), h: r2(h) };
}

/* regroupe les segments par droite porteuse, fait l'union des intervalles, enlève les parties ouvertes */
/* ---------- murs doubles → une seule cloison ----------
   Deux pièces côte à côte donnent deux murs parallèles très proches (chacun suit le bord de sa pièce).
   Là où ils se font face, on les remplace par un seul mur qui garde toute l'épaisseur (d'une face extérieure à l'autre).
   Les bouts qui ne se font pas face restent comme avant ; les portes et fenêtres passent sur le bon morceau. */
function paireDouble(w1, w2, max, pieces = []) {
  const L1 = longueur(w1), L2 = longueur(w2);
  if (L1 < 0.2 || L2 < 0.2) return null;
  const u = [(w1.geo.b[0] - w1.geo.a[0]) / L1, (w1.geo.b[1] - w1.geo.a[1]) / L1], n = [-u[1], u[0]];
  const off = q => (q[0] - w1.geo.a[0]) * n[0] + (q[1] - w1.geo.a[1]) * n[1], tt = q => (q[0] - w1.geo.a[0]) * u[0] + (q[1] - w1.geo.a[1]) * u[1];
  const oa = off(w2.geo.a), ob = off(w2.geo.b);
  if (Math.abs(oa - ob) > 0.04) return null; // pas parallèles
  const so = (oa + ob) / 2;
  if (Math.abs(so) > max) return null;
  const ta = tt(w2.geo.a), tb = tt(w2.geo.b), t20 = Math.min(ta, tb), t21 = Math.max(ta, tb);
  const o0 = Math.max(0, t20), o1 = Math.min(L1, t21);
  if (o1 - o0 < 0.25) return null; // ils ne se font pas face
  /* une pièce entre les deux (un placard, un couloir étroit…) : ce ne sont pas deux faces d'une même cloison */
  if (Math.abs(so) > 0.15) for (const f of [0.25, 0.5, 0.75]) { const t = o0 + (o1 - o0) * f, m = [w1.geo.a[0] + u[0] * t + n[0] * so / 2, w1.geo.a[1] + u[1] * t + n[1] * so / 2]; if (pieces.some(pc => dedans(m, pc.geo.pts))) return null; }
  return { u, n, so, o0, o1, L1, ta, tb };
}
export function mursDoubles(P, nid, max = 0.45) {
  const M_ = duNiveau(P, nid).filter(e => e.type === "mur"), pcs = duNiveau(P, nid).filter(e => e.type === "piece" && e.geo.pts), L = [];
  for (let i = 0; i < M_.length; i++) for (let j = i + 1; j < M_.length; j++) if (paireDouble(M_[i], M_[j], M_[i].exterieur || M_[j].exterieur ? Math.max(max, 0.75) : max, pcs)) L.push([M_[i].id, M_[j].id]);
  return L;
}
export function fusionnerMursDoubles(P, nid, { max = 0.45, seul = null } = {}) {
  let n = 0;
  for (let garde = 0; garde < 500; garde++) {
    const paires = mursDoubles(P, nid, max).filter(([a, b]) => !seul || a === seul || b === seul || seul === "*");
    if (!paires.length) break;
    let [i1, i2] = paires[0], w1 = parId(P, i1), w2 = parId(P, i2);
    if (w2.exterieur && !w1.exterieur) { [w1, w2] = [w2, w1]; [i1, i2] = [i2, i1]; }
    const ext = !!w1.exterieur && !w2.exterieur, r = paireDouble(w1, w2, ext ? Math.max(max, 0.75) : max, duNiveau(P, nid).filter(e => e.type === "piece" && e.geo.pts));
    let { u, n: nn, so, o0, o1, L1, ta, tb } = r;
    const A = w1.geo.a;
    /* contre un mur extérieur : du dehors jusqu'à la face de la pièce ; entre deux pièces : toute l'épaisseur des deux murs */
    const lo = ext ? (so > 0 ? -w1.geo.ep / 2 : so) : Math.min(-w1.geo.ep / 2, so - w2.geo.ep / 2);
    const hi = ext ? (so > 0 ? so : w1.geo.ep / 2) : Math.max(w1.geo.ep / 2, so + w2.geo.ep / 2), c = (lo + hi) / 2;
    /* le mur extérieur ne garde pas de petits bouts à part (coins, bas des cloisons) */
    if (ext) { if (o0 < 0.7) o0 = 0; if (L1 - o1 < 0.7) o1 = L1; }
    const pt = (t, o) => [r2(A[0] + u[0] * t + nn[0] * o), r2(A[1] + u[1] * t + nn[1] * o)];
    const nouveaux = [];
    const morceau = (w, a, b, extra = {}) => { const k = clone(w); k.id = nouvelId(); k.photos = []; k.geo.a = a; k.geo.b = b; Object.assign(k.geo, extra); Object.values(k.faces || {}).forEach(F => ["t0", "t1"].forEach(x => delete F[x])); nouveaux.push(k); return k; };
    /* la cloison unique, là où les deux murs se font face */
    const cl = morceau(w1, pt(o0, c), pt(o1, c), { ep: r2(hi - lo), h: Math.max(+w1.geo.h || 0, +w2.geo.h || 0) || w1.geo.h });
    if (w1.statut !== w2.statut) cl.statut = "existant";
    cl.faces = {};
    if (!w1.travaux || !w2.travaux) delete cl.travaux;
    if (w1.exterieur || w2.exterieur) cl.exterieur = true; else delete cl.exterieur;
    /* ce qui dépasse de chaque côté */
    /* (un reste de moins de 20 cm n'est qu'un bout au croisement de deux cloisons : on ne le garde pas) */
    if (o0 > 0.2) morceau(w1, [...A], pt(o0, 0));
    if (L1 - o1 > 0.2) morceau(w1, pt(o1, 0), [...w1.geo.b]);
    const t20 = Math.min(ta, tb), t21 = Math.max(ta, tb), b0 = ta <= tb ? w2.geo.a : w2.geo.b, b1 = ta <= tb ? w2.geo.b : w2.geo.a;
    if (o0 - t20 > 0.2) morceau(w2, [...b0], pt(o0, so));
    if (t21 - o1 > 0.2) morceau(w2, pt(o1, so), [...b1]);
    /* portes et fenêtres : sur le morceau le plus proche */
    P.elements.filter(o => TYPES[o.type].forme === "ouverture" && (o.geo.mur === w1.id || o.geo.mur === w2.id)).forEach(o => {
      const q = posOuverture(P, o), p = q ? [q.x, q.y] : null;
      if (!p) return;
      let best = null;
      nouveaux.forEach(k => { const rr = projeter(p, k.geo.a, k.geo.b); if (!best || rr.d < best.rr.d) best = { k, rr }; });
      o.geo.mur = best.k.id;
      o.geo.t = r2(Math.max(o.geo.l / 2, Math.min(best.rr.L - o.geo.l / 2, best.rr.tc)));
    });
    P.elements = P.elements.filter(e => e.id !== i1 && e.id !== i2).concat(nouveaux);
    if (seul && seul !== "*") seul = cl.id;
    n++;
  }
  if (n) raccorderMurs(P, nid);
  return n;
}
/* deux morceaux de mur dans le prolongement l'un de l'autre, même épaisseur, séparés de moins de 30 cm : un seul mur */
export function raccorderMurs(P, nid) {
  for (let garde = 0; garde < 500; garde++) {
    const M_ = duNiveau(P, nid).filter(e => e.type === "mur");
    let fait = false;
    for (let i = 0; i < M_.length && !fait; i++) for (let j = i + 1; j < M_.length && !fait; j++) {
      const w1 = M_[i], w2 = M_[j], L1 = longueur(w1);
      if (L1 < 0.01 || longueur(w2) < 0.01 || Math.abs(w1.geo.ep - w2.geo.ep) > 0.011 || w1.statut !== w2.statut || !!w1.travaux !== !!w2.travaux) continue;
      const u = [(w1.geo.b[0] - w1.geo.a[0]) / L1, (w1.geo.b[1] - w1.geo.a[1]) / L1], nn = [-u[1], u[0]];
      const off = q => (q[0] - w1.geo.a[0]) * nn[0] + (q[1] - w1.geo.a[1]) * nn[1], tt = q => (q[0] - w1.geo.a[0]) * u[0] + (q[1] - w1.geo.a[1]) * u[1];
      if (Math.abs(off(w2.geo.a)) > 0.02 || Math.abs(off(w2.geo.b)) > 0.02) continue;
      const t0 = Math.min(tt(w2.geo.a), tt(w2.geo.b)), t1 = Math.max(tt(w2.geo.a), tt(w2.geo.b));
      if (t0 > L1 + 0.3 || t1 < -0.3) continue;
      const a = Math.min(0, t0), b = Math.max(L1, t1), A = w1.geo.a, q = t => [r2(A[0] + u[0] * t), r2(A[1] + u[1] * t)];
      const ouv = P.elements.filter(o => TYPES[o.type].forme === "ouverture" && (o.geo.mur === w1.id || o.geo.mur === w2.id)).map(o => { const ps = posOuverture(P, o); return { o, p: ps && [ps.x, ps.y] }; });
      w1.geo.a = q(a); w1.geo.b = q(b);
      if (w2.exterieur) w1.exterieur = true;
      ouv.forEach(({ o, p }) => { if (!p) return; const rr = projeter(p, w1.geo.a, w1.geo.b); o.geo.mur = w1.id; o.geo.t = r2(Math.max(o.geo.l / 2, Math.min(rr.L - o.geo.l / 2, rr.tc))); });
      P.elements = P.elements.filter(e => e.id !== w2.id);
      fait = true;
    }
    if (!fait) break;
  }
}
export function fusionnerSegments(segs, ouverts = []) {
  const groupes = [];
  const cle = (a, b) => {
    let ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
    if (ang < 0) ang += Math.PI;
    if (ang >= Math.PI - 1e-6) ang -= Math.PI;
    const ux = Math.cos(ang), uy = Math.sin(ang), off = a[0] * -uy + a[1] * ux;
    return { ang, ux, uy, off };
  };
  const trouver = k => groupes.find(g => Math.abs(g.ang - k.ang) < 0.03 && Math.abs(g.off - k.off) < 0.08);
  segs.forEach(s => {
    const k = cle(s.a, s.b);
    let g = trouver(k);
    if (!g) { g = { ...k, iv: [] }; groupes.push(g); }
    const t1 = s.a[0] * g.ux + s.a[1] * g.uy, t2 = s.b[0] * g.ux + s.b[1] * g.uy;
    g.iv.push({ t0: Math.min(t1, t2), t1: Math.max(t1, t2), ext: s.ext });
  });
  const out = [];
  groupes.forEach(g => {
    const iv = g.iv.sort((a, b) => a.t0 - b.t0), U = [];
    iv.forEach(i => { const d = U[U.length - 1]; if (d && i.t0 <= d.t1 + 0.05) { d.t1 = Math.max(d.t1, i.t1); d.ext = d.ext || i.ext; } else U.push({ ...i }); });
    /* parties ouvertes (murs enlevés dans la 3D actuelle) */
    let R = U;
    ouverts.forEach(([x1, y1, x2, y2]) => {
      const k = cle([x1, y1], [x2, y2]);
      if (Math.abs(g.ang - k.ang) > 0.03 || Math.abs(g.off - k.off) > 0.12) return;
      const a = Math.min(x1 * g.ux + y1 * g.uy, x2 * g.ux + y2 * g.uy), b = Math.max(x1 * g.ux + y1 * g.uy, x2 * g.ux + y2 * g.uy);
      R = R.flatMap(i => (b <= i.t0 || a >= i.t1 ? [i] : [{ ...i, t1: a }, { ...i, t0: b }].filter(j => j.t1 - j.t0 > 0.05)));
    });
    const p = t => [g.ux * t - g.uy * g.off, g.uy * t + g.ux * g.off];
    R.forEach(i => out.push({ a: p(i.t0), b: p(i.t1), ext: i.ext }));
  });
  return out;
}

/* ---------- exemple pour découvrir l'outil (maison fictive) ---------- */
export function exemple() {
  const P = nouveauProjet("Exemple — maison fictive");
  const N = "n0", M = (a, b, ep = 0.1, s = "existant") => { const el = creer("mur", N, { a, b, ep }, s); P.elements.push(el); return el; };
  const pc = (nom, pts) => { const el = creer("piece", N, { pts }, "existant"); el.nom = nom; P.elements.push(el); return el; };
  pc("Séjour", [[0, 0], [5.5, 0], [5.5, 4.5], [0, 4.5]]);
  const cui = pc("Cuisine", [[0, 4.5], [5.5, 4.5], [5.5, 8], [0, 8]]);
  pc("Hall", [[5.5, 0], [8.5, 0], [8.5, 3], [5.5, 3]]);
  pc("WC", [[5.5, 3], [7, 3], [7, 4.5], [5.5, 4.5]]);
  pc("Bureau", [[5.5, 4.5], [8.5, 4.5], [8.5, 8], [5.5, 8]]);
  pc("Escalier", [[7, 3], [8.5, 3], [8.5, 4.5], [7, 4.5]]);
  const av = M([0, 0], [8.5, 0], 0.3), dr = M([8.5, 0], [8.5, 8], 0.3), ar = M([8.5, 8], [0, 8], 0.3), ga = M([0, 8], [0, 0], 0.3);
  const sc = M([0, 4.5], [5.5, 4.5], 0.15, "a_supprimer"); // le mur entre séjour et cuisine : à abattre
  M([5.5, 0], [5.5, 8], 0.15);
  M([5.5, 3], [8.5, 3]);
  M([5.5, 4.5], [8.5, 4.5]);
  M([7, 3], [7, 4.5]);
  const o = (type, mur, t, s = "existant", x = {}) => { const el = creer(type, N, { mur: mur.id, t, ...x }, s); P.elements.push(el); return el; };
  o("porte_entree", av, 7);
  o("fenetre", av, 2.75, "a_remplacer", { l: 2.2 });
  o("porte_fenetre", ar, 5.75, "a_remplacer");
  o("fenetre", ar, 1.5, "a_remplacer");
  o("fenetre", dr, 6.2);
  o("fenetre", ga, 2, "a_creer", { l: 1 });
  sc.faces.A.statut = "existant";
  /* la face du mur du séjour côté rue : à replafonner */
  av.faces.A.statut = "a_refaire";
  ga.faces.A.statut = "a_refaire";
  cui.faces.plafond.statut = "a_refaire";
  const pt = (type, p, s) => { const el = creer(type, N, {}, s); P.elements.push(el); collerAuMur(P, el, p); return el; };
  pt("compteur_elec", [8.4, 1.5], "existant");
  pt("tableau", [8.4, 2.4], "a_remplacer");
  pt("prise", [1, 0.2], "a_creer");
  pt("prise", [4.6, 0.2], "a_creer");
  pt("prise", [0.2, 6.5], "a_creer");
  pt("interrupteur", [5.35, 0.5], "a_creer");
  const lum = creer("point_lumineux", N, { x: 1.6, y: 2.25 }, "a_creer"); P.elements.push(lum);
  const lum2 = creer("point_lumineux", N, { x: 1.6, y: 6.25 }, "a_creer"); P.elements.push(lum2);
  pt("chaudiere", [8.4, 7], "a_remplacer");
  pt("radiateur", [2.75, 0.3], "existant");
  pt("radiateur", [2.75, 7.8], "a_creer");
  pt("evacuation", [0.3, 7.6], "a_creer");
  P.elements.push(creer("escalier", N, { a: [7.75, 3.1], b: [7.75, 4.4], larg: 1.1 }, "existant"));
  const N1 = ajouterNiveau(P);
  const M1 = (a, b, ep = 0.3) => P.elements.push(creer("mur", N1.id, { a, b, ep }, "existant"));
  M1([0, 0], [8.5, 0]); M1([8.5, 0], [8.5, 8]); M1([8.5, 8], [0, 8]); M1([0, 8], [0, 0]);
  const pc1 = (nom, pts) => { const el = creer("piece", N1.id, { pts }, "existant"); el.nom = nom; P.elements.push(el); };
  pc1("Chambre 1", [[0, 0], [5, 0], [5, 4.5], [0, 4.5]]);
  pc1("Chambre 2", [[0, 4.5], [5, 4.5], [5, 8], [0, 8]]);
  pc1("Salle de bain", [[5, 4.5], [8.5, 4.5], [8.5, 8], [5, 8]]);
  pc1("Palier", [[5, 0], [8.5, 0], [8.5, 4.5], [5, 4.5]]);
  P.elements.push(creer("mur", N1.id, { a: [5, 0], b: [5, 8], ep: 0.1 }, "existant"));
  P.elements.push(creer("mur", N1.id, { a: [0, 4.5], b: [8.5, 4.5], ep: 0.1 }, "existant"));
  P.elements.push(creer("velux", N1.id, { x: 2.5, y: 6.2 }, "a_creer"));
  return P;
}

/* ===================== outil intelligent =====================
   - les murs se raccordent tout seuls (coins ouverts refermés, bouts qui dépassent un peu coupés, murs qui s'arrêtent juste avant un autre prolongés) ;
   - le métrage d'un mur se lit sur ses faces visibles : il s'arrête là où un autre mur le touche ;
   - la surface au sol d'une pièce est nette : sans l'épaisseur des murs ;
   - un toucher dans un espace fermé par des murs crée la pièce, collée aux faces des murs. */
export const mursActifs = (P, nid) => P.elements.filter(e => e.type === "mur" && e.niveau === nid && e.statut !== "a_supprimer" && e.geo && e.geo.a && e.geo.b && dist(e.geo.a, e.geo.b) > 0.01);
/* croisement des axes de deux murs (null s'ils sont presque parallèles, moins de 10°) */
export function interAxes(a1, b1, a2, b2) {
  const d1 = [b1[0] - a1[0], b1[1] - a1[1]], d2 = [b2[0] - a2[0], b2[1] - a2[1]], den = d1[0] * d2[1] - d1[1] * d2[0];
  if (Math.abs(den) < 0.17 * Math.hypot(...d1) * Math.hypot(...d2)) return null;
  const t = ((a2[0] - a1[0]) * d2[1] - (a2[1] - a1[1]) * d2[0]) / den;
  return [a1[0] + d1[0] * t, a1[1] + d1[1] * t];
}
/* un bout de mur posé contre un autre mur (sur son bout, ou dans son épaisseur) */
function boutJoint(E, x) {
  if (dist(E, x.geo.a) < 0.03 || dist(E, x.geo.b) < 0.03) return true;
  const r = projeter(E, x.geo.a, x.geo.b);
  return r.t > -0.01 && r.t < r.L + 0.01 && r.d < x.geo.ep / 2 + 0.02;
}
/* le rectangle d'un mur ; un bout raccordé est prolongé d'une demi-épaisseur (le coin extérieur est plein) */
function rectMur(w, Ms) {
  const { a, b, ep } = w.geo, L = dist(a, b), u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], n = [-u[1] * ep / 2, u[0] * ep / 2];
  const ea = Ms.some(x => x !== w && boutJoint(a, x)) ? ep / 2 : 0, eb = Ms.some(x => x !== w && boutJoint(b, x)) ? ep / 2 : 0;
  const A = [a[0] - u[0] * ea, a[1] - u[1] * ea], B = [b[0] + u[0] * eb, b[1] + u[1] * eb];
  return { pts: [[A[0] + n[0], A[1] + n[1]], [B[0] + n[0], B[1] + n[1]], [B[0] - n[0], B[1] - n[1]], [A[0] - n[0], A[1] - n[1]]], ea, eb };
}
export function contexteMurs(P, nid) {
  const Ms = mursActifs(P, nid), rects = new Map();
  Ms.forEach(w => rects.set(w.id, rectMur(w, Ms)));
  return { Ms, rects };
}
/* la partie d'une droite (o + u·t) strictement dans un polygone convexe : [t0, t1] ou null */
function coupeConvexe(o, u, pts, eps = 0.003) {
  const c = centre(pts);
  let lo = -Infinity, hi = Infinity;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length];
    let nx = -(q[1] - p[1]), ny = q[0] - p[0];
    const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
    if ((c[0] - p[0]) * nx + (c[1] - p[1]) * ny < 0) { nx = -nx; ny = -ny; }
    const g1 = u[0] * nx + u[1] * ny, g0 = (o[0] - p[0]) * nx + (o[1] - p[1]) * ny - (Math.abs(g1) < 0.2 ? eps : 0); // la marge ne joue que pour les bords le long de la droite
    if (Math.abs(g1) < 1e-9) { if (g0 <= 0) return null; continue; }
    const t = -g0 / g1;
    if (g1 > 0) lo = Math.max(lo, t); else hi = Math.min(hi, t);
  }
  return hi - lo > 1e-4 ? [lo, hi] : null;
}
const oterIntervalle = (L, [c0, c1]) => L.flatMap(([x, y]) => (c1 <= x || c0 >= y ? [[x, y]] : [...(c0 > x ? [[x, c0]] : []), ...(c1 < y ? [[c1, y]] : [])]));
/* les faces visibles d'un mur : pour chaque côté (A = à gauche de a→b, B = à droite), les morceaux [t0, t1] le long du mur que l'on voit */
export function facesVisibles(P, w, ctx = null) {
  ctx = ctx || contexteMurs(P, w.niveau);
  const R = ctx.rects.get(w.id) || rectMur(w, ctx.Ms);
  const { a, b, ep } = w.geo, L = dist(a, b), u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], n = [-u[1], u[0]];
  const res = {};
  ["A", "B"].forEach(f => {
    const s = f === "A" ? 1 : -1, o = [a[0] + n[0] * ep / 2 * s, a[1] + n[1] * ep / 2 * s];
    let libres = [[-R.ea, L + R.eb]];
    ctx.Ms.forEach(x => { if (x === w) return; const c = coupeConvexe(o, u, ctx.rects.get(x.id).pts); if (c) libres = oterIntervalle(libres, c); });
    res[f] = libres.filter(([x, y]) => y - x > 0.02).map(([x, y]) => [Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000]);
  });
  return res;
}
/* le point d'une face (côté f, à la distance t du début du mur) */
export function pointFace(w, f, t) {
  const { a, b, ep } = w.geo, L = dist(a, b) || 1, u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], s = f === "A" ? 1 : -1;
  return [a[0] + u[0] * t - u[1] * ep / 2 * s, a[1] + u[1] * t + u[0] * ep / 2 * s];
}

/* ---------- auto-correction des murs d'un niveau (ou de certains murs) : renvoie le nombre de raccords faits ---------- */
export function corrigerMurs(P, nid, ids = null) {
  let n = 0;
  const r3 = v => Math.round(v * 1000) / 1000, pt3 = p => [r3(p[0]), r3(p[1])];
  const cibles = mursActifs(P, nid).filter(w => !w.verrou && (!ids || ids.includes(w.id)));
  cibles.forEach(w => ["a", "b"].forEach(k => {
    const Ms = mursActifs(P, nid);
    if (!Ms.includes(w)) return;
    const E = w.geo[k], O = w.geo[k === "a" ? "b" : "a"], tol = Math.max(0.35, w.geo.ep * 2);
    let best = null, deja = false;
    Ms.forEach(x => {
      if (x === w || deja) return;
      if (dist(E, x.geo.a) < 0.005 || dist(E, x.geo.b) < 0.005) { deja = true; return; }
      const r = projeter(E, x.geo.a, x.geo.b);
      if (r.d < 0.005 && r.t > 0 && r.t < r.L) { deja = true; return; }
      const X = interAxes(w.geo.a, w.geo.b, x.geo.a, x.geo.b);
      /* coin ouvert : deux bouts proches, on les pose au croisement des deux murs */
      ["a", "b"].forEach(kx => {
        const Q = x.geo[kx], dc = dist(E, Q);
        if (dc >= tol) return;
        if (X && dist(X, E) < tol && dist(X, Q) < tol) {
          const c = { X: x.verrou ? Q : X, x, kx, cout: dist(X, E) + dist(X, Q) };
          if (!best || c.cout < best.cout) best = c;
        } else if (!X && projeter(Q, w.geo.a, w.geo.b).d < 0.03 && (!best || dc < best.cout)) best = { X: Q, cout: dc }; // dans le prolongement
      });
      /* T : le bout s'arrête juste avant le mur, ou le dépasse un peu */
      if (X && r.t > 0.05 && r.t < r.L - 0.05) {
        const rx = projeter(X, x.geo.a, x.geo.b), c = dist(X, E);
        if (rx.t > 0.02 && rx.t < rx.L - 0.02 && c < tol && (!best || c < best.cout)) best = { X, cout: c };
      }
    });
    if (deja || !best || best.cout < 0.002 || dist(best.X, O) < 0.15) return;
    const X = pt3(best.X);
    deplacerBout(P, w, k, X);
    if (best.x && !best.x.verrou && dist(best.x.geo[best.kx], X) > 0.002) deplacerBout(P, best.x, best.kx, X);
    [w, best.x].filter(Boolean).forEach(m => ouverturesDuMur(P, m).forEach(o => { o.geo.t = r2(Math.max(o.geo.l / 2, Math.min(longueur(m) - o.geo.l / 2, o.geo.t))); }));
    n++;
  }));
  return n;
}

/* ---------- surface au sol nette (sans les murs), gardée en mémoire tant que rien ne change ---------- */
const cacheSol = new Map();
/* à la hauteur y : les morceaux [x0, x1] dans un polygone (règle pair-impair) */
function rangee(pts, y) {
  const xs = [];
  for (let i = 0; i < pts.length; i++) { const [xa, ya] = pts[i], [xb, yb] = pts[(i + 1) % pts.length]; if ((ya > y) !== (yb > y)) xs.push(xa + ((y - ya) * (xb - xa)) / (yb - ya)); }
  xs.sort((m, n) => m - n);
  const r = []; for (let i = 0; i + 1 < xs.length; i += 2) r.push([xs[i], xs[i + 1]]);
  return r;
}
export function surfaceSol(P, el, ctx = null) {
  const pts = el.geo && el.geo.pts;
  if (!pts || pts.length < 3) return 0;
  const brut = aire(pts);
  ctx = ctx || contexteMurs(P, el.niveau);
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const R = ctx.Ms.map(w => ctx.rects.get(w.id).pts).filter(r => r.some(p => p[0] > x0 - 0.5 && p[0] < x1 + 0.5 && p[1] > y0 - 0.5 && p[1] < y1 + 0.5));
  if (!R.length) return brut;
  const cle = JSON.stringify([pts, R]);
  if (cacheSol.has(cle)) return cacheSol.get(cle);
  /* rangée par rangée : la largeur dans la pièce, moins ce que couvrent les murs (calcul exact en x) */
  const nR = Math.min(600, Math.max(60, Math.ceil((y1 - y0) / 0.01))), h = (y1 - y0) / nR;
  let mur = 0, tout = 0;
  for (let k = 0; k < nR; k++) {
    const y = y0 + (k + 0.5) * h, dans = rangee(pts, y);
    if (!dans.length) continue;
    const couv = R.flatMap(r => rangee(r, y)).sort((m, n) => m[0] - n[0]);
    const fus = []; couv.forEach(c => { const l = fus[fus.length - 1]; if (l && c[0] <= l[1]) l[1] = Math.max(l[1], c[1]); else fus.push([...c]); });
    dans.forEach(([a, b]) => { tout += b - a; fus.forEach(([c, d]) => { const lo = Math.max(a, c), hi = Math.min(b, d); if (hi > lo) mur += hi - lo; }); });
  }
  const v = tout ? r2(brut * (1 - mur / tout)) : brut;
  if (cacheSol.size > 500) cacheSol.clear();
  cacheSol.set(cle, v);
  return v;
}

/* sol compté jusqu'au milieu des murs (le contour de la pièce passe au milieu des murs) */
export const surfaceAvecMurs = el => (el.geo && el.geo.pts && el.geo.pts.length >= 3 ? r2(aire(el.geo.pts)) : 0);
export const surfaceSolMat = (P, el) => (el.solMurs ? Math.max(surfaceAvecMurs(el), surfaceSol(P, el)) : surfaceSol(P, el));

/* ---------- les espaces fermés par les murs d'un niveau (une seule passe) ----------
   renvoie [{ pts, aire, graine }] : le contour collé aux faces des murs, et un point bien à l'intérieur */
export function espacesFermes(P, nid, ctx = null) {
  ctx = ctx || contexteMurs(P, nid);
  if (ctx.Ms.length < 3) return { liste: [], ou: () => -1 };
  const tous = ctx.Ms.flatMap(w => ctx.rects.get(w.id).pts);
  const X0 = Math.min(...tous.map(q => q[0])) - 0.3, X1 = Math.max(...tous.map(q => q[0])) + 0.3, Y0 = Math.min(...tous.map(q => q[1])) - 0.3, Y1 = Math.max(...tous.map(q => q[1])) + 0.3;
  const h = Math.max(0.02, Math.sqrt(((X1 - X0) * (Y1 - Y0)) / 400000)), nx = Math.ceil((X1 - X0) / h), ny = Math.ceil((Y1 - Y0) / h);
  const bloc = new Uint8Array(nx * ny), id = (i, j) => j * nx + i;
  /* les murs bouchent la grille (un peu élargis pour ne pas laisser filer le remplissage entre deux murs qui se touchent) */
  ctx.Ms.forEach(w => {
    const r = ctx.rects.get(w.id).pts, c = centre(r), gr = r.map(q => { const d = dist(q, c) || 1; return [q[0] + (q[0] - c[0]) / d * h, q[1] + (q[1] - c[1]) / d * h]; });
    const i0 = Math.max(0, Math.floor((Math.min(...gr.map(q => q[0])) - X0) / h)), i1 = Math.min(nx - 1, Math.ceil((Math.max(...gr.map(q => q[0])) - X0) / h));
    const j0 = Math.max(0, Math.floor((Math.min(...gr.map(q => q[1])) - Y0) / h)), j1 = Math.min(ny - 1, Math.ceil((Math.max(...gr.map(q => q[1])) - Y0) / h));
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) if (dedans([X0 + (i + 0.5) * h, Y0 + (j + 0.5) * h], gr)) bloc[id(i, j)] = 1;
  });
  /* chaque zone libre reçoit un numéro ; celles qui touchent le bord sont dehors (0) */
  const lab = new Int32Array(nx * ny).fill(-1);
  let n = 0;
  const infos = [];
  for (let s0 = 0; s0 < nx * ny; s0++) {
    if (bloc[s0] || lab[s0] !== -1) continue;
    const pile = [s0], cel = []; let bord = false;
    lab[s0] = -2;
    while (pile.length) {
      const c = pile.pop(), i = c % nx, j = (c - i) / nx; cel.push(c);
      if (i === 0 || j === 0 || i === nx - 1 || j === ny - 1) { bord = true; continue; }
      for (const d of [c - 1, c + 1, c - nx, c + nx]) if (!bloc[d] && lab[d] === -1) { lab[d] = -2; pile.push(d); }
    }
    const num = bord ? 0 : ++n;
    cel.forEach(c => { lab[c] = num; });
    if (!bord) infos[num] = { cel };
  }
  const ou = q => { const i = Math.floor((q[0] - X0) / h), j = Math.floor((q[1] - Y0) / h); return i >= 0 && j >= 0 && i < nx && j < ny ? lab[id(i, j)] : 0; };
  /* les bords de chaque espace : morceaux de faces visibles tournés vers lui, et bouts libres des murs */
  const segs = [];
  ctx.Ms.forEach(w => {
    const F = facesVisibles(P, w, ctx), { a, b } = w.geo, L = dist(a, b), u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
    ["A", "B"].forEach(f => F[f].forEach(([t0, t1]) => {
      const sg = f === "A" ? 1 : -1, m = pointFace(w, f, (t0 + t1) / 2), out = [-u[1] * sg, u[0] * sg];
      const k = [0.04, 0.08].map(d => ou([m[0] + out[0] * d, m[1] + out[1] * d])).find(x => x > 0);
      if (k) segs.push({ k, s: [pointFace(w, f, t0), pointFace(w, f, t1)] });
    }));
    const R = ctx.rects.get(w.id);
    [[-R.ea, -1], [L + R.eb, 1]].forEach(([t, dir]) => {
      const A = pointFace(w, "A", t), B = pointFace(w, "B", t), k = ou([(A[0] + B[0]) / 2 + u[0] * dir * 0.06, (A[1] + B[1]) / 2 + u[1] * dir * 0.06]);
      if (k > 0) segs.push({ k, s: [A, B] });
    });
  });
  const liste = [];
  for (let k = 1; k <= n; k++) {
    const S = segs.filter(x => x.k === k).map(x => x.s);
    if (S.length < 3) continue;
    const cle = q => `${Math.round(q[0] * 100)},${Math.round(q[1] * 100)}`, voisins = new Map();
    S.forEach((sg, i) => [0, 1].forEach(e => { const c = cle(sg[e]); if (!voisins.has(c)) voisins.set(c, []); voisins.get(c).push([i, e]); }));
    const pris = new Set(), contours = [];
    S.forEach((s0, i0) => {
      if (pris.has(i0)) return;
      const C = [s0[0]]; let i = i0, e = 1;
      pris.add(i0);
      for (let garde = 0; garde < 400; garde++) {
        const q = S[i][e]; C.push(q);
        const suiv = (voisins.get(cle(q)) || []).find(([j]) => !pris.has(j));
        if (!suiv) break;
        pris.add(suiv[0]); i = suiv[0]; e = 1 - suiv[1];
      }
      if (C.length >= 4 && dist(C[0], C[C.length - 1]) < 0.02) contours.push(C.slice(0, -1));
    });
    if (!contours.length) continue;
    let pts = contours.sort((x, y) => aire(y) - aire(x))[0];
    pts = pts.filter((q, i) => { const a = pts[(i - 1 + pts.length) % pts.length], b = pts[(i + 1) % pts.length]; return Math.abs((q[0] - a[0]) * (b[1] - a[1]) - (q[1] - a[1]) * (b[0] - a[0])) > 0.0005; }).map(q => [r2(q[0]), r2(q[1])]);
    if (pts.length < 3) continue;
    /* la graine : la case de la zone la plus loin des murs (au centre de la pièce) */
    const cel = infos[k].cel, c0 = cel[Math.floor(cel.length / 2)], gi = c0 % nx, gj = (c0 - gi) / nx;
    let graine = [X0 + (gi + 0.5) * h, Y0 + (gj + 0.5) * h];
    const cc = centre(pts); if (ou(cc) === k) graine = cc;
    liste.push({ k, pts, aire: aire(pts), graine: [r2(graine[0]), r2(graine[1])] });
  }
  return { liste, ou };
}
/* pièce automatique : l'espace fermé par des murs autour du point touché */
export function pieceAuto(P, nid, p) {
  const E = espacesFermes(P, nid), k = E.ou(p);
  if (k <= 0) return null;
  const r = E.liste.find(x => x.k === k);
  return r && dedans(p, r.pts) ? r.pts : null;
}

/* ---------- les pièces définies par les murs ----------
   une pièce « liée » (geo.lie) suit les murs : son contour est l'espace fermé où se trouve sa graine.
   Après chaque changement de murs : les pièces liées se recalent, deux pièces réunies (cloison enlevée) n'en font plus qu'une,
   et chaque nouvel espace fermé reçoit sa pièce. Les pièces dessinées à la main dans un grand espace (coin cuisine…) restent libres.
   Les murs comptés sont ceux de la maison telle qu'elle est (mode Ma maison). Renvoie { recalees, creees, fusionnees: [noms] } */
export function lierPiecesAuxMurs(P, nid) {
  const res = { recalees: 0, creees: 0, fusionnees: [] };
  const pieces = () => P.elements.filter(e => e.type === "piece" && e.niveau === nid && !e.exterieur && e.geo && e.geo.pts && e.geo.pts.length >= 3);
  const graineDe = pc => (pc.geo.lie && pc.geo.graine) || posNom(P, pc);
  const nonFermees = new Set();
  /* 1. la maison telle qu'elle est (murs existants) ; 2. la maison après travaux (nouveaux murs compris, murs à abattre ôtés) */
  const avecTravaux = P.elements.some(e => e.type === "mur" && e.niveau === nid && (e.travaux || e.statut === "a_supprimer"));
  const familles = [{ Q: vueMaison(P), membre: pc => !pc.travaux, occupe: pc => !pc.travaux, statut: "existant", travaux: false }];
  if (avecTravaux) familles.push({ Q: vueAvantApres(P, 1), membre: pc => pc.travaux || nonFermees.has(pc.id), occupe: pc => pc.statut !== "a_supprimer", statut: "a_creer", travaux: true });
  familles.forEach((F, fi) => {
    const E = espacesFermes(F.Q, nid), parEspace = new Map();
    pieces().filter(F.occupe).forEach(pc => {
      const g = graineDe(pc), k = g ? E.ou(g) : 0;
      if (k > 0) { if (!parEspace.has(k)) parEspace.set(k, []); parEspace.get(k).push(pc); }
      else if (fi === 0 && !pc.geo.libre) nonFermees.add(pc.id); // pas fermée par les murs d'avant : elle suivra les murs d'après travaux
    });
    parEspace.forEach((L, k) => {
      const r = E.liste.find(x => x.k === k); if (!r) return;
      const M_ = L.filter(pc => F.membre(pc) && !pc.geo.libre && !pc.verrou);
      const lies = M_.filter(pc => pc.geo.lie);
      /* une ancienne pièce devient liée quand elle est seule dans son espace et de taille proche */
      if (!lies.length && L.length === 1 && M_.length === 1) { const a = aire(M_[0].geo.pts); if (a > r.aire * 0.5 && a < r.aire * 1.6) { M_[0].geo.lie = true; lies.push(M_[0]); } }
      if (!lies.length) return;
      /* une cloison enlevée : deux pièces liées dans le même espace → on garde la plus grande */
      lies.sort((x, y) => aire(y.geo.pts) - aire(x.geo.pts));
      lies.slice(1).forEach(pc => { res.fusionnees.push(pc.nom); P.elements = P.elements.filter(e => e.id !== pc.id); });
      const pc = lies[0];
      if (JSON.stringify(pc.geo.pts) !== JSON.stringify(r.pts)) { pc.geo.pts = r.pts.map(q => [...q]); res.recalees++; }
      if (!pc.geo.graine || E.ou(pc.geo.graine) !== k) pc.geo.graine = [...r.graine];
    });
    /* un espace fermé sans pièce : elle se crée (sauf les petits vides de moins de 1 m², gaines, entre deux murs) */
    E.liste.forEach(r => {
      if (parEspace.has(r.k) || r.aire < 1) return;
      const el = creer("piece", nid, { pts: r.pts.map(q => [...q]), lie: true, graine: [...r.graine] }, F.statut);
      if (F.travaux) el.travaux = true;
      el.nom = "Pièce " + (P.elements.filter(e => e.type === "piece" && e.niveau === nid).length + 1);
      P.elements.push(el); res.creees++;
    });
  });
  return res;
}
/* la signature des murs d'un niveau (pour savoir s'ils ont changé) */
export const signatureMurs = (P, nid) => JSON.stringify(P.elements.filter(e => e.type === "mur" && e.niveau === nid).map(e => [e.geo.a, e.geo.b, e.geo.ep, e.statut, !!e.travaux]));

/* ---------- les pièces du plan, résumées pour la fiche de la maison dans Valou ----------
   la maison après travaux (nouvelles cloisons comprises, murs abattus ôtés) ; pour chaque pièce :
   nom (après travaux), m² au sol nets, m² de murs (faces visibles tournées vers elle, portes et fenêtres déduites), fenêtres par largeur */
const tailleChassis = l => (l < 0.6 ? "petite" : l < 0.95 ? "v1" : l < 1.35 ? "v2" : l < 1.9 ? "v3" : "pano");
export function piecesPourMaison(P) {
  const Q = vueAvantApres(P, 1), out = [];
  niveauxTries(Q).forEach(N => {
    const ctx = contexteMurs(Q, N.id);
    const pcs = Q.elements.filter(e => e.type === "piece" && e.niveau === N.id && e.statut !== "a_supprimer" && e.geo && e.geo.pts && e.geo.pts.length >= 3);
    const dans = (pc, q) => dedans(q, pc.geo.pts);
    const H = N.h || 2.5;
    pcs.forEach(pc => {
      let murs = 0;
      ctx.Ms.forEach(w => {
        const F = facesVisibles(Q, w, ctx), { a, b } = w.geo, L = dist(a, b), u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], trous = trousDuMur(Q, w);
        let hw = H; try { hw = hauteurMur(Q, w) || H; } catch (e) {}
        ["A", "B"].forEach(f => F[f].forEach(([t0, t1]) => {
          const sg = f === "A" ? 1 : -1, m = pointFace(w, f, (t0 + t1) / 2), q = [m[0] - u[1] * sg * 0.15, m[1] + u[0] * sg * 0.15];
          if (dans(pc, q)) murs += rectsSansOuvertures(t0, t1, 0, hw, trous).reduce((s, r) => s + (r.t1 - r.t0) * (r.z1 - r.z0), 0);
        }));
      });
      const chq = {};
      Q.elements.filter(o => (o.type === "fenetre" || o.type === "porte_fenetre") && o.niveau === N.id).forEach(o => {
        const p = posOuverture(Q, o); if (!p) return;
        const d = (p.mur.geo.ep || 0.1) / 2 + 0.2, n = [-p.uy, p.ux];
        if ([1, -1].some(k => dans(pc, [p.x + n[0] * d * k, p.y + n[1] * d * k]))) { const t = tailleChassis(o.geo.l || 1); chq[t] = (chq[t] || 0) + 1; }
      });
      out.push({ planId: pc.id, nom: (pc.travaux || !pc.nomApres ? pc.nom : pc.nomApres) || "Pièce", e: N.e, niveau: N.nom, exterieur: !!pc.exterieur, sol: r2(surfaceSol(Q, pc, ctx)), murs: pc.exterieur ? null : Math.round(murs * 10) / 10, chq });
    });
  });
  return out;
}

/* ---------- le maçon : matériaux des murs et des sols, et la liste des quantités ----------
   Quantités seulement (aucun prix) : ce sont des estimations à vérifier par le maçon.
   Un bloc = un type (béton, béton cellulaire, terre cuite…) + une épaisseur ; le format (longueur × hauteur) se change mur par mur.
   Blocs par m² = 1 ÷ ((longueur + joint) × (hauteur + joint)) : 12,5 pour des blocs de 39 × 19 cm et des joints de 1 cm. */
export const TYPES_BLOCS = [
  { id: "beton", nom: "Bloc béton", L: 39, H: 19, joint: 1, eps: [9, 14, 19, 29], coul: "#9EA3A8", liant: "Mortier de maçonnerie" },
  { id: "cellulaire", nom: "Béton cellulaire", L: 60, H: 20, joint: 0.3, eps: [7, 10, 15, 20, 24, 30], coul: "#ECE8DF", liant: "Mortier-colle (joint mince)" },
  { id: "terrecuite", nom: "Bloc terre cuite", L: 29, H: 19, joint: 1, eps: [9, 14, 19, 29], coul: "#C8693F", liant: "Mortier de maçonnerie" },
  { id: "argile", nom: "Bloc d'argile expansée", L: 39, H: 19, joint: 1, eps: [9, 14, 19, 29], coul: "#74777B", liant: "Mortier de maçonnerie" },
  { id: "brique", nom: "Brique pleine", L: 19, H: 6.5, joint: 1, eps: [9, 19], coul: "#A9462F", liant: "Mortier de maçonnerie" },
];
const ANCIENS = { bloc9: "beton-9", bloc14: "beton-14", bloc19: "beton-19", bloc29: "beton-29" }; // premiers noms (décembre 2026)
export const typeBloc = id => TYPES_BLOCS.find(t => t.id === id) || null;
/* le matériau d'un mur : « type-épaisseur » (ex. beton-14) ; el donne le format s'il a été changé */
export function matMur(id, el) {
  if (!id) return null;
  const [t, e] = String(ANCIENS[id] || id).split("-"), T = typeBloc(t), ep = +e;
  if (!T || !(ep > 0)) return null;
  const L = el && +el.matL > 0 ? +el.matL : T.L, H = el && +el.matH > 0 ? +el.matH : T.H;
  return { id: `${T.id}-${ep}`, type: T.id, nom: `${T.nom} ${String(ep).replace(".", ",")} cm`, ep: ep / 100, L, H, joint: T.joint, coul: T.coul, liant: T.liant };
}
export const MAT_MURS = TYPES_BLOCS.flatMap(T => T.eps.map(e => matMur(`${T.id}-${e}`)));
export const MAT_SOLS = [
  { id: "hourdis", nom: "Hourdis + dalle de compression", ep: 5, aide: "épaisseur de la dalle de compression", coul: "#B9BCBF" },
  { id: "dalle", nom: "Dalle béton", ep: 12, aide: "épaisseur de la dalle", coul: "#A7ABAE" },
  { id: "paillasse", nom: "Paillasse", ep: 8, aide: "épaisseur de la paillasse", coul: "#9A9C98" },
  { id: "chape", nom: "Chape", ep: 6, aide: "épaisseur de la chape", coul: "#CFCBC2" },
];
export const HYPOTHESES = {
  casse: 0.05,         // 5 % de blocs en plus (coupes et casse)
  perteMortier: 0.10,  // 10 % de mortier en plus
  appuiLinteau: 0.20,  // un linteau dépasse de 20 cm de chaque côté de l'ouverture
  panneauTreillis: [6, 2.4], // panneau de treillis de 6 × 2,40 m
  recouvrement: 0.15,  // 15 % de treillis en plus pour les recouvrements
  appuiHourdis: 0.10,  // un hourdis s'appuie de 10 cm sur le mur à chaque bout
  largeurHourdis: 0.60, // un hourdis fait 60 cm de large
};
/* le sens des hourdis d'une pièce : « x » = de gauche à droite sur le plan, « y » = de l'avant vers l'arrière ; « auto » = dans la petite portée */
export const SENS_HOURDIS = [["auto", "Petite portée"], ["x", "↔ Gauche – droite"], ["y", "↕ Avant – arrière"]];
const etendue = el => { const xs = el.geo.pts.map(p => p[0]), ys = el.geo.pts.map(p => p[1]); return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys), ex: Math.max(...xs) - Math.min(...xs), ey: Math.max(...ys) - Math.min(...ys) }; };
export function sensHourdis(el, choix) {
  const s = (choix !== undefined ? choix : el.sensHourdis) || "auto";
  if (s === "x" || s === "y") return s;
  const e = etendue(el); return e.ex <= e.ey ? "x" : "y";
}
/* combien d'hourdis, et de quelle longueur : la portée dans le sens choisi + l'appui aux deux bouts ; la largeur couverte ÷ 60 cm */
export function calepinageHourdis(el, H = HYPOTHESES, choix) {
  if (!el.geo || !el.geo.pts || el.geo.pts.length < 3) return null;
  const e = etendue(el), sens = sensHourdis(el, choix), portee = sens === "x" ? e.ex : e.ey, larg = sens === "x" ? e.ey : e.ex;
  return { sens, portee: r2(portee), lg: Math.ceil((portee + 2 * H.appuiHourdis) * 10 - 1e-6) / 10, n: Math.ceil(larg / H.largeurHourdis - 1e-6) };
}
/* épaisseurs proposées d'un coup de doigt, par sol */
/* fermer le dessus d'une pièce avec un plancher en hourdis : el.plafondH = { ep (dalle de compression, cm), sens } */
export const PLAFOND_HOURDIS = { id: "plafond-hourdis", groupe: "plafond", nom: "Plafond en hourdis", ep: 5, coul: "#B9BCBF" };
export const EPS_SOLS = { hourdis: [4, 5, 6, 8], dalle: [10, 12, 15, 20], paillasse: [5, 8, 10, 12], chape: [4, 5, 6, 8] };
/* treillis soudé posé dans un sol, en plus de son matériau (il ne le remplace pas) */
export const TREILLIS = [[100, 6], [150, 6], [150, 8], [200, 8]].map(([m, d]) => ({ id: `treillis-${m}-${d}`, groupe: "treillis", maille: m, diam: d, nom: `Treillis ${m} × ${m} mm, Ø ${d} mm`, coul: "#6B5B4E" }));
/* linteau posé au-dessus d'une porte ou d'une fenêtre */
export const LINTEAUX = [
  { id: "linteau-beton", groupe: "linteau", nom: "Linteau béton", coul: "#8E9398", h: 19 },
  { id: "linteau-acier", groupe: "linteau", nom: "Linteau acier", coul: "#55606C", h: 12 },
];
/* fondation sous un mur : une semelle en béton, posée sur une couche (gravier ou autre) */
export const FONDATION = { id: "fondation", groupe: "fondation", nom: "Fondation (semelle en béton)", coul: "#7F8487", l: 50, h: 30, sous: "gravier", sousEp: 10 };
export const SOUS_COUCHES = [["gravier", "Gravier"], ["propre", "Béton de propreté"], ["sable", "Sable stabilisé"], ["aucun", "Aucune couche"]];
export const COUL_SOUS = { gravier: "#B5AA97", propre: "#A4A7A9", sable: "#D8C9A3" };
/* la couche sous la dalle d'une pièce (gravier ou autre), avec son épaisseur */
export const SOUS_DALLE = SOUS_COUCHES.filter(c => c[0] !== "aucun").map(([v, t]) => ({ id: `sous-${v}`, groupe: "sousdalle", sous: v, nom: `${t} sous la dalle`, court: t, ep: v === "propre" ? 5 : 15, coul: COUL_SOUS[v] }));
export const EPS_SOUS = [5, 10, 15, 20, 25];
export const matAutre = id => TREILLIS.find(m => m.id === id) || LINTEAUX.find(m => m.id === id) || SOUS_DALLE.find(m => m.id === id) || (id === "fondation" ? FONDATION : null);
export const fondationDe = el => el && el.fond ? { ...FONDATION, ...el.fond } : null;
export const longueurLinteau = (el, H = HYPOTHESES) => Math.round(((el.geo.l || 0.9) + 2 * H.appuiLinteau) * 100) / 100;
export const matSol = id => MAT_SOLS.find(m => m.id === id) || null;
/* blocs par m² de mur, et litres de mortier par m² (lits horizontaux + joints verticaux, sur toute l'épaisseur) */
export const blocsParM2 = m => 10000 / ((m.L + m.joint) * (m.H + m.joint));
export const mortierParM2 = m => m.ep * (m.joint / 100) * (100 / (m.H + m.joint) + 100 / (m.L + m.joint)) * 1000;
/* le matériau proposé d'office pour un mur : le bloc béton le plus proche de son épaisseur */
export function matMurDevine(el) {
  const ep = (el.geo && el.geo.ep) || 0.14, L = MAT_MURS.filter(m => m.type === "beton");
  return L.reduce((b, m) => (Math.abs(m.ep - ep) < Math.abs(b.ep - ep) ? m : b), L[0]);
}
/* m² de maçonnerie d'un mur : longueur × hauteur, portes et fenêtres déduites */
/* la longueur du mur où le haut (profil en pente ou en pignon) dépasse la hauteur z */
function longueurAuDessus(prof, z) {
  let s = 0;
  for (let i = 0; i + 1 < prof.length; i++) {
    const [ta, ha] = prof[i], [tb, hb] = prof[i + 1];
    if (ha > z && hb > z) s += tb - ta;
    else if (ha > z || hb > z) s += (tb - ta) * (Math.max(ha, hb) - z) / Math.abs(hb - ha);
  }
  return s;
}
/* la partie basse du mur qui existe déjà (gardée, pas recomptée), en m */
export const hautExistant = mur => (+mur.existH > 0 ? +mur.existH : 0);
/* la maçonnerie neuve du mur, en m² : rang par rang (en escalier sous une pente ou un pignon : chaque rang commencé compte en entier),
   au-dessus de la partie existante, portes et fenêtres déduites */
export function surfaceMaconnerie(P, mur, m = matMur(mur.mat, mur)) {
  const L = longueur(mur), prof = profilMur(P, mur), Hm = Math.max(...prof.map(q => q[1])), z0 = Math.min(hautExistant(mur), Hm), trous = trousDuMur(P, mur);
  const c = m ? (m.H + m.joint) / 100 : 0.01;
  let s = 0;
  for (let z = z0; z < Hm - 1e-6; z += c) {
    const zh = Math.min(z + c, Hm), zm = (z + zh) / 2, haut = m ? c : zh - z;
    let lg = longueurAuDessus(prof, z);
    trous.forEach(o => { if (o.z0 <= zm && o.z1 >= zm) lg -= Math.max(0, Math.min(L, o.t1) - Math.max(0, o.t0)); });
    s += Math.max(0, lg) * haut;
  }
  return r2(s);
}
/* la liste des matériaux : pour chaque mur et chaque sol où le maçon a choisi un matériau */
export function listeMateriaux(P, H = HYPOTHESES, seuls = null) {
  const murs = new Map(), sols = new Map(), liants = new Map(), lint = new Map(), treil = new Map(), sous = new Map(), hourd = new Map(), plafH = new Map(), plafC = new Map(), fond = [], detail = [];
  const nomNiv = id => niveauDe(P, id).nom;
  P.elements.forEach(el => {
    if (el.statut === "a_supprimer" || (seuls && !seuls.has(el.id))) return;
    const m = el.type === "mur" ? matMur(el.mat, el) : null;
    if (m) {
      const s = surfaceMaconnerie(P, el), cle = `${m.id}|${m.L}x${m.H}`;
      const g = murs.get(cle) || { mat: m, m2: 0, n: 0, ids: [] };
      g.m2 += s; g.n++; g.ids.push(el.id); murs.set(cle, g);
      liants.set(m.liant, (liants.get(m.liant) || 0) + s * mortierParM2(m) * (1 + H.perteMortier));
      detail.push({ id: el.id, niveau: nomNiv(el.niveau), quoi: "Mur", mat: m.nom, m2: r2(s) });
    }
    if (el.type === "mur" && el.fond) {
      const f = fondationDe(el), Lm = longueur(el);
      fond.push({ id: el.id, L: Lm, f });
      detail.push({ id: el.id, niveau: nomNiv(el.niveau), quoi: "Fondation", mat: `${f.l} × ${f.h} cm`, m2: r2(Lm * f.l / 100) });
    }
    if (TYPES[el.type] && TYPES[el.type].forme === "ouverture" && el.linteau && matAutre(el.linteau)) {
      const li = matAutre(el.linteau), mur = parId(P, el.geo.mur), ep = Math.round(((mur && mur.geo.ep) || 0.14) * 100), lg = longueurLinteau(el, H);
      const cle = `${li.id}|${lg}|${ep}`, g = lint.get(cle) || { li, lg, ep, n: 0, ids: [] };
      g.n++; g.ids.push(el.id); lint.set(cle, g);
    }
    if (el.type === "piece" && el.mat === "hourdis") { const c = calepinageHourdis(el, H); if (c) { const g = hourd.get(c.lg) || { lg: c.lg, n: 0, pcs: 0, ids: [] }; g.n += c.n; g.pcs++; g.ids.push(el.id); hourd.set(c.lg, g); } }
    if (el.type === "piece" && el.plafondH) {
      const c = calepinageHourdis(el, H, el.plafondH.sens), ep = +el.plafondH.ep > 0 ? +el.plafondH.ep : PLAFOND_HOURDIS.ep, s = surfaceSolMat(P, el);
      if (c) { const g = plafH.get(c.lg) || { lg: c.lg, n: 0, pcs: 0, ids: [] }; g.n += c.n; g.pcs++; g.ids.push(el.id); plafH.set(c.lg, g); }
      const g = plafC.get(ep) || { ep, m2: 0, n: 0, ids: [] }; g.m2 += s; g.n++; g.ids.push(el.id); plafC.set(ep, g);
      detail.push({ id: el.id, niveau: nomNiv(el.niveau), quoi: `${el.nom || "Pièce"} (plafond)`, mat: `${PLAFOND_HOURDIS.nom} (${ep} cm)`, m2: r2(s) });
    }
    if (el.type === "piece" && el.sousSol && el.sousSol.sous) {
      const c = el.sousSol, s = surfaceSolMat(P, el), k = `${c.sous}|${c.ep}`, g = sous.get(k) || { c, m2: 0, n: 0, ids: [] };
      g.m2 += s; g.n++; g.ids.push(el.id); sous.set(k, g);
    }
    if (el.type === "piece" && el.treillis && matAutre(el.treillis)) {
      const tr = matAutre(el.treillis), s = surfaceSolMat(P, el), g = treil.get(tr.id) || { tr, m2: 0, n: 0, ids: [] };
      g.m2 += s; g.n++; g.ids.push(el.id); treil.set(tr.id, g);
    }
    if (el.type === "piece" && el.mat && matSol(el.mat)) {
      const ms = matSol(el.mat), s = surfaceSolMat(P, el), ep = +el.matEp > 0 ? +el.matEp : ms.ep;
      const cle = `${ms.id}|${ep}`, g = sols.get(cle) || { mat: ms, ep, m2: 0, n: 0, ids: [] };
      g.m2 += s; g.n++; g.ids.push(el.id); sols.set(cle, g);
      detail.push({ id: el.id, niveau: nomNiv(el.niveau), quoi: el.nom || "Pièce", mat: `${ms.nom} (${ep} cm)`, m2: r2(s) });
      if (el.solMurs) g.murs = true;
    }
  });
  const lignes = [];
  murs.forEach((g, cle) => {
    const m = g.mat, blocs = Math.ceil(g.m2 * blocsParM2(m) * (1 + H.casse)), T = typeBloc(m.type);
    const format = `${String(m.L).replace(".", ",")} × ${String(m.H).replace(".", ",")} cm`;
    lignes.push({ id: cle, mat: m.id, groupe: "murs", retirer: { champ: "mat", ids: g.ids }, nom: m.nom, q: blocs, u: m.type === "brique" ? "briques" : "blocs", sous: `${nb1(g.m2)} m² de mur · ${g.n} mur${g.n > 1 ? "s" : ""} · ${format}${m.L !== T.L || m.H !== T.H ? " *" : ""}` });
  });
  liants.forEach((l, nom) => lignes.push({ id: nom === "Mortier de maçonnerie" ? "mortier" : "colle", groupe: "murs", nom, q: Math.ceil(l), u: "litres", sous: `${nb1(l / 1000)} m³` }));
  sols.forEach(g => {
    const retirer = { champ: "mat", ids: g.ids };
    if (g.mat.id === "hourdis") [...hourd.values()].sort((a, b) => b.lg - a.lg).forEach(h => lignes.push({ id: `hourdis-${h.lg}`, groupe: "sols", retirer: { champ: "mat", ids: h.ids }, nom: `Hourdis ${nb1(h.lg)} m`, q: h.n, u: "hourdis", sous: `${Math.round(H.largeurHourdis * 100)} cm de large · ${h.pcs} pièce${h.pcs > 1 ? "s" : ""}` }));
    const v = g.m2 * g.ep / 100;
    lignes.push({ id: `${g.mat.id}-${g.ep}`, groupe: "sols", retirer, nom: g.mat.id === "hourdis" ? `Béton de compression (${g.ep} cm)` : `${g.mat.nom} (${g.ep} cm)`, q: r2(v), u: "m³", sous: `${nb1(g.m2)} m² · ${g.n} pièce${g.n > 1 ? "s" : ""}` });
  });
  [...plafH.values()].sort((a, b) => b.lg - a.lg).forEach(h => lignes.push({ id: `plafond-hourdis-${h.lg}`, groupe: "plafonds", retirer: { champ: "plafondH", ids: h.ids }, nom: `Hourdis ${nb1(h.lg)} m`, q: h.n, u: "hourdis", sous: `${Math.round(H.largeurHourdis * 100)} cm de large · ${h.pcs} pièce${h.pcs > 1 ? "s" : ""}` }));
  plafC.forEach(g => lignes.push({ id: `plafond-compression-${g.ep}`, groupe: "plafonds", retirer: { champ: "plafondH", ids: g.ids }, nom: `Béton de compression (${g.ep} cm)`, q: r2(g.m2 * g.ep / 100), u: "m³", sous: `${nb1(g.m2)} m² · ${g.n} pièce${g.n > 1 ? "s" : ""}` }));
  sous.forEach(g => lignes.push({ id: `sousdalle-${g.c.sous}-${g.c.ep}`, groupe: "sols", retirer: { champ: "sousSol", ids: g.ids }, nom: `${(SOUS_COUCHES.find(c => c[0] === g.c.sous) || [, g.c.sous])[1]} (${g.c.ep} cm)`, q: r2(g.m2 * g.c.ep / 100), u: "m³", sous: `sous la dalle · ${nb1(g.m2)} m² · ${g.n} pièce${g.n > 1 ? "s" : ""}` }));
  treil.forEach(g => {
    const [pl, pw] = H.panneauTreillis, n = Math.ceil(g.m2 * (1 + H.recouvrement) / (pl * pw));
    lignes.push({ id: g.tr.id, groupe: "sols", retirer: { champ: "treillis", ids: g.ids }, nom: g.tr.nom, q: n, u: n > 1 ? "panneaux" : "panneau", sous: `${nb1(g.m2)} m² · ${g.n} pièce${g.n > 1 ? "s" : ""} · ${String(pl).replace(".", ",")} × ${String(pw).replace(".", ",")} m` });
  });
  if (fond.length) {
    const ids = fond.map(x => x.id), Lt = fond.reduce((s, x) => s + x.L, 0);
    const vb = fond.reduce((s, x) => s + x.L * x.f.l / 100 * x.f.h / 100, 0);
    lignes.push({ id: "fondation-beton", groupe: "fondations", retirer: { champ: "fond", ids }, nom: "Béton de fondation", q: r2(vb), u: "m³", sous: `${nb1(Lt)} m de semelle · ${fond.length} mur${fond.length > 1 ? "s" : ""}` });
    const sc = new Map();
    fond.forEach(x => { if (x.f.sous === "aucun" || !(x.f.sousEp > 0)) return; const k = `${x.f.sous}|${x.f.sousEp}`, g = sc.get(k) || { sous: x.f.sous, ep: x.f.sousEp, v: 0, ids: [] }; g.v += x.L * x.f.l / 100 * x.f.sousEp / 100; g.ids.push(x.id); sc.set(k, g); });
    sc.forEach(g => lignes.push({ id: `sous-${g.sous}-${g.ep}`, groupe: "fondations", retirer: { champ: "fond", ids: g.ids }, nom: `${(SOUS_COUCHES.find(c => c[0] === g.sous) || [, g.sous])[1]} (${g.ep} cm)`, q: r2(g.v), u: "m³", sous: "sous la semelle" }));
  }
  lint.forEach(g => lignes.push({ id: `${g.li.id}-${g.lg}-${g.ep}`, groupe: "linteaux", retirer: { champ: "linteau", ids: g.ids }, nom: `${g.li.nom} ${nb1(g.lg)} m`, q: g.n, u: g.n > 1 ? "pièces" : "pièce", sous: `mur de ${g.ep} cm` }));
  return { lignes, detail };
}
const nb1 = v => (Math.round(v * 10) / 10).toLocaleString("fr-BE");
