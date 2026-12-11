/* Maison en 3D (vue « maison de poupée »), rendue avec three.js (WebGL, chargé à l'ouverture de la 3D) ;
   repli sur un dessin canvas 2D si WebGL n'est pas disponible.
   Le modèle est construit à partir des données de la maison : largeur × profondeur, étages,
   pièces et leurs m² (placées par étage), espaces ouverts (pas de cloison entre leurs pièces),
   châssis (fenêtres sur les murs extérieurs), extérieurs (terrasse, jardin). */

const H_ETAGE = 2.6, EP = 0.25;
const COULEURS = ["#F6D7B0", "#CFE3F7", "#D8EED9", "#F7D4DA", "#E5DAF6", "#FBE8A6", "#D3EEF0", "#F3DCC8", "#E0E7EF", "#FAD9C1"];

/* étage d'une pièce d'après son nom ; null = pas dessinée (cave, grenier) */
function etageDe(pc, nbEtages) {
  const n = (pc.nom || "").toLowerCase();
  if (pc.type === "exterieur") return "ext";
  if (/cave|grenier|comble/.test(n)) return null;
  if (nbEtages >= 1 && (/chambre|bain|douche|bureau|palier|dressing/.test(n) || pc.type === "sdb")) return 1;
  return 0;
}

/* découpe d'un rectangle en rectangles proportionnels aux surfaces (treemap « en bandes ») */
function decouper(rect, L) {
  const tot = L.reduce((t, x) => t + x.a, 0) || 1, out = [];
  let { x, y, w, h } = rect, reste = [...L];
  while (reste.length) {
    const horiz = w >= h, cote = horiz ? h : w;
    let ligne = [], best = Infinity;
    for (let i = 0; i < reste.length; i++) {
      const essai = reste.slice(0, i + 1), s = essai.reduce((t, r) => t + r.a, 0) / tot * rect.w * rect.h;
      const ep = s / cote, pire = Math.max(...essai.map(r => { const l = (r.a / tot * rect.w * rect.h) / ep; return Math.max(l / ep, ep / l); }));
      if (pire <= best) { best = pire; ligne = essai; } else break;
    }
    const s = ligne.reduce((t, r) => t + r.a, 0) / tot * rect.w * rect.h, ep = s / cote;
    let pos = horiz ? y : x;
    ligne.forEach(r => {
      const l = (r.a / tot * rect.w * rect.h) / ep;
      out.push(horiz ? { ...r, x, y: pos, w: ep, d: l } : { ...r, x: pos, y, w: l, d: ep });
      pos += l;
    });
    if (horiz) { x += ep; w -= ep; } else { y += ep; h -= ep; }
    reste = reste.slice(ligne.length);
  }
  return out;
}

const dansPoly = (x, y, pp) => { let c = false; for (let i = 0, j = pp.length - 1; i < pp.length; j = i++) { const [xi, yi] = pp[i], [xj, yj] = pp[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
const aireSignee = pp => pp.reduce((t, [x, y], i) => { const [x2, y2] = pp[(i + 1) % pp.length]; return t + x * y2 - x2 * y; }, 0) / 2;
const rect = (x, y, w, d) => [[x, y], [x + w, y], [x + w, y + d], [x, y + d]];

/* ---------- contrôle des pièces lues sur le plan ----------
   Une pièce dont la forme ne colle pas avec les m² écrits (écart de plus de 20 %), ou qui chevauche
   une autre pièce, est « à vérifier » : elle repasse en rectangle (le meilleur rectangle trouvé). */
const PAS = 0.2;
function points(pp) {
  const xs = pp.map(q => q[0]), ys = pp.map(q => q[1]), out = [];
  for (let x = Math.min(...xs) + PAS / 2; x < Math.max(...xs); x += PAS) for (let y = Math.min(...ys) + PAS / 2; y < Math.max(...ys); y += PAS) if (dansPoly(x, y, pp)) out.push([x, y]);
  return out;
}
const recouvre = (pp, autres) => autres.length ? points(pp).filter(([x, y]) => autres.some(o => dansPoly(x, y, o))).length * PAS * PAS : 0;
const aire = pp => Math.abs(aireSignee(pp));
const ecart = r => r.sol > 0 ? Math.abs(aire(r.poly) - r.sol) / r.sol : 0;
function enRectangle(r, autres) {
  const pp = r.poly, cible = r.sol > 0 ? r.sol : aire(pp);
  const xs = [...new Set(pp.map(q => +q[0].toFixed(2)))].sort((a, b) => a - b), ys = [...new Set(pp.map(q => +q[1].toFixed(2)))].sort((a, b) => a - b);
  /* les rectangles tracés sur la grille des coins de la pièce, et entièrement dans sa forme lue */
  const dedans = xs.slice(1).map((x, i) => ys.slice(1).map((y, j) => dansPoly((xs[i] + x) / 2, (ys[j] + y) / 2, pp)));
  const cand = [];
  for (let a = 0; a < xs.length - 1; a++) for (let b = a + 1; b < xs.length; b++) for (let c = 0; c < ys.length - 1; c++) for (let d = c + 1; d < ys.length; d++) {
    let ok = true; for (let i = a; i < b && ok; i++) for (let j = c; j < d && ok; j++) ok = dedans[i][j];
    if (ok) cand.push(rect(xs[a], ys[c], xs[b] - xs[a], ys[d] - ys[c]));
  }
  /* aussi : le rectangle englobant, et celui donné par la lecture (x, y, l, p) */
  cand.push(rect(xs[0], ys[0], xs[xs.length - 1] - xs[0], ys[ys.length - 1] - ys[0]));
  const pl = r.pc && r.pc.plan; if (pl && pl.l > 0 && pl.p > 0) cand.push(rect(+pl.x || 0, +pl.y || 0, +pl.l, +pl.p));
  const proches = cand.sort((u, v) => Math.abs(aire(u) - cible) - Math.abs(aire(v) - cible)).slice(0, 12);
  return proches.map(q => ({ q, s: Math.abs(aire(q) - cible) + 3 * recouvre(q, autres) })).sort((u, v) => u.s - v.s)[0].q;
}
function verifierSalles(salles) {
  /* une pièce corrigée à la main n'est plus contrôlée */
  const libre = r => !(r.pc && r.pc.plan && r.pc.plan.manuel);
  const douteux = new Set(salles.filter(r => libre(r) && (r.poly.length > 4 && ecart(r) > 0.2 || r.poly.length >= 3 && ecart(r) > 0.35)));
  /* deux pièces qui se chevauchent : la fautive est celle dont la surface colle le moins (ou la moins rectangulaire) */
  for (let i = 0; i < salles.length; i++) for (let j = i + 1; j < salles.length; j++) {
    const a = salles[i], b = salles[j];
    if (douteux.has(a) || douteux.has(b) || !(libre(a) || libre(b)) || recouvre(a.poly, [b.poly]) < 0.5) continue;
    const note = r => libre(r) ? ecart(r) + (r.poly.length > 4 ? 0.05 : 0) + aire(r.poly) / 1000 : -1;
    douteux.add(note(a) >= note(b) ? a : b);
  }
  douteux.forEach(r => {
    r.aVerifier = true; r.polyLu = r.poly;
    r.poly = enRectangle(r, salles.filter(o => o !== r && !douteux.has(o)).map(o => o.poly));
  });
}

export function modeleMaison(m, outils) {
  const { chassisNombre } = outils;
  const P = m.pieces || [];
  /* plan lu : chaque pièce a sa position (x, y depuis le coin avant gauche), sa largeur et sa profondeur */
  const okPlan = pc => pc.plan && pc.type !== "exterieur" && ((pc.plan.pts && pc.plan.pts.length >= 3) || (pc.plan.l > 0 && pc.plan.p > 0));
  const avecPlan = P.some(pc => okPlan(pc) && pc.plan.e >= 0);
  const D = m.toitDim || {}, nbEt = Math.max(0, +m.etages || 0, avecPlan ? Math.max(...P.filter(pc => pc.plan).map(pc => +pc.plan.e || 0)) : 0);
  const surfaceTot = P.filter(pc => etageDe(pc, nbEt) === 0).reduce((t, pc) => t + (+pc.sol || 0), 0);
  let L = +D.larg, Pr = +D.prof;
  if (!(L > 0 && Pr > 0)) { const s = Math.max(40, surfaceTot || (+m.surface || 100) / (nbEt + 1)); L = Math.round(Math.sqrt(s * 0.8) * 10) / 10; Pr = Math.round((s / L) * 10) / 10; }
  const espaceDe = id => (m.espacesOuverts || []).find(e => (e.pieces || []).includes(id) && e.pieces.length >= 2);
  const niveaux = [];
  /* les pièces lues qui ne comptent pas dans les travaux (sous-sol : caves, chaufferie…) sont dessinées aussi */
  const PS = [...P, ...(m.planSalles || [])];
  /* le sous-sol, s'il est sur le plan */
  const eMin = avecPlan ? Math.max(-2, Math.min(0, ...PS.filter(okPlan).map(pc => +pc.plan.e || 0), ...Object.keys(m.planContours || {}).map(Number).filter(isFinite))) : 0;
  for (let e = eMin; e <= Math.min(nbEt, 2); e++) {
    const Pe = P.filter(pc => etageDe(pc, nbEt) === e).map((pc, i) => ({ id: pc.id, nom: pc.nom, a: Math.max(2, +pc.sol || 8), sol: +pc.sol || 0, pc, c: COULEURS[(i + e * 3) % COULEURS.length] }));
    /* l'entrée et le séjour du côté de la rue (devant) */
    Pe.sort((a, b) => (/hall|entr/i.test(b.nom) - /hall|entr/i.test(a.nom)) || (b.a - a.a));
    const salles = avecPlan
      ? PS.filter(pc => okPlan(pc) && +pc.plan.e === e).map((pc, i) => ({ id: pc.id, nom: pc.nom, sol: +pc.sol || 0, pc, poly: pc.plan.pts && pc.plan.pts.length >= 3 ? pc.plan.pts.map(([x, y]) => [+x, +y]) : rect(+pc.plan.x || 0, +pc.plan.y || 0, +pc.plan.l, +pc.plan.p), c: COULEURS[(i + e * 3) % COULEURS.length] }))
      : Pe.length ? decouper({ x: 0, y: 0, w: L, h: Pr }, Pe).map(r => ({ ...r, poly: rect(r.x, r.y, r.w, r.d) })) : [];
    if (avecPlan) verifierSalles(salles);
    const contour = ((m.planContours || {})[e] || []).length >= 3 ? m.planContours[e].map(([x, y]) => [+x, +y]) : null;
    /* escaliers : la ligne de foulée lue sur le plan (du bas vers le haut) ; sinon la pièce « Escalier » */
    /* src : d'où vient l'élément dans les données de la maison (pour le modifier à la main) */
    let escaliers = ((m.planEscaliers || {})[e] || []).map((x, i) => ({ x, i })).filter(({ x }) => x.ligne && x.ligne.length >= 2).map(({ x, i }) => ({ ligne: x.ligne.map(([u, v]) => [+u, +v]), larg: Math.max(0.6, Math.min(1.6, +x.larg || 0.9)), src: { e, i } }));
    if (!escaliers.length && e < nbEt) salles.filter(r => /escalier|trap/i.test(r.nom) && !(r.pc.plan && r.pc.plan.sansMarches)).forEach(r => {
      const xs = r.poly.map(q => q[0]), ys = r.poly.map(q => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      const lg = x1 - x0 >= y1 - y0, larg = Math.min(1.1, lg ? y1 - y0 : x1 - x0);
      escaliers.push({ ligne: lg ? [[x0 + 0.1, y0 + larg / 2], [x1 - 0.1, y0 + larg / 2]] : [[x0 + larg / 2, y0 + 0.1], [x0 + larg / 2, y1 - 0.1]], larg, src: { piece: r.id } });
    });
    const ouvertures = ((m.planOuvertures || {})[e] || []).map((o, i) => ({ t: o.t, x: +o.x, y: +o.y, l: Math.max(0.4, Math.min(5, +o.l || 0.9)), i, ...(o.h > 0 ? { h: +o.h } : {}), ...(o.b >= 0 && o.b !== null && o.b !== "" ? { b: +o.b } : {}) }));
    const mursOuverts = ((m.planMursOuverts || {})[e] || []).filter(s => s && s.length === 4).map(s => s.map(Number));
    const ajouts = ((m.planMursAjoutes || {})[e] || []).filter(s => s && s.length >= 4).map(s => { const q = s.slice(0, 4).map(Number); q.push(Array.isArray(s[4]) && s[4].length ? s[4].map(c => [+c[0], +c[1]]) : null); q.ep = +s[5] >= 0.02 ? +s[5] : 0.1; return q; });
    /* la photo du plan de ce niveau, calée par les coins du contour (repère du plan ↔ fraction de la photo) */
    const F = (m.planFonds || {})[e], fond = F && F.photo && (F.paires || []).length >= 2 ? { photo: F.photo, paires: F.paires.map(p => p.map(Number)) } : null;
    niveaux.push({ e, z: e * (H_ETAGE + 0.25), salles, contour, escaliers, ouvertures, mursOuverts, ajouts, fond });
  }
  /* le dernier niveau n'a pas d'escalier qui monte : celui dessiné là-haut est l'arrivée de l'escalier du dessous */
  const centre = x => { const q = x.ligne; return [q.reduce((t, v) => t + v[0], 0) / q.length, q.reduce((t, v) => t + v[1], 0) / q.length]; };
  for (let k = niveaux.length - 1; k >= 1; k--) {
    const n = niveaux[k], dessous = niveaux[k - 1];
    if (n.e < nbEt) continue;
    n.escaliers.forEach(x => { const [cx0, cy0] = centre(x); if (!dessous.escaliers.some(y => { const [a, b] = centre(y); return Math.hypot(a - cx0, b - cy0) < 2.5; })) dessous.escaliers.push(x); });
    n.escaliers = [];
  }
  /* à l'étage, la trémie (le vide de l'escalier qui arrive) */
  niveaux.forEach((n, k) => { n.tremies = k ? niveaux[k - 1].escaliers : []; });
  /* extérieurs : derrière la maison */
  const ext = [];
  let yy = Pr;
  P.filter(pc => etageDe(pc, nbEt) === "ext").forEach(pc => { const d = Math.max(2, Math.min(12, (+pc.sol || 20) / L)); ext.push({ id: pc.id, nom: pc.nom, sol: +pc.sol || 0, x: 0, y: yy, w: L, d, c: /jardin/i.test(pc.nom) ? "#BFE3B4" : "#E9DCC6", pc }); yy += d; });
  if (avecPlan) { const S = niveaux.flatMap(n => [...n.salles.flatMap(r => r.poly), ...(n.contour || [])]); if (S.length) { L = Math.max(L, ...S.map(q => q[0])); Pr = Math.max(Pr, ...S.map(q => q[1])); } }
  return { L, P: Pr, nbEt, avecPlan, niveaux, ext, espaceDe, chassisNombre, toit: m.toiture || "batiere" };
}

/* ---------- petits outils de géométrie du plan ---------- */
const distSeg = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)); return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); };
const distLigne = (p, L) => Math.min(...L.slice(1).map((b, k) => distSeg(p, L[k], b)));
/* le mur le plus proche d'un point : a, b, direction u, position t le long du mur, distance d
   (côtés de pièces ; avec avecAjouts, aussi les murs ajoutés à la main) */
function murProche(n, x, y, avecAjouts) {
  let best = null;
  const essai = (a, b, extra) => {
    const lg = Math.hypot(b[0] - a[0], b[1] - a[1]); if (lg < 0.3) return;
    const ux = (b[0] - a[0]) / lg, uy = (b[1] - a[1]) / lg, t = (x - a[0]) * ux + (y - a[1]) * uy, tc = Math.max(0, Math.min(lg, t)), d = Math.hypot(x - a[0] - ux * tc, y - a[1] - uy * tc);
    if (!best || d < best.d - 1e-6 || (Math.abs(d - best.d) < 1e-6 && lg < best.lg)) best = { a, b, ux, uy, t: tc, d, lg, ...extra };
  };
  n.salles.forEach(r => r.poly.forEach((a, k) => essai(a, r.poly[(k + 1) % r.poly.length])));
  if (avecAjouts) (n.ajouts || []).forEach((s, i) => essai([s[0], s[1]], [s[2], s[3]], { ajout: i }));
  return best;
}

/* la forme d'une cloison : le bas (0,0)→(1,0), puis les coins en hauteur du bout vers le début (pas de croisement) */
const formeCloison = coins => [[0, 0], [1, 0], ...coins.slice().sort((p, q) => q[0] - p[0] || q[1] - p[1])];
/* les mesures d'une porte ou d'une fenêtre : largeur, hauteur, et allège (hauteur du bas) ; celles tapées, sinon l'habituel */
export function dimsOuverture(o) {
  const b = o.b ?? (o.t === "fenetre" ? 0.9 : 0), haut = o.t === "porte_garage" ? 2.3 : o.t === "porte_fenetre" ? 2.2 : 2.1;
  const h = Math.max(0.2, Math.min(H_ETAGE - 0.05 - b, o.h ?? haut - b));
  return { l: o.l, h, b };
}
/* ---------- les murs d'un niveau ----------
   Deux pièces voisines ont chacune leur côté, séparés par l'épaisseur du mur (0 à 45 cm) :
   on en fait UN seul mur plein (une boîte) entre les deux. Les portes y sont des ouvertures vides.
   Les autres côtés (façades…) restent de simples parois. Les murs ajoutés à la main sont des cloisons de 10 cm. */
function mursDuNiveau(modele, n, z, hm, dehors, faces) {
  const C = [];
  n.salles.forEach(r => {
    const pp = r.poly, sens = aireSignee(pp) > 0 ? 1 : -1;
    pp.forEach((a, k) => {
      const b = pp[(k + 1) % pp.length], lg = Math.hypot(b[0] - a[0], b[1] - a[1]); if (lg <= 0.05) return;
      const u = [(b[0] - a[0]) / lg, (b[1] - a[1]) / lg], nr = [sens * u[1], -sens * u[0]]; // nr : vers l'extérieur de la pièce
      C.push({ r, a, b, u, nr, lg, ext: dehors((a[0] + b[0]) / 2 + nr[0] * 0.3, (a[1] + b[1]) / 2 + nr[1] * 0.3, r), couvert: [], trous: [] });
    });
  });
  /* chaque porte ou fenêtre suit SON mur : elle ne coupe que les murs dans le même sens (pas le mur voisin à une jonction) */
  const sensOuv = new Map(n.ouvertures.map(o => { const m = murProche(n, o.x, o.y, true); return [o, m && m.d < 0.6 ? [m.ux, m.uy] : null]; }));
  const memeSens = (o, u) => { const d = sensOuv.get(o); return !d || Math.abs(d[0] * u[0] + d[1] * u[1]) > 0.9; };
  const enLigne = (A, q) => [(q[0] - A.a[0]) * A.u[0] + (q[1] - A.a[1]) * A.u[1], (q[0] - A.a[0]) * A.nr[0] + (q[1] - A.a[1]) * A.nr[1]];
  const blocs = [];
  for (let i = 0; i < C.length; i++) for (let j = i + 1; j < C.length; j++) {
    const A = C[i], B = C[j];
    if (A.r === B.r || A.ext || B.ext || A.nr[0] * B.nr[0] + A.nr[1] * B.nr[1] > -0.996) continue;
    const [ta, da] = enLigne(A, B.a), [tb, db] = enLigne(A, B.b);
    if (Math.abs(da - db) > 0.03) continue;
    const d = (da + db) / 2; if (d < -0.03 || d > 0.45) continue;
    const lo = Math.max(0, Math.min(ta, tb)), hi = Math.min(A.lg, Math.max(ta, tb)); if (hi - lo < 0.05) continue;
    const sB = t => (A.a[0] + A.u[0] * t - B.a[0]) * B.u[0] + (A.a[1] + A.u[1] * t - B.a[1]) * B.u[1];
    A.couvert.push([lo, hi]); B.couvert.push([Math.min(sB(lo), sB(hi)), Math.max(sB(lo), sB(hi))]);
    const eo = modele.espaceDe(A.r.id); if (eo && eo.pieces.includes(B.r.id)) continue; // même espace ouvert : pas de mur
    const ep = Math.max(d, 0.1), o0 = d < 0.1 ? d / 2 - 0.05 : 0;
    blocs.push({ a: A.a, u: A.u, nr: A.nr, o0, o1: o0 + ep, t0: lo, t1: hi });
  }
  /* au bout d'un mur plein, on prolonge dans le vide entre les pièces (les croisements de murs sont fermés) */
  const dansPiece = q => n.salles.some(r => dansPoly(q[0], q[1], r.poly));
  blocs.forEach(B => {
    const mid = (B.o0 + B.o1) / 2, P = t => [B.a[0] + B.u[0] * t + B.nr[0] * mid, B.a[1] + B.u[1] * t + B.nr[1] * mid];
    const prolonge = (t, s) => { let r = t; for (let k = 1; k <= 9; k++) { const tt = t + s * 0.05 * k; const q = P(tt); if (dansPiece(q) || dehors(q[0], q[1])) break; r = tt; } return r; };
    B.t0 = prolonge(B.t0, -1); B.t1 = prolonge(B.t1, 1);
  });
  (n.ajouts || []).forEach(s => {
    const lg = Math.hypot(s[2] - s[0], s[3] - s[1]); if (lg < 0.1) return;
    const u = [(s[2] - s[0]) / lg, (s[3] - s[1]) / lg];
    if (s[4]) {
      const de = s.ep / 2; // la moitié de l'épaisseur
      const nr = [-u[1], u[0]], prof = formeCloison(s[4]), bloc = { nr };
      const P3 = ([t, h], o) => [s[0] + u[0] * t * lg + nr[0] * o, s[1] + u[1] * t * lg + nr[1] * o, z + h];
      const F = (pts, extra) => faces.push({ pts, f: "#FFFFFF", t: "int", bloc, z, zb: 0, haut: hm, ...extra });
      /* les portes et fenêtres posées sur cette cloison (t en mètres le long du mur) */
      const trous = [];
      n.ouvertures.forEach(o => {
        const ex = o.x - s[0], ey = o.y - s[1], t = ex * u[0] + ey * u[1], off = -ex * u[1] + ey * u[0];
        if (!memeSens(o, u) || Math.abs(off) > 0.5 || t < -0.2 || t > lg + 0.2) return;
        const t0 = Math.max(0.02, t - o.l / 2), t1 = Math.min(lg - 0.02, t + o.l / 2); if (t1 - t0 < 0.3) return;
        const D = dimsOuverture(o); trous.push({ t0, t1, bas: D.b, haut: D.b + D.h, verre: /fenetre/.test(o.t) });
      });
      /* le haut de la cloison, du bout (t = lg) vers le début : des morceaux où il monte ou descend en ligne droite */
      const Q = [[1, 0], ...prof.slice(2), [0, 0]].map(([t, h]) => [t * lg, h]);
      const Pm = (t, o, h) => [s[0] + u[0] * t + nr[0] * o, s[1] + u[1] * t + nr[1] * o, z + h];
      for (let i = 0; i + 1 < Q.length; i++) {
        const [tb, hb] = Q[i], [ta, ha] = Q[i + 1]; if (tb - ta < 0.005) continue;
        const haut = t => ha + (hb - ha) * (t - ta) / (tb - ta);
        const coupes = [ta, ...trous.flatMap(h => [h.t0, h.t1]).filter(t => t > ta && t < tb), tb].sort((p, q) => p - q);
        for (let k = 0; k + 1 < coupes.length; k++) {
          const c0 = coupes[k], c1 = coupes[k + 1]; if (c1 - c0 < 0.005) continue;
          const h = trous.find(x => (c0 + c1) / 2 > x.t0 && (c0 + c1) / 2 < x.t1), h0 = haut(c0), h1 = haut(c1);
          [-de, de].forEach(o => {
            if (!h) { F([Pm(c0, o, 0), Pm(c1, o, 0), Pm(c1, o, h1), Pm(c0, o, h0)]); return; }
            if (h.bas > 0.01) F([Pm(c0, o, 0), Pm(c1, o, 0), Pm(c1, o, Math.min(h.bas, h1)), Pm(c0, o, Math.min(h.bas, h0))]);
            if (h0 > h.haut + 0.01 || h1 > h.haut + 0.01) F([Pm(c0, o, h.haut), Pm(c1, o, h.haut), Pm(c1, o, Math.max(h.haut, h1)), Pm(c0, o, Math.max(h.haut, h0))]);
          });
          if (h) {
            /* dessous du linteau et appui, dans l'épaisseur */
            if (Math.min(h0, h1) > h.haut) F([Pm(c0, -de, h.haut), Pm(c1, -de, h.haut), Pm(c1, de, h.haut), Pm(c0, de, h.haut)], { f: "#E4DED4" });
            if (h.bas > 0.01) F([Pm(c0, -de, h.bas), Pm(c1, -de, h.bas), Pm(c1, de, h.bas), Pm(c0, de, h.bas)], { f: "#E4DED4" });
            if (h.verre) faces.push({ pts: [Pm(c0, 0, h.bas), Pm(c1, 0, h.bas), Pm(c1, 0, Math.min(h.haut, h1)), Pm(c0, 0, Math.min(h.haut, h0))], f: "#9CC7EA", t: "fen", bloc, z, zb: h.bas, haut: h.haut, bord: "#5E8DB8" });
          }
        }
      }
      /* les côtés du trou (montants) */
      trous.forEach(h => [h.t0, h.t1].forEach(t => {
        const top = Math.min(h.haut, (() => { for (let i = 0; i + 1 < Q.length; i++) { const [tb, hb] = Q[i], [ta, ha] = Q[i + 1]; if (t >= ta && t <= tb && tb > ta) return ha + (hb - ha) * (t - ta) / (tb - ta); } return 0; })());
        if (top > h.bas + 0.01) F([Pm(t, -de, h.bas), Pm(t, de, h.bas), Pm(t, de, top), Pm(t, -de, top)], { f: "#EFEAE2" });
      }));
      /* le tour de la cloison, dans l'épaisseur */
      prof.forEach((q, i) => { const w = prof[(i + 1) % prof.length]; if (Math.abs(w[0] - q[0]) * lg + Math.abs(w[1] - q[1]) < 0.005) return; F([P3(q, -de), P3(w, -de), P3(w, de), P3(q, de)], i >= 1 && i < prof.length - 1 ? { f: "#E4DED4" } : {}); });
      return;
    }
    blocs.push({ a: [s[0], s[1]], u, nr: [-u[1], u[0]], o0: -s.ep / 2, o1: s.ep / 2, t0: 0, t1: lg, ajout: true });
  });

  /* les murs pleins, avec leurs ouvertures */
  blocs.forEach(B => {
    const mid = (B.o0 + B.o1) / 2, T = [];
    n.ouvertures.forEach(o => {
      const [t, off] = enLigne(B, [o.x, o.y]); if (!memeSens(o, B.u) || Math.abs(off - mid) > 0.5 || t < B.t0 - 0.2 || t > B.t1 + 0.2) return;
      const t0 = Math.max(B.t0 + 0.02, t - o.l / 2), t1 = Math.min(B.t1 - 0.02, t + o.l / 2); if (t1 - t0 < 0.3) return;
      const fen = o.t === "fenetre", D = dimsOuverture(o);
      T.push({ t0, t1, bas: D.b, haut: D.b + D.h, verre: fen || o.t === "porte_fenetre" });
    });
    n.mursOuverts.forEach(([x1, y1, x2, y2]) => {
      const [s1, f1] = enLigne(B, [x1, y1]), [s2, f2] = enLigne(B, [x2, y2]), dans = f => f >= B.o0 - 0.15 && f <= B.o1 + 0.15;
      if (!dans(f1) || !dans(f2)) return;
      const t0 = Math.max(B.t0, Math.min(s1, s2)), t1 = Math.min(B.t1, Math.max(s1, s2)); if (t1 - t0 > 0.05) T.push({ t0, t1, ouvert: true });
    });
    const P = (t, o) => [B.a[0] + B.u[0] * t + B.nr[0] * o, B.a[1] + B.u[1] * t + B.nr[1] * o], bloc = { nr: B.nr };
    const boite = (ta, tb, zb, zh) => {
      if (tb - ta < 0.01 || zh - zb < 0.01) return;
      const q = [P(ta, B.o0), P(tb, B.o0), P(tb, B.o1), P(ta, B.o1)], Z = (p, h) => [p[0], p[1], z + h];
      const F = (pts, extra) => faces.push({ pts, f: "#FFFFFF", t: "int", bloc, z, zb, haut: hm, ...extra });
      F([Z(q[0], zb), Z(q[1], zb), Z(q[1], zh), Z(q[0], zh)]);
      F([Z(q[3], zb), Z(q[2], zb), Z(q[2], zh), Z(q[3], zh)]);
      F([Z(q[0], zh), Z(q[1], zh), Z(q[2], zh), Z(q[3], zh)], { f: "#E4DED4" }); // dessus du mur : on voit son épaisseur
      if (zb > 0.01) F([Z(q[0], zb), Z(q[1], zb), Z(q[2], zb), Z(q[3], zb)]);
      F([Z(q[0], zb), Z(q[3], zb), Z(q[3], zh), Z(q[0], zh)]);
      F([Z(q[1], zb), Z(q[2], zb), Z(q[2], zh), Z(q[1], zh)]);
    };
    let cur = B.t0;
    T.sort((u, v) => u.t0 - v.t0).forEach(h => {
      const t0 = Math.max(h.t0, cur), t1 = Math.min(h.t1, B.t1); if (t1 <= t0) return;
      boite(cur, t0, 0, hm);
      if (!h.ouvert) {
        boite(t0, t1, 0, h.bas); boite(t0, t1, h.haut, hm);
        if (h.verre) { const m1 = P(t0, mid), m2 = P(t1, mid); faces.push({ pts: [[...m1, z + h.bas], [...m2, z + h.bas], [...m2, z + h.haut], [...m1, z + h.haut]], f: "#9CC7EA", t: "fen", bloc, z, zb: h.bas, haut: h.haut, bord: "#5E8DB8" }); }
      }
      cur = Math.max(cur, t1);
    });
    boite(cur, B.t1, 0, hm);
  });

  /* les autres côtés : simples parois (façades, ou pièce sans voisine collée) */
  const trousCote = A => {
    const T = [];
    n.ouvertures.forEach(o => {
      const [t, off] = enLigne(A, [o.x, o.y]); if (!memeSens(o, A.u) || Math.abs(off) > 0.4 || t < -0.2 || t > A.lg + 0.2) return;
      const t0 = Math.max(0.02, t - o.l / 2), t1 = Math.min(A.lg - 0.02, t + o.l / 2); if (t1 - t0 < 0.3) return;
      const D = dimsOuverture(o);
      T.push({ t0, t1, bas: D.b, haut: D.b + D.h, type: A.ext || /fenetre/.test(o.t) ? o.t : "porte" });
    });
    n.mursOuverts.forEach(([x1, y1, x2, y2]) => {
      const [s1, f1] = enLigne(A, [x1, y1]), [s2, f2] = enLigne(A, [x2, y2]); if (Math.abs(f1) > 0.15 || Math.abs(f2) > 0.15) return;
      const t0 = Math.max(0, Math.min(s1, s2)), t1 = Math.min(A.lg, Math.max(s1, s2)); if (t1 - t0 > 0.05) T.push({ t0, t1, ouvert: true });
    });
    return T;
  };
  C.forEach(A => { A.trous = trousCote(A); });
  /* fenêtres devinées sur le mur extérieur le plus long, si le plan n'en donne aucune */
  if (!n.ouvertures.length) n.salles.forEach(r => {
    if (/hall|wc|cave/i.test(r.nom)) return;
    const A = C.filter(c => c.r === r && c.ext).sort((u, v) => v.lg - u.lg)[0]; if (!A) return;
    const nbF = Math.min(4, Math.max(r.pc && r.pc.chOn ? modele.chassisNombre(r.pc) : 1, 1)), lf = Math.min(1.3, A.lg / (nbF * 1.6));
    for (let i = 0; i < nbF; i++) { const t0 = (i + 0.5) / nbF * A.lg - lf / 2; A.trous.push({ t0, t1: t0 + lf, bas: 0.9, haut: 2.1, type: "fenetre" }); }
  });
  C.forEach(A => {
    /* pas de cloison entre deux pièces d'un même espace ouvert */
    const eo = modele.espaceDe(A.r.id);
    if (!A.ext && eo) { const mx = (A.a[0] + A.b[0]) / 2 + A.nr[0] * 0.3, my = (A.a[1] + A.b[1]) / 2 + A.nr[1] * 0.3, voisin = n.salles.find(o => o !== A.r && dansPoly(mx, my, o.poly)); if (voisin && eo.pieces.includes(voisin.id)) return; }
    /* les morceaux du côté qui ne sont pas déjà dans un mur plein */
    const libres = []; let c0 = 0;
    A.couvert.sort((u, v) => u[0] - v[0]).forEach(([u, v]) => { if (u > c0 + 0.02) libres.push([c0, u]); c0 = Math.max(c0, v); });
    if (A.lg > c0 + 0.02) libres.push([c0, A.lg]);
    const [nx, ny] = A.nr, P = t => [A.a[0] + A.u[0] * t, A.a[1] + A.u[1] * t];
    const pan = (t0, t1, z0, z1, extra) => { if (t1 - t0 < 0.01 || z1 - z0 < 0.01) return; const [x0, y0] = P(t0), [x1, y1] = P(t1); faces.push({ pts: [[x0, y0, z + z0], [x1, y1, z + z0], [x1, y1, z + z1], [x0, y0, z + z1]], f: A.ext ? "#F4EFE6" : "#FFFFFF", t: A.ext ? "ext" : "int", n: [nx, ny], z, haut: hm, ...extra }); };
    libres.forEach(([L0, L1]) => {
      let cur = L0;
      A.trous.slice().sort((u, v) => u.t0 - v.t0).forEach(h => {
        const t0 = Math.max(h.t0, cur), t1 = Math.min(h.t1, L1); if (t1 <= t0) return;
        pan(cur, t0, 0, hm);
        if (!h.ouvert) {
          pan(t0, t1, 0, h.bas); pan(t0, t1, h.haut, hm);
          /* vitre pour les fenêtres, panneau pour la porte d'entrée et le garage ; les portes intérieures restent ouvertes */
          if (h.type !== "porte") { const verre = h.type === "fenetre" || h.type === "porte_fenetre"; pan(t0, t1, h.bas, h.haut, { f: verre ? "#9CC7EA" : "#7A4E2D", t: "fen", bord: verre ? "#5E8DB8" : "#5A3A20", haut: h.haut }); }
        }
        cur = Math.max(cur, t1);
      });
      pan(cur, L1, 0, hm);
    });
  });
}
const ruban = (a, b, w, z) => { const lg = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / lg, uy = (b[1] - a[1]) / lg; return [[a[0] - uy * w, a[1] + ux * w, z], [b[0] - uy * w, b[1] + ux * w, z], [b[0] + uy * w, b[1] - ux * w, z], [a[0] + uy * w, a[1] - ux * w, z]]; };

/* les points qu'on peut tirer sur une cloison ajoutée : ses 2 bouts, et en promenade ses coins en hauteur
   (une cloison sans forme a 2 coins « virtuels » au plafond) */
function poigneesAjout(n, i, prom) {
  const w = n && n.ajouts[i]; if (!w) return [];
  const a = [w[0], w[1]], b = [w[2], w[3]], zF = prom ? 0.03 : H_ETAGE + 0.08;
  const L = [{ k: "a", p3: [...a, zF] }, { k: "b", p3: [...b, zF] }];
  if (prom) (w[4] || [[1, H_ETAGE], [0, H_ETAGE]]).forEach((c, j) => L.push({ k: "c", j, virtuel: !w[4], c, p3: [a[0] + (b[0] - a[0]) * c[0], a[1] + (b[1] - a[1]) * c[0], c[1]] }));
  return L;
}
/* les deux bouts d'un mur droit : les côtés de pièces et cloisons alignés bout à bout, moins les parties enlevées au bout */
function boutsMur(n, a, b) {
  const lg = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / lg, uy = (b[1] - a[1]) / lg;
  const sur = q => Math.abs((q[0] - a[0]) * -uy + (q[1] - a[1]) * ux) < 0.06, t = q => (q[0] - a[0]) * ux + (q[1] - a[1]) * uy;
  /* une partie enlevée compte jusqu'à 20 cm du mur (comme au dessin, qui l'applique dans cette marge) */
  const pres = q => Math.abs((q[0] - a[0]) * -uy + (q[1] - a[1]) * ux) < 0.2;
  const seg = (L, f = sur) => L.filter(([q, w]) => f(q) && f(w)).map(([q, w]) => [Math.min(t(q), t(w)), Math.max(t(q), t(w))]);
  const pleins = seg(n.salles.flatMap(r => r.poly.map((q, k) => [q, r.poly[(k + 1) % r.poly.length]])).concat((n.ajouts || []).map(w => [[w[0], w[1]], [w[2], w[3]]])));
  const ouverts = seg((n.mursOuverts || []).map(w => [[w[0], w[1]], [w[2], w[3]]]), pres);
  let t0 = 0, t1 = lg, encore = true;
  while (encore) { encore = false; pleins.forEach(([u, v]) => { if (u <= t1 + 0.06 && v >= t0 - 0.06 && (u < t0 - 1e-6 || v > t1 + 1e-6)) { t0 = Math.min(t0, u); t1 = Math.max(t1, v); encore = true; } }); }
  encore = true;
  while (encore) { encore = false; ouverts.forEach(([u, v]) => { if (u < t1 - 0.01 && v >= t1 - 0.06 && u > t0 + 0.1) { t1 = u; encore = true; } if (v > t0 + 0.01 && u <= t0 + 0.06 && v < t1 - 0.1) { t0 = v; encore = true; } }); }
  return { ux, uy, t0, t1, e0: [a[0] + ux * t0, a[1] + uy * t0], e1: [a[0] + ux * t1, a[1] + uy * t1] };
}
/* de chaque côté d'une porte ou fenêtre : le coin ou la jonction de murs la plus proche sur son mur */
function bordsOuverture(n, o, m) {
  const ux = m.ux, uy = m.uy, tq = q => (q[0] - o.x) * ux + (q[1] - o.y) * uy, surL = q => Math.abs((q[0] - o.x) * -uy + (q[1] - o.y) * ux) < 0.06;
  const pts = n.salles.flatMap(r => r.poly).concat((n.ajouts || []).flatMap(w => [[w[0], w[1]], [w[2], w[3]]])).filter(surL).map(tq);
  const h = o.l / 2, g = Math.max(-1e9, ...pts.filter(t => t <= -h + 0.01)), d = Math.min(1e9, ...pts.filter(t => t >= h - 0.01)), P = t => [o.x + ux * t, o.y + uy * t];
  return { a: P(-h), b: P(h), g: g > -1e8 ? P(g) : null, d: d < 1e8 ? P(d) : null };
}
/* ---------- les mesures affichées : ce qu'on trace et l'élément choisi (modifier et promenade) ---------- */
function cotesDe(modele, etat) {
  const C = [], prom = etat.mode === "promenade", hS = prom ? 0.05 : H_ETAGE + 0.1, n = modele.niveaux.find(v => v.e === etat.niveau);
  if (etat.mode !== "edition" && !prom) return C;
  const seg = (a, b, z) => C.push([[a[0], a[1], z ?? hS], [b[0], b[1], z ?? hS]]);
  /* chaque côté d'une cloison avec sa forme : longueurs et hauteurs */
  const forme = (a, b, coins) => { const P3 = ([t, h]) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, h], F = formeCloison(coins); F.forEach((q, i) => C.push([P3(q), P3(F[(i + 1) % F.length])])); };
  if (etat.trace) seg(etat.trace[0], etat.trace[1]);
  if (etat.profil) { const { a, b, pts, cur } = etat.profil, t = cur ? [...pts, cur] : pts; if (t.length) forme(a, b, t); else seg(a, b); }
  const s = etat.sel;
  if (s && n) {
    if (s.k === "mur") { if (etat.outil === "couper" || etat.outil === "pivoter") seg(s.a, s.b, prom ? 1.2 : undefined); else { const B = boutsMur(n, s.a, s.b); seg(B.e0, B.e1, prom ? 1.2 : undefined); } }
    if (s.k === "ajout") { const w = n.ajouts[s.i]; if (w) { if (w[4] && prom) forme([w[0], w[1]], [w[2], w[3]], w[4]); else seg([w[0], w[1]], [w[2], w[3]], prom ? 1.2 : undefined); } }
    if (s.k === "ouv") { const o = n.ouvertures.find(v => v.i === s.i), m = o && murProche(n, o.x, o.y, true); if (m) { const D = dimsOuverture(o), a = [o.x - m.ux * o.l / 2, o.y - m.uy * o.l / 2], b = [o.x + m.ux * o.l / 2, o.y + m.uy * o.l / 2]; seg(a, b, prom ? D.b + D.h + 0.08 : undefined);
      /* le mur restant de chaque côté, jusqu'au coin le plus proche */
      const W = bordsOuverture(n, o, m), zW = prom ? D.b + D.h + 0.08 : undefined; if (W.g) seg(W.g, W.a, zW); if (W.d) seg(W.b, W.d, zW); if (prom) { C.push([[...a, D.b], [...a, D.b + D.h]]); if (D.b > 0.05) C.push([[...b, 0], [...b, D.b]]); } } }
    if (s.k === "esc") { const x = n.escaliers.find(v => JSON.stringify(v.src) === JSON.stringify(s.src)); if (x) x.ligne.slice(1).forEach((b, k) => seg(x.ligne[k], b)); }
  }
  return C.filter(([a, b]) => Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) > 0.04);
}
const enMetres = v => (Math.round(v * 100) / 100).toFixed(2).replace(".", ",") + " m";

/* ---------- les faces à dessiner (communes aux deux rendus) ---------- */
function facesDe(modele, etat) {
  const faces = [];
  const voir = n => etat.niveau === "tout" || etat.niveau === n.e;
  const dernier = etat.niveau === "tout" ? modele.niveaux[modele.niveaux.length - 1] : modele.niveaux.find(n => n.e === etat.niveau);
  /* extérieurs */
  if (etat.niveau === "tout" || etat.niveau === 0) modele.ext.forEach(r => faces.push({ pts: [[r.x, r.y, 0], [r.x + r.w, r.y, 0], [r.x + r.w, r.y + r.d, 0], [r.x, r.y + r.d, 0]], f: r.c, t: "sol", salle: r, bord: "#9DB58F" }));
  modele.niveaux.filter(voir).forEach(n => {
    /* sans toit, les étages sont écartés (vue éclatée) pour voir chaque niveau */
    const z = etat.niveau === "tout" && !etat.toit ? n.e * (H_ETAGE + 4.2) : etat.niveau === "tout" ? n.z : 0, hm = H_ETAGE;
    /* dalle de l'étage : le contour du plan s'il est connu */
    const base = n.contour || rect(0, 0, modele.L, modele.P);
    faces.push({ pts: base.map(([x, y]) => [x, y, z - 0.02]), f: "#E6E2DA", t: "dalle", bord: "#C9C2B6" });
    const dehors = (x, y, soi) => n.contour ? !dansPoly(x, y, n.contour) : (x < 0 || y < 0 || x > modele.L || y > modele.P) && !n.salles.some(o => o !== soi && dansPoly(x, y, o.poly));
    n.salles.forEach(r => faces.push({ pts: r.poly.map(([x, y]) => [x, y, z]), f: r.aVerifier ? "#F2A7A7" : r.c, t: "sol", salle: r, z, ...(r.aVerifier ? { bord: "#C0392B" } : {}) }));
    mursDuNiveau(modele, n, z, hm, dehors, faces);
  });
  /* portes et fenêtres marquées au sol (visibles en vue de dessus) */
  if (!etat.toit && etat.mode !== "promenade") modele.niveaux.filter(voir).forEach(n => {
    const z = etat.niveau === "tout" ? n.e * (H_ETAGE + 4.2) : 0;
    n.ouvertures.forEach(o => {
      const best = murProche(n, o.x, o.y, true);
      if (!best || best.d > 0.4) return;
      const { ux, uy } = best, h = o.l / 2, e = 0.14, coul = o.t === "porte" ? "#C49A6C" : /fenetre/.test(o.t) ? "#9CC7EA" : "#7A4E2D";
      faces.push({ pts: [[o.x - ux * h - uy * e, o.y - uy * h + ux * e, z + 0.01], [o.x + ux * h - uy * e, o.y + uy * h + ux * e, z + 0.01], [o.x + ux * h + uy * e, o.y + uy * h - ux * e, z + 0.01], [o.x - ux * h + uy * e, o.y - uy * h - ux * e, z + 0.01]], f: coul, t: "seuil", bord: "#5A3A20" });
    });
  });
  /* trémies : le vide au-dessus de l'escalier qui arrive à cet étage */
  if (!etat.toit) modele.niveaux.filter(voir).forEach(n => {
    const z = etat.niveau === "tout" ? n.e * (H_ETAGE + 4.2) : 0;
    n.tremies.forEach(es => es.ligne.slice(1).forEach((b, k) => {
      const a = es.ligne[k], lg = Math.hypot(b[0] - a[0], b[1] - a[1]); if (lg < 0.2) return;
      const ux = (b[0] - a[0]) / lg, uy = (b[1] - a[1]) / lg, w = es.larg / 2 + 0.05, a2 = [a[0] - ux * w * (k ? 1 : 0), a[1] - uy * w * (k ? 1 : 0)], b2 = [b[0] + ux * w * (k < es.ligne.length - 2 ? 1 : 0), b[1] + uy * w * (k < es.ligne.length - 2 ? 1 : 0)];
      faces.push({ pts: [[a2[0] - uy * w, a2[1] + ux * w, z + 0.01], [b2[0] - uy * w, b2[1] + ux * w, z + 0.01], [b2[0] + uy * w, b2[1] - ux * w, z + 0.01], [a2[0] + uy * w, a2[1] - ux * w, z + 0.01]], f: "#8F877B", t: "seuil", bord: "#5F584E" });
    }));
  });
  /* escaliers : marches le long de la ligne de foulée, jusqu'au niveau du dessus */
  if (!etat.toit) modele.niveaux.filter(voir).forEach(n => {
    const z = etat.niveau === "tout" ? n.e * (H_ETAGE + 4.2) : 0;
    n.escaliers.forEach(es => {
      const L0 = es.ligne, seg = L0.slice(1).map((b, k) => Math.hypot(b[0] - L0[k][0], b[1] - L0[k][1])), Lt = seg.reduce((t, v) => t + v, 0);
      if (Lt < 0.5) return;
      const nb = Math.max(8, Math.min(20, Math.round(Lt / 0.26))), mont = H_ETAGE + 0.25, h = mont / nb, w = es.larg / 2;
      const en = t => { let d = t * Lt; for (let k = 0; k < seg.length; k++) { if (d <= seg[k] || k === seg.length - 1) { const a = L0[k], b = L0[k + 1], u = [(b[0] - a[0]) / (seg[k] || 1), (b[1] - a[1]) / (seg[k] || 1)], q = Math.min(d, seg[k]); return { p: [a[0] + u[0] * q, a[1] + u[1] * q], n: [-u[1], u[0]] }; } d -= seg[k]; } };
      for (let i = 0; i < nb; i++) {
        const A = en(i / nb), B = en((i + 1) / nb), zb = z + i * h, zh = z + (i + 1) * h, zs = Math.max(z, zb - 0.2);
        const g0 = [A.p[0] + A.n[0] * w, A.p[1] + A.n[1] * w], d0 = [A.p[0] - A.n[0] * w, A.p[1] - A.n[1] * w], g1 = [B.p[0] + A.n[0] * w, B.p[1] + A.n[1] * w], d1 = [B.p[0] - A.n[0] * w, B.p[1] - A.n[1] * w];
        faces.push({ pts: [[...g0, zh], [...d0, zh], [...d1, zh], [...g1, zh]], f: "#D9C3A0", t: "esc", bord: "#9C8462", z });
        faces.push({ pts: [[...g0, zs], [...d0, zs], [...d0, zh], [...g0, zh]], f: "#BFA57E", t: "esc", bord: "#9C8462", z });
        faces.push({ pts: [[...g0, zs], [...g1, zs], [...g1, zh], [...g0, zh]], f: "#C8B08A", t: "esc", z });
        faces.push({ pts: [[...d0, zs], [...d1, zs], [...d1, zh], [...d0, zh]], f: "#C8B08A", t: "esc", z });
      }
    });
  });
  /* mode « Modifier » : l'élément choisi, en orange, par-dessus tout (vue de dessus) */
  const prom = etat.mode === "promenade";
  const s = (etat.mode === "edition" || prom) && etat.sel, nS = s && modele.niveaux.find(v => v.e === etat.niveau);
  if (nS) {
    const O = "#EC8224", hS = prom ? 0.02 : H_ETAGE + 0.05;
    /* en promenade : les faces de l'élément choisi deviennent orange (on le voit de face) */
    /* une arête bleue à tirer : une colonne fine au bout du mur, du sol au plafond */
    const arete = (q, ux, uy, w) => { const e = 0.06, nx = -uy, ny = ux, c = (u, v, h) => [q[0] + ux * u + nx * v, q[1] + uy * u + ny * v, h]; [[-e, -w, e, -w], [e, -w, e, w], [e, w, -e, w], [-e, w, -e, -w]].forEach(([u1, v1, u2, v2]) => faces.push({ pts: [c(u1, v1, 0.02), c(u2, v2, 0.02), c(u2, v2, H_ETAGE), c(u1, v1, H_ETAGE)], f: "#022250", bord: "#FFFFFF", t: "sel" })); };
    const colorer = (a, b, marge) => faces.forEach(f => { if ((f.t === "int" || f.t === "ext" || f.t === "fen") && f.pts.every(q => distSeg(q, a, b) < marge)) f.f = f.t === "fen" ? "#F0A35E" : "#F7C08A"; });
    if (s.k === "mur") {
      /* déplacer : tout le mur est en orange (rallonges comprises) ; couper / pivoter : la partie choisie */
      const Bm = etat.outil === "couper" || etat.outil === "pivoter" ? { e0: s.a, e1: s.b } : boutsMur(nS, s.a, s.b);
      faces.push({ pts: ruban(Bm.e0, Bm.e1, 0.13, hS), f: O, t: "sel" });
      if (prom) colorer(Bm.e0, Bm.e1, 0.08);
      /* les carrés bleus à tirer : les bouts de la partie choisie (couper) ou les bouts du mur (pivoter) */
      const poignee = q => faces.push({ pts: rect(q[0] - 0.2, q[1] - 0.2, 0.4, 0.4).map(([x, y]) => [x, y, H_ETAGE + 0.08]), f: "#022250", bord: "#FFFFFF", t: "sel" });
      if (etat.outil === "couper") { poignee(s.a); poignee(s.b); }
      if (etat.outil === "pivoter") { poignee(s.ea || s.a); poignee(s.eb || s.b); }
      /* déplacer : les deux bouts du mur (arêtes bleues) se tirent pour l'allonger ou le raccourcir */
      if (etat.outil !== "couper" && etat.outil !== "pivoter") {
        const B = boutsMur(nS, s.a, s.b);
        [B.e0, B.e1].forEach(q => { if (prom) arete(q, B.ux, B.uy, 0.22); else poignee(q); });
      }
    }
    if (s.k === "ajout") {
      const w = nS.ajouts[s.i];
      if (w) {
        faces.push({ pts: ruban([w[0], w[1]], [w[2], w[3]], 0.13, hS), f: O, t: "sel" }); if (prom) colorer([w[0], w[1]], [w[2], w[3]], 0.1);
        /* les points à tirer, en bleu */
        const lgW = Math.hypot(w[2] - w[0], w[3] - w[1]) || 1, ux = (w[2] - w[0]) / lgW, uy = (w[3] - w[1]) / lgW;
        if (prom) { const lA = Math.max(0.09, (w.ep || 0.1) / 2 + 0.04); arete([w[0], w[1]], ux, uy, lA); arete([w[2], w[3]], ux, uy, lA); }
        poigneesAjout(nS, s.i, prom).forEach(q => {
          const [x, y, z] = q.p3;
          if (q.k !== "c") { const e = prom ? 0.14 : 0.2; faces.push({ pts: rect(x - e, y - e, 2 * e, 2 * e).map(([u, v]) => [u, v, z]), f: "#022250", bord: "#FFFFFF", t: "sel" }); return; }
          const e = 0.1; [-0.07, 0.07].forEach(o => { const ox = -uy * o, oy = ux * o; faces.push({ pts: [[x - ux * e + ox, y - uy * e + oy, z - e], [x + ux * e + ox, y + uy * e + oy, z - e], [x + ux * e + ox, y + uy * e + oy, z + e], [x - ux * e + ox, y - uy * e + oy, z + e]], f: q.virtuel ? "#5E7BA8" : "#022250", bord: "#FFFFFF", t: "sel" }); });
        });
      }
    }
    if (s.k === "ouv") { const o = nS.ouvertures.find(v => v.i === s.i), m = o && murProche(nS, o.x, o.y, true); if (o && m) { const a = [o.x - m.ux * o.l / 2, o.y - m.uy * o.l / 2], b = [o.x + m.ux * o.l / 2, o.y + m.uy * o.l / 2]; faces.push({ pts: ruban(a, b, 0.2, prom ? 0.03 : H_ETAGE + 0.06), f: O, t: "sel" }); if (prom) colorer(a, b, 0.5); } }
    if (s.k === "esc") { const x = nS.escaliers.find(v => JSON.stringify(v.src) === JSON.stringify(s.src)); if (x) x.ligne.slice(1).forEach((b, k) => faces.push({ pts: ruban(x.ligne[k], b, x.larg / 2 + (prom ? 0.1 : 0), prom ? 0.015 : H_ETAGE + 0.32), f: O, t: "sel" })); }
  }
  /* le mur en train d'être tracé avec le doigt */
  if ((etat.mode === "edition" || prom) && etat.trace) {
    const [a, b] = etat.trace, zT = prom ? 0.02 : H_ETAGE + 0.05;
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 0.02) faces.push({ pts: ruban(a, b, 0.07, zT), f: "#EC8224", t: "sel" });
    [a, b].forEach(q => {
      faces.push({ pts: rect(q[0] - 0.12, q[1] - 0.12, 0.24, 0.24).map(([x, y]) => [x, y, zT + 0.01]), f: "#022250", bord: "#FFFFFF", t: "sel" });
      /* en promenade : un piquet bleu à chaque point */
      if (prom) { const c = rect(q[0] - 0.04, q[1] - 0.04, 0.08, 0.08); c.forEach((u, i) => { const v = c[(i + 1) % 4]; faces.push({ pts: [[...u, 0], [...v, 0], [...v, 1.1], [...u, 1.1]], f: "#022250", t: "sel" }); }); }
    });
  }
  if (prom && etat.profil) {
    const { a, b, pts, cur } = etat.profil, lgP = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, P3 = ([t, h]) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, h];
    faces.push({ pts: ruban(a, b, 0.07, 0.02), f: "#EC8224", t: "sel" });
    /* deux repères verts aux bouts, à hauteur de plafond, pour viser le plan du mur */
    [0, 1].forEach(t => faces.push({ pts: [P3([t - 0.03 / lgP, 0]), P3([t + 0.03 / lgP, 0]), P3([t + 0.03 / lgP, H_ETAGE]), P3([t - 0.03 / lgP, H_ETAGE])], f: "#2E9E5B", t: "sel" }));
    const tous = cur ? [...pts, cur] : pts;
    if (tous.length) faces.push({ pts: formeCloison(tous).map(P3), f: "#F7C08A", t: "sel", bord: "#EC8224" });
    tous.forEach(c => { const e = 0.08, dt = e / lgP; faces.push({ pts: [P3([c[0] - dt, c[1] - e]), P3([c[0] + dt, c[1] - e]), P3([c[0] + dt, c[1] + e]), P3([c[0] - dt, c[1] + e])], f: "#022250", t: "sel" }); });
  }
  /* toit (deux pentes) au-dessus du dernier niveau */
  if (etat.toit && dernier && etat.niveau === "tout") {
    const z0 = dernier.z + H_ETAGE, zf = z0 + Math.max(2.2, modele.P * 0.35), L = modele.L, P = modele.P, f = "#B5523B";
    if (modele.toit === "plat") faces.push({ pts: [[0, 0, z0 + 0.2], [L, 0, z0 + 0.2], [L, P, z0 + 0.2], [0, P, z0 + 0.2]], f: "#8C8C8C", t: "toit" });
    else {
      faces.push({ pts: [[-0.3, -0.3, z0], [L + 0.3, -0.3, z0], [L + 0.3, P / 2, zf], [-0.3, P / 2, zf]], f, t: "toit" });
      faces.push({ pts: [[-0.3, P + 0.3, z0], [L + 0.3, P + 0.3, z0], [L + 0.3, P / 2, zf], [-0.3, P / 2, zf]], f: "#9E4532", t: "toit" });
      faces.push({ pts: [[0, 0, z0], [0, P, z0], [0, P / 2, zf]], f: "#EDE5D8", t: "pignon" });
      faces.push({ pts: [[L, 0, z0], [L, P, z0], [L, P / 2, zf]], f: "#EDE5D8", t: "pignon" });
    }
  }
  return faces;
}

/* vue de l'extérieur vers l'intérieur : les murs tournés vers la caméra sont coupés bas ; toit posé : seulement l'extérieur.
   En promenade, rien n'est coupé. */
function visibles(faces, etat) {
  const cam = [Math.sin(etat.yaw), -Math.cos(etat.yaw)];
  return faces.map(f => {
    let pts = f.pts;
    if ((f.t === "ext" || f.t === "int" || f.t === "fen") && f.n && !etat.toit && etat.mode !== "promenade") {
      const vers = f.n[0] * cam[0] + f.n[1] * cam[1];
      if (vers > 0.2) {
        if (f.t === "fen") return null;
        const hc = f.t === "int" ? 0.35 : 0.5; pts = pts.map(([x, y, z]) => [x, y, Math.min(z, f.z + hc)]);
        if (Math.max(...pts.map(p => p[2])) - Math.min(...pts.map(p => p[2])) < 0.01) return null;
      }
    }
    if (etat.toit && (f.t === "int" || f.t === "sol" || f.t === "dalle")) return null;
    return pts === f.pts ? f : { ...f, pts };
  }).filter(Boolean);
}

const etiquette = s => (s.aVerifier ? "⚠ " : "") + (s.nom.length > 16 ? s.nom.slice(0, 15) + "…" : s.nom);
function ecrireNom(ctx, salle, x, y) {
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.font = "700 11px Manrope, system-ui, sans-serif"; ctx.fillStyle = "#022250";
  ctx.fillText(etiquette(salle), x, y - 6);
  ctx.font = "600 10px Manrope, system-ui, sans-serif"; ctx.fillStyle = "#3d4f6b";
  if (salle.sol) ctx.fillText(`${String(salle.sol).replace(".", ",")} m²`, x, y + 7);
}
const cadrage = modele => {
  const extD = modele.ext.reduce((t, e) => t + e.d, 0), hauteurMax = modele.niveaux.length * (H_ETAGE + 4.2) - 4.2 + H_ETAGE;
  /* zc : la hauteur visée (le sous-sol descend sous le rez) */
  const z0 = Math.min(0, ...modele.niveaux.map(n => n.e)) * (H_ETAGE + 4.2);
  return { cx: modele.L / 2, cy: (modele.P + extD) / 2, hauteurMax, zc: z0 + hauteurMax / 3, taille: Math.max(modele.L, modele.P + extD, hauteurMax * 1.1) };
};

/* ---------- rendu WebGL (three.js) : un vrai tampon de profondeur, plus d'erreurs d'ordre ---------- */
function renduWebGL(T, canvas, mod, etat) {
  const scene = new T.Scene(), camO = new T.OrthographicCamera(-1, 1, 1, -1, 1, 600), camP = new T.PerspectiveCamera(70, 1, 0.05, 300);
  let cam = camO;
  const matF = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  const matL = new T.LineBasicMaterial({ vertexColors: true });
  /* le contexte WebGL en dernier : si quelque chose échoue avant, le dessin 2D de secours reste possible */
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  const { cx, cy, hauteurMax, zc, taille } = cadrage(mod());
  /* repère du plan (x à droite, y vers l'arrière, z en haut) → repère three (x, z, -y) : une rotation, pas de miroir */
  const W3 = ([x, y, z]) => [x - cx, z, cy - y];
  const cible = new T.Vector3(0, zc, 0);
  /* les noms des pièces sur un calque 2D posé par-dessus */
  const calque = document.createElement("canvas");
  calque.style.cssText = "position:absolute;inset:0;width:100%;height:100%;pointer-events:none";
  const boite = document.createElement("div");
  boite.style.cssText = "position:relative";
  canvas.parentNode.insertBefore(boite, canvas); boite.appendChild(canvas); boite.appendChild(calque);
  const cx2 = calque.getContext("2d"), dpr = Math.min(2, window.devicePixelRatio || 1);
  let mesh = null, lignes = null, triSalle = [], triSol = [], triType = [], sols = [], W = 0, H = 0, mort = false, cle = "", cleF = "", F0 = [];
  const ray = new T.Raycaster(), ndc = new T.Vector2();
  /* le premier sol touché sous ce point de l'écran (les murs ne comptent pas) */
  function solSous(x, y) {
    ndc.set(x / W * 2 - 1, -(y / H) * 2 + 1); ray.setFromCamera(ndc, cam);
    const hit = mesh ? ray.intersectObject(mesh).find(h => triSol[h.faceIndex]) : null;
    return hit ? { salle: triSalle[hit.faceIndex], plan: [hit.point.x + cx, cy - hit.point.z] } : null;
  }
  /* ce qui est touché sous ce point de l'écran : type de face, point (plan), et le rayon du regard */
  function toucher(x, y) {
    ndc.set(x / W * 2 - 1, -(y / H) * 2 + 1); ray.setFromCamera(ndc, cam);
    const o = ray.ray.origin, d = ray.ray.direction, rayon = { o: [o.x + cx, cy - o.z, o.y], d: [d.x, -d.z, d.y] };
    const hit = mesh ? ray.intersectObject(mesh)[0] : null;
    if (!hit) return { rayon, dist: 30 };
    return { rayon, dist: hit.distance, type: triType[hit.faceIndex], sol: triSol[hit.faceIndex], salle: triSalle[hit.faceIndex], p: [hit.point.x + cx, cy - hit.point.z, hit.point.y] };
  }
  /* le point du plan (à la hauteur z) sous ce point de l'écran */
  function versPlan(x, y, z = 0) {
    ndc.set(x / W * 2 - 1, -(y / H) * 2 + 1); ray.setFromCamera(ndc, cam);
    const o = ray.ray.origin, d = ray.ray.direction; if (Math.abs(d.y) < 1e-6) return null;
    const t = (z - o.y) / d.y; if (t < 0) return null; // le plan est derrière (on regarde au-dessus de l'horizon)
    return [o.x + d.x * t + cx, cy - (o.z + d.z * t)];
  }
  const coul = new T.Color(), fonce = new T.Color("#022250"), lum = [-0.45, -0.75, 0.5];
  const ln = Math.hypot(lum[0], lum[1]);

  function construire() {
    /* on ne refait la géométrie que si quelque chose a changé (pas pendant une promenade) */
    /* 1) les faces ne changent qu'avec l'état (étage, toit, modification…), pas quand on tourne */
    const kF = JSON.stringify([etat.version, etat.niveau, etat.toit, etat.mode, etat.choisie && etat.choisie.id, etat.sel, etat.outil, etat.trace, etat.profil]);
    if (kF !== cleF) { F0 = facesDe(mod(), etat); cleF = kF; }
    /* 2) en tournant, la géométrie n'est refaite que si un mur passe de « coupé bas » à « entier » (ou l'inverse) */
    let coupes = "";
    if (etat.mode !== "promenade" && !etat.toit) { const cx_ = Math.sin(etat.yaw), cy_ = -Math.cos(etat.yaw); coupes = F0.map(f => f.n && (f.t === "ext" || f.t === "int" || f.t === "fen") ? (f.n[0] * cx_ + f.n[1] * cy_ > 0.2 ? 1 : 0) : "").join(""); }
    const k = kF + coupes;
    if (k === cle && mesh) return; cle = k;
    if (mesh) { scene.remove(mesh); mesh.geometry.dispose(); }
    if (lignes) { scene.remove(lignes); lignes.geometry.dispose(); }
    const F = visibles(F0, etat), pos = [], col = [], lp = [], lc = [];
    triSalle = []; triSol = []; triType = []; sols = [];
    F.forEach(f => {
      let pts = f.pts;
      if (pts.length > 3) { const a = pts[0], b = pts[pts.length - 1]; if (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < 1e-6) pts = pts.slice(0, -1); }
      if (pts.length < 3) return;
      /* normale (méthode de Newell) pour un léger ombrage des murs */
      let nx = 0, ny = 0, nz = 0;
      pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; nx += (p[1] - q[1]) * (p[2] + q[2]); ny += (p[2] - q[2]) * (p[0] + q[0]); nz += (p[0] - q[0]) * (p[1] + q[1]); });
      const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
      coul.set(f.salle && etat.choisie === f.salle ? "#EC8224" : f.f);
      if (Math.abs(nz) < 0.9) { const s = 0.84 + 0.16 * Math.abs((nx * lum[0] + ny * lum[1]) / ln); coul.multiplyScalar(s); }
      /* triangles : en éventail si le polygone est convexe, sinon découpe (pièces en L…) */
      let tris;
      if (pts.length === 3) tris = [[0, 1, 2]];
      else {
        const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
        const p2 = pts.map(p => az >= ax && az >= ay ? new T.Vector2(p[0], p[1]) : ax >= ay ? new T.Vector2(p[1], p[2]) : new T.Vector2(p[0], p[2]));
        tris = T.ShapeUtils.triangulateShape(p2, []);
        if (!tris.length) tris = pts.slice(2).map((_, i) => [0, i + 1, i + 2]);
      }
      tris.forEach(t => { t.forEach(k => { pos.push(...W3(pts[k])); col.push(coul.r, coul.g, coul.b); }); triSalle.push(f.t === "sol" && f.salle ? f.salle : null); triSol.push(f.t === "sol" || f.t === "dalle"); triType.push(f.t); });
      /* arêtes */
      const lcoul = new T.Color(f.bord || (f.t === "fen" ? "#5E8DB8" : null) || coul.clone().lerp(fonce, 0.35));
      pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; lp.push(...W3(p), ...W3(q)); lc.push(lcoul.r, lcoul.g, lcoul.b, lcoul.r, lcoul.g, lcoul.b); });
      if (f.t === "sol" && f.salle) sols.push({ salle: f.salle, pts });
    });
    const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new T.Float32BufferAttribute(col, 3));
    const gl = new T.BufferGeometry(); gl.setAttribute("position", new T.Float32BufferAttribute(lp, 3)); gl.setAttribute("color", new T.Float32BufferAttribute(lc, 3));
    mesh = new T.Mesh(g, matF); lignes = new T.LineSegments(gl, matL);
    scene.add(mesh, lignes);
  }
  function placer() {
    if (etat.mode === "promenade" && etat.pos) {
      /* à hauteur d'yeux (1,60 m), regard dans la direction [sin h, cos h] du plan */
      const p = etat.pos, oeil = 1.6, c = Math.cos(p.p);
      /* etat.fov = champ de vision horizontal (téléphone en hauteur : sinon on ne verrait qu'un bout de mur) */
      const hf = (etat.fov || 90) * Math.PI / 180;
      cam = camP; camP.aspect = W / H; camP.fov = Math.min(110, 2 * Math.atan(Math.tan(hf / 2) / camP.aspect) * 180 / Math.PI);
      camP.position.set(...W3([p.x, p.y, oeil])); camP.up.set(0, 1, 0);
      camP.lookAt(...W3([p.x + Math.sin(p.h) * c, p.y + Math.cos(p.h) * c, oeil + Math.sin(p.p)]));
      camP.updateProjectionMatrix(); camP.updateMatrixWorld();
      return;
    }
    cam = camO;
    const sc = Math.min(W, H) / (taille * 1.55) * etat.zoom, hw = W / 2 / sc, hh = H / 2 / sc;
    camO.left = -hw; camO.right = hw; camO.top = hh; camO.bottom = -hh;
    const d = 200, cp = Math.cos(etat.pitch), sp = Math.sin(etat.pitch);
    cible.y = etat.niveau === "tout" ? zc : H_ETAGE / 3; // un seul niveau : centré à l'écran
    cible.z = etat.mode === "edition" ? cy - mod().P / 2 : 0; // modifier : la maison au centre (sans le jardin)
    /* la vue déplacée avec les doigts (en mètres du plan) */
    const dec = etat.dec || [0, 0]; cible.x = dec[0]; cible.z -= dec[1];
    /* caméra du côté [sin yaw, -cos yaw] du plan (yaw 0 = face à la rue) */
    camO.position.set(cible.x + d * cp * Math.sin(etat.yaw), cible.y + d * sp, cible.z + d * cp * Math.cos(etat.yaw));
    camO.up.set(0, 1, 0); camO.lookAt(cible); camO.updateProjectionMatrix(); camO.updateMatrixWorld();
  }
  /* la photo du plan sous le niveau affiché (un seul niveau), à moitié transparente */
  let fondMesh = null, cleFond = "";
  function fond() {
    const n = etat.fond && etat.niveau !== "tout" && etat.mode !== "promenade" ? mod().niveaux.find(v => v.e === etat.niveau) : null;
    const img = n && n.fond && etat.images && etat.images.get(n.fond.photo);
    const C = img && img.naturalWidth ? calerPhoto(n.fond.paires, img.naturalWidth, img.naturalHeight) : null;
    const k = C ? JSON.stringify([n.fond.photo, C.coins]) : "";
    if (k === cleFond) return; cleFond = k;
    if (fondMesh) { scene.remove(fondMesh); fondMesh.geometry.dispose(); fondMesh.material.map.dispose(); fondMesh.material.dispose(); fondMesh = null; }
    if (!C) return;
    const tex = new T.Texture(img); tex.colorSpace = T.SRGBColorSpace; tex.needsUpdate = true;
    const g = new T.BufferGeometry(), P = C.coins.map(([x, y]) => W3([x, y, 0.03]));
    g.setAttribute("position", new T.Float32BufferAttribute([...P[0], ...P[1], ...P[2], ...P[0], ...P[2], ...P[3]], 3));
    g.setAttribute("uv", new T.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 1, 1, 0, 0, 0], 2));
    fondMesh = new T.Mesh(g, new T.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.6, depthWrite: false, side: T.DoubleSide }));
    fondMesh.renderOrder = 1; scene.add(fondMesh);
  }
  function versEcran(p) { const v = new T.Vector3(...W3(p)).project(cam); return { x: (v.x + 1) / 2 * W, y: (1 - v.y) / 2 * H }; }
  /* les mesures : un trait orange et une étiquette au milieu de chaque longueur */
  function cotes() {
    const L = cotesDe(mod(), etat); if (!L.length) return;
    cx2.font = "700 12px Manrope, system-ui, sans-serif"; cx2.textAlign = "center"; cx2.textBaseline = "middle";
    L.forEach(([a, b]) => {
      const A = new T.Vector3(...W3(a)).project(cam), B = new T.Vector3(...W3(b)).project(cam);
      if (Math.abs(A.z) > 1 || Math.abs(B.z) > 1) return; // derrière soi
      const ax = (A.x + 1) / 2 * W, ay = (1 - A.y) / 2 * H, bx = (B.x + 1) / 2 * W, by = (1 - B.y) / 2 * H;
      cx2.strokeStyle = "#EC8224"; cx2.lineWidth = 2; cx2.beginPath(); cx2.moveTo(ax, ay); cx2.lineTo(bx, by); cx2.stroke();
      cx2.fillStyle = "#EC8224"; [[ax, ay], [bx, by]].forEach(([x, y]) => { cx2.beginPath(); cx2.arc(x, y, 3, 0, 2 * Math.PI); cx2.fill(); });
      const txt = enMetres(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])), mx = (ax + bx) / 2, my = (ay + by) / 2, w = cx2.measureText(txt).width + 12;
      cx2.fillStyle = "#FFFFFF"; cx2.strokeStyle = "#022250"; cx2.lineWidth = 1.2; cx2.beginPath();
      if (cx2.roundRect) cx2.roundRect(mx - w / 2, my - 10, w, 20, 6); else cx2.rect(mx - w / 2, my - 10, w, 20);
      cx2.fill(); cx2.stroke(); cx2.fillStyle = "#022250"; cx2.fillText(txt, mx, my + 0.5);
    });
  }
  function noms() {
    cx2.setTransform(dpr, 0, 0, dpr, 0, 0); cx2.clearRect(0, 0, W, H);
    if (etat.toit || etat.mode === "promenade") return;
    const vus = new Set();
    sols.forEach(({ salle, pts }) => {
      const pp = pts.map(versEcran), N = pp.length;
      const aire = Math.abs(pp.reduce((t, p, i) => { const q = pp[(i + 1) % N]; return t + p.x * q.y - q.x * p.y; }, 0) / 2);
      if (aire < 900) return;
      const c = pp.reduce((t, p) => ({ x: t.x + p.x / N, y: t.y + p.y / N }), { x: 0, y: 0 });
      /* pas de nom pour une pièce cachée par l'étage du dessus (vérifié quand le doigt est levé : trop lent pendant le geste) */
      if (etat.enGeste) { if (!nomsVus.has(salle)) return; }
      else { const s = solSous(c.x, c.y); if (s && s.salle !== salle) return; vus.add(salle); }
      ecrireNom(cx2, salle, c.x, c.y);
    });
    if (!etat.enGeste) nomsVus = vus;
  }
  let nomsVus = new Set();
  function dessiner() {
    if (mort) return;
    const r = canvas.getBoundingClientRect();
    if (!r.width) return;
    if (r.width !== W || r.height !== H) { W = r.width; H = r.height; renderer.setSize(W, H, false); calque.width = Math.round(W * dpr); calque.height = Math.round(H * dpr); }
    construire(); fond(); placer(); renderer.render(scene, cam); noms(); cotes(); // les mesures par-dessus les noms
  }
  function choisir(x, y) { const s = solSous(x, y); return s ? s.salle : null; }
  function liberer() {
    if (mort) return; mort = true;
    if (mesh) mesh.geometry.dispose(); if (lignes) lignes.geometry.dispose(); matF.dispose(); matL.dispose();
    if (fondMesh) { fondMesh.geometry.dispose(); fondMesh.material.map.dispose(); fondMesh.material.dispose(); }
    renderer.dispose(); renderer.forceContextLoss();
  }
  return { dessiner, choisir, liberer, solSous, versPlan, toucher, ecran: (x, y, z = 0) => versEcran([x, y, z]) };
}

/* ---------- rendu de secours sur canvas 2D (si WebGL n'est pas disponible) ---------- */
function rendu2D(canvas, mod, etat) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const dpr = Math.min(2, window.devicePixelRatio || 1), { cx, cy, zc, taille } = cadrage(mod());
  let W = 0, H = 0, dernier = [];
  function proj([x, y, z]) {
    const X = x - cx, Y = cy - y, Z = z - zc; // y vers l'arrière : la façade à rue face à nous, plan non inversé
    const c = Math.cos(etat.yaw), s = Math.sin(etat.yaw);
    const x1 = X * c - Y * s, y1 = X * s + Y * c;
    const sp = Math.sin(etat.pitch), cp = Math.cos(etat.pitch);
    const sc = Math.min(W, H) / (taille * 1.55) * etat.zoom;
    return { x: W / 2 + x1 * sc, y: H / 2 + (y1 * sp - Z * cp) * sc, d: y1 * cp + Z * sp };
  }
  function dessiner() {
    const r = canvas.getBoundingClientRect();
    if (!r.width) return;
    W = r.width; H = r.height;
    if (canvas.width !== Math.round(W * dpr)) { canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const P2 = visibles(facesDe(mod(), etat), etat).map(f => {
      const pp = f.pts.map(proj);
      return { ...f, pp, d: pp.reduce((t, p) => t + p.d, 0) / pp.length + (f.t === "dalle" ? -1.5 : f.t === "sol" ? -0.6 : f.t === "seuil" ? -0.5 : 0) + (f.t === "fen" ? 0.05 : 0) };
    }).sort((a, b) => a.d - b.d);
    P2.forEach(f => {
      ctx.beginPath(); f.pp.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.closePath();
      ctx.fillStyle = f.salle && etat.choisie === f.salle ? "#EC8224" : f.f; ctx.fill();
      ctx.strokeStyle = f.bord || (f.t === "fen" ? "#5E8DB8" : "rgba(2,34,80,.35)"); ctx.lineWidth = f.t === "sol" ? 0.8 : 1; ctx.stroke();
    });
    if (!etat.toit) P2.filter(f => f.t === "sol" && f.salle).forEach(f => {
      const N = f.pp.length, c = f.pp.reduce((t, p) => ({ x: t.x + p.x / N, y: t.y + p.y / N }), { x: 0, y: 0 });
      const aire = Math.abs(f.pp.reduce((t, p, i) => { const q = f.pp[(i + 1) % N]; return t + p.x * q.y - q.x * p.y; }, 0) / 2);
      if (aire >= 900) ecrireNom(ctx, f.salle, c.x, c.y);
    });
    dernier = P2;
  }
  function choisir(x, y) {
    const dedans = pp => { let c = false; for (let i = 0, j = pp.length - 1; i < pp.length; j = i++) if ((pp[i].y > y) !== (pp[j].y > y) && x < (pp[j].x - pp[i].x) * (y - pp[i].y) / (pp[j].y - pp[i].y) + pp[i].x) c = !c; return c; };
    const f = [...dernier].reverse().find(f => f.t === "sol" && f.salle && dedans(f.pp));
    return f ? f.salle : null;
  }
  return { dessiner, choisir, liberer() {} };
}

/* ---------- la vue : boutons, gestes, modes (maquette, promenade, modifier) ---------- */
let vueActive = null;
const ZOOM_MAX = 6; // assez pour qu'une petite pièce remplisse l'écran
/* la place d'un niveau : le contour du plan, sinon les pièces */
export function boiteNiveau(m, e) {
  const C = (m.planContours || {})[e];
  const P = C && C.length >= 3 ? C : [...(m.pieces || []), ...(m.planSalles || [])].filter(pc => pc.plan && +pc.plan.e === +e).flatMap(pc => pc.plan.pts && pc.plan.pts.length >= 3 ? pc.plan.pts : [[pc.plan.x, pc.plan.y], [pc.plan.x + pc.plan.l, pc.plan.y + pc.plan.p]]);
  if (!P.length) return null;
  const xs = P.map(q => +q[0]), ys = P.map(q => +q[1]);
  return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
}
/* un quart de tour autour de la place du niveau (le niveau reste calé sur le même coin) */
export const quartDeTour = b => (x, y) => [b.x0 + (y - b.y0), b.y0 + (b.x1 - x)];
/* déplace tout ce qui est sur un niveau : f(x, y) → [x, y] pour chaque point ; k multiplie les largeurs (échelle) */
export function transformerNiveau(m, e, f, k = 1) {
  const r3 = v => +(+v).toFixed(3), fq = q => f(+q[0], +q[1]).map(r3);
  [...(m.pieces || []), ...(m.planSalles || [])].forEach(pc => { const P = pc.plan; if (!P || +P.e !== +e) return;
    const avecPts = P.pts && P.pts.length >= 3, Q = (avecPts ? P.pts : [[P.x, P.y], [P.x + P.l, P.y], [P.x + P.l, P.y + P.p], [P.x, P.y + P.p]]).map(fq);
    const xs = Q.map(q => q[0]), ys = Q.map(q => q[1]);
    Object.assign(P, { x: Math.min(...xs), y: Math.min(...ys), l: r3(Math.max(...xs) - Math.min(...xs)), p: r3(Math.max(...ys) - Math.min(...ys)) });
    if (avecPts) P.pts = Q; });
  const C = m.planContours || {}; if (C[e]) C[e] = C[e].map(fq);
  ((m.planEscaliers || {})[e] || []).forEach(x => { x.ligne = x.ligne.map(fq); if (x.larg) x.larg = r3(x.larg * k); });
  ((m.planOuvertures || {})[e] || []).forEach(o => { [o.x, o.y] = fq([o.x, o.y]); o.l = r3(o.l * k); });
  const seg = w => { const a = fq([w[0], w[1]]), b = fq([w[2], w[3]]); w.splice(0, 4, a[0], a[1], b[0], b[1]); };
  ((m.planMursAjoutes || {})[e] || []).forEach(seg); ((m.planMursOuverts || {})[e] || []).forEach(seg);
  (((m.planFonds || {})[e] || {}).paires || []).forEach(p => { const q = fq([p[0], p[1]]); p[0] = q[0]; p[1] = q[1]; });
}
/* la photo posée sur le plan : la meilleure similitude (tourner, agrandir, déplacer, sans miroir) qui envoie
   les coins vus sur la photo sur les coins du plan. Rend les 4 coins de la photo dans le repère du plan, et l'écart moyen (m). */
/* de quel côté de la photo se trouve la rue (le devant du plan), d'après les coins calés */
export function coteRuePhoto(paires, W, H) {
  if (!paires || paires.length < 2) return null; W = W || 1; H = H || 1;
  const Z = paires.map(p => [p[0], p[1]]), Q = paires.map(p => [p[2] * W, -p[3] * H]), n = Z.length;
  const mz = [Z.reduce((t, z) => t + z[0], 0) / n, Z.reduce((t, z) => t + z[1], 0) / n], mq = [Q.reduce((t, q) => t + q[0], 0) / n, Q.reduce((t, q) => t + q[1], 0) / n];
  let ar = 0, ai = 0; Z.forEach((z, k) => { const zx = z[0] - mz[0], zy = z[1] - mz[1], qx = Q[k][0] - mq[0], qy = Q[k][1] - mq[1]; ar += zx * qx + zy * qy; ai += zy * qx - zx * qy; });
  /* le devant du plan (0, -1) ramené sur la photo : on tourne de -θ */
  const th = Math.atan2(ai, ar), ux = Math.sin(-th), uy = -Math.cos(-th); // (0,-1) tourné de -θ
  return Math.abs(ux) > Math.abs(uy) ? (ux > 0 ? "droite" : "gauche") : (uy > 0 ? "haut" : "bas");
}
export function calerPhoto(paires, W, H) {
  if (!paires || paires.length < 2 || !(W > 0 && H > 0)) return null;
  const Z = paires.map(p => [p[0], p[1]]), Q = paires.map(p => [p[2] * W, -p[3] * H]), n = Z.length;
  const mz = [Z.reduce((t, z) => t + z[0], 0) / n, Z.reduce((t, z) => t + z[1], 0) / n], mq = [Q.reduce((t, q) => t + q[0], 0) / n, Q.reduce((t, q) => t + q[1], 0) / n];
  let ar = 0, ai = 0, den = 0;
  Z.forEach((z, k) => { const zx = z[0] - mz[0], zy = z[1] - mz[1], qx = Q[k][0] - mq[0], qy = Q[k][1] - mq[1]; ar += zx * qx + zy * qy; ai += zy * qx - zx * qy; den += qx * qx + qy * qy; });
  if (!den) return null; ar /= den; ai /= den;
  const t = ([x, y]) => [mz[0] + ar * (x - mq[0]) - ai * (y - mq[1]), mz[1] + ai * (x - mq[0]) + ar * (y - mq[1])];
  const coins = [[0, 0], [W, 0], [W, -H], [0, -H]].map(t);
  const ecart = Math.sqrt(Q.reduce((s, q, k) => { const p = t(q); return s + (p[0] - Z[k][0]) ** 2 + (p[1] - Z[k][1]) ** 2; }, 0) / n);
  return { coins, ecart };
}

export function vue3D(canvas, modeleDepart, opts = {}) {
  if (vueActive) vueActive.liberer(); // une seule vue 3D à la fois (le téléphone limite le nombre de contextes WebGL)
  let modele = modeleDepart;
  const mod = () => modele;
  const etat = { yaw: -0.65, pitch: 0.78, zoom: 1.15, niveau: opts.niveau ?? "tout", toit: !!opts.toit, choisie: null, mode: "maquette", sel: null, version: 0, pos: null, fov: 90, outil: "deplacer", fond: false, images: opts.images || null };
  let rendu = null, fini = false;
  /* une seule image par rafraîchissement d'écran, même si le doigt envoie plusieurs mouvements */
  let rafD = 0;
  const dessinerTout = () => { rafD = 0; if (fini) return; if (!canvas.isConnected) { liberer(); return; } if (rendu) rendu.dessiner(); };
  const dessiner = () => { if (!rafD && !fini) rafD = requestAnimationFrame(dessinerTout); };
  const signaler = () => { if (opts.surEtat) opts.surEtat(etat); };
  function liberer() { if (fini) return; fini = true; window.removeEventListener("resize", dessiner); window.removeEventListener("keydown", clavier); window.removeEventListener("keyup", clavier); window.removeEventListener("blur", lacher); if (rendu) rendu.liberer(); if (vueActive === moi) vueActive = null; }
  const niveauCourant = () => modele.niveaux.find(n => n.e === etat.niveau) || modele.niveaux[0];

  /* ----- promenade ----- */
  const centre = pp => [pp.reduce((t, q) => t + q[0], 0) / pp.length, pp.reduce((t, q) => t + q[1], 0) / pp.length];
  function depart() {
    const n = niveauCourant(), S = n ? n.salles : [];
    if (!S.length) return { x: modele.L / 2, y: modele.P / 2, h: 0, p: 0 };
    const piece = S.find(r => /hall|entr/i.test(r.nom)) || [...S].sort((a, b) => aire(b.poly) - aire(a.poly))[0], [px, py] = centre(piece.poly);
    const porte = n.ouvertures.find(o => o.t === "porte_entree");
    if (porte) {
      /* juste derrière la porte d'entrée, en regardant vers l'intérieur */
      const [hx, hy] = centre(S.flatMap(r => r.poly)), d = Math.hypot(hx - porte.x, hy - porte.y) || 1, x = porte.x + (hx - porte.x) / d * 0.8, y = porte.y + (hy - porte.y) / d * 0.8;
      return { x, y, h: Math.atan2(px - x, py - y) || 0, p: -0.2 };
    }
    return { x: px, y: py, h: 0, p: -0.2 };
  }
  let anim = 0;
  function aller([x, y]) {
    cancelAnimationFrame(anim);
    const p0 = { ...etat.pos }, t0 = performance.now(), dur = Math.min(900, 250 + 120 * Math.hypot(x - p0.x, y - p0.y));
    const pas = t => { const k = Math.min(1, (t - t0) / dur), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; etat.pos.x = p0.x + (x - p0.x) * e; etat.pos.y = p0.y + (y - p0.y) * e; dessiner(); if (k < 1 && !fini) anim = requestAnimationFrame(pas); };
    anim = requestAnimationFrame(pas);
  }

  /* ----- modifier : murs, portes, fenêtres, escaliers ----- */
  const ed = opts.edition, pile = [];
  const CHAMPS = ["pieces", "planOuvertures", "planEscaliers", "planMursOuverts", "planContours", "planMursAjoutes", "planSalles", "planFonds"];
  const instantane = () => JSON.stringify(CHAMPS.map(k => ed.m[k] ?? null));
  const remettre = s => JSON.parse(s).forEach((v, i) => { if (v === null) delete ed.m[CHAMPS[i]]; else ed.m[CHAMPS[i]] = v; });
  /* les pièces dont la forme a été changée à la main ont leurs m² recalculés (2 décimales) */
  function refaire() {
    (ed.m.pieces || []).forEach(pc => { if (pc.plan && pc.plan.retouche && pc.plan.pts && pc.plan.pts.length >= 3) pc.sol = Math.round(aire(pc.plan.pts) * 100) / 100; });
    modele = ed.refaire(); etat.version++; etat.choisie = null;
  }
  /* à la première modification, les pièces gardent la forme affichée (et ne sont plus contrôlées) */
  function figer() { modele.niveaux.forEach(n => n.salles.forEach(r => { if (r.pc) r.pc.plan = { ...(r.pc.plan || {}), e: n.e, pts: r.poly.map(q => [+q[0].toFixed(3), +q[1].toFixed(3)]), manuel: true }; })); }
  /* le plan tel qu'il a été lu, gardé à la première modification (pour « RAZ ») */
  function avantModif() {
    if (!ed.m.planOrigine) ed.m.planOrigine = JSON.parse(JSON.stringify({ pieces: (ed.m.pieces || []).map(pc => ({ id: pc.id, plan: pc.plan ?? null, sol: pc.sol ?? null })), autres: CHAMPS.slice(1).map(k => ed.m[k] ?? null) }));
    pile.push(instantane());
  }
  const pieceDe = id => (ed.m.pieces || []).find(pc => pc.id === id);
  /* promenade : l'élément regardé sous le doigt. Une porte est un trou : on suit le rayon pour voir s'il passe dedans */
  function elementVise(h) {
    const n = niveauCourant(); if (!n || !h) return null;
    const portes = n.ouvertures.filter(o => !/fenetre/.test(o.t)).map(o => { const m = murProche(n, o.x, o.y, true); return m && { o, ux: m.ux, uy: m.uy }; }).filter(Boolean);
    const { o: R0, d: D } = h.rayon;
    for (let t = 0.3; t < Math.min(h.dist, 12); t += 0.05) {
      const q = [R0[0] + D[0] * t, R0[1] + D[1] * t, R0[2] + D[2] * t]; if (q[2] < 0.05 || q[2] > 2.05) continue;
      for (const { o, ux, uy } of portes) { const ex = q[0] - o.x, ey = q[1] - o.y; if (Math.abs(ex * ux + ey * uy) < o.l / 2 && Math.abs(-ex * uy + ey * ux) < 0.3) return { k: "ouv", i: o.i, t: o.t }; }
    }
    if (!h.p || !["int", "ext", "fen", "esc"].includes(h.type)) return null;
    return choisirElement([h.p[0], h.p[1]]);
  }
  /* poser une porte ou une fenêtre sur le mur le plus proche du point touché */
  function poserOuverture(p) {
    const n = niveauCourant(), t = etat.outil; if (!n || !p) return false;
    const m = murProche(n, p[0], p[1], true); if (!m || m.d > 0.6) return false;
    const M = etat.mesOuv && etat.mesOuv.t === t ? etat.mesOuv : {}, l = Math.min(M.l > 0.2 ? M.l : t === "porte" ? 0.9 : 1.2, Math.max(0.5, m.lg - 0.2)), tc = Math.max(l / 2 + 0.05, Math.min(m.lg - l / 2 - 0.05, m.t));
    avantModif();
    const L = ed.m.planOuvertures = ed.m.planOuvertures || {}, arr = L[n.e] = L[n.e] || [];
    arr.push({ t, x: +(m.a[0] + m.ux * tc).toFixed(3), y: +(m.a[1] + m.uy * tc).toFixed(3), l, ...(M.h > 0.2 ? { h: M.h } : {}), ...(M.b >= 0 && M.b !== null ? { b: M.b } : {}) });
    refaire(); ed.sauver();
    etat.outil = "deplacer"; etat.sel = { k: "ouv", i: arr.length - 1, t };
    dessiner(); signaler(); return true;
  }
  function coinVise(x, y, P = etat.profil) {
    const h = rendu && rendu.toucher ? rendu.toucher(x, y) : null; if (!P || !h) return null;
    const { o, d } = h.rayon, lg = Math.hypot(P.b[0] - P.a[0], P.b[1] - P.a[1]) || 1, ux = (P.b[0] - P.a[0]) / lg, uy = (P.b[1] - P.a[1]) / lg, nx = -uy, ny = ux;
    const dn = d[0] * nx + d[1] * ny; if (Math.abs(dn) < 1e-4) return null;
    const k = ((P.a[0] - o[0]) * nx + (P.a[1] - o[1]) * ny) / dn; if (k <= 0) return null;
    const qx = o[0] + d[0] * k, qy = o[1] + d[1] * k, qz = o[2] + d[2] * k;
    let t = Math.max(0, Math.min(lg, (qx - P.a[0]) * ux + (qy - P.a[1]) * uy)), hh = Math.max(0, Math.min(H_ETAGE + 1.5, qz));
    /* aimants : les bouts, le plafond, 5 cm */
    t = t < 0.12 ? 0 : t > lg - 0.12 ? lg : Math.round(t / 0.05) * 0.05; hh = Math.abs(hh - H_ETAGE) < 0.12 ? H_ETAGE : hh < 0.08 ? 0 : Math.round(hh / 0.05) * 0.05;
    return [+(t / lg).toFixed(4), +hh.toFixed(2)];
  }
  /* une nouvelle cloison : ses 2 bouts, sa forme (ou rien) et l'épaisseur choisie (10 cm sinon) */
  function nouvelle(a, b, forme) { const w = [...a, ...b, forme || null]; if (etat.epNouv && Math.abs(etat.epNouv - 0.1) > 0.001) w[5] = etat.epNouv; else if (!forme) w.length = 4; return w; }
  function finTrace(q) {
    const a = etat.trace[0], b = accroche(q, a);
    if (!etat.longFixe) return b;
    let dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy); if (d < 0.05) { dx = 1; dy = 0; d = 1; }
    return [+(a[0] + dx / d * etat.longFixe).toFixed(3), +(a[1] + dy / d * etat.longFixe).toFixed(3)];
  }
  /* le point du mur (plan vertical passant par a, direction u) sous le doigt : t le long du mur, h la hauteur (null en vue de dessus) */
  function surPlanMur(x, y, a, ux, uy) {
    const le = p => p && { t: (p[0] - a[0]) * ux + (p[1] - a[1]) * uy, h: null };
    if (etat.mode !== "promenade") return le(rendu.versPlan(x, y, H_ETAGE + 0.08) || rendu.versPlan(x, y, 0));
    const { o, d } = rendu.toucher(x, y).rayon, nx = -uy, ny = ux, dn = d[0] * nx + d[1] * ny;
    if (Math.abs(dn) < 0.05) return le(rendu.versPlan(x, y, 0)); // mur vu de profil : le sol sous le doigt
    const k = ((a[0] - o[0]) * nx + (a[1] - o[1]) * ny) / dn; if (k <= 0) return null;
    const q = [o[0] + d[0] * k, o[1] + d[1] * k, o[2] + d[2] * k];
    return { t: (q[0] - a[0]) * ux + (q[1] - a[1]) * uy, h: q[2] };
  }
  function debutPoignee(x, y) {
    const s = etat.sel, n = niveauCourant(); if (!s || !n || !rendu || !rendu.ecran) return null;
    const prom = etat.mode === "promenade";
    const pres = p3 => { const e = rendu.ecran(...p3); return Math.hypot(e.x - x, e.y - y) < 24; };
    const surArete = q => { const e0 = rendu.ecran(q[0], q[1], 0.05), e1 = rendu.ecran(q[0], q[1], H_ETAGE); return distSeg([x, y], [e0.x, e0.y], [e1.x, e1.y]) < 22; };
    /* un bout du mur : on le tire pour l'allonger ou le raccourcir */
    if (s.k === "mur") {
      if (etat.outil === "couper" || etat.outil === "pivoter") return null;
      const B = boutsMur(n, s.a, s.b);
      for (const [bout, q] of [["e1", B.e1], ["e0", B.e0]]) if (prom ? surArete(q) : pres([q[0], q[1], H_ETAGE + 0.08])) return { poignee: { k: "etire", bout, B } };
      return null;
    }
    /* promenade : une fenêtre se glisse sur son mur, aussi en hauteur */
    if (s.k === "ouv") {
      if (!prom) return null;
      const o = n.ouvertures.find(v => v.i === s.i), m = o && murProche(n, o.x, o.y, true); if (!m) return null;
      const P = surPlanMur(x, y, m.a, m.ux, m.uy); if (!P || P.h === null) return null;
      const D = dimsOuverture(o), tc = (o.x - m.a[0]) * m.ux + (o.y - m.a[1]) * m.uy;
      if (Math.abs(P.t - tc) > o.l / 2 + 0.15 || P.h < D.b - 0.15 || P.h > D.b + D.h + 0.15) return null;
      return { poignee: { k: "ouvH", a: m.a, ux: m.ux, uy: m.uy, dt: P.t - tc, dh: P.h - D.b, D } };
    }
    if (s.k !== "ajout") return null;
    let best = null;
    poigneesAjout(n, s.i, prom).forEach(q => { const e = rendu.ecran(...q.p3), d = Math.hypot(e.x - x, e.y - y); if (d < 24 && (!best || d < best.d)) best = { d, q }; });
    if (best) return { poignee: best.q };
    /* promenade : l'arête au bout de la cloison l'allonge dans son axe */
    const w = n.ajouts[s.i];
    if (prom && w) for (const [bout, q] of [["b", [w[2], w[3]]], ["a", [w[0], w[1]]]]) if (surArete(q)) return { poignee: { k: "etireA", bout } };
    return null;
  }
  function bougerPoignee(g, x, y) {
    const n = niveauCourant(), s = etat.sel; if (!n || !s) return;
    const w = s.k === "ajout" ? ((ed.m.planMursAjoutes || {})[n.e] || [])[s.i] : null; if (s.k === "ajout" && !w) return;
    const q = g.poignee;
    if (q.k === "etire") {
      /* le mur s'allonge (une cloison est ajoutée dans son prolongement) ou raccourcit (le bout est enlevé), par 5 cm */
      const B = q.B, lg = B.t1 - B.t0, fin = q.bout === "e1" ? lg : 0, P = surPlanMur(x, y, B.e0, B.ux, B.uy); if (!P) return;
      let t = fin + arrondi(P.t - fin); t = q.bout === "e1" ? Math.max(0.3, t) : Math.min(lg - 0.3, t);
      if (!g.fait) { avantModif(); g.fait = true; g.base = instantane(); }
      remettre(g.base);
      const pt = v => [+(B.e0[0] + B.ux * v).toFixed(3), +(B.e0[1] + B.uy * v).toFixed(3)], E = pt(fin), Q = pt(t), dehors = q.bout === "e1" ? t - fin : fin - t;
      const L = k => { const M = ed.m[k] = ed.m[k] || {}; return M[n.e] = M[n.e] || []; };
      const lo = Math.min(t, fin), hi = Math.max(t, fin), tq = (x_, y_) => (x_ - B.e0[0]) * B.ux + (y_ - B.e0[1]) * B.uy, surL = (x_, y_) => Math.abs((x_ - B.e0[0]) * -B.uy + (y_ - B.e0[1]) * B.ux) < 0.06;
      const cotesL = n.salles.flatMap(r => r.poly.map((c, k) => [c, r.poly[(k + 1) % r.poly.length]])).filter(([c, d]) => surL(c[0], c[1]) && surL(d[0], d[1])).map(([c, d]) => [Math.min(tq(c[0], c[1]), tq(d[0], d[1])), Math.max(tq(c[0], c[1]), tq(d[0], d[1]))]);
      if (dehors > 0.01) {
        /* allonger : une partie enlevée avant (mur ouvert) est refermée ; une cloison est ajoutée seulement là où il n'y a pas de mur */
        const O = L("planMursOuverts"), presL = (x_, y_) => Math.abs((x_ - B.e0[0]) * -B.uy + (y_ - B.e0[1]) * B.ux) < 0.2;
        for (let i = O.length - 1; i >= 0; i--) {
          const w = O[i]; if (!presL(w[0], w[1]) || !presL(w[2], w[3])) continue;
          const a0 = Math.min(tq(w[0], w[1]), tq(w[2], w[3])), a1 = Math.max(tq(w[0], w[1]), tq(w[2], w[3]));
          if (a1 <= lo + 0.01 || a0 >= hi - 0.01) continue;
          const reste = []; if (a0 < lo - 0.01) reste.push([a0, lo]); if (a1 > hi + 0.01) reste.push([hi, a1]);
          O.splice(i, 1, ...reste.map(([u, v]) => [...pt(u), ...pt(v)]));
        }
        const A = L("planMursAjoutes"), pleins = cotesL.concat(A.filter(w => surL(w[0], w[1]) && surL(w[2], w[3])).map(w => [Math.min(tq(w[0], w[1]), tq(w[2], w[3])), Math.max(tq(w[0], w[1]), tq(w[2], w[3]))]));
        const sens = q.bout === "e1" ? 1 : -1; let r = fin, encore = true;
        while (encore) { encore = false; pleins.forEach(([u, v]) => { const r0 = r; if (sens > 0 && u <= r + 0.06 && v > r) r = Math.min(v, t); if (sens < 0 && v >= r - 0.06 && u < r) r = Math.max(u, t); if (Math.abs(r - r0) > 1e-6) encore = true; }); }
        if ((t - r) * sens > 0.05) A.push([...pt(r), ...Q]);
      } else if (dehors < -0.01) {
        /* raccourcir : les cloisons ajoutées dans l'axe sont recoupées ; un côté de pièce est enlevé (mur ouvert) */
        const A = L("planMursAjoutes");
        for (let i = A.length - 1; i >= 0; i--) {
          const w = A[i]; if (w[4] || !surL(w[0], w[1]) || !surL(w[2], w[3])) continue;
          const u = tq(w[0], w[1]), v = tq(w[2], w[3]), a0 = Math.min(u, v), a1 = Math.max(u, v);
          if (a1 <= lo + 0.01 || a0 >= hi - 0.01) continue;
          if (a0 >= lo - 0.01 && a1 <= hi + 0.01) { A.splice(i, 1); continue; }
          const garde = a0 < lo ? [a0, lo] : [hi, a1], p0 = pt(garde[0]), p1 = pt(garde[1]);
          w.splice(0, 4, ...(u <= v ? [...p0, ...p1] : [...p1, ...p0]));
        }
        if (cotesL.some(([u, v]) => u < hi - 0.01 && v > lo + 0.01)) L("planMursOuverts").push([...Q, ...E]);
      }
      refaire(); dessiner(); return;
    }
    if (q.k === "etireA") {
      /* la cloison s'allonge ou raccourcit dans son axe (au moins 30 cm) */
      const w = ((ed.m.planMursAjoutes || {})[n.e] || [])[s.i]; if (!w) return;
      if (!g.w0) g.w0 = w.slice(0, 4);
      const [x0, y0, x1, y1] = g.w0, lg = Math.hypot(x1 - x0, y1 - y0) || 1, ux = (x1 - x0) / lg, uy = (y1 - y0) / lg, P = surPlanMur(x, y, [x0, y0], ux, uy); if (!P) return;
      if (!g.fait) { avantModif(); g.fait = true; }
      if (q.bout === "b") { const t = Math.max(0.3, lg + arrondi(P.t - lg)); w[2] = +(x0 + ux * t).toFixed(3); w[3] = +(y0 + uy * t).toFixed(3); }
      else { const t = Math.min(lg - 0.3, arrondi(P.t)); w[0] = +(x0 + ux * t).toFixed(3); w[1] = +(y0 + uy * t).toFixed(3); }
      refaire(); dessiner(); return;
    }
    if (q.k === "ouvH") {
      /* la fenêtre suit le doigt sur le mur : le long du mur, et en hauteur (allège, par 5 cm) ; une porte reste au sol */
      const o = ((ed.m.planOuvertures || {})[n.e] || [])[s.i]; if (!o) return;
      const P = surPlanMur(x, y, q.a, q.ux, q.uy); if (!P) return;
      if (!g.fait) { avantModif(); g.fait = true; if (o.t === "fenetre" && o.h == null) o.h = +q.D.h.toFixed(2); }
      const t = P.t - q.dt, m = murProche(n, q.a[0] + q.ux * t, q.a[1] + q.uy * t, true);
      if (m) { o.x = +(m.a[0] + m.ux * m.t).toFixed(3); o.y = +(m.a[1] + m.uy * m.t).toFixed(3); }
      if (o.t === "fenetre" && P.h !== null) o.b = +Math.max(0, Math.min(H_ETAGE - 0.05 - o.h, Math.round((P.h - q.dh) / 0.05) * 0.05)).toFixed(2);
      refaire(); dessiner(); return;
    }
    if (q.k === "c") {
      const c = coinVise(x, y, { a: [w[0], w[1]], b: [w[2], w[3]] }); if (!c) return;
      if (!g.fait) { avantModif(); g.fait = true; }
      if (!Array.isArray(w[4]) || !w[4].length) w[4] = [[1, H_ETAGE], [0, H_ETAGE]];
      w[4][q.j] = c;
    } else {
      const p = rendu.versPlan(x, y, 0); if (!p) return; // le sol sous le doigt (même derrière un mur)
      const autre = q.k === "a" ? [w[2], w[3]] : [w[0], w[1]], b = accroche(p, autre);
      if (Math.hypot(b[0] - autre[0], b[1] - autre[1]) < 0.3) return;
      if (!g.fait) { avantModif(); g.fait = true; }
      if (q.k === "a") { w[0] = b[0]; w[1] = b[1]; } else { w[2] = b[0]; w[3] = b[1]; }
    }
    refaire(); dessiner();
  }
  function pointSol(x, y) { const h = rendu && rendu.toucher ? rendu.toucher(x, y) : null; return h && h.p ? [h.p[0], h.p[1]] : null; }
  function choisirElement(p) {
    const n = niveauCourant(); if (!n || !p) return null;
    let best = null; const prendre = (d, s) => { if (!best || d < best.d) best = { d, s }; };
    n.ouvertures.forEach(o => { const d = Math.hypot(p[0] - o.x, p[1] - o.y); if (d < Math.max(0.5, o.l / 2 + 0.1)) prendre(d - 0.3, { k: "ouv", i: o.i, t: o.t }); });
    n.escaliers.forEach(x => { const d = distLigne(p, x.ligne); if (d < x.larg / 2 + 0.15) prendre(d - 0.1, { k: "esc", src: x.src }); });
    n.ajouts.forEach((w, i) => { const d = distSeg(p, [w[0], w[1]], [w[2], w[3]]); if (d < 0.35) prendre(d - 0.05, { k: "ajout", i }); });
    const m = murProche(n, p[0], p[1]); if (m && m.d < 0.35) prendre(m.d, { k: "mur", a: [...m.a], b: [...m.b], ea: [...m.a], eb: [...m.b] });
    return best && best.s;
  }
  /* un mur droit = tous les côtés de pièces alignés et bout à bout avec celui choisi */
  function murEntier(n, a, b) {
    const lg = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / lg, uy = (b[1] - a[1]) / lg;
    const sur = q => Math.abs((q[0] - a[0]) * -uy + (q[1] - a[1]) * ux) < 0.06, t = q => (q[0] - a[0]) * ux + (q[1] - a[1]) * uy;
    const cotes = n.salles.flatMap(r => r.poly.map((q, k) => [q, r.poly[(k + 1) % r.poly.length]])).filter(([q, w]) => sur(q) && sur(w)).map(([q, w]) => [Math.min(t(q), t(w)), Math.max(t(q), t(w))]);
    let t0 = 0, t1 = lg, encore = true;
    while (encore) { encore = false; cotes.forEach(([u, v]) => { if (u <= t1 + 0.06 && v >= t0 - 0.06 && (u < t0 - 1e-6 || v > t1 + 1e-6)) { t0 = Math.min(t0, u); t1 = Math.max(t1, v); encore = true; } }); }
    return { a, ux, uy, nx: -uy, ny: ux, t0, t1, sur, t };
  }
  function deplacerMur(n, w, d) {
    const bouge = q => { if (w.sur(q)) { const t = w.t(q); if (t >= w.t0 - 0.06 && t <= w.t1 + 0.06) { q[0] += w.nx * d; q[1] += w.ny * d; return d !== 0; } } return false; };
    (ed.m.pieces || []).forEach(pc => { if (pc.plan && +pc.plan.e === n.e && pc.plan.pts) pc.plan.pts.forEach(q => { if (bouge(q)) pc.plan.retouche = true; }); });
    ((ed.m.planContours || {})[n.e] || []).forEach(bouge);
    ((ed.m.planOuvertures || {})[n.e] || []).forEach(o => { const q = [o.x, o.y]; bouge(q); o.x = q[0]; o.y = q[1]; });
    ["planMursOuverts", "planMursAjoutes"].forEach(k => ((ed.m[k] || {})[n.e] || []).forEach(s => { const q1 = [s[0], s[1]], q2 = [s[2], s[3]]; bouge(q1); bouge(q2); s.splice(0, 4, ...q1, ...q2); }));
  }
  /* ajouter un mur : les bouts s'accrochent aux coins et aux murs proches ; un mur presque droit devient droit */
  function accroche(p, depuis) {
    const n = niveauCourant(); let q = [p[0], p[1]];
    if (depuis) {
      const dx = q[0] - depuis[0], dy = q[1] - depuis[1], ang = Math.atan2(dy, dx), droit = Math.round(ang / (Math.PI / 2)) * (Math.PI / 2);
      if (Math.abs(ang - droit) < 7 * Math.PI / 180) { const lg = Math.hypot(dx, dy); q = [depuis[0] + Math.cos(droit) * lg, depuis[1] + Math.sin(droit) * lg]; }
    }
    const coins = n.salles.flatMap(r => r.poly).concat(n.ajouts.flatMap(w => [[w[0], w[1]], [w[2], w[3]]]));
    let c = null, dc = 0.25; coins.forEach(v => { const d = Math.hypot(v[0] - q[0], v[1] - q[1]); if (d < dc) { dc = d; c = v; } });
    if (c) return [+c[0].toFixed(3), +c[1].toFixed(3)];
    const m = murProche(n, q[0], q[1], true);
    if (m && m.d < 0.2) { const r = [m.a[0] + m.ux * m.t, m.a[1] + m.uy * m.t]; return [+r[0].toFixed(3), +r[1].toFixed(3)]; }
    return depuis ? q.map(v => +v.toFixed(3)) : q.map(v => +arrondi(v).toFixed(3));
  }
  let glisse = null;
  const arrondi = v => Math.round(v / 0.05) * 0.05;
  function debutGlisse(p) {
    /* ajouter un mur : le doigt trace le mur d'un bout à l'autre */
    if (etat.outil === "ajouter") {
      if (!p || !niveauCourant()) return null;
      /* début déjà posé (toucher) : le doigt donne la fin ; sinon il trace d'un bout à l'autre */
      if (etat.depart && etat.trace) etat.trace = [etat.trace[0], finTrace(p)]; else { const a = accroche(p); etat.trace = [a, a]; }
      return { trace: true, sansDonnees: true };
    }
    const s = etat.sel, n = niveauCourant(); if (!s || !n || !p) return null;
    const dist = q => Math.hypot(p[0] - q[0], p[1] - q[1]);
    /* couper : on tire un bout de la partie choisie (rien ne change dans la maison tant qu'on ne supprime pas) */
    if (s.k === "mur" && etat.outil === "couper") {
      if (Math.min(dist(s.a), dist(s.b)) > 0.6) return null;
      return { bout: dist(s.a) <= dist(s.b) ? "a" : "b", sansDonnees: true };
    }
    /* pivoter : on tire un bout du mur, il tourne autour de l'autre bout */
    if (s.k === "mur" && etat.outil === "pivoter") {
      if (Math.min(dist(s.ea), dist(s.eb)) > 0.7) return null;
      avantModif(); figer();
      /* une pièce voisine dont le mur passe par un bout (sans y avoir de coin) reçoit un coin là, pour suivre le mur */
      (ed.m.pieces || []).forEach(pc => {
        if (!pc.plan || +pc.plan.e !== n.e || !pc.plan.pts) return;
        [s.ea, s.eb].forEach(q => {
          const P = pc.plan.pts; if (P.some(v => Math.hypot(v[0] - q[0], v[1] - q[1]) < 0.06)) return;
          for (let k = 0; k < P.length; k++) { const a = P[k], b = P[(k + 1) % P.length]; if (distSeg(q, a, b) < 0.06) { P.splice(k + 1, 0, [q[0], q[1]]); return; } }
        });
      });
      refaire();
      return { pivot: true, bout: dist(s.ea) <= dist(s.eb) ? "ea" : "eb", p0: p, base: instantane(), n: niveauCourant(), sel0: JSON.parse(JSON.stringify(s)) };
    }
    const pres = s.k === "mur" ? distSeg(p, s.a, s.b) < 0.6 : s.k === "ajout" ? (w => w && distSeg(p, [w[0], w[1]], [w[2], w[3]]) < 0.6)(n.ajouts[s.i]) : s.k === "ouv" ? (o => o && Math.hypot(p[0] - o.x, p[1] - o.y) < Math.max(0.7, o.l / 2 + 0.2))(n.ouvertures.find(o => o.i === s.i)) : (x => x && distLigne(p, x.ligne) < x.larg / 2 + 0.4)(n.escaliers.find(x => JSON.stringify(x.src) === JSON.stringify(s.src)));
    if (!pres) return null;
    avantModif(); figer();
    if (s.k === "esc" && s.src.piece) {
      /* l'escalier deviné dans la pièce « Escalier » devient un vrai escalier, qu'on peut déplacer */
      const x = n.escaliers.find(v => v.src.piece === s.src.piece), pe = ed.m.planEscaliers = ed.m.planEscaliers || {}, L = pe[n.e] = pe[n.e] || [];
      L.push({ ligne: x.ligne.map(q => [...q]), larg: x.larg }); s.src = { e: n.e, i: L.length - 1 };
      (ed.m.pieces || []).forEach(pc => { if (pc.plan && /escalier|trap/i.test(pc.nom) && +pc.plan.e === n.e) pc.plan.sansMarches = true; });
    }
    refaire();
    const n2 = niveauCourant();
    return { p0: p, base: instantane(), n: n2, sel0: JSON.parse(JSON.stringify(etat.sel)), mur: s.k === "mur" ? murEntier(n2, s.a, s.b) : null };
  }
  function glisser(p) {
    if (!glisse || !p) return;
    if (glisse.trace) { etat.trace = [etat.trace[0], finTrace(p)]; dessiner(); return; }
    if (glisse.sansDonnees) {
      /* couper : la partie choisie raccourcit le long du mur (au moins 20 cm) */
      const s = etat.sel, lg = Math.hypot(s.eb[0] - s.ea[0], s.eb[1] - s.ea[1]) || 1, ux = (s.eb[0] - s.ea[0]) / lg, uy = (s.eb[1] - s.ea[1]) / lg;
      const tDe = q => (q[0] - s.ea[0]) * ux + (q[1] - s.ea[1]) * uy, en = t => [s.ea[0] + ux * t, s.ea[1] + uy * t];
      const t = arrondi(Math.max(0, Math.min(lg, tDe(p)))), ta = tDe(s.a), tb = tDe(s.b);
      if (glisse.bout === "a") s.a = en(Math.max(0, Math.min(t, tb - 0.2))); else s.b = en(Math.min(lg, Math.max(t, ta + 0.2)));
      dessiner(); return;
    }
    remettre(glisse.base);
    if (glisse.pivot) {
      /* pivoter : par pas de 5°, les coins des pièces à ce bout suivent */
      const s = etat.sel = JSON.parse(JSON.stringify(glisse.sel0)), fixe = glisse.bout === "ea" ? s.eb : s.ea, q0 = s[glisse.bout];
      const r = Math.hypot(q0[0] - fixe[0], q0[1] - fixe[1]), a0 = Math.atan2(q0[1] - fixe[1], q0[0] - fixe[0]), pas = Math.PI / 36;
      const th = Math.round((Math.atan2(p[1] - fixe[1], p[0] - fixe[0]) - a0) / pas) * pas, q1 = [+(fixe[0] + r * Math.cos(a0 + th)).toFixed(3), +(fixe[1] + r * Math.sin(a0 + th)).toFixed(3)];
      const proche = q => Math.hypot(q[0] - q0[0], q[1] - q0[1]) < 0.06;
      (ed.m.pieces || []).forEach(pc => { if (pc.plan && +pc.plan.e === glisse.n.e && pc.plan.pts) pc.plan.pts.forEach(q => { if (proche(q)) { q[0] = q1[0]; q[1] = q1[1]; if (th) pc.plan.retouche = true; } }); });
      ((ed.m.planContours || {})[glisse.n.e] || []).forEach(q => { if (proche(q)) { q[0] = q1[0]; q[1] = q1[1]; } });
      s[glisse.bout] = q1; s.a = [...s.ea]; s.b = [...s.eb];
      refaire(); dessiner(); return;
    }
    const s = etat.sel = JSON.parse(JSON.stringify(glisse.sel0)), n = glisse.n, dx = p[0] - glisse.p0[0], dy = p[1] - glisse.p0[1];
    if (s.k === "mur") {
      const w = glisse.mur, d = arrondi(dx * w.nx + dy * w.ny);
      deplacerMur(n, w, d); s.a = [s.a[0] + w.nx * d, s.a[1] + w.ny * d]; s.b = [s.b[0] + w.nx * d, s.b[1] + w.ny * d];
    } else if (s.k === "ajout") {
      const w = ed.m.planMursAjoutes[n.e][s.i], ddx = arrondi(dx), ddy = arrondi(dy);
      w.splice(0, 4, ...[w[0] + ddx, w[1] + ddy, w[2] + ddx, w[3] + ddy].map(v => +v.toFixed(3)));
    } else if (s.k === "ouv") {
      /* la porte ou la fenêtre glisse et se pose sur le mur le plus proche */
      const o = ed.m.planOuvertures[n.e][s.i], m = murProche(n, p[0], p[1], true);
      if (m) { o.x = +(m.a[0] + m.ux * m.t).toFixed(3); o.y = +(m.a[1] + m.uy * m.t).toFixed(3); }
    } else if (s.k === "esc") {
      const x = ed.m.planEscaliers[s.src.e][s.src.i], ddx = arrondi(dx), ddy = arrondi(dy);
      x.ligne = x.ligne.map(([u, v]) => [+(u + ddx).toFixed(3), +(v + ddy).toFixed(3)]);
    }
    refaire(); dessiner();
  }
  const api = {
    supprimer() {
      const s = etat.sel, n = niveauCourant(); if (!s || !n || !ed) return;
      avantModif(); figer();
      if (s.k === "ouv") ed.m.planOuvertures[n.e].splice(s.i, 1);
      if (s.k === "esc") { if (s.src.piece) { const pc = pieceDe(s.src.piece); if (pc && pc.plan) pc.plan.sansMarches = true; } else ed.m.planEscaliers[s.src.e].splice(s.src.i, 1); }
      if (s.k === "ajout") ed.m.planMursAjoutes[n.e].splice(s.i, 1);
      if (s.k === "mur") { const mo = ed.m.planMursOuverts = ed.m.planMursOuverts || {}; (mo[n.e] = mo[n.e] || []).push([...s.a, ...s.b].map(v => +v.toFixed(3))); }
      etat.sel = null; refaire(); ed.sauver(); dessiner(); signaler();
    },
    /* RAZ : toutes les modifications effacées, retour au plan lu (« Retour » peut encore l'annuler) */
    raz() {
      const o = ed && ed.m.planOrigine; if (!o) return;
      pile.push(instantane());
      o.pieces.forEach(v => { const pc = pieceDe(v.id); if (!pc) return; if (v.plan === null) delete pc.plan; else pc.plan = JSON.parse(JSON.stringify(v.plan)); if (v.sol === null) delete pc.sol; else pc.sol = v.sol; });
      CHAMPS.slice(1).forEach((k, i) => { const v = o.autres[i]; if (v === undefined) return; if (v === null) delete ed.m[k]; else ed.m[k] = JSON.parse(JSON.stringify(v)); });
      etat.sel = null; etat.outil = "deplacer"; refaire(); ed.sauver(); dessiner(); signaler();
    },
    /* l'escalier choisi monte dans l'autre sens (le départ devient l'arrivée) */
    inverserEscalier() {
      const s = etat.sel; if (!ed || !s || s.k !== "esc" || !s.src || s.src.piece) return;
      const x = ((ed.m.planEscaliers || {})[s.src.e] || [])[s.src.i]; if (!x || !x.ligne) return;
      avantModif(); x.ligne.reverse(); refaire(); ed.sauver(); dessiner(); signaler();
    },
    /* un étage lu avec la façade du mauvais côté : on le tourne d'un quart de tour (tout ce qui est dessus suit) */
    tourner() {
      if (!ed || etat.niveau === "tout") return; const n = niveauCourant(); if (!n) return; const e = n.e;
      avantModif(); figer();
      const b = boiteNiveau(ed.m, e); if (!b) return;
      transformerNiveau(ed.m, e, quartDeTour(b));
      etat.sel = null; etat.outil = "deplacer"; refaire(); ed.sauver(); dessiner(); signaler();
    },
    annuler() { if (!pile.length || !ed) return; remettre(pile.pop()); etat.sel = null; refaire(); ed.sauver(); dessiner(); signaler(); },
    /* outil pour un mur : deplacer, couper (n'en garder qu'une partie à supprimer) ou pivoter */
    outil(o) {
      /* « Ajouter un mur » se rallume ou s'éteint d'un toucher */
      if (o === "ajouter" || o === "porte" || o === "fenetre") { etat.outil = etat.outil === o ? "deplacer" : o; etat.sel = null; etat.trace = null; etat.profil = null; etat.depart = false; etat.longFixe = null; dessiner(); signaler(); return; }
      etat.outil = o; const s = etat.sel; if (s && s.k === "mur") { s.a = [...s.ea]; s.b = [...s.eb]; } dessiner(); signaler(); },
    get peutAnnuler() { return pile.length > 0; },
    /* la cloison choisie : sa longueur et sa hauteur (la plus haute ; null = jusqu'au plafond) */
    ajoutChoisi() {
      const s = etat.sel, n = niveauCourant(); if (!s || s.k !== "ajout" || !n) return null;
      const w = n.ajouts[s.i]; if (!w) return null;
      return { lg: Math.hypot(w[2] - w[0], w[3] - w[1]), h: w[4] ? Math.max(...w[4].map(c => c[1])) : null, ep: w.ep };
    },
    /* nouvelles mesures pour la cloison choisie : le début reste, la fin suit ; la forme garde ses proportions */
    mesuresAjout(v) {
      const s = etat.sel, n = niveauCourant(); if (!s || s.k !== "ajout" || !ed || !n) return;
      const w = ((ed.m.planMursAjoutes || {})[n.e] || [])[s.i]; if (!w) return;
      const cle = JSON.stringify(s); if (etat.ajModif !== cle) { avantModif(); etat.ajModif = cle; }
      const lg = Math.hypot(w[2] - w[0], w[3] - w[1]) || 1;
      if (v.lg >= 0.3) { w[2] = +(w[0] + (w[2] - w[0]) / lg * v.lg).toFixed(3); w[3] = +(w[1] + (w[3] - w[1]) / lg * v.lg).toFixed(3); }
      if (v.h === null) { if (w.length > 5) w[4] = null; else w.length = 4; } // vide : jusqu'au plafond
      else if (v.h >= 0.1) {
        if (Array.isArray(w[4]) && w[4].length) { const m = Math.max(...w[4].map(c => c[1])) || 1; w[4] = w[4].map(([t, h]) => [t, +(h * v.h / m).toFixed(2)]); }
        else w[4] = [[1, +v.h.toFixed(2)], [0, +v.h.toFixed(2)]];
      }
      if (v.ep >= 0.02) { while (w.length < 5) w.push(null); w[5] = +v.ep.toFixed(3); }
      refaire(); ed.sauver(); dessiner();
    },
    /* la porte ou fenêtre choisie : son type et ses mesures */
    ouvertureChoisie() { const s = etat.sel, n = niveauCourant(); if (!s || s.k !== "ouv" || !n) return null; const o = n.ouvertures.find(v => v.i === s.i); return o ? { t: o.t, ...dimsOuverture(o) } : null; },
    /* mesures tapées : appliquées à l'ouverture choisie, sinon gardées pour la prochaine posée */
    mesuresOuverture(v) {
      const s = etat.sel, n = niveauCourant();
      if (s && s.k === "ouv" && ed && n) {
        const o = ((ed.m.planOuvertures || {})[n.e] || [])[s.i]; if (!o) return;
        const cle = JSON.stringify(s); if (etat.ouvModif !== cle) { avantModif(); etat.ouvModif = cle; }
        if (v.l > 0.2) o.l = +v.l;
        if (v.h > 0.2) o.h = +v.h; else delete o.h;
        if (v.b >= 0 && v.b !== null) o.b = +v.b; else delete o.b;
        refaire(); ed.sauver(); dessiner(); return;
      }
      etat.mesOuv = { ...v, t: etat.outil };
    },
    /* la longueur tapée : la cloison en cours prend cette longueur (la direction reste celle de la souris ou du doigt) */
    /* l'épaisseur tapée (en m) pour les prochaines cloisons */
    epaisseur(v) { etat.epNouv = v >= 0.02 ? v : null; },
    longueur(v) {
      etat.longFixe = v > 0.05 ? v : null;
      if (etat.trace && etat.longFixe) etat.trace = [etat.trace[0], finTrace(etat.trace[1])];
      dessiner();
    },
    /* créer la cloison avec ses mesures : longueur (m) et hauteur (m, vide = jusqu'au plafond) */
    creerMesure(lg, h) {
      const n = niveauCourant(); if (!ed || !n) return "aucun";
      const P = etat.profil, a = P ? P.a : etat.trace ? etat.trace[0] : null; if (!a) return "depart";
      const b0 = P ? P.b : etat.trace[1];
      let dx = b0[0] - a[0], dy = b0[1] - a[1], d = Math.hypot(dx, dy); if (d < 0.05) { dx = 1; dy = 0; d = 1; }
      const L0 = lg > 0.05 ? lg : (d >= 0.3 && Math.hypot(b0[0] - a[0], b0[1] - a[1]) >= 0.3 ? d : 0); if (L0 < 0.3) return "longueur";
      const b = [+(a[0] + dx / d * L0).toFixed(3), +(a[1] + dy / d * L0).toFixed(3)];
      avantModif();
      const ma = ed.m.planMursAjoutes = ed.m.planMursAjoutes || {}, L = ma[n.e] = ma[n.e] || [];
      L.push(nouvelle(a, b, h > 0.05 ? [[1, +h.toFixed(2)], [0, +h.toFixed(2)]] : null));
      etat.trace = null; etat.profil = null; etat.depart = false; etat.longFixe = null;
      refaire(); ed.sauver(); etat.outil = "deplacer"; etat.sel = { k: "ajout", i: L.length - 1 };
      dessiner(); signaler(); return "ok";
    },
  };

  /* ----- gestes ----- */
  const doigts = new Map(); let ecart0 = 0, zoom0 = 1, fov0 = 70, bouge = false;
  canvas.style.touchAction = "none";
  const local = e => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const milieu = () => { const r = canvas.getBoundingClientRect(), [a, b] = [...doigts.values()]; return [(a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top]; };
  /* déplacer la vue : le point du plan sous le doigt (ou entre les deux doigts) reste sous le doigt, même en zoomant */
  let cadre = null, dernierTap = null, animV = 0;
  /* viser : le point touché vient au centre et on zoome ×2 (en douceur) */
  function viser(x, y) {
    const k = debutCadre([x, y]); if (!k) return;
    const z0 = etat.zoom, d0 = [...(etat.dec || [0, 0])], z1 = Math.min(ZOOM_MAX, z0 * 2);
    etat.zoom = z1; suivreCadre(k, [k.W / 2, k.H / 2]); const d1 = [...etat.dec];
    etat.zoom = z0; etat.dec = d0;
    cancelAnimationFrame(animV); const t0 = performance.now();
    const pas = t => { const a = Math.min(1, (t - t0) / 300), e = 1 - Math.pow(1 - a, 3); etat.zoom = z0 + (z1 - z0) * e; etat.dec = [d0[0] + (d1[0] - d0[0]) * e, d0[1] + (d1[1] - d0[1]) * e]; dessiner(); if (a < 1 && !fini) animV = requestAnimationFrame(pas); };
    animV = requestAnimationFrame(pas);
  }
  function debutCadre([sx, sy]) {
    if (!rendu || !rendu.versPlan || etat.mode === "promenade") return null;
    rendu.dessiner(); // caméra à jour
    const r = canvas.getBoundingClientRect(), W = r.width, H = r.height, c0 = rendu.versPlan(W / 2, H / 2), ax = rendu.versPlan(W / 2 + 100, H / 2), ay = rendu.versPlan(W / 2, H / 2 + 100), p = rendu.versPlan(sx, sy);
    if (!c0 || !ax || !ay || !p) return null;
    return { c0, p, W, H, A: [(ax[0] - c0[0]) / 100, (ax[1] - c0[1]) / 100, (ay[0] - c0[0]) / 100, (ay[1] - c0[1]) / 100], dec0: [...(etat.dec || [0, 0])], zoom0: etat.zoom };
  }
  function suivreCadre(k, [sx, sy]) {
    if (!k) return;
    const f = k.zoom0 / etat.zoom, ox = (sx - k.W / 2) * f, oy = (sy - k.H / 2) * f;
    const C = [k.p[0] - (k.A[0] * ox + k.A[2] * oy), k.p[1] - (k.A[1] * ox + k.A[3] * oy)];
    const lim = (v, m) => Math.max(-m, Math.min(m, v)), extD = modele.ext.reduce((t, x) => t + x.d, 0);
    /* marge large : en vue penchée, le sol sous le centre de l'écran est loin du centre de la maison (étages écartés) */
    const marge = cadrage(modele).hauteurMax + 2;
    etat.dec = [lim(k.dec0[0] + C[0] - k.c0[0], modele.L / 2 + marge), lim(k.dec0[1] + C[1] - k.c0[1], (modele.P + extD) / 2 + marge)];
  }
  canvas.addEventListener("pointerdown", e => {
    try { canvas.setPointerCapture(e.pointerId); } catch { /* pointeur déjà relâché */ } doigts.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY }); bouge = false; cadre = null;
    if (doigts.size === 2) { glisse = null; etat.trace = null; const [a, b] = [...doigts.values()]; ecart0 = Math.hypot(a.x - b.x, a.y - b.y); zoom0 = etat.zoom; fov0 = etat.fov; cadre = debutCadre(milieu()); return; }
    /* un point bleu de la cloison choisie : on le tire */
    if ((etat.mode === "edition" || etat.mode === "promenade") && ed) { const g = debutPoignee(...local(e)); if (g) { glisse = g; return; } }
    if (etat.mode === "edition" && rendu && rendu.versPlan) { glisse = debutGlisse(rendu.versPlan(...local(e))); if (!glisse) cadre = debutCadre(local(e)); }
    /* promenade : on peut tirer l'élément choisi (sinon le doigt fait regarder autour) */
    if (etat.mode === "promenade" && etat.sel && ed && rendu && rendu.toucher) {
      const h = rendu.toucher(...local(e));
      if (h.p && !h.sol) {
        glisse = debutGlisse([h.p[0], h.p[1]]);
        if (glisse) {
          /* le doigt bouge l'élément à l'échelle de sa distance : haut = plus loin, bas = plus près, côté = à droite / à gauche */
          const P = etat.pos, dist = Math.max(0.5, Math.hypot(h.p[0] - P.x, h.p[1] - P.y)), larg = canvas.getBoundingClientRect().width || 1;
          const [sx, sy] = local(e);
          glisse.vue = { sx, sy, p0: [h.p[0], h.p[1]], k: dist * 2 * Math.tan((etat.fov || 90) * Math.PI / 360) / larg, av: [Math.sin(P.h), Math.cos(P.h)], dr: [Math.cos(P.h), -Math.sin(P.h)] };
        }
      }
    }
  });
  canvas.addEventListener("pointermove", e => {
    const p = doigts.get(e.pointerId);
    if (!p) {
      if (etat.mode === "promenade" && etat.outil === "ajouter" && rendu && rendu.toucher) {
        if (etat.profil) { etat.profil = { ...etat.profil, cur: coinVise(...local(e)) }; dessiner(); }
        else if (etat.trace) { const q = pointSol(...local(e)); if (q) { etat.trace = [etat.trace[0], finTrace(q)]; dessiner(); } }
      }
      /* modifier : le début posé, la fin suit la souris */
      if (etat.mode === "edition" && etat.outil === "ajouter" && etat.depart && etat.trace && rendu && rendu.versPlan) { const q = rendu.versPlan(...local(e)); if (q) { etat.trace = [etat.trace[0], finTrace(q)]; dessiner(); } }
      return;
    }
    etat.enGeste = true;
    if (doigts.size === 2) {
      p.x = e.clientX; p.y = e.clientY; const [a, b] = [...doigts.values()], k = Math.hypot(a.x - b.x, a.y - b.y) / (ecart0 || 1);
      if (etat.mode === "promenade") etat.fov = Math.max(45, Math.min(110, fov0 / k)); else { etat.zoom = Math.max(0.5, Math.min(ZOOM_MAX, zoom0 * k)); suivreCadre(cadre, milieu()); }
      dessiner(); bouge = true; return;
    }
    /* un toucher qui bouge de plus de 6 px (au total) est un glissement, pas un simple toucher */
    const dx = e.clientX - p.x, dy = e.clientY - p.y; if (Math.abs(e.clientX - p.x0) + Math.abs(e.clientY - p.y0) > 6) bouge = true;
    p.x = e.clientX; p.y = e.clientY;
    if (glisse && glisse.poignee) { if (bouge) bougerPoignee(glisse, ...local(e)); return; }
    if (etat.mode === "promenade" && glisse) {
      if (bouge && glisse.vue) { const v = glisse.vue, [sx, sy] = local(e), a = (sx - v.sx) * v.k, b = (v.sy - sy) * v.k; glisser([v.p0[0] + a * v.dr[0] + b * v.av[0], v.p0[1] + a * v.dr[1] + b * v.av[1]]); }
      return;
    }
    if (etat.mode === "promenade") { etat.pos.h -= dx * 0.006; etat.pos.p = Math.max(-0.7, Math.min(0.7, etat.pos.p + dy * 0.004)); dessiner(); return; }
    if (etat.mode === "edition") { if (glisse && bouge) glisser(rendu.versPlan(...local(e))); else if (cadre && bouge) { suivreCadre(cadre, local(e)); dessiner(); } return; }
    etat.yaw += dx * 0.008; etat.pitch = Math.max(0.35, Math.min(1.45, etat.pitch - dy * 0.006)); dessiner();
  });
  const fin = e => {
    doigts.delete(e.pointerId);
    /* un doigt levé sur deux : le doigt restant ne fait plus rien jusqu'à ce qu'on relâche (pas de saut) */
    if (doigts.size === 1) { cadre = null; bouge = true; [...doigts.values()].forEach(d => { d.x0 = -1e5; }); }
    if (!doigts.size) cadre = null;
    if (!doigts.size && etat.enGeste) { etat.enGeste = false; dessiner(); } // doigt levé : les noms sont revérifiés
    /* fin d'un glissement : on enregistre ; un simple toucher sur l'élément choisi n'a rien changé */
    if (glisse) {
      const g = glisse; glisse = null;
      if (g.poignee) { if (g.fait) { ed.sauver(); etat.tire = (etat.tire || 0) + 1; } dessiner(); signaler(); return; }
      if (g.trace) {
        /* le mur tracé est enregistré (au moins 30 cm), puis choisi pour pouvoir le déplacer ou le supprimer */
        const [a, b] = etat.trace, n = niveauCourant();
        /* un simple toucher pose le début (on peut ensuite toucher la fin, ou taper les mesures) */
        if (!bouge && !etat.depart) { etat.depart = true; dessiner(); signaler(); return; }
        etat.trace = null; etat.depart = false; etat.longFixe = null;
        if (n && Math.hypot(b[0] - a[0], b[1] - a[1]) >= 0.3) {
          avantModif();
          const ma = ed.m.planMursAjoutes = ed.m.planMursAjoutes || {}, L = ma[n.e] = ma[n.e] || [];
          L.push(nouvelle(a, b)); refaire(); ed.sauver();
          etat.outil = "deplacer"; etat.sel = { k: "ajout", i: L.length - 1 };
        }
        dessiner(); signaler(); return;
      }
      if (g.sansDonnees) { if (bouge) { signaler(); return; } }
      else { if (bouge) { ed.sauver(); signaler(); return; } remettre(pile.pop()); refaire(); }
    }
    if (bouge || !rendu) return;
    const [x, y] = local(e);
    /* deux touchers (ou double-clic) au même endroit : on vise ce point, zoom ×2 et au centre de l'écran */
    const t = performance.now();
    if (etat.mode !== "promenade" && dernierTap && t - dernierTap.t < 400 && Math.hypot(x - dernierTap.x, y - dernierTap.y) < 30) { dernierTap = null; viser(x, y); return; }
    dernierTap = { t, x, y };
    /* promenade : un mur se pose point par point (début, puis chaque coin) ; deux fois le même point = fini */
    if (etat.mode === "promenade" && etat.outil === "ajouter" && ed && rendu.toucher) {
      if (etat.profil) {
        const P = etat.profil, c = coinVise(x, y); if (!c) return;
        const lg = Math.hypot(P.b[0] - P.a[0], P.b[1] - P.a[1]), der = P.pts[P.pts.length - 1];
        const fini = der ? Math.abs(c[0] - der[0]) * lg < 0.15 && Math.abs(c[1] - der[1]) < 0.15 : c[1] < 0.15 && c[0] * lg > lg - 0.15;
        if (!fini) { etat.profil = { ...P, pts: [...P.pts, c], cur: null }; dessiner(); signaler(); return; }
        /* fini : sans coin en hauteur, c'est un mur entier */
        const n = niveauCourant(); avantModif();
        const ma = ed.m.planMursAjoutes = ed.m.planMursAjoutes || {}, L = ma[n.e] = ma[n.e] || [];
        L.push(nouvelle(P.a, P.b, P.pts.length ? P.pts : null));
        etat.profil = null; refaire(); ed.sauver();
        etat.outil = "deplacer"; etat.sel = { k: "ajout", i: L.length - 1 };
        dessiner(); signaler(); return;
      }
      const q = pointSol(x, y); if (!q) return;
      if (!etat.trace) { const a = accroche(q); etat.trace = [a, a]; }
      else {
        const a = etat.trace[0], b = finTrace(q);
        etat.trace = null; etat.longFixe = null;
        if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 0.3) etat.outil = "deplacer";
        else etat.profil = { a, b, pts: [], cur: null };
      }
      dessiner(); signaler(); return;
    }
    const pose = etat.outil === "porte" || etat.outil === "fenetre";
    if (pose && ed && etat.mode === "edition") { poserOuverture(rendu.versPlan(x, y)); return; }
    if (pose && ed && etat.mode === "promenade" && rendu.toucher) { const h = rendu.toucher(x, y); if (h.p && !h.sol && poserOuverture([h.p[0], h.p[1]])) return; }
    if (etat.mode === "promenade" && ed && rendu.toucher) {
      /* toucher un mur, une porte, une fenêtre ou l'escalier : il est choisi pour le modifier */
      const el = elementVise(rendu.toucher(x, y));
      if (el) { etat.sel = el; etat.outil = "deplacer"; dessiner(); signaler(); return; }
      if (etat.sel) { etat.sel = null; dessiner(); signaler(); }
    }
    if (etat.mode === "promenade") { const s = rendu.solSous(x, y); if (s) { aller(s.plan); if (opts.surChoix) opts.surChoix(s.salle); } return; }
    if (etat.mode === "edition") { etat.sel = choisirElement(rendu.versPlan(x, y)); dessiner(); signaler(); return; }
    etat.choisie = rendu.choisir(x, y); dessiner(); if (opts.surChoix) opts.surChoix(etat.choisie);
  };
  canvas.addEventListener("pointerup", fin); canvas.addEventListener("pointercancel", fin);
  canvas.addEventListener("wheel", e => {
    e.preventDefault();
    if (etat.mode === "promenade") etat.fov = Math.max(45, Math.min(110, etat.fov * (e.deltaY < 0 ? 0.92 : 1.08)));
    else {
      /* le zoom suit la force de la molette (ou du pincement sur le pavé tactile), vers le point sous le curseur */
      const dy = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaMode === 2 ? e.deltaY * 400 : e.deltaY, f = Math.max(0.5, Math.min(2, Math.exp(-dy * (e.ctrlKey ? 0.01 : 0.0025))));
      const k = debutCadre(local(e)); etat.zoom = Math.max(0.5, Math.min(ZOOM_MAX, etat.zoom * f)); suivreCadre(k, local(e));
    }
    dessiner();
  }, { passive: false });
  window.addEventListener("resize", dessiner);
  /* ----- clavier (ordinateur) : flèches ou Z Q S D ----- 
     promenade : haut/bas = avancer/reculer, gauche/droite = tourner ; maquette : tourner autour ; modifier : déplacer la vue */
  const touches = new Map(); let rafK = 0, tK = 0; // touche → moment où elle a été enfoncée
  const CLES = { ArrowUp: "av", ArrowDown: "ar", ArrowLeft: "g", ArrowRight: "d", z: "av", w: "av", s: "ar", q: "g", a: "g", d: "d" };
  function clavier(e) {
    if (fini || !canvas.isConnected || e.ctrlKey || e.metaKey || e.altKey) return;
    const cible = e.target; if (cible && (cible.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(cible.tagName))) return;
    /* Suppr (ou retour arrière) : annule la construction en cours, sinon supprime l'élément choisi ; Échap : annule sans supprimer */
    if (e.type === "keydown" && (e.key === "Delete" || e.key === "Backspace" || e.key === "Escape") && (etat.mode === "edition" || etat.mode === "promenade")) {
      const r = canvas.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) return;
      if (etat.trace || etat.profil) { etat.trace = null; etat.profil = null; etat.depart = false; etat.longFixe = null; glisse = null; }
      else if (etat.sel) { if (e.key === "Escape") etat.sel = null; else { e.preventDefault(); moi.supprimer(); return; } }
      else if (etat.outil !== "deplacer") etat.outil = "deplacer";
      else return;
      e.preventDefault(); dessiner(); signaler(); return;
    }
    const k = CLES[e.key && e.key.length === 1 ? e.key.toLowerCase() : e.key]; if (!k) return;
    /* un appui bref compte au moins 0,2 s : chaque appui fait un petit pas */
    if (e.type === "keyup") { const t0 = touches.get(k); if (t0 === undefined) return; const reste = 200 - (performance.now() - t0); if (reste > 0) setTimeout(() => { if (touches.get(k) === t0) touches.delete(k); }, reste); else touches.delete(k); return; }
    const r = canvas.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) return; // la 3D n'est pas à l'écran
    e.preventDefault();
    if (!touches.has(k)) { touches.set(k, performance.now()); if (!rafK) { tK = performance.now(); rafK = requestAnimationFrame(marche); } }
  }
  function lacher() { touches.clear(); }
  function marche(t) {
    const dt = Math.min(0.05, Math.max(0, (t - tK) / 1000)); tK = t;
    if (!touches.size || fini) { rafK = 0; if (etat.enGeste) { etat.enGeste = false; dessiner(); } return; }
    etat.enGeste = true; // les noms ne sont revérifiés qu'à l'arrêt
    const av = (touches.has("av") ? 1 : 0) - (touches.has("ar") ? 1 : 0), tr = (touches.has("d") ? 1 : 0) - (touches.has("g") ? 1 : 0);
    if (etat.mode === "promenade" && etat.pos) {
      cancelAnimationFrame(anim);
      etat.pos.h += tr * 1.8 * dt; const v = 2 * av * dt;
      etat.pos.x += Math.sin(etat.pos.h) * v; etat.pos.y += Math.cos(etat.pos.h) * v;
    } else if (etat.mode === "edition") {
      const v = 6 * dt / Math.max(0.5, etat.zoom), d = etat.dec || [0, 0]; etat.dec = [d[0] + tr * v, d[1] + av * v];
    } else { etat.yaw += tr * 1.5 * dt; etat.pitch = Math.max(0.35, Math.min(1.45, etat.pitch + av * dt)); }
    dessiner(); rafK = requestAnimationFrame(marche);
  }
  window.addEventListener("keydown", clavier); window.addEventListener("keyup", clavier); window.addEventListener("blur", lacher);
  /* three.js n'est chargé qu'à l'ouverture de la 3D ; sans WebGL, on garde le dessin 2D (sans promenade ni modification) */
  import("./vendor/three-valou.min.js?v=202612121200")
    .then(T => { if (fini) return; try { rendu = renduWebGL(T, canvas, mod, etat); } catch (err) { console.warn("3D WebGL indisponible", err); rendu = rendu2D(canvas, mod, etat); } dessiner(); signaler(); })
    .catch(err => { if (fini) return; console.warn("three.js non chargé", err); rendu = rendu2D(canvas, mod, etat); dessiner(); signaler(); });
  const moi = {
    niveau(n) {
      if (n === "tout" && etat.mode !== "maquette") moi.mode("maquette");
      etat.niveau = n; etat.sel = null; etat.dec = [0, 0]; if (n !== "tout") etat.toit = false;
      if (etat.mode === "promenade") { const keep = etat.pos; etat.pos = depart(); if (keep) { etat.pos.h = keep.h; if (niveauCourant().salles.some(r => dansPoly(keep.x, keep.y, r.poly))) { etat.pos.x = keep.x; etat.pos.y = keep.y; } } }
      dessiner(); signaler();
    },
    dessus(v) { if (etat.mode !== "maquette") moi.mode("maquette"); if (v) { etat.avant = { yaw: etat.yaw, pitch: etat.pitch }; etat.yaw = 0; etat.pitch = Math.PI / 2 - 0.001; } else if (etat.avant) { etat.yaw = etat.avant.yaw; etat.pitch = etat.avant.pitch; } dessiner(); signaler(); },
    /* la photo du plan en fond (un seul niveau à la fois) */
    fond(v) { etat.fond = !!v; dessiner(); signaler(); },
    toit(v) { if (etat.mode !== "maquette") moi.mode("maquette"); etat.toit = v; if (v) etat.niveau = "tout"; dessiner(); signaler(); },
    /* maquette (tourner autour), promenade (à hauteur d'yeux), edition (vue de dessus, murs et ouvertures) */
    mode(nom) {
      if (nom !== "maquette" && !(rendu && rendu.versPlan)) return false;
      if (nom === "edition" && !ed) return false;
      if (etat.mode === "edition" && etat.avantEd) { etat.yaw = etat.avantEd.yaw; etat.pitch = etat.avantEd.pitch; etat.zoom = etat.avantEd.zoom; etat.avantEd = null; }
      cancelAnimationFrame(anim);
      etat.mode = nom; etat.sel = null; etat.choisie = null; etat.outil = "deplacer"; etat.dec = [0, 0]; etat.trace = null; etat.profil = null; etat.depart = false; etat.longFixe = null;
      if (nom !== "maquette") { if (etat.niveau === "tout") etat.niveau = 0; etat.toit = false; }
      if (nom === "edition") {
        /* vue de dessus, la maison remplit l'écran */
        etat.avantEd = { yaw: etat.yaw, pitch: etat.pitch, zoom: etat.zoom }; etat.yaw = 0; etat.pitch = Math.PI / 2 - 0.001;
        const { taille } = cadrage(modele); etat.zoom = Math.max(0.5, Math.min(3, 0.85 * taille * 1.55 / Math.max(modele.L, modele.P, 1)));
      }
      if (nom === "promenade") { etat.pos = depart(); etat.fov = 90; }
      dessiner(); signaler(); return true;
    },
    get disponible() { return !!(rendu && rendu.versPlan); },
    ...api,
    etat, dessiner, liberer,
  };
  Object.defineProperty(moi, "peutAnnuler", { get: () => pile.length > 0 });
  Object.defineProperty(moi, "peutRaz", { get: () => !!(ed && ed.m.planOrigine) });
  vueActive = moi;
  if (location.hostname === "localhost") window.__vue3d = { moi, rendu: () => rendu }; // pour les tests en local uniquement
  return moi;
}
